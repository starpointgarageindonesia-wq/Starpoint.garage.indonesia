/* Starpoint Garage Member — Stage 5 web payment safety.
 * Supplements (does NOT replace) Supabase RLS and server-side authorization.
 * Payment proof: image signature, decode, recompress without EXIF, 5 MB output.
 * Sensitive RPC: validate amount against current Member state and block
 * concurrent submissions for the same booking/transaction in this browser tab.
 */
(function () {
  "use strict";
  var MAX_IN=20*1024*1024, MAX_OUT=5*1024*1024, MAX_PIXELS=40000000;
  var pending=new Set();
  var protectedCalls=new Set([
    "member_submit_booking_payment","member_submit_job_payment",
    "member_use_voucher","member_redeem_points"
  ]);

  function magicMatches(type,bytes) {
    if(!bytes || bytes.length<12) return false;
    var okJpg=bytes[0]===255 && bytes[1]===216 && bytes[2]===255;
    var okPng=bytes[0]===137 && bytes[1]===80 && bytes[2]===78 && bytes[3]===71 &&
               bytes[4]===13 && bytes[5]===10 && bytes[6]===26 && bytes[7]===10;
    var okWebp=bytes[0]===82 && bytes[1]===73 && bytes[2]===70 && bytes[3]===70 &&
                bytes[8]===87 && bytes[9]===69 && bytes[10]===66 && bytes[11]===80;
    return (type==="image/jpeg"&&okJpg)||(type==="image/png"&&okPng)||(type==="image/webp"&&okWebp);
  }
  function validAmount(value) {
    return typeof value==="number" && Number.isSafeInteger(value) && value>0 && value<=1000000000;
  }
  function validatePayment(name,params,sessionState) {
    if(name!=="member_submit_booking_payment" && name!=="member_submit_job_payment")
      return {ok:true};
    params=params||{};
    if(!validAmount(params.p_amount))return {ok:false,reason:"Nominal pembayaran harus angka bulat positif."};
    if(params.p_method!=="qris_manual" && params.p_method!=="bank_transfer")
      return {ok:false,reason:"Metode pembayaran tidak valid."};
    var s=sessionState||{};
    if(!s.session || !s.session.access_token)
      return {ok:false,reason:"Sesi Member telah berakhir. Masuk kembali."};
    var id;
    var due;
    if(name==="member_submit_booking_payment") {
      id=String(params.p_booking_id||"");
      var booking=(Array.isArray(s.bookings)?s.bookings:[]).find(function(b){return String(b.id)===id;});
      if(!booking)return {ok:false,reason:"Data booking belum tersinkron. Muat ulang sebelum mengirim pembayaran."};
      if(booking.status==="cancelled"||booking.status==="completed")
        return {ok:false,reason:"Booking ini sudah tidak dapat menerima pembayaran."};
      due=Math.max(0,Number(booking.deposit_amount||0)-Number(booking.confirmed_dp||0)-Number(booking.pending_dp||0));
      var proof=String(params.p_proof_path||"");
      var segments=proof.split("/");
      if(segments.length!==3 || segments[1]!==id ||
         !/^[0-9a-f-]{36}$/i.test(segments[0]) ||
         !/^\d{10,17}-[0-9a-f]{8}\.(jpg|jpeg|png|webp)$/i.test(segments[2]))
        return {ok:false,reason:"Bukti pembayaran tidak valid. Unggah ulang bukti pembayaran."};
    } else {
      id=String(params.p_transaction_id||"");
      var jobs=Array.isArray(s.history)?s.history:[];
      var job=jobs.find(function(j){return String(j.id)===id;});
      if(!job && s.home && s.home.active_job && String(s.home.active_job.id)===id)job=s.home.active_job;
      if(!job)return {ok:false,reason:"Data tagihan belum tersinkron. Muat ulang sebelum membayar."};
      due=Math.max(0,Number(job.final_total||0)-Number(job.amount_paid||0)-Number(job.pending_payment||0));
    }
    if(!Number.isSafeInteger(due) || due<=0 || params.p_amount>due)
      return {ok:false,reason:"Nominal melebihi sisa tagihan atau pembayaran sedang diverifikasi. Perbarui data terlebih dahulu."};
    return {ok:true,due:due,id:id};
  }
  async function decodeImage(file) {
    if(typeof createImageBitmap==="function"){
      try{return {image:await createImageBitmap(file),close:function(x){if(x&&x.close)x.close();}};}
      catch(_){}
    }
    if(typeof Image==="undefined" || !URL || !URL.createObjectURL)
      throw Error("Perangkat tidak mendukung pemeriksaan gambar.");
    var url=URL.createObjectURL(file);
    try{
      var img=new Image();
      await new Promise(function(resolve,reject){
        img.onload=resolve;img.onerror=function(){reject(Error("Bukti pembayaran tidak dapat dibuka sebagai gambar."));};
        img.src=url;
      });
      return {image:img,close:function(){}};
    }finally{URL.revokeObjectURL(url);}
  }
  async function secureProof(file) {
    if(!file || typeof file.slice!=="function" || typeof file.arrayBuffer!=="function")
      throw Error("Pilih foto bukti pembayaran terlebih dahulu.");
    if(!Number.isFinite(file.size) || file.size<=0 || file.size>MAX_IN)
      throw Error("Ukuran foto harus lebih dari 0 dan maksimal 20 MB sebelum diproses.");
    var type=String(file.type||"").toLowerCase();
    if(!["image/jpeg","image/png","image/webp"].includes(type))
      throw Error("Bukti pembayaran harus berupa JPG, PNG, atau WebP.");
    var bytes=new Uint8Array(await file.slice(0,16).arrayBuffer());
    if(!magicMatches(type,bytes))
      throw Error("Isi file tidak sesuai format gambarnya. Gunakan foto asli JPG, PNG, atau WebP.");
    var decoded=await decodeImage(file);
    try{
      var picture=decoded.image;
      var w=Number(picture.width||picture.naturalWidth);
      var h=Number(picture.height||picture.naturalHeight);
      if(!Number.isInteger(w)||!Number.isInteger(h)||w<80||h<80||
         w>12000||h>12000||w*h>MAX_PIXELS)
        throw Error("Resolusi gambar tidak valid atau terlalu besar.");
      var scale=Math.min(1,1600/Math.max(w,h));
      var canvas=document.createElement("canvas");
      canvas.width=Math.max(1,Math.round(w*scale));
      canvas.height=Math.max(1,Math.round(h*scale));
      var ctx=canvas.getContext("2d");
      if(!ctx)throw Error("Pemrosesan gambar tidak tersedia.");
      ctx.fillStyle="#ffffff";
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(picture,0,0,canvas.width,canvas.height);
      var blob=await new Promise(function(resolve,reject){
        canvas.toBlob(function(result){
          if(result)resolve(result);else reject(Error("Foto bukti gagal diproses."));
        },"image/jpeg",0.85);
      });
      canvas.width=1;canvas.height=1;
      if(blob.size<=0||blob.size>MAX_OUT)
        throw Error("Bukti pembayaran terlalu besar setelah diproses (maksimal 5 MB).");
      // Canvas re-encoding excludes original EXIF, including embedded GPS metadata.
      return new File([blob],"bukti-pembayaran.jpg",{type:"image/jpeg"});
    }finally{decoded.close(decoded.image);}
  }
  function wipePrivateState(s) {
    if(!s || typeof s!=="object")return;
    s.member=null;
    s.home={promotions:[]};
    s.bookings=[];
    s.history=[];
    s.notifications=[];
    s.vouchers=[];
    s.points={balance:0,rupiah_value:0,recent:[]};
    s.page="home";
    if(typeof window!=="undefined")window.spgCapturedPaymentProof=null;
    // Public service catalog is retained; no Member identity/transaction data is cached.
  }
  function install() {
    if(typeof window.clearSession==="function" && !window.clearSession.__spgSecure) {
      var oldClear=window.clearSession;
      var safeClear=function(){
        try{var s=typeof state!=="undefined"?state:null;wipePrivateState(s);}
        finally{return oldClear.apply(this,arguments);}
      };
      safeClear.__spgSecure=true;
      window.clearSession=safeClear;
    }
    if(typeof window.saveSession==="function" && !window.saveSession.__spgSecure) {
      var oldSave=window.saveSession;
      var safeSave=function(){
        // All login/register flows reset previous Member state before applying a new session.
        try{var s=typeof state!=="undefined"?state:null;wipePrivateState(s);}
        finally{return oldSave.apply(this,arguments);}
      };
      safeSave.__spgSecure=true;
      window.saveSession=safeSave;
    }
    if(typeof window.addEventListener==="function" && !window.__spgSecurityStorageListener) {
      window.__spgSecurityStorageListener=true;
      window.addEventListener("storage",function(event){
        if(event.key==="spg_member_session" && event.oldValue!==event.newValue) {
          var s;
          try{s=typeof state!=="undefined"?state:null;}catch(_){s=null;}
          wipePrivateState(s);
          // Refresh so each tab rechecks the currently persisted login identity.
          if(window.location&&typeof window.location.reload==="function")
            window.location.reload();
        }
      });
    }
    if(typeof window.uploadPaymentProof==="function" && !window.uploadPaymentProof.__spgSecure) {
      var previousUpload=window.uploadPaymentProof;
      var wrappedUpload=async function(file,bookingId){
        var safe=await secureProof(file);
        return previousUpload.call(this,safe,bookingId);
      };
      wrappedUpload.__spgSecure=true;
      window.uploadPaymentProof=wrappedUpload;
    }
    if(typeof window.rpc==="function" && !window.rpc.__spgSecure) {
      var previousRpc=window.rpc;
      var guardedRpc=async function(name,params,retry) {
        if(!protectedCalls.has(name))
          return previousRpc.apply(this,arguments);
        var s;
        try{s=typeof state!=="undefined"?state:null;}catch(_){s=null;}
        var result=validatePayment(name,params,s);
        if(!result.ok)throw Error(result.reason);
        var key=name+":"+String(params&&(params.p_transaction_id||params.p_booking_id||params.p_voucher_id||""));
        if(pending.has(key))throw Error("Transaksi sedang diproses. Jangan kirim dua kali.");
        pending.add(key);
        try{return await previousRpc.apply(this,arguments);}
        finally{pending.delete(key);}
      };
      guardedRpc.__spgSecure=true;
      window.rpc=guardedRpc;
    }
  }
  window.SPGMemberSecurity=Object.freeze({
    magicMatches:magicMatches,
    validAmount:validAmount,
    validatePayment:validatePayment,
    secureProof:secureProof,
    wipePrivateState:wipePrivateState
  });
  if(document.readyState==="loading")
    document.addEventListener("DOMContentLoaded",install,{once:true});
  else install();
})();