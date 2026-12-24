import {test,expect} from "@playwright/test";
import {resolve} from "node:path";
test("booking-only voucher cards show percentage and no codes",async({page})=>{
 await page.setContent('<section id="mainScreen"><main id="page"><div class="list"><div class="card">OLD-CODE<button data-use-voucher="v1">Gunakan Voucher</button></div></div></main></section><div id="sheetRoot"></div>');
 await page.evaluate(()=>{window.state={page:"reward",rewardTab:"voucher",vouchers:[{id:"v1",code:"SECRET-CODE",title:"20% Wash & Polish",voucher_type:"percent",discount_percent:20,status:"active",expires_at:"2099-01-01",allowed_service_codes:["SIGNATURE_WASH","PAINT_CORRECTION"]}],catalog:[{id:"wash",code:"SIGNATURE_WASH",booking_enabled:true}]};window.openBooking=id=>{window.selectedService=id;document.getElementById("sheetRoot").innerHTML='<select id="bkVoucher"><option value="">Tanpa voucher</option><option value="v1">SECRET-CODE</option></select><input id="bkPoints" value="0" max="30">';};window.openJobPaymentCore=(id,amount)=>{window.payment=[id,amount];};});
 await page.addScriptTag({path:resolve("public/assets/member-benefits.js")});
 await expect(page.locator(".spg-voucher-amount")).toHaveText("20%");
 await expect(page.locator("#page")).not.toContainText("SECRET-CODE");
 await expect(page.locator("#page button")).toHaveCount(1);
 await page.getByRole("button",{name:"Gunakan Voucher"}).click();
 await expect(page.locator("#bkVoucher")).toHaveValue("v1");
 expect(await page.evaluate(()=>window.selectedService)).toBe("wash");
 await expect(page.locator("#bkVoucher option[value=v1]")).toHaveText("20% · Wash & Polish");
 await page.evaluate(()=>window.openJobPayment("job",1000));
 expect(await page.evaluate(()=>window.payment)).toEqual(["job",1000]);
});
