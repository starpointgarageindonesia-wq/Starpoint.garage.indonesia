/* Starpoint Garage standards-based Web Push client for Member, Owner and Technician.
 * Requires a user click and explicit browser permission; never prompts automatically.
 * No background location tracking, analytics, PII storage or APK dependency.
 */
(function(){
  "use strict";
  if(window.__spgWebPushClientInstalled)return;
  window.__spgWebPushClientInstalled=true;
  var DOMAIN=location.hostname.toLowerCase();
  var ROLE=DOMAIN==="owner.starpointgarage.com"?"owner":
           DOMAIN==="teknisi.starpointgarage.com"?"technician":"member";
  var SESSION_KEY=ROLE==="owner"?"spg_owner_session":
    ROLE==="technician"?"spg_tech_session":"spg_member_session";
  var API="https://msvdxyicostwztisvbvl.supabase.co/functions/v1/spg-web-push";
  var BUSY=false,scheduled=false;
  var BINDING_KEY="spg_push_bound_account_"+ROLE;
  var lastToken="";
  var memberPushActive=null;
  function memberAccountPage(){
    try{if(typeof state!=="undefined" && state)return state.page==="account";}catch(_){}
    return !!document.querySelector("#page .account-actions");
  }
  function placeMemberControls(){
    if(ROLE!=="member")return;
    var bar=document.getElementById("spgPushControls"),main=document.getElementById("mainScreen");
    if(!bar||!main)return;
    var account=memberAccountPage(),page=document.getElementById("page"),header=main.querySelector("header.topbar");
    var destination=account&&page?(page.querySelector(".account-actions")||page):null;
    if(destination){if(bar.parentNode!==destination)destination.appendChild(bar);}
    else if(header && (bar.parentNode!==header.parentNode || header.nextElementSibling!==bar))header.insertAdjacentElement("afterend",bar);
    var visible=memberPushActive!==null && (account || !memberPushActive);
    if(bar.hidden===visible)bar.hidden=!visible;
    bar.style.display=visible?"flex":"none";
    bar.classList.toggle("spg-push-account",!!destination);
  }
  function token(){
    try{
      var s=JSON.parse(localStorage.getItem(SESSION_KEY)||"null");
      return typeof s?.access_token==="string"?s.access_token:"";
    }catch(_){return "";}
  }
  // JWT sub is used only to detect account changes in this browser.
  // Server-side Web Push registration always verifies the bearer token independently.
  function accountFromToken(t){
    try{
      var part=String(t||"").split(".")[1];
      if(!part)return "";
      var json=JSON.parse(atob(part.replace(/-/g,"+").replace(/_/g,"/")
        .padEnd(Math.ceil(part.length/4)*4,"=")));
      return typeof json.sub==="string" && /^[0-9a-f-]{36}$/i.test(json.sub) ? json.sub : "";
    }catch(_){return "";}
  }
  function tokenFromRaw(raw){
    try{return JSON.parse(raw||"null")?.access_token||"";}catch(_){return "";}
  }
  function supported(){
    return !!(window.isSecureContext && "serviceWorker" in navigator &&
      "PushManager" in window && "Notification" in window);
  }
  function path(){return "/spg-push-sw.js";}
  function status(t,warning){
    var n=document.getElementById("spgPushStatus");
    if(n){n.textContent=t;n.hidden=!t;n.style.color=warning?"#f8aab4":"#acaeb6";}
  }
  function shortError(e){
    var v=String(e?.message||e||"");
    if(/permission|denied|not allowed|not supported/i.test(v))return "Izin notifikasi ditolak atau tidak didukung browser.";
    if(/401|SESSION|AUTH_REQUIRED/i.test(v))return "Sesi berakhir. Masuk kembali untuk mengaktifkan notifikasi.";
    return "Gagal mengaktifkan notifikasi. Periksa koneksi dan pengaturan browser.";
  }
  function b64urlToBytes(value){
    var base=value.replace(/-/g,"+").replace(/_/g,"/");
    var bytes=atob(base.padEnd(Math.ceil(base.length/4)*4,"="));
    return Uint8Array.from(bytes,function(c){return c.charCodeAt(0);});
  }
  async function post(endpoint,body,bearer){
    var result=await fetch(API+endpoint,{
      method:"POST",
      headers:{"Content-Type":"application/json","Authorization":"Bearer "+bearer},
      body:JSON.stringify(body),cache:"no-store"
    });
    if(!result.ok)throw Error("HTTP "+result.status);
    return result.json();
  }
  function isInstalledApp(){
    // Home Screen PWAs run standalone, unlike an ordinary Safari/Chrome tab.
    // An iOS Home Screen bookmark opened as a browser tab is not eligible.
    try {
      if(window.matchMedia && (
        window.matchMedia("(display-mode: standalone)").matches ||
        window.matchMedia("(display-mode: fullscreen)").matches
      )) return true;
    }catch(_){}
    return navigator.standalone===true;
  }
  function needsHomeScreen(){return !isInstalledApp();}
  function buttonText(enabled){return enabled?"Nonaktifkan notifikasi":"Aktifkan notifikasi";}
  async function syncState(){
    var btn=document.getElementById("spgPushToggle");
    if(!btn)return;
    var testButton=document.getElementById("spgPushTest");
    if(!isInstalledApp() || !supported()){
      var controls=document.getElementById("spgPushControls");
      if(controls)controls.remove();
      return;
    }
    try{
      var reg=await navigator.serviceWorker.getRegistration(path());
      var sub=reg&&await reg.pushManager.getSubscription();
      var account=accountFromToken(token());
      var bound=localStorage.getItem(BINDING_KEY)||"";
      if(sub && account && bound!==account){
        // A Web Push subscription belongs to one user, not merely one browser origin.
        // Unknown legacy subscriptions are also reset before another account can use them.
        await sub.unsubscribe();
        localStorage.removeItem(BINDING_KEY);
        sub=null;
        status("Langganan akun sebelumnya dinonaktifkan; aktifkan ulang untuk akun ini.");
      }
      if(btn.textContent!==buttonText(!!sub))btn.textContent=buttonText(!!sub);
      if(ROLE==="member"){
        memberPushActive=!!sub;
        if(sub)status("");
        placeMemberControls();
      }else if(testButton)testButton.hidden=!sub;
      // No persistent info banner. Permission/result feedback appears only
      // after the user interacts with the controls.
      if(!sub && Notification.permission==="denied")
        status("Izin notifikasi diblokir. Ubah di pengaturan perangkat.",true);
    
      if(ROLE==="technician"){var bar=document.getElementById("spgPushControls");if(bar){bar.hidden=!!sub;bar.style.display=sub?"none":"flex";}if(sub)status("");if(testButton)testButton.hidden=true;}
    }catch(_){status("Status notifikasi belum dapat diperiksa.",true);
      if(ROLE==="member"){memberPushActive=null;placeMemberControls();}
    }
  }
  async function enable(permissionAttempt){
    var t=token();
    if(!t)throw Error("AUTH_REQUIRED");
    if(!supported())throw Error("NOT_SUPPORTED");
    if(needsHomeScreen())throw Error("Home Screen required");
    // Must occur directly after the user's click to preserve the browser gesture.
    var permission=await (permissionAttempt||Notification.requestPermission());
    if(permission!=="granted")throw Error("Permission denied");
    status("Mendaftarkan notifikasi untuk akun ini...");
    var response=await fetch(API+"/config",{method:"GET",cache:"no-store"});
    if(!response.ok)throw Error("Push configuration HTTP "+response.status);
    var data=await response.json();
    if(!/^[A-Za-z0-9_-]{80,100}$/.test(data.vapidPublicKey||""))throw Error("Invalid VAPID key");
    var registration=await navigator.serviceWorker.register(path(),{scope:"/"});
    var sub=await registration.pushManager.getSubscription();
    if(!sub){
      sub=await registration.pushManager.subscribe({
        userVisibleOnly:true,
        applicationServerKey:b64urlToBytes(data.vapidPublicKey)
      });
    }
    try{
      await post("/subscribe",{role:ROLE,subscription:sub.toJSON()},t);
      var uid=accountFromToken(t);
      if(uid)localStorage.setItem(BINDING_KEY,uid);
    }catch(e){
      await sub.unsubscribe().catch(function(){});
      throw e;
    }
    if(ROLE==="member")status("");
    else status("Notifikasi aktif. Browser akan menerima pemberitahuan booking dan pembayaran.");
  }
  async function disable(capturedToken){
    try{
      if(!("serviceWorker" in navigator))return;
      var reg=await navigator.serviceWorker.getRegistration(path());
      var sub=reg&&await reg.pushManager.getSubscription();
      if(!sub)return;
      try{
        if(capturedToken)await post("/unsubscribe",{endpoint:sub.endpoint},capturedToken);
      }finally{
        // Always stop delivery locally, even when old server tokens have expired.
        await sub.unsubscribe();
      }
    }finally{
      localStorage.removeItem(BINDING_KEY);
    }
  }
  async function toggle(){
    var btn=document.getElementById("spgPushToggle");
    if(!btn||BUSY)return;
    BUSY=true;btn.disabled=true;
    var t=token();
    // Ask permission synchronously from the click gesture BEFORE the first await.
    // Safari Home Screen and Chrome may discard user activation across awaits.
    var permissionAttempt=supported()&&!needsHomeScreen()&&Notification.permission==="default"
      ? Notification.requestPermission():null;
    try{
      var reg=supported()&&await navigator.serviceWorker.getRegistration(path());
      var sub=reg&&await reg.pushManager.getSubscription();
      if(sub){
        await disable(t);
        status("Notifikasi dinonaktifkan di perangkat ini.");
      }else await enable(permissionAttempt);
    }catch(e){status(shortError(e),true);}
    finally{BUSY=false;btn.disabled=false;await syncState();}
  }
  async function sendTest(){
    var btn=document.getElementById("spgPushTest");
    if(!btn||BUSY)return;
    BUSY=true;btn.disabled=true;
    try{
      var t=token();
      if(!t)throw Error("AUTH_REQUIRED");
      var result=await post("/test",{role:ROLE},t);
      if(!result.ok||!result.queued)throw Error("No subscribed devices");
      status("Notifikasi uji dijadwalkan. Boleh tutup website; periksa pemberitahuan dalam beberapa saat.");
    }catch(e){status(shortError(e)+" Jika baru mengirim tes, tunggu 5 menit sebelum mencoba lagi.",true);}
    finally{BUSY=false;btn.disabled=false;}
  }
  function logoutHook(){
    ["clearSession","logout"].forEach(function(name){
      if(typeof window[name]!=="function"||window[name].__spgPushWrapped)return;
      var original=window[name];
      var wrapped=function(){
        // Never delay logout; best-effort unsubscribe on this browser.
        disable(token()).catch(function(){});
        return original.apply(this,arguments);
      };
      wrapped.__spgPushWrapped=true;
      window[name]=wrapped;
    });
  }
  function mount(){
    if(ROLE==="owner"){var bar=document.getElementById("spgPushControls");if(bar)bar.remove();return;}
    logoutHook();
    var current=token();
    var sessionChanged=lastToken!==current;
    var before=accountFromToken(lastToken);
    var after=accountFromToken(current);
    if(before && before!==after){
      var previous=lastToken;
      lastToken=current;
      disable(previous).catch(function(){});
    }else lastToken=current;
    var main=document.getElementById("mainScreen");
    var header=main&&main.querySelector("header.topbar");
    if(!main||!header)return;
    if(!token()||main.classList.contains("hidden") ||
       !isInstalledApp() || !supported()){
      // In ordinary browser tabs there is no push bar or unsupported warning.
      // The same authenticated site gets a button only in its installed PWA.
      var previous=document.getElementById("spgPushControls");
      if(previous)previous.remove();
      if(ROLE==="member")memberPushActive=null;
      return;
    }
    if(document.getElementById("spgPushControls")){
      // Only refresh when the account/session changes; avoids mutation-observer loops.
      if(sessionChanged){if(ROLE==="member")memberPushActive=null;syncState();}
      if(ROLE==="member")placeMemberControls();
      return;
    }
    var bar=document.createElement("div");
    bar.id="spgPushControls";
    if(ROLE==="member")bar.hidden=true;
    bar.style.cssText="display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:7px;padding:4px 12px;background:transparent;color:#bfc0c3;border:0;font:500 11px/1.35 system-ui,sans-serif;";
    var message=document.createElement("span");
    message.id="spgPushStatus";message.setAttribute("role","status");
    message.style.cssText="min-width:0;flex:1;font-size:11px;";
    message.hidden=true;
    var btn=document.createElement("button");
    btn.type="button";btn.id="spgPushToggle";btn.textContent="Aktifkan notifikasi";
    btn.style.cssText="min-height:39px;padding:8px 11px;background:#342428;color:#f8e7c0;border:1px solid #b99052;border-radius:10px;font:700 12px system-ui,sans-serif;cursor:pointer;touch-action:manipulation;";
    btn.addEventListener("click",toggle);
    var test=document.createElement("button");
    test.type="button";test.id="spgPushTest";test.textContent="Tes Notifikasi";
    test.hidden=true;
    test.style.cssText="min-height:39px;padding:8px 10px;background:#222124;color:#f8e7c0;border:1px solid #69605a;border-radius:10px;font:650 11px system-ui,sans-serif;cursor:pointer;touch-action:manipulation;";
    test.addEventListener("click",sendTest);
    bar.appendChild(message);if(ROLE!=="member"&&ROLE!=="technician")bar.appendChild(test);bar.appendChild(btn);
    if(ROLE==="member")bar.style.display="none";
    header.insertAdjacentElement("afterend",bar);
    if(ROLE==="member")placeMemberControls();
    syncState();
  }
  function schedule(){
    if(scheduled)return;
    scheduled=true;
    Promise.resolve().then(function(){scheduled=false;mount();});
  }
  function start(){
    mount();
    if(typeof MutationObserver!=="undefined"){
      var obs=new MutationObserver(schedule);
      obs.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["class"]});
    }
    window.addEventListener("storage",function(e){
      if(e.key===SESSION_KEY){
        var oldToken=tokenFromRaw(e.oldValue);
        var newToken=tokenFromRaw(e.newValue);
        var oldAccount=accountFromToken(oldToken);
        if(oldAccount && oldAccount!==accountFromToken(newToken))
          disable(oldToken).catch(function(){});
        schedule();
      }
    });
    window.addEventListener("focus",function(){schedule();if((ROLE==="member"||ROLE==="technician") && !BUSY)syncState();});
  }
  window.SPGWebPush=Object.freeze({role:ROLE,supported:supported,needsHomeScreen:needsHomeScreen,enable:enable,disable:disable,syncState:syncState});
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});
  else start();
})();
;(function(){if(location.hostname!=="teknisi.starpointgarage.com")return;function clean(){var b=document.getElementById("spgPushControls");if(!b)return;var test=document.getElementById("spgPushTest");if(test)test.remove();var active=Array.from(b.querySelectorAll("button")).some(function(n){return /nonaktifkan notifikasi/i.test(n.textContent);});if(active){if(b.style.getPropertyValue("display")!=="none"||b.style.getPropertyPriority("display")!=="important")b.style.setProperty("display","none","important");}else if(b.style.getPropertyPriority("display")==="important")b.style.removeProperty("display");}function start(){clean();new MutationObserver(clean).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["style","hidden"]});}if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();})();
