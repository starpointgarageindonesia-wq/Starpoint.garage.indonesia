/* Starpoint Garage Member — Stage 6 web-only usability.
 * Works with the existing Member pages; does not alter prices, auth or RPCs.
 */
(function(){
  "use strict";
  var activeModal=null;
  var modalOpener=null;
  var lastClicked=null;
  var promoTrack=null;
  var promoPauseUntil=0;
  var queue=false;
  var fieldIndex=0;
  var pageNames={
    home:"Home",reward:"Reward",qr:"QR Member",services:"Layanan",
    store:"Store",booking:"Booking",history:"Riwayat",account:"Akun"
  };
  function pageName(page){return pageNames[String(page||"")]||"Member";}
  function showQuickActions(page){return page==="home";}
  function getState(){try{return typeof state!=="undefined"?state:null;}catch(_){return null;}}
  function isSignedIn(){
    var s=getState(),main=document.getElementById("mainScreen");
    return !!(s && s.session && s.session.access_token && main && !main.classList.contains("hidden"));
  }
  function goTo(page){
    var s=getState();
    if(!s||!s.session||!Object.prototype.hasOwnProperty.call(pageNames,page))return false;
    s.page=page;
    var nav=document.querySelectorAll("#mainScreen .nav button[data-page]");
    nav.forEach(function(n){n.classList.toggle("active",n.getAttribute("data-page")===page);});
    if(typeof render==="function")render();
    enhance();
    if(typeof window.scrollTo==="function")window.scrollTo({top:0,left:0,behavior:"auto"});
    return true;
  }
  function enhanceNav(){
    var s=getState();if(!s)return;
    var current=s.page||"home";
    document.querySelectorAll("#mainScreen .nav button[data-page]").forEach(function(b){
      var page=b.getAttribute("data-page");
      b.setAttribute("aria-label",pageName(page));
      b.setAttribute("title",pageName(page));
      if(page===current)b.setAttribute("aria-current","page");
      else b.removeAttribute("aria-current");
    });
    var page=document.getElementById("page");
    if(!page)return;
    if(showQuickActions(current)&&isSignedIn() && !page.querySelector("#spgUxActions")){
      var section=document.createElement("nav");
      section.id="spgUxActions";section.className="spg-ux-actions";
      section.setAttribute("aria-label","Akses cepat Member");
      section.innerHTML=
        '<button type="button" data-spg-ux-go="booking"><svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-12 5h6m-3-3v6"/></svg><div class="spg-booking-copy"><strong>Booking</strong><span>Datang ke outlet atau pesan Home Service.</span></div><svg class="spg-booking-chevron" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>';
      var services=page.querySelector(".service-home-title");
      var serviceSection=services&&services.closest(".section");
      if(serviceSection)serviceSection.insertAdjacentElement("afterend",section);
      else page.appendChild(section);
    }
    var actions=page.querySelector("#spgUxActions");
    if(actions && current==="home"){
      var oldHistory=actions.querySelector('[data-spg-ux-go="history"]');if(oldHistory)oldHistory.remove();
      var title=page.querySelector(".service-home-title");
      var popular=title&&title.closest(".section");
      if(popular && popular.nextElementSibling!==actions)popular.insertAdjacentElement("afterend",actions);
    }
    if(current==="services"){
      var historyShortcut=page.querySelector('.services-head [data-pagego="history"]');
      if(historyShortcut)historyShortcut.remove();
    }
    if(current==="account" && isSignedIn() && !page.querySelector("#spgAccountHistory")){
      var history=document.createElement("button");history.type="button";history.id="spgAccountHistory";
      history.className="btn btn-ghost btn-block spg-account-history";
      history.setAttribute("data-spg-ux-go","history");
      history.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 1 3 6.7M3 12V6m0 6h6m3-5v5l3 2"/></svg><span><strong>Riwayat Layanan</strong><small>Booking dan pekerjaan sebelumnya</small></span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
      var profile=page.querySelector(".profile-card");
      var accountActions=page.querySelector(".account-actions");
      if(profile)profile.insertAdjacentElement("afterend",history);
      else if(accountActions)accountActions.insertAdjacentElement("beforebegin",history);
      else page.appendChild(history);
    }
    if(current==="history"){
      var back=page.querySelector(".history-page-head .service-history-btn");
      if(back&&back.getAttribute("data-spg-ux-go")!=="account"){
        back.removeAttribute("data-pagego");back.setAttribute("data-spg-ux-go","account");
        back.textContent="← Akun";back.setAttribute("aria-label","Kembali ke Akun");
      }
    }
  }
  function enhanceLabels(){
    document.querySelectorAll(".field").forEach(function(field){
      var label=field.querySelector("label");
      if(!label || label.htmlFor)return;
      var control=field.querySelector("input,select,textarea");
      if(!control || control.closest("label"))return;
      if(!control.id)control.id="spgUxField"+(++fieldIndex);
      label.htmlFor=control.id;
    });
    var auth=document.getElementById("authMsg");
    if(auth){auth.setAttribute("role","alert");auth.setAttribute("aria-live","polite");}
    var toast=document.getElementById("toast");
    if(toast){toast.setAttribute("role","status");toast.setAttribute("aria-live","polite");}
  }
  function enhanceLinks(){
    var auth=document.getElementById("authScreen");
    var card=auth && auth.querySelector(".auth-card");
    if(card && !auth.querySelector("#spgUxAuthHome")){
      var link=document.createElement("a");
      link.id="spgUxAuthHome";link.className="spg-ux-home-link";
      link.href="/";link.textContent="Kembali ke Website Starpoint Garage";
      card.insertAdjacentElement("afterend",link);
    }
    var s=getState(),page=document.getElementById("page");
    if(s && s.page==="account" && page && !page.querySelector("#spgUxAccountHome")){
      var a=document.createElement("a");
      a.id="spgUxAccountHome";a.className="spg-ux-home-link";
      a.href="/";a.textContent="Kembali ke Website Starpoint Garage";
      page.appendChild(a);
    }
  }
  function enhanceLoading(){
    var page=document.getElementById("page");
    if(!page || page.querySelector(".spg-ux-skeleton"))return;
    var first=page.firstElementChild;
    if(!first || !first.classList.contains("section") || !/Memuat layanan/i.test(first.textContent||""))return;
    page.setAttribute("aria-busy","true");
    var skeleton=document.createElement("div");
    skeleton.className="spg-ux-skeleton";
    skeleton.setAttribute("aria-hidden","true");
    skeleton.innerHTML="<div></div><div></div>";
    first.insertAdjacentElement("afterend",skeleton);
  }
  function clearBusy(){
    var page=document.getElementById("page");
    if(page && !/Memuat layanan/i.test(page.textContent||""))page.removeAttribute("aria-busy");
  }
  function focusableItems(modal){
    if(!modal)return[];
    return Array.from(modal.querySelectorAll(
      'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
    )).filter(function(el){return !!(el.getClientRects && el.getClientRects().length);});
  }
  function enhanceModal(){
    var root=document.getElementById("sheetRoot");
    var sheet=root && root.querySelector(".sheet");
    if(sheet===activeModal)return;
    if(!sheet){
      if(activeModal && modalOpener && modalOpener.isConnected && typeof modalOpener.focus==="function"){
        modalOpener.focus({preventScroll:true});
      }
      activeModal=null;modalOpener=null;
      return;
    }
    activeModal=sheet;
    if(lastClicked && lastClicked.isConnected && !sheet.contains(lastClicked))modalOpener=lastClicked;
    sheet.setAttribute("role","dialog");sheet.setAttribute("aria-modal","true");
    var heading=sheet.querySelector(".sheet-head h3,.sheet-head h2");
    if(heading){
      if(!heading.id)heading.id="spgUxSheetHeading";
      sheet.setAttribute("aria-labelledby",heading.id);
    }else sheet.setAttribute("aria-label","Detail Member");
    var close=sheet.querySelector("[data-close]");
    if(close && !close.getAttribute("aria-label"))close.setAttribute("aria-label","Tutup");
    // Focus close, not a text input; opening booking on phones must not summon the keyboard.
    if(close && typeof close.focus==="function")close.focus({preventScroll:true});
  }
  function enhancePromo(){
    var track=document.getElementById("spgPromoTrack");
    if(track===promoTrack)return;
    promoTrack=track;
    // Replace the inherited 1.5-second auto-slide with a readable interval.
    try{
      if(typeof spgPromoTimer!=="undefined" && spgPromoTimer){
        clearInterval(spgPromoTimer);spgPromoTimer=null;
      }
      if(!track)return;
      var dots=Array.from(document.querySelectorAll(".spg-promo-dot"));
      if(dots.length<2)return;
      var reduced=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if(reduced)return;
      if(typeof spgPromoTimer!=="undefined"){
        spgPromoTimer=setInterval(function(){
          if(document.hidden || !track.isConnected || Date.now()<promoPauseUntil)return;
          var current=dots.findIndex(function(d){return d.getAttribute("aria-current")==="true";});
          dots[(current+1)%dots.length].click();
        },6500);
      }
    }catch(_){}
  }

  function referralToast(message){if(typeof showToast==="function")showToast(message);}
  function referralCodeFromURL(){
    try{return (new URLSearchParams(location.search).get("ref")||"").trim().toUpperCase().slice(0,40);}catch(_){return "";}
  }
  function enhanceReferralRegistration(){
    var form=document.getElementById("registerForm"),button=document.getElementById("registerBtn");
    if(!form||!button||form.querySelector("#spgReferralRegistration")||typeof form.onsubmit!=="function")return;
    var field=document.createElement("div");field.className="field";
    field.innerHTML='<label for="spgReferralRegistration">Kode undangan teman (opsional)</label><input id="spgReferralRegistration" type="text" maxlength="40" autocomplete="off" autocapitalize="characters" placeholder="Kode member teman">';
    field.querySelector("input").value=referralCodeFromURL();
    button.insertAdjacentElement("beforebegin",field);
    var original=form.onsubmit;
    form.onsubmit=async function(event){
      var code=field.querySelector("input").value.trim();
      var before=getState();var previous=before&&before.session&&before.session.access_token;
      await original.call(this,event);
      var after=getState(),current=after&&after.session&&after.session.access_token;
      if(!code||!current||current===previous||!isSignedIn()||typeof rpc!=="function")return;
      try{await rpc("member_claim_referral",{p_code:code});referralToast("Kode undangan berhasil dicatat.");}
      catch(_){referralToast("Kode undangan belum tercatat. Coba lagi melalui Akun.");}
    };
  }
  function enhanceReferralAccount(){
    var s=getState(),page=document.getElementById("page");
    if(!s||s.page!=="account"||!page||!isSignedIn()||typeof rpc!=="function"||page.querySelector("#spgReferralCard"))return;
    var card=document.createElement("section");card.className="section";card.id="spgReferralCard";
    card.innerHTML='<div class="section-title"><h3>Ajak Teman · Diskon 10%</h3></div><div class="card"><p style="margin:0 0 12px;line-height:1.5">Dapatkan voucher 10% setelah teman yang kamu undang menyelesaikan transaksi pertama yang lunas.</p><div id="spgReferralStatus" role="status">Memuat kode undangan...</div><div id="spgReferralActions" hidden><div class="row"><span>Kode undangan</span><strong id="spgReferralCode"></strong></div><button type="button" class="btn btn-primary btn-block" id="spgReferralShare" style="margin-top:10px">Bagikan Undangan</button><p id="spgReferralCounts" style="font-size:12px;margin:10px 0"></p><div id="spgReferralClaim" hidden><div class="field"><label for="spgReferralInput">Punya kode undangan teman?</label><input id="spgReferralInput" maxlength="40" autocapitalize="characters" autocomplete="off"></div><button type="button" class="btn btn-ghost btn-block" id="spgReferralSubmit">Simpan Kode</button></div></div></div>';
    var actions=page.querySelector(".account-actions");if(actions)actions.insertAdjacentElement("beforebegin",card);else page.appendChild(card);
    var statusNode=card.querySelector("#spgReferralStatus"),actionNode=card.querySelector("#spgReferralActions");
    async function load(){
      try{
        var data=await rpc("member_referral_status",{});if(!card.isConnected)return;
        statusNode.textContent=data.claimed?"Kode undangan teman sudah tercatat.":"";
        actionNode.hidden=false;
        card.querySelector("#spgReferralCode").textContent=data.code;
        card.querySelector("#spgReferralCounts").textContent="Menunggu transaksi: "+Number(data.pending||0)+" · Berhasil: "+Number(data.rewarded||0);
        var claim=card.querySelector("#spgReferralClaim");claim.hidden=!data.can_claim;
        var input=card.querySelector("#spgReferralInput");if(!input.value)input.value=referralCodeFromURL();
        card.querySelector("#spgReferralShare").onclick=async function(){
          var link=new URL("/member.html",location.origin);link.searchParams.set("mode","daftar");link.searchParams.set("ref",data.code);
          var message="Gabung Starpoint Garage: "+link.href+" | Kode undangan: "+data.code;
          try{if(navigator.share){await navigator.share({title:"Starpoint Garage",text:message});}else if(navigator.clipboard){await navigator.clipboard.writeText(message);referralToast("Undangan disalin.");}else if(typeof safeCopy==="function"){safeCopy(message,"Undangan disalin.");}}
          catch(e){if(e&&e.name!=="AbortError")referralToast("Tidak dapat membagikan. Salin kode undangan.");}
        };
        var submit=card.querySelector("#spgReferralSubmit");
        submit.onclick=async function(){if(!input.value.trim()||submit.disabled)return;submit.disabled=true;try{await rpc("member_claim_referral",{p_code:input.value.trim()});await load();referralToast("Kode undangan berhasil dicatat.");}catch(e){statusNode.textContent=String(e&&e.message||"Kode belum dapat disimpan.");}finally{submit.disabled=false;}};
      }catch(_){if(card.isConnected)statusNode.textContent="Kode undangan belum dapat dimuat. Buka ulang menu Akun.";}
    }
    load();
  }
  function enhance(){
    enhanceNav();enhanceLabels();enhanceLinks();enhanceLoading();
    clearBusy();enhanceModal();enhancePromo();enhanceReferralRegistration();enhanceReferralAccount();
  }
  function schedule(){
    if(queue)return;queue=true;
    Promise.resolve().then(function(){queue=false;enhance();});
  }
  function initialize(){
    document.addEventListener("click",function(event){
      var t=event.target,btn=t && t.closest&&t.closest("button,a");
      if(btn)lastClicked=btn;
      var go=t&&t.closest&&t.closest("[data-spg-ux-go]");
      if(go){
        event.preventDefault();event.stopImmediatePropagation();
        goTo(go.getAttribute("data-spg-ux-go"));
      }
      if(t&&t.closest&&(t.closest("#spgPromoTrack")||t.closest(".spg-promo-dots")))
        promoPauseUntil=Date.now()+30000;
      if(btn && btn.closest && btn.closest("#mainScreen .nav")) {
        Promise.resolve().then(function(){
          if(typeof window.scrollTo==="function")window.scrollTo({top:0,left:0,behavior:"auto"});
        });
      }
    },true);
    document.addEventListener("keydown",function(event){
      var modal=activeModal;
      if(!modal||!modal.isConnected)return;
      if(event.key==="Escape"){
        var close=modal.querySelector("[data-close]");
        if(close){event.preventDefault();close.click();}
        return;
      }
      if(event.key!=="Tab")return;
      var list=focusableItems(modal);
      if(!list.length){event.preventDefault();return;}
      var first=list[0],last=list[list.length-1];
      if(event.shiftKey && (document.activeElement===first || !modal.contains(document.activeElement))){
        event.preventDefault();last.focus();
      }else if(!event.shiftKey && (document.activeElement===last || !modal.contains(document.activeElement))){
        event.preventDefault();first.focus();
      }
    });
    if(typeof MutationObserver!=="undefined"){
      var observer=new MutationObserver(schedule);
      observer.observe(document.body,{childList:true,subtree:true});
    }
    enhance();
  }
  window.SPGMemberUX=Object.freeze({
    pageName:pageName,showQuickActions:showQuickActions,goTo:goTo,
    focusableItems:focusableItems
  });
  if(document.readyState==="loading")
    document.addEventListener("DOMContentLoaded",initialize,{once:true});
  else initialize();
})();