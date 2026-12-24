import {test,expect} from "@playwright/test";
import {resolve} from "node:path";
test("Member QR card is black, scan area stays white",async({page})=>{
 await page.setContent('<section id="mainScreen"><main id="page"><div class="qr-card"><img class="qr-logo" alt="Starpoint Garage"><div class="qr-frame"><img alt="QR Member"></div><div class="member-code">SPG-M-TEST</div><div class="meta"><span>Member</span></div></div></main></section>');
 await page.addStyleTag({path:resolve("public/assets/member-simple-v1.css")});
 for(const width of [320,390,768,1024]){
  await page.setViewportSize({width,height:900});
  await expect(page.locator(".qr-card")).toHaveCSS("background-color","rgb(0, 0, 0)");
  await expect(page.locator(".qr-logo")).toHaveCSS("background-color","rgb(0, 0, 0)");
  await expect(page.locator(".qr-frame")).toHaveCSS("background-color","rgb(255, 255, 255)");
  await expect(page.locator(".qr-frame img")).toHaveCSS("filter","none");
  await expect(page.locator(".member-code")).toHaveCSS("color","rgb(255, 255, 255)");
  expect(await page.locator(".qr-frame").evaluate(el=>el.getBoundingClientRect().width<=el.parentElement.clientWidth)).toBeTruthy();
 }
});
