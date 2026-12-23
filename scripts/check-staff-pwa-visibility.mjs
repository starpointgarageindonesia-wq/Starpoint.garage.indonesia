import assert from "node:assert/strict";
const origins=[
  ["owner","https://owner.starpointgarage.com"],
  ["teknisi","https://teknisi.starpointgarage.com"]
];
async function getPage(url){
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),18000);
  try{
    const res=await fetch(url,{
      redirect:"follow",signal:controller.signal,
      headers:{"Accept":"text/html","Cache-Control":"no-cache"}
    });
    assert.equal(res.status,200,url+" must be available");
    return await res.text();
  }finally{clearTimeout(timeout);}
}
for(const [role,origin] of origins){
  const html=await getPage(origin+"/");
  assert.ok(html.includes('id="spg-push-pwa-only"'),
    role+" missing production browser-only push suppression");
  assert.ok(html.includes('#spgPushControls{display:none!important}'),
    role+" must hide notification banner in normal browser tabs");
  assert.ok(html.includes('@media (display-mode:standalone),(display-mode:fullscreen)'),
    role+" must restore push opt-in only for installed PWA mode");
  assert.ok(html.includes("spg-push-client.js"),
    role+" installed PWA must retain push client integration");
  console.log("PASS:",role,"normal Chrome/Safari hides push banner; Home Screen PWA retains permission controls.");
}
