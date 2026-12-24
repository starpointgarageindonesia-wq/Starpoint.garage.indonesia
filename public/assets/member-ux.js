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
        '<button type="button" data-spg-ux-go="booking">Buat Booking<span>Garage atau Home Service</span></button>'+
        '<button type="button" data-spg-ux-go="history">Riwayat Pekerjaan<span>Pantau progres dan pembayaran</span></button>';
      var services=page.querySelector(".service-home-title");
      var serviceSection=services&&services.closest(".section");
      if(serviceSection)serviceSection.insertAdjacentElement("afterend",section);
      else page.appendChild(section);
    }
    var actions=page.querySelector("#spgUxActions");
    if(actions && current==="home"){
      var title=page.querySelector(".service-home-title");
      var popular=title&&title.closest(".section");
      if(popular && popular.nextElementSibling!==actions)popular.insertAdjacentElement("afterend",actions);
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
  function enhance(){
    enhanceNav();enhanceLabels();enhanceLinks();enhanceLoading();
    clearBusy();enhanceModal();enhancePromo();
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