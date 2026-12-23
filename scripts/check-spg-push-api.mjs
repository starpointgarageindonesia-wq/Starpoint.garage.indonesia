import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";
const BASE="https://msvdxyicostwztisvbvl.supabase.co/functions/v1/spg-web-push";
async function check(path,options={}){
  const ctrl=new AbortController();
  const timeout=setTimeout(()=>ctrl.abort(),25000);
  try{return await fetch(BASE+path,{redirect:"error",signal:ctrl.signal,...options});}
  finally{clearTimeout(timeout);}
}
const config=await check("/config",{headers:{Origin:"https://starpointgarage.com"}});
assert.equal(config.status,200,"Push configuration must be available from production");
const json=await config.json();
assert.equal(json.enabled,true);
assert.match(json.vapidPublicKey,/^[A-Za-z0-9_-]{80,100}$/,"VAPID public key is missing");
assert.equal(config.headers.get("access-control-allow-origin"),"https://starpointgarage.com");
assert.ok(!JSON.stringify(json).includes("private_key"));
console.log("PASS: Web Push VAPID public key and CORS ready, private key never exposed.");
const unauth=await check("/subscribe",{
  method:"POST",headers:{"Content-Type":"application/json",Origin:"https://starpointgarage.com"},
  body:JSON.stringify({role:"owner",subscription:{endpoint:"https://fcm.googleapis.com/fcm/send/mock",keys:{p256dh:"x",auth:"x"}}})
});
assert.equal(unauth.status,401,"Anonymous clients must not subscribe as staff or Member");
console.log("PASS: Anonymous Web Push subscription rejected.");
const unauthorizedTest=await check("/test",{
  method:"POST",headers:{"Content-Type":"application/json",Origin:"https://teknisi.starpointgarage.com"},
  body:JSON.stringify({role:"technician"})
});
assert.equal(unauthorizedTest.status,401,
  "Anonymous users must not enqueue browser test notifications for technicians");
console.log("PASS: Anonymous Web Push test notification rejected; only logged-in users may test.");
const dispatch=await check("/deliver",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});
assert.equal(dispatch.status,403,"Unauthenticated cron dispatch must not be allowed");
console.log("PASS: Web Push queue dispatch rejects calls without internal token.");
const preflight=await check("/subscribe",{method:"OPTIONS",headers:{
  Origin:"https://owner.starpointgarage.com",
  "Access-Control-Request-Method":"POST",
  "Access-Control-Request-Headers":"authorization,content-type"
}});
assert.equal(preflight.status,204);
assert.equal(preflight.headers.get("access-control-allow-origin"),"https://owner.starpointgarage.com");
console.log("PASS: Owner Web Push CORS preflight.");


// Service Worker contract: display a push while the site page is not running,
// restrict click destinations to same-origin routes and never cache private data.
const workerSource=await readFile("public/spg-push-sw.js","utf8");
const handlers={};
const notifications=[];
let pushPromise=Promise.resolve();
let clickedUrl=null;
const mock={
  self:{
    location:{origin:"https://starpointgarage.com"},
    registration:{showNotification(title,options){
      notifications.push({title,options});
      return Promise.resolve();
    }},
    clients:{
      async matchAll(){return [];},
      async openWindow(url){clickedUrl=url;return null;}
    },
    addEventListener(name,callback){handlers[name]=callback;}
  },
  URL,Math,Date,String,Promise
};
vm.runInNewContext(workerSource,mock,{filename:"spg-push-sw.js"});
assert.equal(typeof handlers.push,"function","Service Worker lacks a push event listener");
assert.equal(typeof handlers.notificationclick,"function","Service Worker lacks a click listener");
handlers.push({
  data:{json:()=>({title:"Booking baru",body:"Pekerjaan diperbarui",url:"https://attacker.example/steal"})},
  waitUntil(p){pushPromise=p;}
});
await pushPromise;
assert.equal(notifications.length,1);
assert.equal(notifications[0].title,"Booking baru");
assert.equal(notifications[0].options.data.url,"/",
  "Cross-origin URL must be rejected by the browser push worker");
let clickPromise=Promise.resolve();
handlers.notificationclick({
  notification:{data:{url:"//attacker.example/"},close(){}},
  waitUntil(p){clickPromise=p;}
});
await clickPromise;
assert.equal(clickedUrl,"https://starpointgarage.com/",
  "A Web Push click must not open an external URL");
assert.ok(!workerSource.includes("caches.open("),"Never cache customer records in push worker");
console.log("PASS: Closed-tab Service Worker can show notification and rejects external click destinations.");
