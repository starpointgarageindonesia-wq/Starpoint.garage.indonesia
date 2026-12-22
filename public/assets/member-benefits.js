/* Starpoint Garage Member — Tahap 3: voucher and point safety + booking UX.
 * Web-only extension; the Supabase member_booking_quote and transactional RPCs
 * remain the only authority for actual discount, point balance, and redemption.
 */
(function () {
  "use strict";

  function parsePoints(input, limit) {
    var raw = String(input == null ? "" : input).trim();
    var max = Number(limit);
    if (!Number.isSafeInteger(max) || max < 0) max = 0;
    if (raw === "") return {ok:true, value:0};
    if (!/^\d{1,12}$/.test(raw)) return {ok:false, value:0, reason:"Point harus berupa angka bulat positif."};
    var n = Number(raw);
    if (!Number.isSafeInteger(n)) return {ok:false, value:0, reason:"Jumlah Point tidak valid."};
    if (n > max) return {ok:false, value:n, reason:"Point yang digunakan melebihi saldo tersedia."};
    return {ok:true, value:n};
  }

  function validateBenefits(detail, now) {
    var points = parsePoints(detail.points, detail.pointMax);
    if (!points.ok) return {ok:false, reason:points.reason};
    var id = String(detail.voucherId || "");
    if (!id) return {ok:true, points:points.value, voucherId:null};
    if (points.value > 0) return {ok:false, reason:"Voucher dan Starpoint Point tidak dapat digunakan bersamaan."};
    if (detail.voucherInOptions === false) return {ok:false, reason:"Voucher ini tidak tersedia untuk booking."};
    var voucher = detail.voucher;
    if (!voucher || voucher.status !== "active" || voucher.reserved_booking_id)
      return {ok:false, reason:"Voucher sudah digunakan, dicadangkan, atau tidak aktif."};
    if (voucher.expires_at) {
      var expiry = Date.parse(voucher.expires_at);
      if (Number.isFinite(expiry) && expiry <= (Number.isFinite(now) ? now : Date.now()))
        return {ok:false, reason:"Masa berlaku voucher sudah berakhir."};
    }
    if (voucher.voucher_type === "free_ala_carte" && !detail.addonId)
      return {ok:false, reason:"Voucher Free Ala Carte memerlukan layanan tambahan Ala Carte."};
    return {ok:true, points:0, voucherId:id};
  }

  function findVoucher(id) {
    if (!id) return null;
    try {
      if (typeof state !== "undefined" && Array.isArray(state.vouchers)) {
        return state.vouchers.find(function(v){return String(v.id)===String(id);}) || null;
      }
    } catch (_) {}
    return null;
  }
  function showMessage(text, warning) {
    var node = document.getElementById("spgBenefitMessage");
    if (!node) return;
    node.textContent = text || "";
    node.style.color = warning ? "#ffc0c7" : "#c4bec3";
    node.setAttribute("role", warning ? "alert" : "status");
  }
  function getSelection() {
    var select = document.getElementById("bkVoucher");
    var input = document.getElementById("bkPoints");
    if (!select || !input) return null;
    return {
      voucherId:select.value,
      voucher:findVoucher(select.value),
      voucherInOptions:Array.from(select.options).some(function(o){return o.value===select.value;}),
      points:input.value,
      pointMax:input.getAttribute("max") || "0",
      addonId:(document.getElementById("bkAddon") || {}).value || ""
    };
  }
  function updateHelp() {
    var data = getSelection();
    if (!data) return;
    var result = validateBenefits(data, Date.now());
    if (!result.ok) {
      showMessage(result.reason, true);
      return;
    }
    if (result.voucherId) {
      var v = data.voucher;
      var explanation = v.voucher_type === "free_ala_carte"
        ? "Free Ala Carte hanya mengurangi harga tambahan yang memenuhi syarat."
        : v.voucher_type === "percent"
          ? "Nilai diskon mengikuti perhitungan voucher dari server."
          : "Potongan voucher akan dihitung ulang dari server.";
      showMessage(explanation + " Voucher tidak bisa digabung dengan Point.", false);
    } else if (result.points > 0) {
      showMessage(result.points + " Point dipilih (1 Point = Rp1.000). Jumlah potongan akhir diperiksa server.", false);
    } else {
      showMessage("Pilih voucher atau Point. Harga dan diskon akhir dikonfirmasi oleh sistem sebelum booking.", false);
    }
  }

  function mountBooking() {
    var select = document.getElementById("bkVoucher");
    var points = document.getElementById("bkPoints");
    if (!select || !points || document.getElementById("spgBenefitMessage")) return;
    var hint = document.getElementById("bkBenefitHint");
    if (!hint || !hint.parentNode) return;
    var node = document.createElement("p");
    node.id = "spgBenefitMessage";
    node.className = "motor-hint";
    node.style.margin = "6px 0 12px";
    node.style.fontSize = "12px";
    node.style.lineHeight = "1.6";
    node.setAttribute("role","status");
    hint.parentNode.insertBefore(node, hint.nextSibling);
    updateHelp();
  }

  function onVoucherChanged(event) {
    if (!event.target || event.target.id !== "bkVoucher") return;
    var points = document.getElementById("bkPoints");
    if (points && event.target.value && points.value !== "0") points.value = "0";
    updateHelp();
    // The app's own onchange executes next and requests a fresh Supabase quote.
  }
  function onPointTyped(event) {
    if (!event.target || event.target.id !== "bkPoints") return;
    var input = event.target;
    var max = Number(input.getAttribute("max")) || 0;
    var raw = input.value;
    var parsed = parsePoints(raw,max);
    if (!parsed.ok) {
      input.value = /^\d+$/.test(raw) && Number(raw) > max ? String(max) : "0";
      showMessage(parsed.reason + " Nilai otomatis disesuaikan.",true);
    }
    var v = document.getElementById("bkVoucher");
    if (v && Number(input.value) > 0 && v.value) v.value = "";
    if (parsed.ok) updateHelp();
    // The app's own oninput executes next and recomputes the voucher/point quote.
  }

  function blockInvalidBooking(event) {
    var button = event.target && event.target.closest && event.target.closest("#bkSave");
    if (!button || button.disabled) return;
    var selection = getSelection();
    if (!selection) return;
    var decision = validateBenefits(selection,Date.now());
    if (decision.ok) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    showMessage(decision.reason,true);
    var badField = selection.voucherId ? document.getElementById("bkVoucher") : document.getElementById("bkPoints");
    if (badField && !badField.disabled) badField.focus();
    if (typeof window.showToast === "function") window.showToast(decision.reason);
  }

  function addRewardButtons() {
    var page = document.getElementById("page");
    if (!page) return;
    var items = page.querySelectorAll("[data-use-voucher]");
    for (var i=0; i<items.length; i++) {
      var base = items[i];
      var id = base.getAttribute("data-use-voucher");
      var v = findVoucher(id);
      if (!v) continue;
      var expired = v.expires_at && Number.isFinite(Date.parse(v.expires_at)) &&
        Date.parse(v.expires_at) <= Date.now();
      if (expired) {
        if (base.getAttribute("data-spg-expired") !== "yes") {
          base.disabled=true;
          base.textContent="Voucher Kedaluwarsa";
          base.setAttribute("data-spg-expired","yes");
        }
        continue;
      }
      if (v.status !== "active" || v.reserved_booking_id) continue;
      if (base.parentNode && base.parentNode.querySelector('[data-spg-booking-voucher="'+id+'"]')) continue;
      var useForBooking = document.createElement("button");
      useForBooking.type="button";
      useForBooking.className="btn btn-dark btn-block";
      useForBooking.style.marginTop="9px";
      useForBooking.setAttribute("data-spg-booking-voucher",id);
      useForBooking.textContent="Pakai untuk Booking Baru";
      base.insertAdjacentElement("afterend",useForBooking);
    }
  }

  function openBookingWithVoucher(event) {
    var button=event.target && event.target.closest && event.target.closest("[data-spg-booking-voucher]");
    if(!button)return;
    event.preventDefault();
    var id=button.getAttribute("data-spg-booking-voucher");
    var v=findVoucher(id);
    if(!v || v.status!=="active" || v.reserved_booking_id ||
      (v.expires_at && Number.isFinite(Date.parse(v.expires_at)) && Date.parse(v.expires_at)<=Date.now())) {
      if(typeof window.showToast==="function")window.showToast("Voucher tidak tersedia untuk booking baru.");
      return;
    }
    if(typeof openBooking!=="function")return;
    openBooking();
    var select=document.getElementById("bkVoucher"),pts=document.getElementById("bkPoints");
    if(!select || !Array.from(select.options).some(function(o){return o.value===id;})) {
      if(typeof window.showToast==="function")window.showToast("Voucher tidak dapat dipakai saat ini.");
      return;
    }
    if(pts)pts.value="0";
    select.value=id;
    select.dispatchEvent(new Event("change",{bubbles:true}));
    updateHelp();
  }

  function initialize() {
    document.addEventListener("change",onVoucherChanged,true);
    document.addEventListener("input",onPointTyped,true);
    document.addEventListener("change",function(e){
      if(e.target && e.target.id==="bkAddon")updateHelp();
    },true);
    document.addEventListener("click",blockInvalidBooking,true);
    document.addEventListener("click",openBookingWithVoucher,true);
    var root=document.getElementById("mainScreen")||document.body;
    var queued=false;
    function renderEnhancements(){queued=false;mountBooking();addRewardButtons();}
    if(root && typeof MutationObserver!=="undefined") {
      var observer=new MutationObserver(function(){
        if(queued)return;queued=true;
        Promise.resolve().then(renderEnhancements);
      });
      observer.observe(root,{childList:true,subtree:true});
    }
    renderEnhancements();
  }

  window.SPGBenefits=Object.freeze({
    parsePoints:parsePoints,
    validateBenefits:validateBenefits
  });
  if(document.readyState==="loading")
    document.addEventListener("DOMContentLoaded",initialize,{once:true});
  else initialize();
})();