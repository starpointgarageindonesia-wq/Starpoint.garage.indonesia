import {test,expect} from "@playwright/test";
import {resolve} from "node:path";
test("responsive phone and iPad: useful columns, no chrome collision, safe touch targets",async({page})=>{
  await page.setContent('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0}.topbar,.nav{position:fixed;left:50%;transform:translateX(-50%);display:flex}.nav{bottom:0;display:grid}.spg-ux-actions,.service-strip,.services-grid{display:grid}.service-strip{grid-auto-flow:column;overflow:auto}.list{display:grid}.spg-promo-slide{width:100%}</style></head><body><div class="app"><section id="mainScreen" class="screen main"><header class="topbar"><div class="member-head"><strong>Member Starpoint</strong></div><div class="top-actions"><button class="bell">B</button><button class="profile-btn">P</button></div></header><main class="content" id="page"><nav class="spg-ux-actions"><button data-spg-ux-go="booking">Booking<span>Garage atau Home Service</span></button><button>Riwayat<span>Pantau progres</span></button></nav><section class="section spg-home-activity"><div class="section-title"><h3>Aktivitas</h3></div><div class="list"><div class="card">Booking</div><div class="card">Pekerjaan</div></div></section><section class="section home-first"><div class="section-title"><h3>Promo</h3></div><div class="spg-promo-slide"></div></section><section class="section"><div class="section-title service-home-title"><h3>Layanan Populer</h3><button>Lihat Semua</button></div><div class="service-strip"><button class="service-mini">Wash</button><button class="service-mini">Detailing</button><button class="service-mini">Coating</button></div></section></main><nav class="nav">'+["Beranda","Reward","QR","Layanan","Lokasi"].map(t=>'<button><i>O</i>'+t+'</button>').join("")+'</nav></section></div></body></html>');
  await page.addStyleTag({path:resolve("public/assets/member-simple-v1.css")});
  for(const width of [320,390,768,820,1024,1194]){
    await page.setViewportSize({width,height:width>=1000?820:1180});
    const g=await page.evaluate(()=>{const rect=s=>document.querySelector(s).getBoundingClientRect().toJSON();return {header:rect(".topbar"),nav:rect(".nav"),actions:rect(".spg-ux-actions"),promo:rect(".home-first"),services:rect(".service-home-title"),activity:rect(".spg-home-activity"),button:rect(".bell"),overflow:document.documentElement.scrollWidth-innerWidth,app:rect(".app")};});
    expect(g.overflow).toBeLessThanOrEqual(0);
    expect(g.actions.top).toBeGreaterThanOrEqual(g.header.bottom);
    expect(g.button.height).toBeGreaterThanOrEqual(44);
    expect(g.nav.bottom).toBeLessThanOrEqual(width>=1000?820:1180);
    if(width>=700){expect(g.app.width).toBeGreaterThan(680);expect(Math.abs(g.promo.top-g.services.top)).toBeLessThanOrEqual(2);expect(g.services.left).toBeGreaterThan(g.promo.left);}
    else expect(g.services.top).toBeGreaterThan(g.promo.top);
  }
  await page.locator("#page").evaluate(el=>el.querySelector(".spg-home-activity").remove());
  await expect(page.locator(".home-first")).toBeVisible();
  await page.locator("#page").evaluate(el=>el.innerHTML='<div class="services-grid">'+Array.from({length:8},()=>'<div class="service-tile"><div class="service-tile-body"><h4>Layanan</h4><button class="book-mini">Booking</button></div></div>').join("")+'</div>');
  for(const [width,cols] of [[320,1],[390,2],[820,3],[1194,4]]){await page.setViewportSize({width,height:900});expect(await page.locator(".services-grid").evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length)).toBe(cols);}
});
