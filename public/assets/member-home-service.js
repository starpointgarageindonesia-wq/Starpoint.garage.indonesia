/* Starpoint Garage Member: Home Service booking extension.
 * Web-only. No external analytics, no third-party code, no silent geolocation.
 * Persists the Home Service address and maps link through the existing p_notes
 * booking field, read by the Member UI's member_create_booking_v2 request.
 */
(function () {
  "use strict";
  var START = "[SPG_HOME_SERVICE]";
  var END = "[/SPG_HOME_SERVICE]";
  var MAX_NOTES = 490;

  function stripGenerated(input) {
    var result = String(input || "");
    var start = result.indexOf(START);
    while (start !== -1) {
      var end = result.indexOf(END, start + START.length);
      if (end === -1) break;
      result = result.slice(0, start) + result.slice(end + END.length);
      start = result.indexOf(START);
    }
    return result.trim();
  }

  function cleanMapLink(value) {
    var valueText = String(value || "").trim();
    if (!valueText || valueText.length > 230) return "";
    if (/^(maps\.app\.goo\.gl|maps\.google\.com|www\.google\.com|www\.google\.co\.id|maps\.apple\.com|www\.openstreetmap\.org)\//i.test(valueText)) {
      valueText = "https://" + valueText;
    }
    try {
      var url = new URL(valueText);
      if (url.protocol !== "https:" || url.username || url.password || url.port) return "";
      var host = url.hostname.toLowerCase();
      if (host === "maps.app.goo.gl" && url.pathname.length > 1) return url.href;
      if (host === "maps.google.com" || host === "maps.google.co.id") return url.href;
      if ((host === "www.google.com" || host === "google.com" || host === "www.google.co.id") &&
          (url.pathname === "/maps" || url.pathname.indexOf("/maps/") === 0)) return url.href;
      if (host === "maps.apple.com") return url.href;
      if ((host === "www.openstreetmap.org" || host === "openstreetmap.org") && url.pathname === "/") return url.href;
      return "";
    } catch (_) { return ""; }
  }

  function makeBookingNotes(mode, address, mapsLink, customerNotes) {
    var base = stripGenerated(customerNotes);
    if (mode !== "home" && mode !== "towing") return base || null;
    var addressText = String(address || "").trim().replace(/\s+/g, " ");
    var map = cleanMapLink(mapsLink);
    if (addressText.length < 12 || addressText.length > 190) throw Error("Isi alamat lengkap Home Service (12–190 karakter).");
    if (!map) throw Error("Masukkan tautan share lokasi Google Maps atau gunakan Lokasi HP.");
    var record = [
      START,
      "Jenis booking: " + (mode === "towing" ? "ANTAR JEMPUT (TOWING)" : "HOME SERVICE"),
      "Alamat: " + addressText,
      "Sharelok: " + map,
      END
    ].join("\n");
    var finalNotes = base ? base + "\n\n" + record : record;
    if (finalNotes.length > MAX_NOTES) throw Error("Alamat, sharelok dan catatan terlalu panjang. Singkat catatan layanan.");
    return finalNotes;
  }

  function transportFee(km, mode) {
    if (mode === "garage") return 0;
    if (!Number.isFinite(km) || km < 0 || km > 40) return null;
    return (km <= 5 ? 0 : km <= 12 ? 10000 : km <= 20 ? 20000 : km <= 30 ? 30000 : 45000) + (mode === "towing" ? 10000 : 0);
  }

  function styleOnce() {
    if (document.getElementById("spgHsStyle")) return;
    var style = document.createElement("style");
    style.id = "spgHsStyle";
    style.textContent = [
      ".spg-hs-panel{margin:14px 0;padding:15px;border:1px solid #393338;border-radius:17px;background:#151416;color:#f6f5f3}",
      ".spg-hs-panel h4{margin:0 0 10px;font-size:15px;font-weight:800}",
      ".spg-hs-switch{display:grid;grid-template-columns:repeat(auto-fit,minmax(105px,1fr));gap:9px;margin:0 0 12px}",
      ".spg-hs-switch label{display:flex;align-items:center;justify-content:center;gap:6px;padding:11px 6px;border:1px solid #4b4348;border-radius:12px;font-weight:700;font-size:12px;cursor:pointer}",
      ".spg-hs-switch label:has(input:checked){background:#3a171c;border-color:#f04454}",
      ".spg-hs-switch input{accent-color:#ef283c}",
      ".spg-hs-fields[hidden],.spg-hs-error[hidden],.spg-hs-preview[hidden]{display:none!important}",
      ".spg-hs-fields label{display:block;margin:11px 0 6px;font-size:13px;font-weight:750}",
      ".spg-hs-fields textarea,.spg-hs-fields input{display:block;width:100%;min-height:46px;border:1px solid #524b51;border-radius:12px;background:#0c0b0d;color:#fff;padding:11px 12px;box-sizing:border-box;font:inherit}",
      ".spg-hs-fields textarea{min-height:82px;resize:vertical}",
      ".spg-hs-actions{display:flex;flex-wrap:wrap;gap:9px;margin:9px 0}",
      ".spg-hs-actions button,.spg-hs-actions a{display:inline-flex;align-items:center;justify-content:center;min-height:42px;border:1px solid #625b62;border-radius:11px;background:#262226;color:#fff;text-decoration:none;padding:8px 11px;font:700 12px system-ui,sans-serif}",
      ".spg-hs-info{margin:9px 0 0;color:#c4babe;font-size:12px;line-height:1.55}",
      ".spg-hs-error{padding:10px;margin:8px 0 0;border:1px solid #d74452;border-radius:10px;color:#ffd4da;background:#471b22;font-size:12px}",
      ".spg-hs-preview{display:inline-block;margin-top:6px;color:#a9d5ff;text-decoration:underline;font-size:12px}"
    ].join("");
    document.head.appendChild(style);
  }

  function mount() {
    var notes = document.getElementById("bkNotes");
    var date = document.getElementById("bkDate");
    if (!notes || !date || document.getElementById("spgHsPanel")) return;
    styleOnce();
    var panel = document.createElement("section");
    panel.className = "spg-hs-panel";
    panel.id = "spgHsPanel";
    panel.setAttribute("aria-label", "Lokasi layanan booking");
    panel.innerHTML =
      '<h4>Lokasi Pengerjaan</h4>' +
      '<div class="spg-hs-switch" role="radiogroup" aria-label="Pilih lokasi pengerjaan">' +
      '<label><input type="radio" name="spgVisitMode" value="garage" checked> Datang ke Outlet</label>' +
      '<label><input type="radio" name="spgVisitMode" value="home"> Home Service</label><label><input type="radio" name="spgVisitMode" value="towing"> Antar Jemput (Towing)</label></div>' +
      '<div class="spg-hs-fields" id="spgHsFields" hidden>' +
      '<label for="spgHsAddress">Alamat lengkap Home Service *</label>' +
      '<textarea id="spgHsAddress" maxlength="190" rows="3" autocomplete="street-address" placeholder="Nama jalan, nomor rumah, kelurahan, kecamatan, kota, patokan lokasi"></textarea>' +
      '<label for="spgHsMap">Share lokasi Google Maps *</label>' +
      '<input id="spgHsMap" inputmode="url" type="url" maxlength="230" placeholder="https://maps.app.goo.gl/...">' +
      '<div class="spg-hs-actions"><button type="button" id="spgHsGeolocate">Gunakan Lokasi HP</button>' +
      '<a href="https://www.google.com/maps/" target="_blank" rel="noopener noreferrer">Buka Google Maps</a></div>' +
      '<a id="spgHsPreview" class="spg-hs-preview" href="#" target="_blank" rel="noopener noreferrer" hidden>Lihat sharelok di peta</a>' +
      '<p class="spg-hs-info" id="spgHsStatus" role="status">Izinkan lokasi HP hanya jika ingin membagikannya. Atau salin tautan sharelok dari Google Maps.</p>' +
      '<p class="spg-hs-info">Biaya transportasi dikonfirmasi admin berdasarkan jarak perjalanan.</p>' +
      '</div><p class="spg-hs-error" id="spgHsError" role="alert" hidden></p>';
    var notesField = notes.closest(".field") || notes.parentElement;
    if (!notesField || !notesField.parentNode) return;
    notesField.parentNode.insertBefore(panel, notesField);

    var radios = panel.querySelectorAll('input[name="spgVisitMode"]');
    var fields = panel.querySelector("#spgHsFields");
    var error = panel.querySelector("#spgHsError");
    function syncMode() {
      var mode = panel.querySelector('input[name="spgVisitMode"]:checked');
      fields.hidden = !mode || mode.value === "garage";
      error.hidden = true;
    }
    radios.forEach(function (radio) { radio.addEventListener("change", syncMode); });
    syncMode();

    var mapInput = panel.querySelector("#spgHsMap");
    var preview = panel.querySelector("#spgHsPreview");
    function updatePreview() {
      var href = cleanMapLink(mapInput.value);
      preview.hidden = !href;
      if (href) preview.href = href;
    }
    mapInput.addEventListener("input", updatePreview);
    panel.querySelector("#spgHsGeolocate").addEventListener("click", function () {
      var status = panel.querySelector("#spgHsStatus");
      if (!navigator.geolocation) {
        status.textContent = "Lokasi HP tidak tersedia. Tempel tautan share lokasi dari Google Maps.";
        return;
      }
      status.textContent = "Meminta izin lokasi HP...";
      navigator.geolocation.getCurrentPosition(function (position) {
        var latitude = position.coords.latitude, longitude = position.coords.longitude;
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
          status.textContent = "Lokasi tidak valid. Tempel sharelok secara manual.";
          return;
        }
        mapInput.value = "https://www.google.com/maps?q=" + latitude.toFixed(6) + "," + longitude.toFixed(6);
        updatePreview();
        status.textContent = "Sharelok HP berhasil diambil. Periksa titik lokasi pada peta sebelum booking.";
      }, function () {
        status.textContent = "Izin lokasi gagal atau ditolak. Tempel tautan Google Maps secara manual.";
      }, {enableHighAccuracy: true, timeout: 12000, maximumAge: 60000});
    });
  }

  function interceptBooking(event) {
    var target = event.target;
    var button = target && target.closest && target.closest("#bkSave");
    if (!button || button.disabled) return;
    var panel = document.getElementById("spgHsPanel");
    var notes = document.getElementById("bkNotes");
    if (!panel || !notes) return;
    var modeRadio = panel.querySelector('input[name="spgVisitMode"]:checked');
    var mode = modeRadio ? modeRadio.value : "garage";
    try {
      var value = makeBookingNotes(mode,
        panel.querySelector("#spgHsAddress").value,
        panel.querySelector("#spgHsMap").value,
        notes.value
      );
      notes.value = value || "";
      panel.querySelector("#spgHsError").hidden = true;
    } catch (error) {
      event.preventDefault();
      event.stopImmediatePropagation();
      var element = panel.querySelector("#spgHsError");
      element.hidden = false;
      element.textContent = error.message || "Periksa alamat dan sharelok Home Service.";
      var address = panel.querySelector("#spgHsAddress");
      var map = panel.querySelector("#spgHsMap");
      if (address.value.trim().length < 12) address.focus();
      else map.focus();
      if (typeof window.showToast === "function") window.showToast(element.textContent);
    }
  }

  function initialize() {
    document.addEventListener("click", interceptBooking, true);
    mount();
    var root = document.getElementById("sheetRoot") || document.body;
    if (root && typeof MutationObserver !== "undefined") {
      var scheduled = false;
      var observer = new MutationObserver(function () {
        if (scheduled) return;
        scheduled = true;
        Promise.resolve().then(function () { scheduled = false; mount(); });
      });
      observer.observe(root, {childList: true, subtree: true});
    }
  }

  window.SPGHomeService = Object.freeze({
    cleanMapLink: cleanMapLink,
    makeBookingNotes: makeBookingNotes,
    stripGenerated: stripGenerated,
    transportFee: transportFee
  });
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", initialize, {once: true});
  else initialize();
})();