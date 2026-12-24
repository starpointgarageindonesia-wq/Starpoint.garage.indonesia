import {test,expect} from "@playwright/test";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
const source=readFileSync(resolve("public/assets/spg-push-client-v5.js"),"utf8");
const project="https://msvdxyicostwztisvbvl.supabase.co/functions/v1/spg-web-push/";

async function setup(page,{installed=true,pushSupported=true}={}){
  let calls=[];
  await page.goto("/spg-member.webmanifest");
  await page.evaluate(()=>{
    const subject="11111111-1111-4111-8111-111111111111";
    const middle=btoa(JSON.stringify({sub:subject,role:"authenticated"}))
      .replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
    const jwt="e30."+middle+".test-signature";
    window.localStorage.setItem("spg_member_session",JSON.stringify({access_token:jwt}));
  });
  await page.setContent('<!doctype html><html><body>'+
    '<section id="mainScreen" class="screen main"><header class="topbar">Starpoint Garage Member</header><main id="page"></main></section>'+
    '</body></html>',{waitUntil:"domcontentloaded"});
  await page.evaluate(({installed,pushSupported})=>{
    window.__spgPushTest={permissionRequests:0,subscribed:false,testCalls:0};
    Object.defineProperty(window,"matchMedia",{configurable:true,value:function(query){
      return {matches:installed && /(display-mode:\s*(standalone|fullscreen))/.test(query),
        media:query,addEventListener(){},removeEventListener(){}};
    }});
    class FakePushManager {}
    window.PushManager=FakePushManager;
    function FakeNotification(){}
    FakeNotification.permission="default";
    FakeNotification.requestPermission=()=>{
      window.__spgPushTest.permissionRequests++;
      FakeNotification.permission="granted";
      return Promise.resolve("granted");
    };
    Object.defineProperty(window,"Notification",{value:FakeNotification,configurable:true});
    const reg={pushManager:{
      async getSubscription(){return window.__spgPushTest.subscribed?{
        endpoint:"https://fcm.googleapis.com/fcm/send/synthetic",
        async unsubscribe(){window.__spgPushTest.subscribed=false;return true;}
      }:null;},
      async subscribe(){
        window.__spgPushTest.subscribed=true;
        return {
          endpoint:"https://fcm.googleapis.com/fcm/send/synthetic",
          toJSON(){return {endpoint:this.endpoint,keys:{p256dh:"synthetic-p256dh",auth:"synthetic-auth"}};},
          async unsubscribe(){window.__spgPushTest.subscribed=false;return true;}
        };
      }
    }};
    Object.defineProperty(navigator,"serviceWorker",{configurable:true,value:{
      async getRegistration(){return window.__spgPushTest.subscribed?reg:null;},
      async register(){return reg;}
    }});
    Object.defineProperty(window,"isSecureContext",{configurable:true,value:pushSupported});
  },{installed,pushSupported});
  await page.route(project+"**",async route=>{
    const suffix=new URL(route.request().url()).pathname.split("/").at(-1);
    calls.push(suffix);
    let payload={ok:true};
    if(suffix==="config")payload={vapidPublicKey:"B".repeat(86)+"A",enabled:true};
    if(suffix==="test")payload={ok:true,queued:1};
    return route.fulfill({status:200,
      headers:{"Access-Control-Allow-Origin":"*"},
      contentType:"application/json",body:JSON.stringify(payload)});
  });
  await page.addScriptTag({content:source});
  if(installed && pushSupported)
    await expect(page.locator("#spgPushToggle")).toBeVisible();
  else
    await expect(page.locator("#spgPushControls")).toHaveCount(0);
  return calls;
}

test("Push activation is opt-in: no permission request until an actual click",async({page})=>{
  const calls=await setup(page);
  expect(await page.evaluate(()=>window.__spgPushTest.permissionRequests)).toBe(0);
  expect(calls).not.toContain("subscribe");
  await page.locator("#spgPushToggle").click();
  await expect(page.locator("#spgPushControls")).toBeHidden();
  expect(await page.evaluate(()=>window.__spgPushTest.permissionRequests)).toBe(1);
  expect(calls).toContain("config");
  expect(calls).toContain("subscribe");
  await expect(page.locator("#spgPushTest")).toHaveCount(0);
  expect(calls).not.toContain("test");
  await page.locator("#page").evaluate(el=>el.innerHTML='<div class="account-actions"></div>');
  await expect(page.locator("#page #spgPushToggle")).toBeVisible();
  await expect(page.locator("#spgPushToggle")).toContainText("Nonaktifkan");
  await page.locator("#spgPushToggle").click();
  await expect(page.locator("#spgPushToggle")).toContainText("Aktifkan");
  expect(calls).toContain("unsubscribe");
  expect(await page.evaluate(()=>window.__spgPushTest.subscribed)).toBe(false);
});

test("Push binding is isolated: changing Member account unsubscribes previous user's device",async({page})=>{
  const calls=await setup(page);
  await page.locator("#spgPushToggle").click();
  await expect(page.locator("#spgPushControls")).toBeHidden();
  const original=await page.evaluate(()=>localStorage.getItem("spg_push_bound_account_member"));
  expect(original).toBe("11111111-1111-4111-8111-111111111111");
  await page.evaluate(()=>{
    const subject="22222222-2222-4222-8222-222222222222";
    const middle=btoa(JSON.stringify({sub:subject,role:"authenticated"}))
      .replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
    const jwt="e30."+middle+".test-signature";
    const key="spg_member_session";
    const previous=localStorage.getItem(key);
    const next=JSON.stringify({access_token:jwt});
    localStorage.setItem(key,next);
    window.dispatchEvent(new StorageEvent("storage",{key,oldValue:previous,newValue:next}));
  });
  await expect.poll(async()=>page.evaluate(()=>window.__spgPushTest.subscribed)).toBe(false);
  await expect.poll(async()=>page.evaluate(()=>localStorage.getItem("spg_push_bound_account_member"))).toBeNull();
  expect(calls).toContain("unsubscribe");
  await expect(page.locator("#spgPushToggle")).toContainText("Aktifkan");
});


test("Ordinary iPad Chrome or Safari tab never shows notification banner",async({page})=>{
  const calls=await setup(page,{installed:false,pushSupported:true});
  await expect(page.locator("#spgPushControls")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("Notifikasi tidak tersedia");
  await expect(page.locator("body")).not.toContainText("Gunakan browser yang mendukung Web Push");
  await expect(page.locator("body")).not.toContainText("Tambah ke Layar Utama");
  expect(await page.evaluate(()=>window.__spgPushTest.permissionRequests)).toBe(0);
  expect(calls).not.toContain("config");
  expect(calls).not.toContain("subscribe");
});

test("Installed Home Screen app without Push support does not show unsupported banner",async({page})=>{
  const calls=await setup(page,{installed:true,pushSupported:false});
  await expect(page.locator("#spgPushControls")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("Notifikasi tidak tersedia");
  expect(await page.evaluate(()=>window.__spgPushTest.permissionRequests)).toBe(0);
  expect(calls).not.toContain("subscribe");
});
