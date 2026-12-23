// Starpoint Garage Teknisi — web-only proxy with truthful upstream health.
const APP_URL = "https://msvdxyicostwztisvbvl.supabase.co/functions/v1/technician-app/";
const APP_BASE = "/functions/v1/technician-app/";
// Inline copy of reviewed, read-only Home Service linkifier. No public-CDN dependency.
const STAFF_LINKIFIER = "/* Starpoint Garage — Home Service notes helper for authenticated staff web.\n * Uses only currently displayed DOM text; no fetch, no location access, no storage.\n */\n(function () {\n  \"use strict\";\n  if (window.__spgStaffMapsInstalled) return;\n  window.__spgStaffMapsInstalled = true;\n  var pattern = /Sharelok:\\s*(https:\\/\\/[^\\s<>\"']+)/gi;\n  function allowMap(text) {\n    try {\n      var url = new URL(String(text).trim());\n      if (url.protocol !== \"https:\" || url.username || url.password || url.port) return \"\";\n      var host = url.hostname.toLowerCase();\n      if (host === \"maps.app.goo.gl\" && url.pathname.length > 1) return url.href;\n      if (host === \"maps.google.com\" || host === \"maps.google.co.id\") return url.href;\n      if ((host === \"www.google.com\" || host === \"google.com\" || host === \"www.google.co.id\") &&\n        (url.pathname === \"/maps\" || url.pathname.indexOf(\"/maps/\") === 0)) return url.href;\n      if (host === \"maps.apple.com\") return url.href;\n      if ((host === \"www.openstreetmap.org\" || host === \"openstreetmap.org\") &&\n        url.pathname === \"/\") return url.href;\n      return \"\";\n    } catch (_) { return \"\"; }\n  }\n  function renderText(node) {\n    if (!node || !node.parentNode || !node.nodeValue ||\n        node.nodeValue.length > 6000 || !/sharelok:/i.test(node.nodeValue)) return false;\n    var parent = node.parentElement;\n    if (!parent || parent.closest(\"a,script,style,textarea,option,select,button,[contenteditable]\")) return false;\n    var source = node.nodeValue, fragment = document.createDocumentFragment();\n    var cursor = 0, count = 0, match;\n    pattern.lastIndex = 0;\n    while ((match = pattern.exec(source)) && count < 12) {\n      var href = allowMap(match[1].replace(/[),.;]+$/g, \"\"));\n      if (!href) continue;\n      fragment.appendChild(document.createTextNode(source.slice(cursor, match.index) + \"Sharelok: \"));\n      var link = document.createElement(\"a\");\n      link.href = href;\n      link.target = \"_blank\";\n      link.rel = \"noopener noreferrer\";\n      link.textContent = \"Buka sharelok di Maps\";\n      link.setAttribute(\"aria-label\", \"Buka lokasi Home Service di Maps\");\n      link.className = \"spg-staff-shareloc\";\n      link.style.cssText = \"display:inline-block;padding:6px 9px;margin:3px 2px;border-radius:8px;border:1px solid #c49b45;color:#f2c967;text-decoration:underline;font-weight:700;\";\n      fragment.appendChild(link);\n      cursor = match.index + match[0].length;\n      count++;\n    }\n    if (!count) return false;\n    fragment.appendChild(document.createTextNode(source.slice(cursor)));\n    node.parentNode.replaceChild(fragment, node);\n    return true;\n  }\n  function scan(root) {\n    if (!root) return;\n    var nodes = [];\n    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);\n    var current, cap = 0;\n    while ((current = walker.nextNode()) && cap < 6000) {\n      cap++;\n      if (current.nodeValue && /sharelok:/i.test(current.nodeValue)) nodes.push(current);\n    }\n    nodes.forEach(renderText);\n  }\n  var queued = false;\n  function schedule() {\n    if (queued) return;\n    queued = true;\n    Promise.resolve().then(function () {\n      queued = false;\n      scan(document.body);\n    });\n  }\n  function start() {\n    scan(document.body);\n    if (typeof MutationObserver !== \"undefined\") {\n      var observer = new MutationObserver(schedule);\n      observer.observe(document.body, {childList:true,subtree:true,characterData:true});\n    }\n  }\n  window.SPGStaffShareloc = Object.freeze({allowMap:allowMap});\n  if (document.readyState === \"loading\")\n    document.addEventListener(\"DOMContentLoaded\",start,{once:true});\n  else start();\n})();";
const pageHeaders = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store, no-cache, must-revalidate",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "X-Robots-Tag": "noindex, nofollow, noarchive"
};
const healthHeaders = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};
async function readUpstreamHtml() {
  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(APP_URL, {
      method: "GET", redirect: "follow", cache: "no-store",
      headers: { "Accept": "text/html, text/plain;q=0.9" },
      signal: controller.signal
    });
    if (!response.ok) throw new Error("UPSTREAM_HTTP_ERROR");
    // Supabase Edge Functions can send HTML with text/plain MIME.
    const mime = (response.headers.get("content-type") || "").toLowerCase().split(";")[0].trim();
    if (mime !== "text/html" && mime !== "text/plain") throw new Error("UPSTREAM_INVALID_MIME");
    const html = await response.text();
    if (html.length < 1500 || html.length > 2000000 ||
        !/<html[\s>]/i.test(html) || !/<\/html>/i.test(html) ||
        !/star\s*point|starpoint/i.test(html))
      throw new Error("UPSTREAM_INVALID_HTML");
    return html;
  } finally {
    clearTimeout(deadline);
  }
}
export default {
  async fetch(request) {
    const url = new URL(request.url);
    const health = url.pathname === "/health";
    if (request.method !== "GET" && request.method !== "HEAD")
      return new Response("Method Not Allowed", {
        status: 405, headers: { "Allow": "GET, HEAD", "Cache-Control": "no-store" }
      });
    try {
      const html = await readUpstreamHtml();
      if (health) return new Response(request.method === "HEAD" ? null :
        JSON.stringify({ ok: true, app: "technician-app", upstream: "verified" }), {
          status: 200, headers: healthHeaders
        });
      let result = html.replace('<base href="' + APP_BASE + '">', '<base href="/">');
      // Only linkify displayed Sharelok notes in the staff browser; no data leaves this portal.
      const injection = '<script data-spg-staff-shareloc="v1">' + STAFF_LINKIFIER + '</script>';
      if (/<\/body>/i.test(result)) result = result.replace(/<\/body>/i, injection + '</body>');
      else if (/<\/html>/i.test(result)) result = result.replace(/<\/html>/i, injection + '</html>');
      else result += injection;
      return new Response(request.method === "HEAD" ? null : result, {
        status: 200, headers: pageHeaders
      });
    } catch (_) {
      if (health) return new Response(request.method === "HEAD" ? null :
        JSON.stringify({ ok: false, app: "technician-app", upstream: "unavailable" }), {
          status: 503, headers: healthHeaders
        });
      return new Response(request.method === "HEAD" ? null :
        "Portal Starpoint sedang tidak tersedia. Coba lagi.", {
          status: 502, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" }
        });
    }
  }
};
