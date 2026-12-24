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
    // Keep diagnostic state internal; no visible sync text or timestamp.
  }
  function timeLabel() {
    try {
      return new Intl.DateTimeFormat("id-ID",{hour:"2-digit",minute:"2-digit"}).format(new Date());
    } catch (_) {return "sekarang";}
  }
  // Remove any panel retained by a cached Member page; polling is independent.
  function clearLegacyBar() {
    ["spgWorkSyncBar","spgWorkSyncStyle"].forEach(function(id){
      var node=document.getElementById(id);
      if(node && typeof node.remove==="function")node.remove();
    });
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
      clearLegacyBar();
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
    clearLegacyBar();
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
        if(isLoggedIn())clearLegacyBar();
        return result;
      };
    }
    // Also remove any legacy panel recreated by an older inline Edge script.
    clearLegacyBar();
    if(typeof MutationObserver!=="undefined"){
      new MutationObserver(clearLegacyBar).observe(document.body,{childList:true,subtree:true});
    }
    window.addEventListener("pageshow",clearLegacyBar);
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