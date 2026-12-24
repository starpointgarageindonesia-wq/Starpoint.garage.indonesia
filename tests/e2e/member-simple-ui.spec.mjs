import {test,expect} from "@playwright/test";
import {resolve} from "node:path";

test("Simple Member UI is light luxury, compact and keeps core navigation",async({page})=>{
  const html='<!doctype html><html><body><div class="app"><section id="mainScreen" class="screen main"><header class="topbar"><div class="member-head"><strong>Rizky</strong><span>Member Starpoint</span></div><div class="top-actions"><button class="bell">B</button><button class="profile-btn">P</button></div></header><main class="content" id="page"><nav id="spgUxActions" class="spg-ux-actions"><button data-spg-ux-go="booking">Buat Booking<span>Garage atau Home Service</span></button><button data-spg-ux-go="history">Riwayat Pekerjaan<span>Pantau progres dan pembayaran</span></button></nav><div class="section spg-home-activity"><div class="section-title"><h3>Booking & Pengerjaan Aktif</h3></div></div><div class="section home-first"><div class="section-title"><h3>Info Berita & Promosi</h3></div><div class="spg-promo-track"><div class="spg-promo-slide"></div></div></div><div class="section" id="serviceSection"><div class="section-title service-home-title"><h3>Apa yang Bisa Kami Lakukan?</h3></div><div class="service-strip"><button class="service-mini"><div class="service-mini-body"><strong>Signature Wash</strong></div></button></div></div></main><nav class="nav"><button data-page="home" class="active"><i>H</i>Home</button><button data-page="reward"><i>R</i>Reward</button><button data-page="qr" class="qr-main"><i>Q</i>QR</button><button data-page="services"><i>S</i>Services</button><button data-page="store"><i>L</i>Store</button></nav></section></div></body></html>';
  await page.setContent(html);
  await page.addStyleTag({path:resolve("public/assets/member-simple-v1.css")});
  await page.evaluate(()=>{window.state={page:"home",session:{access_token:"synthetic"}};});
  await page.addScriptTag({path:resolve("public/assets/member-ux.js")});
  await page.addScriptTag({path:resolve("public/assets/member-simple-v1.js")});
  await expect(page.locator("#serviceSection + #spgUxActions")).toHaveCount(1);
  await expect(page.locator('#spgUxActions [data-spg-ux-go="history"]')).toHaveCount(0);
  await expect(page.locator('#spgUxActions [data-spg-ux-go="booking"] span')).toHaveText("Datang ke outlet atau pesan Home Service.");
  await expect(page.locator(".spg-home-activity .section-title h3")).toHaveText("Aktivitas");
  await expect(page.locator(".home-first .section-title h3")).toHaveText("Promo");
  await expect(page.locator("#serviceSection .section-title h3")).toHaveText("Layanan Populer");
  await expect(page.locator('.nav button[data-page="home"]')).toContainText("Beranda");
  await expect(page.locator('.nav button[data-page="services"]')).toContainText("Layanan");
  await expect(page.locator('.nav button[data-page="store"]')).toContainText("Lokasi");
  await expect(page.locator('#spgUxActions button[data-spg-ux-go="booking"]')).toContainText("Booking");
  const styles=await page.evaluate(()=>({
    topbar:getComputedStyle(document.querySelector(".topbar")).height,
    qrTransform:getComputedStyle(document.querySelector(".qr-main")).transform,
    bodyBackground:getComputedStyle(document.body).backgroundColor,
    promoRatio:getComputedStyle(document.querySelector(".spg-promo-slide")).aspectRatio,
    overflow:document.documentElement.scrollWidth-window.innerWidth
  }));
  expect(styles.topbar).toBe("72px");
  expect(styles.qrTransform).toBe("none");
  expect(styles.bodyBackground).toBe("rgb(248, 246, 242)");
  expect(styles.promoRatio).toBe("16 / 7");
  expect(styles.overflow).toBeLessThanOrEqual(0);
});

test("History shortcut lives in Account and returns to Account",async({page})=>{
  await page.setContent('<section id="mainScreen"><header class="topbar"></header><main id="page"><div class="profile-card">Member</div><div class="account-actions"></div></main></section>');
  await page.evaluate(()=>{window.state={session:{access_token:"synthetic"},page:"account"};window.render=()=>{document.getElementById("page").innerHTML=state.page==="history"?'<div class="history-page-head"><button class="service-history-btn" data-pagego="services">Layanan</button></div>':'<div class="profile-card">Member</div><div class="account-actions"></div>';};});
  await page.addScriptTag({path:resolve("public/assets/member-ux.js")});
  await expect(page.locator("#spgAccountHistory")).toHaveCount(1);
  await page.locator("#spgAccountHistory").click();
  await expect(page.locator(".history-page-head button")).toHaveText("← Akun");
  await page.locator(".history-page-head button").click();
  await expect(page.locator("#spgAccountHistory")).toBeVisible();
  expect(await page.evaluate(()=>state.page)).toBe("account");
});
