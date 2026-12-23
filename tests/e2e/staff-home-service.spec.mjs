import {test,expect} from "@playwright/test";
import {resolve} from "node:path";
const script=resolve("public/assets/staff-home-service-links.js");

test("Stage8: Owner and Technician displayed Home Service notes get safe clickable Maps links",async({page})=>{
  await page.setContent('<section><h2>Booking Home Service</h2><p id="note">Alamat: Jl. Kendangsari, Surabaya\nSharelok: https://maps.app.goo.gl/AbcdEFg123</p></section>');
  await page.addScriptTag({path:script});
  const link=page.locator("#note a.spg-staff-shareloc");
  await expect(link).toHaveCount(1);
  await expect(link).toHaveAttribute("href","https://maps.app.goo.gl/AbcdEFg123");
  await expect(link).toHaveAttribute("rel","noopener noreferrer");
  await expect(page.locator("#note")).toContainText("Alamat: Jl. Kendangsari");
  await expect(page.locator("#note")).toContainText("Buka sharelok di Maps");
  const after=await page.evaluate(()=>window.SPGStaffShareloc.allowMap("javascript:alert(1)"));
  expect(after).toBe("");
});

test("Stage8: unsafe URLs are not linkified; dynamic staff booking notes are supported",async({page})=>{
  await page.setContent('<div id="root"><p>Sharelok: https://www.google.com.evil.example/maps</p><p>Sharelok: http://google.com/maps</p></div>');
  await page.addScriptTag({path:script});
  await expect(page.locator("#root a")).toHaveCount(0);
  await page.evaluate(()=>{
    const row=document.createElement("div");row.id="newBooking";
    row.textContent="Catatan pekerjaan. Sharelok: https://www.google.com/maps?q=-7.32,112.73";
    document.querySelector("#root").appendChild(row);
  });
  await expect(page.locator("#newBooking a.spg-staff-shareloc")).toHaveCount(1);
  await expect(page.locator("#newBooking a")).toHaveAttribute("href",/www\.google\.com\/maps\?q=/);
  await expect(page.locator("#root a")).toHaveCount(1);
});
