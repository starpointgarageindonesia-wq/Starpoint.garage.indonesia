/* Starpoint Garage Member — Tahap 4: status synchronization.
 * All status values originate from existing Supabase RPCs and are never invented.
 * Provides safe foreground polling for Home, Booking, History and notifications.
 */
(function () {
  "use strict";
  var INTERVAL_MS = 12000;
  var lastRefresh = 0;
  var lastSuccess = 0;
  var running = false;
  var timer = null;
  var dirty = false;
  var lastMessage = "Memeriksa status pekerjaan...";
  var lastLevel = "pending";

  function app() {
    try { return typeof state !== "undefined" ? state : null; }
    catch (_) { return null; }
  }
  function isLoggedIn() {
    var s = app(), main = document.getElementById("mainScreen");
    return !!(s && s.session && s.session.access_token &&
      main && !main.classList.contains("hidden"));
  }
  function workDigest(bookings, history) {
    var sorted = function(items, extract) {
      return (Array.isArray(items) ? items : [])
        .filter(function(x){return !!(x && x.id);})
        .map(extract)
        .sort(function(a,b){return String(a[0]).localeCompare(String(b[0]));});
    };
    var b = sorted(bookings,function(x){
      var t=x.transaction||{};
      return [
        String(x.id),x.status||"",x.scheduled_at||"",x.payment_deadline||"",
        x.deposit_required===true,Number(x.deposit_amount||0),
        Number(x.confirmed_dp||0),Number(x.pending_dp||0),x.cancellation_reason||"",
        Number(x.reschedule_count||0),String(t.id||""),t.work_status||"",
        t.payment_status||"",Number(t.amount_paid||0),Number(t.final_total||0)
      ];
    });
    var h = sorted(history,function(x){
      return [
        String(x.id),x.work_status||"",x.payment_status||"",
        Number(x.amount_paid||0),Number(x.pending_payment||0),
        Number(x.final_total||0),x.updated_at||""
      ];
    });
    return JSON.stringify([b,h]);
  }
  function canRefreshPage(page) {
    return page === "home" || page === "booking" || page === "history";
  }
  function currentModalOpen() {
    var root = document.getElementById("sheetRoot");
    return !!(root && (root.querySelector(".sheet-wrap") || root.querySelector(".sheet")));
  }
  function showStatus(message,level) {
    lastMessage = message;
    lastLevel = level || "pending";
    var node=document.getElementById("spgWorkSyncText");
    if (node) node.textContent=message;
    var bar=document.getElementById("spgWorkSyncBar");
    if (bar) bar.setAttribute("data-sync-state",lastLevel);
  }
  function timeLabel() {
    try {
      return new Intl.DateTimeFormat("id-ID",{hour:"2-digit",minute:"2-digit"}).format(new Date());
    } catch (_) {return "sekarang";}
  }
  function ensureBar() {
    if (!isLoggedIn()) return;
    var main=document.getElementById("mainScreen");
    if (document.getElementById("spgWorkSyncBar"))return;
    if (!document.getElementById("spgWorkSyncStyle")) {
      var style=document.createElement("style");
      style.id="spgWorkSyncStyle";
      style.textContent=
        "#spgWorkSyncBar{display:flex;align-items:center;justify-content:space-between;gap:9px;"+
        "padding:8px 15px;background:#111113;border-bottom:1px solid #29292d;color:#bdbbc0;"+
        "font:500 11px/1.4 system-ui,sans-serif;min-height:35px}"+
        "#spgWorkSyncBar[data-sync-state=warning]{color:#ffd2a8}"+
        "#spgWorkSyncBar[data-sync-state=error]{color:#ffb4ba}"+
        "#spgWorkSyncBar button{padding:6px 10px;min-height:30px;color:#fff;"+
        "font:700 11px system-ui,sans-serif;background:#28252b;border:1px solid #51434d;"+
        "border-radius:9px;cursor:pointer;white-space:nowrap}"+
        "#spgWorkSyncBar button:disabled{opacity:.5;cursor:default}";
      document.head.appendChild(style);
    }
    var bar=document.createElement("div");
    bar.id="spgWorkSyncBar";
    bar.setAttribute("role","status");
    bar.setAttribute("aria-live","polite");
    bar.setAttribute("data-sync-state",lastLevel);
    var label=document.createElement("span");
    label.id="spgWorkSyncText";
    label.textContent=lastMessage;
    var btn=document.createElement("button");
    btn.id="spgWorkSyncRefresh";
    btn.type="button";
    btn.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14-5L3 9m0-5v5h5M4 13a8 8 0 0 0 14 5l3-3m0 5v-5h-5"/></svg>';
    btn.title="Perbarui";
    btn.setAttribute("aria-label","Perbarui status booking dan pengerjaan");
    btn.addEventListener("click",function(){refresh(true);});
    bar.appendChild(label);bar.appendChild(btn);
    var header=main.querySelector("header.topbar");
    if(header && header.parentNode)header.parentNode.insertBefore(bar,header.nextSibling);
    else main.insertBefore(bar,main.firstChild);
  }
  function updateUnread(s) {
    if (!Array.isArray(s.notifications))return;
    var badge=document.getElementById("bellCount");
    if (!badge)return;
    var count=s.notifications.filter(function(n){return n&&!n.read_at;}).length;
    badge.textContent=String(count);
    badge.classList.toggle("hidden",count===0);
  }
  function updateView() {
    var s=app();
    if (!s || !canRefreshPage(s.page))return;
    if (currentModalOpen()){dirty=true;return;}
    dirty=false;
    if (typeof render === "function") {
      var scrollTop=document.scrollingElement && document.scrollingElement.scrollTop;
      render();
      ensureBar();
      if (typeof scrollTop==="number" && document.scrollingElement)
        document.scrollingElement.scrollTop=scrollTop;
    }
  }
  function applyResults(previous,results) {
    var s=app();
    if (!s) return {ok:false,changed:false,partial:true};
    var indexes=["bookings","history","notifications"];
    var valid=results.map(function(r){
      return !!(r && r.status==="fulfilled" && Array.isArray(r.value));
    });
    for (var i=0;i<indexes.length;i++)if(valid[i])s[indexes[i]]=results[i].value;
    updateUnread(s);
    var changed=workDigest(s.bookings,s.history)!==previous;
    return {ok:valid[0]&&valid[1],changed:changed,partial:valid.some(function(v){return !v;})};
  }
  async function refresh(force) {
    if (running || !isLoggedIn() || document.hidden)return;
    if (typeof navigator!=="undefined" && navigator.onLine===false) {
      showStatus("Offline — status terakhir belum tentu terbaru","error");
      return;
    }
    var now=Date.now();
    if (!force && now-lastRefresh<3000)return;
    if (typeof rpc!=="function")return;
    running=true;
    lastRefresh=now;
    var button=document.getElementById("spgWorkSyncRefresh");
    if(button)button.disabled=true;
    showStatus("Memeriksa perubahan booking dan pekerjaan...","pending");
    var s=app();
    var previous=workDigest(s.bookings,s.history);
    try {
      var results=await Promise.allSettled([
        rpc("member_bookings",{p_limit:50}),
        rpc("member_history",{p_limit:100}),
        rpc("member_notifications",{p_limit:50})
      ]);
      if(!isLoggedIn())return;
      var outcome=applyResults(previous,results);
      if(outcome.changed)updateView();
      if(outcome.ok) {
        lastSuccess=Date.now();
        showStatus(outcome.partial?
          "Status pekerjaan terbarui • notifikasi belum tersinkron":
          outcome.changed?"Status pekerjaan diperbarui • "+timeLabel():
                          "Status tersinkron • "+timeLabel(),
          outcome.partial?"warning":"ok");
      } else {
        showStatus("Sebagian status belum diperbarui — coba lagi","warning");
      }
    } catch (_) {
      showStatus("Gagal memeriksa status — data sebelumnya tetap ditampilkan","error");
    } finally {
      running=false;
      if(button)button.disabled=false;
    }
  }
  function start() {
    if(!isLoggedIn())return;
    // Retire the original Home-only interval to avoid two background pollers.
    try {
      if(typeof memberSyncTimer!=="undefined" && memberSyncTimer) {
        clearInterval(memberSyncTimer);
        memberSyncTimer=null;
      }
    } catch (_) {}
    ensureBar();
    if (!timer)timer=setInterval(function(){
      if(!isLoggedIn()){
        clearInterval(timer);timer=null;return;
      }
      refresh(false);
    },INTERVAL_MS);
    refresh(false);
  }
  function initialize() {
    var previousStart=window.startMemberSync;
    if(typeof previousStart==="function") {
      window.startMemberSync=function(){start();};
    }
    var originalRender=window.render;
    if(typeof originalRender==="function") {
      window.render=function(){
        var result=originalRender.apply(this,arguments);
        if(isLoggedIn())ensureBar();
        return result;
      };
    }
    document.addEventListener("visibilitychange",function(){
      if(!document.hidden && isLoggedIn()) {
        start();
        refresh(true);
      }
    });
    window.addEventListener("online",function(){if(isLoggedIn())refresh(true);});
    window.addEventListener("offline",function(){
      if(isLoggedIn())showStatus("Offline — status terakhir belum tentu terbaru","error");
    });
    window.addEventListener("focus",function(){
      if(isLoggedIn() && Date.now()-lastRefresh>6000)refresh(false);
    });
    var sheet=document.getElementById("sheetRoot");
    if(sheet && typeof MutationObserver!=="undefined") {
      var observer=new MutationObserver(function(){
        if(dirty && !currentModalOpen() && isLoggedIn())updateView();
      });
      observer.observe(sheet,{childList:true,subtree:false});
    }
    start();
  }
  window.SPGWorkSync=Object.freeze({
    workDigest:workDigest,
    canRefreshPage:canRefreshPage,
    applyResults:applyResults,
    refresh:refresh,
    start:start
  });
  if(document.readyState==="loading")
    document.addEventListener("DOMContentLoaded",initialize,{once:true});
  else initialize();
})();