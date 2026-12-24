/**
 * Stage 7 — read-only public deployment verification.
 * Never signs in, uploads files, or invokes mutation RPCs.
 * This compares GitHub main's expected files against the actual public website.
 */
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {strict as assert} from "node:assert";
import {createHash} from "node:crypto";

const base=(process.env.SPG_PUBLIC_ORIGIN||"https://starpointgarage.com").replace(/\/+$/,"");
const agent="Starpoint-Garage-Release-Smoke/7.0";
const outputs=[];
function sha(data){return createHash("sha256").update(data).digest("hex").slice(0,12);}
async function fetchPublic(path) {
  const url=new URL(path,base+"/");
  assert.equal(url.origin,base,"Refuse external redirects and cross-origin URLs");
  const controller=new AbortController();
  const t=setTimeout(()=>controller.abort(),20000);
  try{
    let current=url;
    for(let hop=0;hop<=3;hop++){
      const r=await fetch(current,{
        redirect:"manual",signal:controller.signal,
        headers:{"User-Agent":agent,"Accept":"text/html, text/css, application/javascript, */*","Cache-Control":"no-cache"}
      });
      if([301,302,303,307,308].includes(r.status)){
        const location=r.headers.get("location");
        assert.ok(location,"Public "+path+" redirects with no Location header");
        const next=new URL(location,current);
        console.log("Public redirect:",current.pathname,"HTTP",r.status,"to",next.pathname);
        assert.equal(next.origin,base,"Public "+path+" redirects outside Starpoint's domain");
        current=next;
        continue;
      }
      assert.equal(r.status,200,"Public "+path+" must respond HTTP 200 (actual "+r.status+")");
      const type=r.headers.get("content-type")||"";
      assert.ok(!type.includes("application/json"),"Public "+path+" returned JSON");
      const body=await r.text();
      assert.ok(body.length>100,"Public "+path+" returned an empty response");
      outputs.push({path,finalPath:current.pathname,bytes:Buffer.byteLength(body),sha:sha(body)});
      return {body,headers:r.headers,type};
    }
    throw Error("Too many public redirects for "+path);
  }finally{clearTimeout(t);}
}
async function verifyOneDeployment(){
  outputs.length=0;
const main=(await fetchPublic("/")).body;
assert.ok(/href=["']\/member\.html["']/.test(main),
  "The main Starpoint website must link to Member.");
const portal=await fetchPublic("/member.html");
const portalSource=await readFile(resolve("public/member.html"),"utf8");
console.log("DEPLOYED MEMBER LOADER",{
  publicHash:sha(portal.body),
  repoHash:sha(portalSource),
  versionedPushOnPublic:portal.body.includes("spg-push-client-v5.js"),
  versionedPushOnRepo:portalSource.includes("spg-push-client-v5.js")
});
assert.ok(portal.body.includes("spg-hide-legacy-sync-v2") &&
  portal.body.includes("20261224-sync-off-v2"),
  "Live Member loader is stale: legacy sync panel can reappear.");
assert.ok(portal.body.includes("spg-push-client-v5.js"),
  "Live Member loader still references the old Web Push script; Cloudflare main deploy is stale.");
assert.ok(portal.body.includes("member-simple-v1.css") && portal.body.includes("member-simple-v1.js"),
  "Public Member is missing the simplified UI layer.");
assert.ok(portal.body.includes("member-ux.js") && portal.body.includes("member-security.js"),
  "Public Member is still using an outdated loader: Stage 5/6 scripts are missing.");
assert.ok(portal.body.includes("member-home-service.js") && portal.body.includes("member-work-sync.js"),
  "Public Member is missing Home Service or work-status sync.");
const assets=[
 "member-ux.js","member-ux.css","member-security.js","member-home-service.js",
 "member-work-sync.js","member-benefits.js","spg-push-client-v5.js",
 "member-simple-v1.css","member-simple-v1.js"
];
for(const asset of assets){
  const path="/assets/"+asset;
  const {body}=await fetchPublic(path);
  const expected=await readFile(resolve("public/assets",asset),"utf8");
  if(sha(body)!==sha(expected))
    console.error("DEPLOYMENT MISMATCH",asset,"publicHash",sha(body),
      "sourceHash",sha(expected),"publicBytes",body.length,"sourceBytes",expected.length);
  assert.equal(sha(body),sha(expected),
    "Public asset "+asset+" is not the currently tested GitHub source (deployment mismatch).");
}
const sw=await fetchPublic("/spg-push-sw.js");
assert.ok(sw.body.includes('addEventListener("push"'),
  "Member Service Worker cannot receive push while the page is closed.");
const manifest=await fetchPublic("/spg-member.webmanifest");
const manifestJson=JSON.parse(manifest.body);
assert.equal(manifestJson.display,"standalone",
  "iOS/iPadOS needs an installable Home Screen web app for Web Push.");
const backup=(await fetchPublic("/member-backup.html")).body;
assert.ok(backup.includes("spg-hide-legacy-sync-v2"), "Fallback Member still lacks the legacy sync removal guard.");
assert.ok(backup.includes('spg-ui-source" content="fallback-snapshot"') &&
          backup.includes("member-ux.js"),
  "Fallback page is missing version labeling or the Stage 6 improvements.");
console.log("PASS: Starpoint public site routes Member to the correct web portal.");
console.log("PASS: Nine protected Member assets match GitHub main by SHA-256.");
console.log("PASS: Member fallback is labeled and linked to the current web extensions.");
console.log("Public deployment summary (no user data):");
console.log(JSON.stringify(outputs,null,2));
}
let lastError;
for(let attempt=1;attempt<=10;attempt++){
  try{
    await verifyOneDeployment();
    lastError=null;
    break;
  }catch(err){
    lastError=err;
    if(attempt===10)break;
    console.warn("WAIT for Cloudflare website propagation",attempt+"/10",String(err.message).slice(0,180));
    await new Promise(resolve=>setTimeout(resolve,9000));
  }
}
if(lastError)throw lastError;
