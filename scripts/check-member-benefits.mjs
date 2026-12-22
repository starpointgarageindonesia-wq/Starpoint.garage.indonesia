import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {strict as assert} from "node:assert";
import vm from "node:vm";

const source=await readFile(resolve("public/assets/member-benefits.js"),"utf8");
new vm.Script(source,{filename:"member-benefits.js"});
const sandbox={
  window:{},
  document:{readyState:"loading",addEventListener(){}},
  Date,Number,String,Array,RegExp
};
vm.runInNewContext(source,sandbox);
const {parsePoints,validateBenefits}=sandbox.window.SPGBenefits;
function check(value,max){return parsePoints(value,max);}
assert.equal(check("0",100).value,0);
assert.equal(check("4",10).value,4);
assert.equal(check("",10).value,0);
for(const input of ["-1","3.6","1e3","abc","Infinity"]){
  assert.equal(check(input,100).ok,false,"Invalid point value was accepted: "+input);
}
assert.equal(check("101",100).ok,false,"Cannot exceed available point balance");
assert.equal(check("100",100).ok,true);
const active={id:"voucher-1",status:"active",expires_at:"2099-01-01T00:00:00Z",voucher_type:"percent"};
const base={voucherId:"voucher-1",voucher:active,voucherInOptions:true,points:"0",pointMax:"50",addonId:""};
assert.equal(validateBenefits(base).ok,true);
assert.equal(validateBenefits({...base,points:"3"}).ok,false,"Voucher and points stacking must be blocked");
assert.equal(validateBenefits({...base,voucherInOptions:false}).ok,false);
assert.equal(validateBenefits({...base,voucher:{...active,status:"used"}}).ok,false);
assert.equal(validateBenefits({...base,voucher:{...active,reserved_booking_id:"booking-123"}}).ok,false);
assert.equal(validateBenefits({...base,voucher:{...active,expires_at:"2020-01-01T00:00:00Z"}},Date.now()).ok,false);
assert.equal(validateBenefits({...base,voucher:{...active,voucher_type:"free_ala_carte"}}).ok,false,
  "Ala Carte voucher must not be accepted without an add-on");
assert.equal(validateBenefits({...base,voucher:{...active,voucher_type:"free_ala_carte"},addonId:"addon1"}).ok,true);
assert.equal(validateBenefits({...base,voucherId:"",voucher:null,points:"30",pointMax:"40"}).ok,true);
assert.equal(validateBenefits({...base,voucherId:"",voucher:null,points:"41",pointMax:"40"}).ok,false);
assert.ok(source.includes('document.addEventListener("click",blockInvalidBooking,true)'));
assert.ok(source.includes('select.dispatchEvent(new Event("change",{bubbles:true}))'));
assert.ok(source.includes('typeof openBooking!=="function"'));
console.log("PASS: Voucher and Point exclusion, point limits, expiry, Ala Carte eligibility, reward-to-booking shortcut and safe booking guard.");
