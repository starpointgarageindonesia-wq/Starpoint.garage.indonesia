import assert from "node:assert/strict";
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
