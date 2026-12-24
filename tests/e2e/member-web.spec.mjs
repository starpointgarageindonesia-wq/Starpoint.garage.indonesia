/**
 * Starpoint Garage Stage 7: isolated browser E2E.
 * All Member identity, booking, payment, voucher and work-status data are
 * synthetic. Every Supabase API request is intercepted by Playwright.
 * This suite CANNOT write to the production database or Storage.
 */
import {test,expect} from "@playwright/test";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";

const fakeAppHtml=readFileSync(resolve("public/member-backup.html"),"utf8");
const fakeBookingId="11111111-1111-4111-8111-111111111111";
const fakeJobId="22222222-2222-4222-8222-222222222222";
const fakeVoucherId="33333333-3333-4333-8333-333333333333";
const serviceId="44444444-4444-4444-8444-444444444444";
const addonId="55555555-5555-4555-8555-555555555555";
const userId="66666666-6666-4666-8666-666666666666";
const mockCatalog=[
  {id:serviceId,code:"SIGNATURE_WASH",name:"Premium Signature Wash",service_group:"main",
   booking_enabled:true,price_via_whatsapp:false,prices:{small:30000,medium:40000,large:50000}},
  {id:addonId,code:"DEEP_TAR_REMOVAL",name:"Deep Tar Removal",service_group:"ala_carte",
   booking_enabled:true,price_via_whatsapp:false,prices:{small:25000,medium:25000}},
];
function json(status,data){
 return {status,contentType:"application/json; charset=utf-8",headers:{"access-control-allow-origin":"*"},
   body:JSON.stringify(data)};
}
async function setup(page,{signedIn=false}={}){
  const future=new Date(Date.now()+86400000*3).toISOString();
  const scenario={
    writes:[],calls:[],
    bookings:[],
    history:[{id:fakeJobId,code:"TEST-WORK-001",date:new Date().toISOString(),
      motor_name:"Honda Beat",vehicle_category:"small",
      work_status:"pending",payment_status:"unpaid",amount_paid:0,pending_payment:0,final_total:30000,
      services:[{name:"Premium Signature Wash"}]}],
    notifications:[{id:"TEST-NOTIF",title:"Booking simulasi",body:"Data uji otomatis",created_at:new Date().toISOString(),read_at:null}],
  };
  const session={access_token:"test."+Buffer.from(JSON.stringify({sub:userId})).toString("base64url")+".signature",
    refresh_token:"NOT-A-REAL-REFRESH-TOKEN"};
  if(signedIn){
    await page.addInitScript(value=>localStorage.setItem("spg_member_session",JSON.stringify(value)),session);
  }
  // Intercept the Member HTML endpoint and ALL API/storage traffic on the Supabase origin.
  await page.route("**/functions/v1/member-app*",route=>route.fulfill({
    status:200,contentType:"text/plain; charset=utf-8",
    headers:{"access-control-allow-origin":"*"},body:fakeAppHtml
  }));
  await page.route("https://msvdxyicostwztisvbvl.supabase.co/**",async route=>{
    const url=new URL(route.request().url());
    const name=url.pathname.split("/").at(-1);
    // Playwright uses last-registered matching route first. Delegate the HTML
    // upstream to the dedicated safe fixture handler rather than blocking it.
    if(url.pathname==="/functions/v1/member-app"){
      await route.fallback();
      return;
    }
    if(!url.pathname.startsWith("/rest/v1/rpc/")){
      await route.fulfill(json(403,{message:"External service intentionally disabled in synthetic E2E"}));
      return;
    }
    scenario.calls.push(name);
    const params=JSON.parse(route.request().postData()||"{}");
    if(name==="member_me")return route.fulfill(json(200,{
      id:userId,username:"uji-member",full_name:"Member Uji",email:"member@example.invalid",
      member_code:"TEST-MEMBER",visit_count:2,
      vehicles:[{id:"TEST-BIKE",motor_name:"Honda Beat",vehicle_category:"small",is_primary:true}]
    }));
    if(name==="member_home")return route.fulfill(json(200,{promotions:[],active_job:null}));
    if(name==="member_catalog")return route.fulfill(json(200,mockCatalog));
    if(name==="member_motor_catalog")return route.fulfill(json(200,[
      {brand:"Honda",model_name:"Beat",vehicle_category:"small"},
      {brand:"Yamaha",model_name:"NMAX",vehicle_category:"medium"}
    ]));
    if(name==="member_bookings")return route.fulfill(json(200,scenario.bookings));
    if(name==="member_history")return route.fulfill(json(200,scenario.history));
    if(name==="member_notifications")return route.fulfill(json(200,scenario.notifications));
    if(name==="member_points")return route.fulfill(json(200,{balance:12,rupiah_value:12000,recent:[]}));
    if(name==="member_vouchers")return route.fulfill(json(200,[{
      id:fakeVoucherId,code:"TEST10",title:"Voucher test",voucher_type:"percent",
      discount_percent:10,status:"active",expires_at:"2099-01-01T00:00:00Z"
    }]));
    if(name==="member_booking_quote"){
      const hasVoucher=Boolean(params.p_voucher_id);
      const points=Number(params.p_points||0);
      const main=30000;
      const addon=params.p_addon_service_id?25000:0;
      return route.fulfill(json(200,{eligible:true,main_price:main,addon_price:addon,
        voucher_discount:hasVoucher?3000:0,points_discount:points*1000,
        total:main+addon-(hasVoucher?3000:points*1000),
        deposit_amount:10000,points_earned_estimate:3}));
    }
    if(name==="member_create_booking_v2"){
      scenario.writes.push({name,params});
      // This is an in-memory fixture only, never sent to Supabase.
      const booking={
        id:fakeBookingId,code:"TEST-BOOK-001",status:"pending",
        service_name:"Premium Signature Wash",motor_name:params.p_motor_name,
        vehicle_category:params.p_vehicle_category,
        scheduled_at:params.p_scheduled_at,
        deposit_required:false,deposit_amount:0,confirmed_dp:0,pending_dp:0,
        notes:params.p_notes,points_reserved:Number(params.p_points||0)
      };
      scenario.bookings.push(booking);
      return route.fulfill(json(200,{...booking}));
    }
    if(name==="member_mark_notifications_read")return route.fulfill(json(200,{ok:true}));
    // Never allow any other state-changing RPC in browser E2E.
    scenario.writes.push({name,params,blocked:true});
    return route.fulfill(json(403,{message:"Mutation blocked: synthetic browser E2E"}));
  });
  return scenario;
}
async function openPortal(page,path="/member.html"){
  const errors=[];
  page.on("pageerror",err=>errors.push(String(err.message).slice(0,350)));
  await page.goto(path,{waitUntil:"domcontentloaded"});
  await expect(page.locator("#authScreen")).toBeAttached();
  return errors;
}
function localDateTomorrow(){
  const date=new Date();
  date.setDate(date.getDate()+1);
  date.setHours(11,0,0,0);
  const p=n=>String(n).padStart(2,"0");
  return date.getFullYear()+"-"+p(date.getMonth()+1)+"-"+p(date.getDate())+"T11:00";
}
test("T7-01: Member website signup and login route display through the web",async({page})=>{
  await setup(page);
  const errors=await openPortal(page,"/member.html?mode=daftar");
  await expect(page.locator("#authScreen")).toBeVisible();
  await expect(page.locator("#registerForm")).toBeVisible();
  await expect(page.locator("#loginForm")).toBeHidden();
  await page.locator('#authTabs [data-auth="login"]').click();
  await expect(page.locator("#loginForm")).toBeVisible();
  await expect(page.locator("#spgUxAuthHome")).toHaveAttribute("href","/");
  await expect(page.locator('script[src="/assets/member-security.js"]')).toHaveCount(1);
  await expect(page.locator('script[src="/assets/member-ux.js"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("T7-02: Synthetic Member booking and Home Service shareloc, voucher/point validation",async({page})=>{
  const scenario=await setup(page,{signedIn:true});
  const errors=await openPortal(page);
  await expect(page.locator("#mainScreen")).toBeVisible();
  await expect(page.locator("#spgUxActions")).toBeVisible();
  await page.locator('[data-spg-ux-go="booking"]').click();
  await expect(page.locator("#page h2")).toContainText("Booking");
  await page.locator('[data-act="newbooking"]').last().click();
  await expect(page.locator("#bkMotor")).toBeVisible();
  await expect(page.locator("#spgHsPanel")).toBeVisible();
  await page.locator('input[name="spgVisitMode"][value="home"]').check();
  await expect(page.locator("#spgHsAddress")).toBeVisible();
  await expect(page.locator("#spgHsMap")).toBeVisible();
  await expect(page.locator("#bkSave")).toBeEnabled();
  await page.locator("#bkDate").fill(localDateTomorrow());

  await page.locator("#bkSave").click();
  await expect(page.locator("#spgHsError")).toBeVisible();
  expect(scenario.writes.filter(x=>x.name==="member_create_booking_v2")).toHaveLength(0);

  await page.locator("#spgHsAddress").fill("Jl. Kendangsari No. 12, Kecamatan Tenggilis Mejoyo, Surabaya");
  await page.locator("#spgHsMap").fill("https://maps.app.goo.gl/AbcdEFg123");
  await page.locator("#bkNotes").fill("Tolong hubungi sebelum berangkat");

  await page.locator("#bkPoints").fill("4");
  await expect(page.locator("#bkVoucher")).toBeDisabled();
  await page.locator("#bkPoints").fill("0");
  await page.locator("#bkVoucher").selectOption(fakeVoucherId);
  await expect(page.locator("#bkPoints")).toHaveValue("0");
  await expect(page.locator("#bkPoints")).toBeDisabled();

  await page.locator("#bkSave").click();
  await expect.poll(()=>scenario.writes.filter(x=>x.name==="member_create_booking_v2").length).toBe(1);
  const sent=scenario.writes.find(x=>x.name==="member_create_booking_v2");
  expect(sent.params.p_notes).toContain("[SPG_HOME_SERVICE]");
  expect(sent.params.p_notes).toContain("Alamat: Jl. Kendangsari");
  expect(sent.params.p_notes).toContain("Sharelok: https://maps.app.goo.gl/AbcdEFg123");
  expect(sent.params.p_points).toBe(0);
  expect(sent.params.p_voucher_id).toBe(fakeVoucherId);
  await expect(page.locator("#page")).toContainText("TEST-BOOK-001");
  expect(errors).toEqual([]);
});

test("T7-03: Work status stays consistent after Owner/Technician-like changes",async({page})=>{
  const scenario=await setup(page,{signedIn:true});
  const errors=await openPortal(page);
  await expect(page.locator("#mainScreen")).toBeVisible();
  await expect(page.locator("#spgWorkSyncBar")).toHaveCount(0);
  await expect(page.locator("#page")).toContainText("Belum Dikerjakan");
  scenario.history[0].work_status="in_progress";
  await page.evaluate(()=>window.dispatchEvent(new Event("online")));
  await expect(page.locator("#page")).toContainText("Proses",{timeout:16000});
  scenario.history[0].work_status="completed";
  scenario.history[0].payment_status="paid";
  scenario.history[0].amount_paid=30000;
  await page.evaluate(()=>window.dispatchEvent(new Event("online")));
  await expect(page.locator("#page .history-card")).toHaveCount(0,{timeout:16000});
  // Completed jobs move out of active homepage; inspect the actual history tab.
  await page.locator("#mainScreen .profile-btn").click();
  await page.locator("#spgAccountHistory").click();
  await expect(page.locator("#page")).toContainText("Selesai");
  await expect(page.locator("#page")).toContainText("Riwayat Layanan");
  await expect(page.locator("#page")).not.toContainText("Bayar Rp");
  // Ensure no account or transaction data flows to real production.
  expect(scenario.writes).toHaveLength(0);
  expect(errors).toEqual([]);
});

test("T7-04: Browser viewport and touch targets do not create sideways overflow",async({page})=>{
  await setup(page,{signedIn:true});
  await openPortal(page);
  await expect(page.locator("#mainScreen")).toBeVisible();
  const dims=await page.evaluate(()=>({
    viewport:document.documentElement.clientWidth,
    body:document.body.scrollWidth,
    document:document.documentElement.scrollWidth
  }));
  expect(dims.body).toBeLessThanOrEqual(dims.viewport+3);
  expect(dims.document).toBeLessThanOrEqual(dims.viewport+3);
  await expect(page.locator("#spgUxActions button")).toHaveCount(1);
  await expect(page.locator("#spgWorkSyncBar")).toHaveCount(0);
});

test("Legacy inline synchronization panels never reappear after page render",async({page})=>{
  await setup(page,{signedIn:true});
  await openPortal(page);
  await expect(page.locator("#mainScreen")).toBeVisible();
  await expect(page.locator("#spg-hide-legacy-sync-v2")).toHaveCount(1);
  await page.evaluate(()=>{
    const old=document.createElement("div");old.id="spgWorkSyncBar";
    old.innerHTML='<span id="spgWorkSyncText">Status tersinkron · 13.20</span><button id="spgWorkSyncRefresh">Perbarui</button>';
    document.getElementById("mainScreen").prepend(old);
  });
  await expect(page.locator("#spgWorkSyncBar")).toHaveCount(0);
  await expect(page.locator("#spgWorkSyncText")).toHaveCount(0);
  await expect(page.locator("#spgWorkSyncRefresh")).toHaveCount(0);
});
