import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {strict as assert} from "node:assert";
import vm from "node:vm";
const ux=await readFile(resolve("public/assets/member-ux.js"),"utf8");
const css=await readFile(resolve("public/assets/member-ux.css"),"utf8");
new vm.Script(ux,{filename:"member-ux.js"});
const sandbox={window:{},document:{readyState:"loading",addEventListener(){}},Promise};
vm.runInNewContext(ux,sandbox);
const {pageName,showQuickActions,goTo,focusableItems}=sandbox.window.SPGMemberUX;
assert.equal(pageName("booking"),"Booking");
assert.equal(pageName("history"),"Riwayat");
assert.equal(pageName("qr"),"QR Member");
assert.equal(pageName("unknown"),"Member");
assert.equal(showQuickActions("home"),true);
assert.equal(showQuickActions("reward"),false);
assert.equal(goTo("booking"),false,"Cannot navigate without an authenticated Member session");
assert.equal(focusableItems(null).length,0);
const source={
  formLabels:ux.includes("label.htmlFor=control.id"),
  manualBooking:ux.includes('data-spg-ux-go="booking"'),
  history:ux.includes('data-spg-ux-go="history"'),
  safeModalFocus:ux.includes('sheet.setAttribute("aria-modal","true")'),
  escape:ux.includes('event.key==="Escape"'),
  focusTrap:ux.includes('event.key!=="Tab"'),
  carouselReadable:ux.includes("},6500)"),
  pauseInteraction:ux.includes("promoPauseUntil=Date.now()+30000"),
  offlineSafe:!ux.includes("member_submit_job_payment")&&!ux.includes("service_role"),
  iPhoneInputs:css.includes("font-size:16px!important"),
  tablet:css.includes("(min-width:700px)"),
  smallPhone:css.includes("(max-width:380px)"),
  reducedMotion:css.includes("prefers-reduced-motion:reduce"),
  touchTargets:css.includes("min-height:44px"),
  skeleton:css.includes("spg-ux-skeleton"),
  cardWrap:css.includes("overflow-wrap:anywhere")
};
for(const [name,ok] of Object.entries(source))assert.ok(ok,"Missing UX guarantee: "+name);
const loader=await readFile(resolve("public/member.html"),"utf8");
const backup=await readFile(resolve("public/member-backup.html"),"utf8");
for(const html of [loader,backup]){
  assert.ok(html.includes('member-ux.js'),"UX script is not loaded");
  assert.ok(html.includes('member-ux.css'),"UX stylesheet is not loaded");
}
assert.ok(loader.includes('cached.indexOf('),"Old cached versions must receive UX updates");
console.log("PASS: Member Stage 6 navigation, booking/history shortcuts, dialog focus, legible carousel timing, iPhone/iPad responsive styles, reduced motion, and legacy-cache compatibility.");
