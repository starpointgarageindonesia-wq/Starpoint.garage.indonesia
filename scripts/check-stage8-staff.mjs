/** Stage 8 read-only Owner and Technician health regression + live login smoke. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
const sha256=(s)=>createHash("sha256").update(s).digest("hex");
const github="https://raw.githubusercontent.com/starpointgarageindonesia-wq/Starpoint.garage.indonesia/";
const origin="https://msvdxyicostwztisvbvl.supabase.co/functions/v1/";
const roles=[["owner-app","deploy-owner-spg-2026"],["technician-app","deploy-teknisi-spg-2026"]];
const actualFetch=globalThis.fetch;
async function remote(url){
  const controller=new AbortController(),clock=setTimeout(()=>controller.abort(),18000);
  try{return await actualFetch(url,{redirect:"error",signal:controller.signal});}
  finally{clearTimeout(clock);}
}
for(const [role,branch] of roles){
  // Resolve the immutable branch commit first; raw branch-name URLs can be cached.
  const ref=await remote("https://api.github.com/repos/starpointgarageindonesia-wq/Starpoint.garage.indonesia/branches/"+branch);
  let sha=branch;
  if(ref.status===200){
    sha=(await ref.json()).commit?.sha;
    assert.match(String(sha),/^[0-9a-f]{40}$/,role+" branch head missing");
  }else{
    // Public GitHub API occasionally rate-limits CI (403/429). Raw branch
    // fallback remains checked against the live Cloudflare assets and hashes.
    console.warn("WARNING:",role,"GitHub branch API status",ref.status,"; validating branch source and live domain directly.");
  }
  const fetched=await remote(github+sha+"/src/index.js");
  assert.equal(fetched.status,200,role+" source is missing");
  const source=await fetched.text();
  assert.ok(source.includes('const APP_URL = "'+origin+role+'/";'),role+" targets wrong backend");
  assert.ok(!source.includes("service_role"),role+" source must not expose secrets");
  assert.ok(source.includes("const STAFF_LINKIFIER = ") &&
    source.includes('data-spg-staff-shareloc="v1"'),
    role+" missing the inline Home Service shareloc enhancer");
  const worker=(await import("data:text/javascript,"+encodeURIComponent(source))).default;
  const url="https://staff.example.invalid";
  const fixture='<!doctype html><html><head><title>Starpoint '+role+'</title><base href="/functions/v1/'+role+'/"></head><body>'+("Starpoint Garage ".repeat(120))+'</body></html>';
  try{
    globalThis.fetch=async()=>new Response(fixture,{status:200,headers:{"content-type":"text/plain"}});
    let r=await worker.fetch(new Request(url+"/health"));
    assert.equal(r.status,200,role+" healthy backend should give 200");
    assert.equal((await r.json()).upstream,"verified");
    r=await worker.fetch(new Request(url+"/"));
    assert.equal(r.status,200);
    const rendered=await r.text();
    assert.ok(rendered.includes('<base href="/">'));
    assert.ok(rendered.includes('data-spg-staff-shareloc="v1"'),
      role+" Worker page missing shareloc enhancer");
    const helper=await readFile("public/assets/staff-home-service-links.js","utf8");
    assert.ok(rendered.includes(helper),role+" staff Worker inline helper differs from browser-tested source");
    assert.ok(rendered.includes('data-spg-web-push="v1"') &&
      rendered.includes('href="/spg-staff.webmanifest"'),role+" missing Web Push activation controls");
    const sw=await worker.fetch(new Request(url+"/spg-push-sw.js"));
    assert.equal(sw.status,200);
    assert.ok((await sw.text()).includes('addEventListener("push"'),role+" push event listener missing");
    const browser=await worker.fetch(new Request(url+"/spg-push-client.js"));
    assert.equal(browser.status,200);
    assert.ok((await browser.text()).includes("Notification.requestPermission()"),
      role+" cannot request Web Push permission by user action");
    const man=await worker.fetch(new Request(url+"/spg-staff.webmanifest"));
    assert.equal(man.status,200);
    assert.equal((await man.json()).display,"standalone");
    assert.ok((r.headers.get("cache-control")||"").includes("no-store"));
    assert.equal((await worker.fetch(new Request(url+"/",{method:"POST"}))).status,405);
    globalThis.fetch=async()=>new Response("Backend down",{status:503,headers:{"content-type":"text/plain"}});
    r=await worker.fetch(new Request(url+"/health"));
    assert.equal(r.status,503,role+" false-healthy during outage");
    assert.equal((await r.json()).ok,false);
    assert.equal((await worker.fetch(new Request(url+"/"))).status,502);
    globalThis.fetch=async()=>new Response('{"error":"bad response"}',{status:200,headers:{"content-type":"application/json"}});
    assert.equal((await worker.fetch(new Request(url+"/health"))).status,503);
    globalThis.fetch=async()=>{throw Error("Network outage")};
    assert.equal((await worker.fetch(new Request(url+"/health"))).status,503);
  }finally{globalThis.fetch=actualFetch;}
  console.log("PASS:",role,"health rejects upstream outage, bad MIME and network errors.");
  // No Authorization header; no user session; no data mutation.
  const live=await remote(origin+role+"/");
  assert.equal(live.status,200,role+" public login UI not responding");
  const mime=(live.headers.get("content-type")||"").split(";")[0].toLowerCase();
  assert.ok(["text/plain","text/html"].includes(mime),role+" unexpected MIME");
  const html=await live.text();
  assert.ok(html.length>1500&&html.length<2000000&&/<html[\s>]/i.test(html)&&/<\/html>/i.test(html)&&/starpoint|star\s*point/i.test(html),role+" login UI invalid");
  assert.ok(/masuk|login|password/i.test(html),role+" login form marker absent");
  console.log("PASS:",role,"live staff login HTML reachable read-only.");
  // Static HTML capability hints only — never inspect or log customer records.
  const hints={
    bookingNotes:/booking\.notes|booking\.customer_notes|notes|catatan/i.test(html),
    homeService:/home[ -]?service/i.test(html),
    mapsLink:/sharelok|google\.com\/maps|maps\.app\.goo\.gl/i.test(html),
    workStatus:/work_status|in_progress|selesai/i.test(html)
  };
  console.log("INFO:",role,"static UI markers",JSON.stringify({...hints,hasClosingBody:/<\/body>/i.test(html)}));
  if(!hints.bookingNotes || !hints.mapsLink)
    console.warn("WARNING:",role,
      "Home Service address/share-location display is NOT demonstrated by public UI code; manual authenticated test remains mandatory.");
}
// Probe only documented or explicitly configured staff domains.
// A DNS/WAF denial is a DEPLOYMENT WARNING, not evidence that the Supabase app failed.
const gateways=[
  ["owner-app","https://owner.starpointgarage.com"],
  ["technician-app",process.env.SPG_TECHNICIAN_ORIGIN || "https://teknisi.starpointgarage.com"]
];
const deploymentFailures=[];
for(const [role,base] of gateways){
  for(let attempt=1;attempt<=9;attempt++){
    try {
    const target=new URL("/health",base);
    if(role==="technician-app"&&!process.env.SPG_TECHNICIAN_ORIGIN)
      console.log("INFO: verifying teknisi.starpointgarage.com Cloudflare domain.");
    if(target.protocol!=="https:")throw Error("HTTPS is required");
    const result=await remote(target.toString());
    const data=await result.json();
    if(result.status===200 && data.ok===true && data.upstream==="verified") {
      console.log("PASS:",role,"public web gateway has the new verified upstream health check.");
      const livePage=await remote(new URL("/",base).toString());
      assert.equal(livePage.status,200,role+" public staff web homepage unavailable");
      const body=await livePage.text();
      assert.ok(body.includes('data-spg-staff-shareloc="v1"'),
        role+" public Cloudflare Worker lacks the newly deployed Home Service linkifier");
      console.log("PASS:",role,"staff Sharelok helper is live on Cloudflare.");
      assert.ok(body.includes('data-spg-web-push="v1"'),
        role+" public Worker not updated with Web Push.");
      const realSw=await remote(new URL("/spg-push-sw.js",base).toString());
      assert.equal(realSw.status,200,role+" public push Service Worker is not deployed");
      assert.ok((await realSw.text()).includes('addEventListener("push"'),
        role+" public push Service Worker has no push listener");
      const publicClient=await remote(new URL("/spg-push-client.js",base).toString());
      assert.equal(publicClient.status,200,role+" public push client is unavailable");
      const client=await publicClient.text();
      const expectedClient=await readFile("public/assets/spg-push-client-v4.js","utf8");
      assert.equal(sha256(client),sha256(expectedClient),
        role+" public Cloudflare push client is stale relative to the tested Member version");
      assert.ok(client.includes("spgPushTest") && client.includes("permissionAttempt"),
        role+" public Worker is missing the test button or click-gesture permission fix");
      console.log("PASS:",role,"public opt-in client matches current tested Web Push version.");
      console.log("PASS:",role,"real Web Push Service Worker and opt-in button deployed.");
    } else {
      throw Error(role+": live upstream health mismatch HTTP "+result.status);
    }
    break; // Both live HTML and Worker assets match; deployment is verified.
    }catch(error){
      if(attempt<9){
        console.warn("WAIT:",role,"Cloudflare rollout or rate limit",attempt+"/9",String(error.message).slice(0,140));
        await new Promise(resolve=>setTimeout(resolve,9000));
      }else{
        console.warn("WARNING:",role,"custom-domain health or Web Push deployment not verified:",String(error.message).slice(0,190));
        deploymentFailures.push(role+": public deployment incomplete");
      }
    }
  }
}
assert.equal(deploymentFailures.length,0,
  "Stage 8 NO-GO: staff web deploy not fully verified: "+deploymentFailures.join(", "));
console.log("PASS: Stage 8 staff web preflight and both custom-domain Sharelok deployments verified, no transaction created.");
