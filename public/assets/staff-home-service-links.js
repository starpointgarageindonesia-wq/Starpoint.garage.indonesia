/* Starpoint Garage — Home Service notes helper for authenticated staff web.
 * Uses only currently displayed DOM text; no fetch, no location access, no storage.
 */
(function () {
  "use strict";
  if (window.__spgStaffMapsInstalled) return;
  window.__spgStaffMapsInstalled = true;
  var pattern = /Sharelok:\s*(https:\/\/[^\s<>"']+)/gi;
  function allowMap(text) {
    try {
      var url = new URL(String(text).trim());
      if (url.protocol !== "https:" || url.username || url.password || url.port) return "";
      var host = url.hostname.toLowerCase();
      if (host === "maps.app.goo.gl" && url.pathname.length > 1) return url.href;
      if (host === "maps.google.com" || host === "maps.google.co.id") return url.href;
      if ((host === "www.google.com" || host === "google.com" || host === "www.google.co.id") &&
        (url.pathname === "/maps" || url.pathname.indexOf("/maps/") === 0)) return url.href;
      if (host === "maps.apple.com") return url.href;
      if ((host === "www.openstreetmap.org" || host === "openstreetmap.org") &&
        url.pathname === "/") return url.href;
      return "";
    } catch (_) { return ""; }
  }
  function renderText(node) {
    if (!node || !node.parentNode || !node.nodeValue ||
        node.nodeValue.length > 6000 || !/sharelok:/i.test(node.nodeValue)) return false;
    var parent = node.parentElement;
    if (!parent || parent.closest("a,script,style,textarea,option,select,button,[contenteditable]")) return false;
    var source = node.nodeValue, fragment = document.createDocumentFragment();
    var cursor = 0, count = 0, match;
    pattern.lastIndex = 0;
    while ((match = pattern.exec(source)) && count < 12) {
      var href = allowMap(match[1].replace(/[),.;]+$/g, ""));
      if (!href) continue;
      fragment.appendChild(document.createTextNode(source.slice(cursor, match.index) + "Sharelok: "));
      var link = document.createElement("a");
      link.href = href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Buka sharelok di Maps";
      link.setAttribute("aria-label", "Buka lokasi Home Service di Maps");
      link.className = "spg-staff-shareloc";
      link.style.cssText = "display:inline-block;padding:6px 9px;margin:3px 2px;border-radius:8px;border:1px solid #c49b45;color:#f2c967;text-decoration:underline;font-weight:700;";
      fragment.appendChild(link);
      cursor = match.index + match[0].length;
      count++;
    }
    if (!count) return false;
    fragment.appendChild(document.createTextNode(source.slice(cursor)));
    node.parentNode.replaceChild(fragment, node);
    return true;
  }
  function scan(root) {
    if (!root) return;
    var nodes = [];
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    var current, cap = 0;
    while ((current = walker.nextNode()) && cap < 6000) {
      cap++;
      if (current.nodeValue && /sharelok:/i.test(current.nodeValue)) nodes.push(current);
    }
    nodes.forEach(renderText);
  }
  var queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    Promise.resolve().then(function () {
      queued = false;
      scan(document.body);
    });
  }
  function start() {
    scan(document.body);
    if (typeof MutationObserver !== "undefined") {
      var observer = new MutationObserver(schedule);
      observer.observe(document.body, {childList:true,subtree:true,characterData:true});
    }
  }
  window.SPGStaffShareloc = Object.freeze({allowMap:allowMap});
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded",start,{once:true});
  else start();
})();