import {test,expect} from "@playwright/test";
import {resolve} from "node:path";
test("catalog cards align every content row at phone and iPad widths",async({page})=>{
 const names=["Premium Signature Wash","Paint Correction & Gloss Booster","Deep Body & Engine Detailing","Nano Coating 10H","Ala Carte","Very long service name without truncation","Short service","Consultation"];
 const cards=names.map((n,i)=>'<article class="service-tile"><img alt="" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22160%22 height=%22100%22/%3E"><div class="service-tile-body"><h4>'+n+'</h4><div class="duration">'+(i===1?'Durasi menyesuaikan kondisi kendaraan':'7–9 jam')+'</div>'+(i===7?'<div class="consult">Harga via konsultasi</div>':'<div class="price-list">'+['Small','Medium','Large','Big Bike','Luxury'].slice(0,i===4?1:5).map(s=>'<div class="price-line"><span>'+s+'</span><b>Rp 1.200.000</b></div>').join('')+'</div>')+(i===6?'':'<button class="book-mini">Booking</button>')+'</div></article>').join('');
 await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0}#page{padding:14px}.services-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.service-tile{border:1px solid;overflow:hidden}.service-tile-body{padding:10px}.price-list{display:grid}.price-line{display:flex;justify-content:space-between}</style><main id="page"><div id="serviceGrid" class="services-grid">'+cards+'</div></main>');
 await page.addStyleTag({path:resolve("public/assets/member-simple-v1.css")});
 for(const [width,cols] of [[320,1],[375,2],[390,2],[430,2],[768,3],[820,3],[1024,4],[1194,4]]){
  await page.setViewportSize({width,height:1000});
  const data=await page.locator(".service-tile").evaluateAll(els=>els.map(el=>{const get=s=>{const a=el.querySelector(s);if(!a)return null;const r=a.getBoundingClientRect();return [r.top,r.bottom]};return {card:[el.getBoundingClientRect().top,el.getBoundingClientRect().bottom],image:get("img"),title:get("h4"),duration:get(".duration"),price:get(".price-list,.consult"),button:get(".book-mini"),overflow:el.scrollWidth>el.clientWidth+1};}));
  expect(data.every(x=>!x.overflow)).toBeTruthy();
  for(let i=0;i<data.length;i+=cols){const row=data.slice(i,i+cols);for(const a of row.slice(1)){const z=row[0];for(const key of ["card","image","price","button"]){if(a[key]&&z[key]){expect(Math.abs(a[key][0]-z[key][0]),width+" "+key+" top").toBeLessThanOrEqual(1);expect(Math.abs(a[key][1]-z[key][1]),width+" "+key+" bottom").toBeLessThanOrEqual(1);}}for(const key of ["title","duration"])expect(Math.abs(a[key][0]-z[key][0]),width+" "+key).toBeLessThanOrEqual(1);}}
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 }
});
