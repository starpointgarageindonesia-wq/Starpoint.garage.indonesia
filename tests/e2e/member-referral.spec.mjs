import {test,expect} from "@playwright/test";
import {resolve} from "node:path";
test("referral account shows personal code and records invite",async({page})=>{
 await page.setContent('<section id="mainScreen"><header class="topbar"></header><main id="page"><div class="account-actions"></div></main></section>');
 await page.evaluate(()=>{window.state={session:{access_token:"mock"},page:"account"};window.claimed=false;window.rpc=async(n,p)=>{if(n==="member_referral_status")return {code:"SPG-M-TEST",claimed:window.claimed,can_claim:!window.claimed,pending:1,rewarded:0};if(n==="member_claim_referral"){window.claimed=true;window.lastCode=p.p_code;return {ok:true};}};});
 await page.addScriptTag({path:resolve("public/assets/member-ux.js")});
 await expect(page.locator("#spgReferralCode")).toHaveText("SPG-M-TEST");
 await page.locator("#spgReferralInput").fill("SPG-M-FRIEND");
 await page.locator("#spgReferralSubmit").click();
 await expect(page.locator("#spgReferralStatus")).toContainText("sudah tercatat");
 await expect(page.locator("#spgReferralClaim")).toBeHidden();
 expect(await page.evaluate(()=>window.lastCode)).toBe("SPG-M-FRIEND");
});
