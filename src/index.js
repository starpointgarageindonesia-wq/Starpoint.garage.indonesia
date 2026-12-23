// Starpoint Garage Owner — web-only proxy with truthful upstream health.
const APP_URL = "https://msvdxyicostwztisvbvl.supabase.co/functions/v1/owner-app/";
const APP_BASE = "/functions/v1/owner-app/";
// Inline copy of reviewed, read-only Home Service linkifier. No public-CDN dependency.
const STAFF_LINKIFIER = "/* Starpoint Garage — Home Service notes helper for authenticated staff web.\n * Uses only currently displayed DOM text; no fetch, no location access, no storage.\n */\n(function () {\n  \"use strict\";\n  if (window.__spgStaffMapsInstalled) return;\n  window.__spgStaffMapsInstalled = true;\n  var pattern = /Sharelok:\\s*(https:\\/\\/[^\\s<>\"']+)/gi;\n  function allowMap(text) {\n    try {\n      var url = new URL(String(text).trim());\n      if (url.protocol !== \"https:\" || url.username || url.password || url.port) return \"\";\n      var host = url.hostname.toLowerCase();\n      if (host === \"maps.app.goo.gl\" && url.pathname.length > 1) return url.href;\n      if (host === \"maps.google.com\" || host === \"maps.google.co.id\") return url.href;\n      if ((host === \"www.google.com\" || host === \"google.com\" || host === \"www.google.co.id\") &&\n        (url.pathname === \"/maps\" || url.pathname.indexOf(\"/maps/\") === 0)) return url.href;\n      if (host === \"maps.apple.com\") return url.href;\n      if ((host === \"www.openstreetmap.org\" || host === \"openstreetmap.org\") &&\n        url.pathname === \"/\") return url.href;\n      return \"\";\n    } catch (_) { return \"\"; }\n  }\n  function renderText(node) {\n    if (!node || !node.parentNode || !node.nodeValue ||\n        node.nodeValue.length > 6000 || !/sharelok:/i.test(node.nodeValue)) return false;\n    var parent = node.parentElement;\n    if (!parent || parent.closest(\"a,script,style,textarea,option,select,button,[contenteditable]\")) return false;\n    var source = node.nodeValue, fragment = document.createDocumentFragment();\n    var cursor = 0, count = 0, match;\n    pattern.lastIndex = 0;\n    while ((match = pattern.exec(source)) && count < 12) {\n      var href = allowMap(match[1].replace(/[),.;]+$/g, \"\"));\n      if (!href) continue;\n      fragment.appendChild(document.createTextNode(source.slice(cursor, match.index) + \"Sharelok: \"));\n      var link = document.createElement(\"a\");\n      link.href = href;\n      link.target = \"_blank\";\n      link.rel = \"noopener noreferrer\";\n      link.textContent = \"Buka sharelok di Maps\";\n      link.setAttribute(\"aria-label\", \"Buka lokasi Home Service di Maps\");\n      link.className = \"spg-staff-shareloc\";\n      link.style.cssText = \"display:inline-block;padding:6px 9px;margin:3px 2px;border-radius:8px;border:1px solid #c49b45;color:#f2c967;text-decoration:underline;font-weight:700;\";\n      fragment.appendChild(link);\n      cursor = match.index + match[0].length;\n      count++;\n    }\n    if (!count) return false;\n    fragment.appendChild(document.createTextNode(source.slice(cursor)));\n    node.parentNode.replaceChild(fragment, node);\n    return true;\n  }\n  function scan(root) {\n    if (!root) return;\n    var nodes = [];\n    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);\n    var current, cap = 0;\n    while ((current = walker.nextNode()) && cap < 6000) {\n      cap++;\n      if (current.nodeValue && /sharelok:/i.test(current.nodeValue)) nodes.push(current);\n    }\n    nodes.forEach(renderText);\n  }\n  var queued = false;\n  function schedule() {\n    if (queued) return;\n    queued = true;\n    Promise.resolve().then(function () {\n      queued = false;\n      scan(document.body);\n    });\n  }\n  function start() {\n    scan(document.body);\n    if (typeof MutationObserver !== \"undefined\") {\n      var observer = new MutationObserver(schedule);\n      observer.observe(document.body, {childList:true,subtree:true,characterData:true});\n    }\n  }\n  window.SPGStaffShareloc = Object.freeze({allowMap:allowMap});\n  if (document.readyState === \"loading\")\n    document.addEventListener(\"DOMContentLoaded\",start,{once:true});\n  else start();\n})();";
// Shared opt-in Web Push: each staff domain serves its own Service Worker scope.
const SPG_PUSH_CLIENT = "/* Starpoint Garage standards-based Web Push client for Member, Owner and Technician.\n * Requires a user click and explicit browser permission; never prompts automatically.\n * No background location tracking, analytics, PII storage or APK dependency.\n */\n(function(){\n  \"use strict\";\n  if(window.__spgWebPushClientInstalled)return;\n  window.__spgWebPushClientInstalled=true;\n  var DOMAIN=location.hostname.toLowerCase();\n  var ROLE=DOMAIN===\"owner.starpointgarage.com\"?\"owner\":\n           DOMAIN===\"teknisi.starpointgarage.com\"?\"technician\":\"member\";\n  var SESSION_KEY=ROLE===\"owner\"?\"spg_owner_session\":\n    ROLE===\"technician\"?\"spg_tech_session\":\"spg_member_session\";\n  var API=\"https://msvdxyicostwztisvbvl.supabase.co/functions/v1/spg-web-push\";\n  var BUSY=false,scheduled=false;\n  function token(){\n    try{\n      var s=JSON.parse(localStorage.getItem(SESSION_KEY)||\"null\");\n      return typeof s?.access_token===\"string\"?s.access_token:\"\";\n    }catch(_){return \"\";}\n  }\n  function supported(){\n    return !!(window.isSecureContext && \"serviceWorker\" in navigator &&\n      \"PushManager\" in window && \"Notification\" in window);\n  }\n  function path(){return \"/spg-push-sw.js\";}\n  function status(t,warning){\n    var n=document.getElementById(\"spgPushStatus\");\n    if(n){n.textContent=t;n.style.color=warning?\"#f8aab4\":\"#acaeb6\";}\n  }\n  function shortError(e){\n    var v=String(e?.message||e||\"\");\n    if(/permission|denied|not allowed|not supported/i.test(v))return \"Izin notifikasi ditolak atau tidak didukung browser.\";\n    if(/401|SESSION|AUTH_REQUIRED/i.test(v))return \"Sesi berakhir. Masuk kembali untuk mengaktifkan notifikasi.\";\n    return \"Gagal mengaktifkan notifikasi. Periksa koneksi dan pengaturan browser.\";\n  }\n  function b64urlToBytes(value){\n    var base=value.replace(/-/g,\"+\").replace(/_/g,\"/\");\n    var bytes=atob(base.padEnd(Math.ceil(base.length/4)*4,\"=\"));\n    return Uint8Array.from(bytes,function(c){return c.charCodeAt(0);});\n  }\n  async function post(endpoint,body,bearer){\n    var result=await fetch(API+endpoint,{\n      method:\"POST\",\n      headers:{\"Content-Type\":\"application/json\",\"Authorization\":\"Bearer \"+bearer},\n      body:JSON.stringify(body),cache:\"no-store\"\n    });\n    if(!result.ok)throw Error(\"HTTP \"+result.status);\n    return result.json();\n  }\n  function needsHomeScreen(){\n    var isAppleMobile=/iPhone|iPad|iPod/i.test(navigator.userAgent);\n    var standalone=window.matchMedia&&window.matchMedia(\"(display-mode: standalone)\").matches;\n    return isAppleMobile && !standalone && navigator.standalone!==true;\n  }\n  function buttonText(enabled){return enabled?\"Nonaktifkan notifikasi\":\"Aktifkan notifikasi\";}\n  async function syncState(){\n    var btn=document.getElementById(\"spgPushToggle\");\n    if(!btn)return;\n    var testButton=document.getElementById(\"spgPushTest\");\n    if(!supported()){\n      btn.disabled=true;btn.textContent=\"Notifikasi tidak tersedia\";\n      status(\"Gunakan browser yang mendukung Web Push melalui HTTPS.\",true);\n      return;\n    }\n    if(needsHomeScreen()){\n      status(\"iPhone/iPad: buka dari Layar Utama setelah menekan Bagikan → Tambah ke Layar Utama.\");\n      btn.disabled=true;\n      btn.textContent=\"Gunakan dari Layar Utama\";\n      return;\n    }\n    try{\n      var reg=await navigator.serviceWorker.getRegistration(path());\n      var sub=reg&&await reg.pushManager.getSubscription();\n      btn.textContent=buttonText(!!sub);\n      if(testButton)testButton.hidden=!sub;\n      if(sub)status(\"Notifikasi web aktif di perangkat ini.\");\n      else if(Notification.permission===\"denied\")status(\"Izin notifikasi diblokir. Ubah di pengaturan browser.\",true);\n      else status(\"Terima booking dan pembaruan pekerjaan meskipun website ditutup.\");\n    }catch(_){status(\"Status notifikasi belum dapat diperiksa.\",true);}\n  }\n  async function enable(permissionAttempt){\n    var t=token();\n    if(!t)throw Error(\"AUTH_REQUIRED\");\n    if(!supported())throw Error(\"NOT_SUPPORTED\");\n    if(needsHomeScreen())throw Error(\"Home Screen required\");\n    // Must occur directly after the user's click to preserve the browser gesture.\n    var permission=await (permissionAttempt||Notification.requestPermission());\n    if(permission!==\"granted\")throw Error(\"Permission denied\");\n    status(\"Mendaftarkan notifikasi untuk akun ini...\");\n    var response=await fetch(API+\"/config\",{method:\"GET\",cache:\"no-store\"});\n    if(!response.ok)throw Error(\"Push configuration HTTP \"+response.status);\n    var data=await response.json();\n    if(!/^[A-Za-z0-9_-]{80,100}$/.test(data.vapidPublicKey||\"\"))throw Error(\"Invalid VAPID key\");\n    var registration=await navigator.serviceWorker.register(path(),{scope:\"/\"});\n    var sub=await registration.pushManager.getSubscription();\n    if(!sub){\n      sub=await registration.pushManager.subscribe({\n        userVisibleOnly:true,\n        applicationServerKey:b64urlToBytes(data.vapidPublicKey)\n      });\n    }\n    try{\n      await post(\"/subscribe\",{role:ROLE,subscription:sub.toJSON()},t);\n    }catch(e){\n      await sub.unsubscribe().catch(function(){});\n      throw e;\n    }\n    status(\"Notifikasi aktif. Browser akan menerima pemberitahuan booking dan pembayaran.\");\n  }\n  async function disable(capturedToken){\n    if(!(\"serviceWorker\" in navigator))return;\n    var reg=await navigator.serviceWorker.getRegistration(path());\n    var sub=reg&&await reg.pushManager.getSubscription();\n    if(!sub)return;\n    try{\n      if(capturedToken)await post(\"/unsubscribe\",{endpoint:sub.endpoint},capturedToken);\n    }finally{\n      // Even if the account token expired, stop this browser receiving its old push subscription.\n      await sub.unsubscribe();\n    }\n  }\n  async function toggle(){\n    var btn=document.getElementById(\"spgPushToggle\");\n    if(!btn||BUSY)return;\n    BUSY=true;btn.disabled=true;\n    var t=token();\n    // Ask permission synchronously from the click gesture BEFORE the first await.\n    // Safari Home Screen and Chrome may discard user activation across awaits.\n    var permissionAttempt=supported()&&!needsHomeScreen()&&Notification.permission===\"default\"\n      ? Notification.requestPermission():null;\n    try{\n      var reg=supported()&&await navigator.serviceWorker.getRegistration(path());\n      var sub=reg&&await reg.pushManager.getSubscription();\n      if(sub){\n        await disable(t);\n        status(\"Notifikasi dinonaktifkan di perangkat ini.\");\n      }else await enable(permissionAttempt);\n    }catch(e){status(shortError(e),true);}\n    finally{BUSY=false;btn.disabled=false;await syncState();}\n  }\n  async function sendTest(){\n    var btn=document.getElementById(\"spgPushTest\");\n    if(!btn||BUSY)return;\n    BUSY=true;btn.disabled=true;\n    try{\n      var t=token();\n      if(!t)throw Error(\"AUTH_REQUIRED\");\n      var result=await post(\"/test\",{role:ROLE},t);\n      if(!result.ok||!result.queued)throw Error(\"No subscribed devices\");\n      status(\"Notifikasi uji dijadwalkan. Boleh tutup website; periksa pemberitahuan dalam beberapa saat.\");\n    }catch(e){status(shortError(e)+\" Jika baru mengirim tes, tunggu 5 menit sebelum mencoba lagi.\",true);}\n    finally{BUSY=false;btn.disabled=false;}\n  }\n  function logoutHook(){\n    if(typeof window.clearSession!==\"function\"||window.clearSession.__spgPushWrapped)return;\n    var original=window.clearSession;\n    var wrapped=function(){\n      var t=token();\n      // Never hold up logout on a network response; immediately unsubscribe locally.\n      disable(t).catch(function(){});\n      return original.apply(this,arguments);\n    };\n    wrapped.__spgPushWrapped=true;\n    window.clearSession=wrapped;\n  }\n  function mount(){\n    logoutHook();\n    var main=document.getElementById(\"mainScreen\");\n    var header=main&&main.querySelector(\"header.topbar\");\n    if(!main||!header)return;\n    if(!token()||main.classList.contains(\"hidden\")){\n      var previous=document.getElementById(\"spgPushControls\");\n      if(previous)previous.remove();\n      return;\n    }\n    if(document.getElementById(\"spgPushControls\"))return;\n    var bar=document.createElement(\"div\");\n    bar.id=\"spgPushControls\";\n    bar.style.cssText=\"display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:7px;padding:6px 12px;background:#171619;color:#bfc0c3;border-bottom:1px solid #343033;font:500 11px/1.35 system-ui,sans-serif;\";\n    var message=document.createElement(\"span\");\n    message.id=\"spgPushStatus\";message.setAttribute(\"role\",\"status\");\n    message.style.cssText=\"min-width:0;flex:1;font-size:11px;\";\n    var btn=document.createElement(\"button\");\n    btn.type=\"button\";btn.id=\"spgPushToggle\";btn.textContent=\"Aktifkan notifikasi\";\n    btn.style.cssText=\"min-height:39px;padding:8px 11px;background:#342428;color:#f8e7c0;border:1px solid #b99052;border-radius:10px;font:700 12px system-ui,sans-serif;cursor:pointer;touch-action:manipulation;\";\n    btn.addEventListener(\"click\",toggle);\n    var test=document.createElement(\"button\");\n    test.type=\"button\";test.id=\"spgPushTest\";test.textContent=\"Tes Notifikasi\";\n    test.hidden=true;\n    test.style.cssText=\"min-height:39px;padding:8px 10px;background:#222124;color:#f8e7c0;border:1px solid #69605a;border-radius:10px;font:650 11px system-ui,sans-serif;cursor:pointer;touch-action:manipulation;\";\n    test.addEventListener(\"click\",sendTest);\n    bar.appendChild(message);bar.appendChild(test);bar.appendChild(btn);\n    header.insertAdjacentElement(\"afterend\",bar);\n    syncState();\n  }\n  function schedule(){\n    if(scheduled)return;\n    scheduled=true;\n    Promise.resolve().then(function(){scheduled=false;mount();});\n  }\n  function start(){\n    mount();\n    if(typeof MutationObserver!==\"undefined\"){\n      var obs=new MutationObserver(schedule);\n      obs.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:[\"class\"]});\n    }\n    window.addEventListener(\"storage\",function(e){\n      if(e.key===SESSION_KEY){\n        if(!e.newValue)disable(e.oldValue&&JSON.parse(e.oldValue)?.access_token).catch(function(){});\n        schedule();\n      }\n    });\n    window.addEventListener(\"focus\",schedule);\n  }\n  window.SPGWebPush=Object.freeze({role:ROLE,supported:supported,needsHomeScreen:needsHomeScreen,enable:enable,disable:disable,syncState:syncState});\n  if(document.readyState===\"loading\")document.addEventListener(\"DOMContentLoaded\",start,{once:true});\n  else start();\n})();";
const SPG_PUSH_SW = "/* Starpoint Garage Web Push Service Worker — no offline caching of customer data. */\nself.addEventListener(\"push\",function(event){\n  var payload={};\n  try{payload=event.data?event.data.json():{};}catch(_){}\n  var title=String(payload.title||\"Starpoint Garage\").slice(0,140);\n  var body=String(payload.body||\"Ada pembaruan pekerjaan.\").slice(0,320);\n  var url=String(payload.url||\"/\");\n  if(!/^\\/(?!\\/)[a-zA-Z0-9/?#=&_.%-]*$/.test(url))url=\"/\";\n  event.waitUntil(self.registration.showNotification(title,{\n    body:body,\n    tag:\"spg-\"+Date.now()+\"-\"+Math.random().toString(36).slice(2),\n    icon:\"/favicon.svg\",\n    badge:\"/favicon.svg\",\n    data:{url:url},\n    requireInteraction:false\n  }));\n});\nself.addEventListener(\"notificationclick\",function(event){\n  event.notification.close();\n  var path=String(event.notification.data?.url||\"/\");\n  if(!/^\\/(?!\\/)[a-zA-Z0-9/?#=&_.%-]*$/.test(path))path=\"/\";\n  var target=new URL(path,self.location.origin).href;\n  event.waitUntil(self.clients.matchAll({type:\"window\",includeUncontrolled:true}).then(async function(windows){\n    for(var client of windows){\n      if(client.url&&new URL(client.url).origin===self.location.origin){\n        if(typeof client.navigate===\"function\")await client.navigate(target).catch(function(){});\n        return client.focus();\n      }\n    }\n    return self.clients.openWindow(target);\n  }));\n});\n";
const SPG_PUSH_MANIFEST = "{\"id\":\"/\",\"name\":\"Starpoint Garage Owner\",\"short_name\":\"Starpoint Owner\",\"start_url\":\"/\",\"scope\":\"/\",\"display\":\"standalone\",\"background_color\":\"#111115\",\"theme_color\":\"#231b1d\",\"icons\":[{\"src\":\"/favicon.svg\",\"type\":\"image/svg+xml\",\"sizes\":\"any\"}]}";
const SPG_ICON = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 35 180 170\"><rect x=\"0\" y=\"35\" width=\"180\" height=\"170\" rx=\"22\" fill=\"#101216\"/><path fill=\"#ee2028\" d=\"M170,66 L146,58 L121,56 L99,59 L85,64 L77,69 L68,77 L60,90 L57,103 L59,119 L61,123 L72,132 L114,147 L120,152 L120,159 L110,166 L92,167 L76,164 L56,155 L44,168 L11,189 L8,193 L98,194 L130,187 L149,176 L156,169 L161,155 L161,143 L157,132 L150,124 L137,117 L101,106 L98,103 L98,97 L103,92 L112,89 L135,90 L158,96 L170,73Z\"/></svg>";
const pageHeaders = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store, no-cache, must-revalidate",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "X-Robots-Tag": "noindex, nofollow, noarchive"
};
const healthHeaders = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};
async function readUpstreamHtml() {
  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(APP_URL, {
      method: "GET", redirect: "follow", cache: "no-store",
      headers: { "Accept": "text/html, text/plain;q=0.9" },
      signal: controller.signal
    });
    if (!response.ok) throw new Error("UPSTREAM_HTTP_ERROR");
    // Supabase Edge Functions can send HTML with text/plain MIME.
    const mime = (response.headers.get("content-type") || "").toLowerCase().split(";")[0].trim();
    if (mime !== "text/html" && mime !== "text/plain") throw new Error("UPSTREAM_INVALID_MIME");
    const html = await response.text();
    if (html.length < 1500 || html.length > 2000000 ||
        !/<html[\s>]/i.test(html) || !/<\/html>/i.test(html) ||
        !/star\s*point|starpoint/i.test(html))
      throw new Error("UPSTREAM_INVALID_HTML");
    return html;
  } finally {
    clearTimeout(deadline);
  }
}
export default {
  async fetch(request) {
    const url = new URL(request.url);
    const health = url.pathname === "/health";
    // Web Push assets live on the same origin as this staff portal.
    if(url.pathname==="/favicon.svg"){
      if(request.method!=="GET"&&request.method!=="HEAD")
        return new Response("Method Not Allowed",{status:405});
      return new Response(request.method==="HEAD"?null:SPG_ICON,{
        status:200,headers:{"Content-Type":"image/svg+xml; charset=utf-8","Cache-Control":"public, max-age=3600","X-Content-Type-Options":"nosniff"}
      });
    }
    if (url.pathname === "/spg-push-sw.js" ||
        url.pathname === "/spg-push-client.js" ||
        url.pathname === "/spg-staff.webmanifest") {
      if (request.method !== "GET" && request.method !== "HEAD")
        return new Response("Method Not Allowed",{status:405,headers:{"Allow":"GET, HEAD"}});
      const isWorker=url.pathname==="/spg-push-sw.js";
      const isManifest=url.pathname==="/spg-staff.webmanifest";
      const body=isWorker?SPG_PUSH_SW:(isManifest?SPG_PUSH_MANIFEST:SPG_PUSH_CLIENT);
      return new Response(request.method==="HEAD"?null:body,{
        status:200,
        headers:{
          "Content-Type":isManifest?"application/manifest+json; charset=utf-8":"application/javascript; charset=utf-8",
          "Cache-Control":"no-store, max-age=0",
          "X-Content-Type-Options":"nosniff",
          "Service-Worker-Allowed":"/"
        }
      });
    }
    if (request.method !== "GET" && request.method !== "HEAD")
      return new Response("Method Not Allowed", {
        status: 405, headers: { "Allow": "GET, HEAD", "Cache-Control": "no-store" }
      });
    try {
      const html = await readUpstreamHtml();
      if (health) return new Response(request.method === "HEAD" ? null :
        JSON.stringify({ ok: true, app: "owner-app", upstream: "verified" }), {
          status: 200, headers: healthHeaders
        });
      let result = html.replace('<base href="' + APP_BASE + '">', '<base href="/">');
      // Only linkify displayed Sharelok notes in the staff browser; no data leaves this portal.
      const injection = '<script data-spg-staff-shareloc="v1">' + STAFF_LINKIFIER + '</script>'
        + '<script src="/spg-push-client.js" defer data-spg-web-push="v1"></script>';
      if (/<\/body>/i.test(result)) result = result.replace(/<\/body>/i, injection + '</body>');
      else if (/<\/html>/i.test(result)) result = result.replace(/<\/html>/i, injection + '</html>');
      else result += injection;
      const manifestTag='<link rel="manifest" href="/spg-staff.webmanifest">';
      if(/<\/head>/i.test(result))result=result.replace(/<\/head>/i,manifestTag+'</head>');
      else result=manifestTag+result;
      return new Response(request.method === "HEAD" ? null : result, {
        status: 200, headers: pageHeaders
      });
    } catch (_) {
      if (health) return new Response(request.method === "HEAD" ? null :
        JSON.stringify({ ok: false, app: "owner-app", upstream: "unavailable" }), {
          status: 503, headers: healthHeaders
        });
      return new Response(request.method === "HEAD" ? null :
        "Portal Starpoint sedang tidak tersedia. Coba lagi.", {
          status: 502, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" }
        });
    }
  }
};
