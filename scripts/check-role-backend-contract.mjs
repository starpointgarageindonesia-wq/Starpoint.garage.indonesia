/**
 * Starpoint Garage role contract (read-only, no logins, no credentials).
 * Owner and Technician Cloudflare workers must point to the SAME production
 * Supabase project as the Member web portal, not a similarly named test project.
 */
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {strict as assert} from "node:assert";

const repo="starpointgarageindonesia-wq/Starpoint.garage.indonesia";
const project="msvdxyicostwztisvbvl";
const origin="https://"+project+".supabase.co";
const portal=await readFile(resolve("public/member.html"),"utf8");
assert.ok(portal.includes(origin+"/functions/v1/member-app"),
  "Member web portal does not point to the expected production Supabase app.");

async function fetchSource(branch) {
  const url="https://raw.githubusercontent.com/"+repo+"/"+branch+"/src/index.js";
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),15000);
  try {
    const response=await fetch(url,{method:"GET",headers:{"Cache-Control":"no-cache"},signal:controller.signal});
    assert.equal(response.status,200,branch+" source unavailable");
    const source=await response.text();
    assert.ok(source.length>300&&source.length<80000,branch+" worker source invalid");
    return source;
  } finally {
    clearTimeout(timeout);
  }
}

for (const [role,branch,functionName] of [
  ["Owner","deploy-owner-spg-2026","owner-app"],
  ["Teknisi","deploy-teknisi-spg-2026","technician-app"]
]) {
  const source=await fetchSource(branch);
  assert.ok(source.includes('const APP_URL = "'+origin+'/functions/v1/'+functionName+'/";'),
    role+" portal points at a different database or app.");
  assert.ok(source.includes('"Cache-Control": "no-store'),
    role+" proxy must not cache customer financial or work data.");
  assert.ok(!source.includes("lscwmlxsvmakhnzknvrr"),
    role+" portal references an unrelated Supabase project.");
  console.log("PASS: "+role+" web proxy targets the shared Starpoint Supabase project and "+functionName+".");
}
console.log("PASS: Member, Owner and Technician web entrypoints use one production project.");
