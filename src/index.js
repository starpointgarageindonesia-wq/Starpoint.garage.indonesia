// Starpoint Garage Teknisi — web-only proxy with truthful upstream health.
const APP_URL = "https://msvdxyicostwztisvbvl.supabase.co/functions/v1/technician-app/";
const APP_BASE = "/functions/v1/technician-app/";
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
      const result = html.replace('<base href="' + APP_BASE + '">', '<base href="/">');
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
