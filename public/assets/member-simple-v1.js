/* Starpoint Garage Member — simple UI labels only. */
(function(){
  "use strict";
  if(window.__spgSimpleMemberUI)return;
  window.__spgSimpleMemberUI=true;
  var queued=false;
  function setText(node,text){
    if(node&&node.textContent!==text)node.textContent=text;
  }
  function setButtonLabel(button,text){
    if(!button)return;
    var nodes=Array.from(button.childNodes).filter(function(n){return n.nodeType===3;});
    var target=nodes[nodes.length-1];
    if(target && target.nodeValue.trim()!==text)target.nodeValue=text;
  }
  function apply(){
    document.documentElement.classList.add("spg-simple-member-ui");
    setButtonLabel(document.querySelector('#mainScreen .nav button[data-page="home"]'),"Beranda");
    setButtonLabel(document.querySelector('#mainScreen .nav button[data-page="reward"]'),"Reward");
    setButtonLabel(document.querySelector('#mainScreen .nav button[data-page="qr"]'),"QR");
    setButtonLabel(document.querySelector('#mainScreen .nav button[data-page="services"]'),"Layanan");
    setButtonLabel(document.querySelector('#mainScreen .nav button[data-page="store"]'),"Lokasi");
    var titles=document.querySelectorAll("#page .section-title h3");
    titles.forEach(function(title){
      var value=(title.textContent||"").trim();
      if(value==="Booking & Pengerjaan Aktif")setText(title,"Aktivitas");
      else if(value==="Info Berita & Promosi")setText(title,"Promo");
      else if(value==="Apa yang Bisa Kami Lakukan?")setText(title,"Layanan Populer");
    });
    var actions=document.querySelectorAll("#spgUxActions button");
    if(actions[0]){
      Array.from(actions[0].childNodes).forEach(function(n){
        if(n.nodeType===3 && n.nodeValue.trim())n.nodeValue="Booking";
      });
    }
    if(actions[1]){
      Array.from(actions[1].childNodes).forEach(function(n){
        if(n.nodeType===3 && n.nodeValue.trim())n.nodeValue="Riwayat";
      });
    }
  }
  function schedule(){
    if(queued)return;
    queued=true;
    Promise.resolve().then(function(){queued=false;apply();});
  }
  function start(){
    apply();
    if(typeof MutationObserver!=="undefined"){
      var root=document.getElementById("mainScreen")||document.body;
      new MutationObserver(schedule).observe(root,{childList:true,subtree:true});
    }
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});
  else start();
})();