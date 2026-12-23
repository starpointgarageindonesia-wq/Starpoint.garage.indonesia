// Starpoint Garage Teknisi — web-only proxy with truthful upstream health.
const APP_URL = "https://msvdxyicostwztisvbvl.supabase.co/functions/v1/technician-app/";
const APP_BASE = "/functions/v1/technician-app/";
// Inline copy of reviewed, read-only Home Service linkifier. No public-CDN dependency.
const STAFF_LINKIFIER = "/* Starpoint Garage — Home Service notes helper for authenticated staff web.\n * Uses only currently displayed DOM text; no fetch, no location access, no storage.\n */\n(function () {\n  \"use strict\";\n  if (window.__spgStaffMapsInstalled) return;\n  window.__spgStaffMapsInstalled = true;\n  var pattern = /Sharelok:\\s*(https:\\/\\/[^\\s<>\"']+)/gi;\n  function allowMap(text) {\n    try {\n      var url = new URL(String(text).trim());\n      if (url.protocol !== \"https:\" || url.username || url.password || url.port) return \"\";\n      var host = url.hostname.toLowerCase();\n      if (host === \"maps.app.goo.gl\" && url.pathname.length > 1) return url.href;\n      if (host === \"maps.google.com\" || host === \"maps.google.co.id\") return url.href;\n      if ((host === \"www.google.com\" || host === \"google.com\" || host === \"www.google.co.id\") &&\n        (url.pathname === \"/maps\" || url.pathname.indexOf(\"/maps/\") === 0)) return url.href;\n      if (host === \"maps.apple.com\") return url.href;\n      if ((host === \"www.openstreetmap.org\" || host === \"openstreetmap.org\") &&\n        url.pathname === \"/\") return url.href;\n      return \"\";\n    } catch (_) { return \"\"; }\n  }\n  function renderText(node) {\n    if (!node || !node.parentNode || !node.nodeValue ||\n        node.nodeValue.length > 6000 || !/sharelok:/i.test(node.nodeValue)) return false;\n    var parent = node.parentElement;\n    if (!parent || parent.closest(\"a,script,style,textarea,option,select,button,[contenteditable]\")) return false;\n    var source = node.nodeValue, fragment = document.createDocumentFragment();\n    var cursor = 0, count = 0, match;\n    pattern.lastIndex = 0;\n    while ((match = pattern.exec(source)) && count < 12) {\n      var href = allowMap(match[1].replace(/[),.;]+$/g, \"\"));\n      if (!href) continue;\n      fragment.appendChild(document.createTextNode(source.slice(cursor, match.index) + \"Sharelok: \"));\n      var link = document.createElement(\"a\");\n      link.href = href;\n      link.target = \"_blank\";\n      link.rel = \"noopener noreferrer\";\n      link.textContent = \"Buka sharelok di Maps\";\n      link.setAttribute(\"aria-label\", \"Buka lokasi Home Service di Maps\");\n      link.className = \"spg-staff-shareloc\";\n      link.style.cssText = \"display:inline-block;padding:6px 9px;margin:3px 2px;border-radius:8px;border:1px solid #c49b45;color:#f2c967;text-decoration:underline;font-weight:700;\";\n      fragment.appendChild(link);\n      cursor = match.index + match[0].length;\n      count++;\n    }\n    if (!count) return false;\n    fragment.appendChild(document.createTextNode(source.slice(cursor)));\n    node.parentNode.replaceChild(fragment, node);\n    return true;\n  }\n  function scan(root) {\n    if (!root) return;\n    var nodes = [];\n    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);\n    var current, cap = 0;\n    while ((current = walker.nextNode()) && cap < 6000) {\n      cap++;\n      if (current.nodeValue && /sharelok:/i.test(current.nodeValue)) nodes.push(current);\n    }\n    nodes.forEach(renderText);\n  }\n  var queued = false;\n  function schedule() {\n    if (queued) return;\n    queued = true;\n    Promise.resolve().then(function () {\n      queued = false;\n      scan(document.body);\n    });\n  }\n  function start() {\n    scan(document.body);\n    if (typeof MutationObserver !== \"undefined\") {\n      var observer = new MutationObserver(schedule);\n      observer.observe(document.body, {childList:true,subtree:true,characterData:true});\n    }\n  }\n  window.SPGStaffShareloc = Object.freeze({allowMap:allowMap});\n  if (document.readyState === \"loading\")\n    document.addEventListener(\"DOMContentLoaded\",start,{once:true});\n  else start();\n})();";
const TECHNICIAN_POS_CSS = "/* POS technician: presentation only */\n#app{max-width:1200px}\nbody{background:#08090b}\n.main .topbar{padding:14px 20px;background:#101114;backdrop-filter:none}\n.main .content{padding:20px;max-width:1160px;margin:auto}\n.main .headline h2{font-size:26px}\n.main .metric,.main .card,.main .account-box{background:#141518;border-color:#303137;border-radius:12px;box-shadow:none}\n.main .metric span{font-size:12px}\n.main .quick{grid-template-columns:1fr 1.5fr;margin:16px 0 24px}\n.main .quick button{min-height:64px}\n.btn-primary{background:#e92335;box-shadow:none}\n.main .nav{width:min(1200px,100%);background:#111216;backdrop-filter:none}\n.main .nav button{font-size:12px;min-height:54px}\n.main .nav button.active{background:#292024;border-radius:10px;color:#ff6975}\n.job-actions,.confirm-actions{flex-wrap:wrap}\n.job-actions button,.confirm-actions .btn,.booking-actions .btn,.catbtn,.paybtn{min-height:44px;font-size:12px}\n.sheet{background:#101114;width:min(1100px,100%);border-radius:18px 18px 0 0}\n.sheet-head{background:#101114}\n.service-option{min-height:54px;border-radius:10px}\n.service-check input{width:22px;height:22px;flex-shrink:0}\n.service-check span,.service-price{font-size:14px}\n.pricebox{background:#1b1c20;border-radius:12px}\n#txSubmit{min-height:52px}\nbutton:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid #ff6975;outline-offset:2px}\n@media(min-width:760px){\n.main .content{padding:24px 28px}\n.main .list{grid-template-columns:repeat(2,minmax(0,1fr))}\n.sheet:has(#txForm){max-height:94dvh;padding:24px}\n#txForm{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:10px 24px;align-items:start}\n#txForm>.form-grid,#txForm>.field:has(#txMotor),#txForm>.field:has(.catgrid),#txForm>.field:has(#serviceList){grid-column:1}\n#txForm>.pricebox{grid-column:2;grid-row:1 / span 2;margin-top:0}\n#txForm>.field:has(.paymethods){grid-column:2;grid-row:3}\n#txForm>.field:has(#payAmount){grid-column:2;grid-row:4}\n#txForm>.field:has(#txNotes),#txSubmit{grid-column:1 / -1}\n#txForm .field{margin:6px 0}\n}\n@media(max-width:430px){.main .content{padding:14px}.main .topbar{padding:12px 14px}.main .nav button{font-size:10px}.job-bottom{flex-wrap:wrap}.job-actions{margin-left:0}.main .metric span{font-size:10px}}\n@media(prefers-reduced-motion:reduce){.scanline,.toast{animation:none;transition:none}}\n.main .quick{grid-template-columns:1fr 1fr}\n.main .quick [data-act=\"newtx\"]{order:-1}\n.main .section-title h3{font-size:19px}\n.main .card h4{margin:0;font-size:16px}\n.main .empty{grid-column:1/-1}\n.main .job .spg-work-block{padding:8px;background:transparent;border:0;margin:0}\n.main .job .spg-work-heading{margin-bottom:6px}\n.main .jobs-seg{margin:12px 0 20px}\n.main .jobs-seg button{min-height:44px}\n.main .searchrow input{min-width:0}\n#txForm .pos-fields,#txForm .pos-payment{min-width:0}\n#txForm .pos-payment{background:#17181c;border:1px solid #303137;border-radius:14px;padding:16px}\n#txForm .pos-payment .pricebox{margin-top:0}\n#txForm .pos-fields .field:first-child{margin-top:0}\n#txForm .service-option:has(input:checked){border-color:#ff6975;background:#2b191e}\n@media(min-width:760px){\n#txForm{grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:24px}\n#txForm .pos-payment{position:sticky;top:65px}\n.main .nav{position:fixed;left:50%;width:min(1200px,100%)}\n}\n@media(max-width:759px){#txForm .pos-payment{margin-top:16px}}\n\n/* POS v3: compact navigation and checkout, preserving original controls */\n.main .quick [data-act=\"newtx\"]{font-size:16px}\n.main .quick [data-act=\"scan\"]{font-size:14px}\n.main .metric strong{font-variant-numeric:tabular-nums}\n.main .job-bottom .price strong,#standardTotal{font-variant-numeric:tabular-nums}\n.main .job-top{flex-wrap:wrap}\n.main .job-top .code{white-space:normal}\n.main .nav button{touch-action:manipulation}\n.main .nav button:active,.btn:active{filter:brightness(.88)}\n#txForm .pos-payment .field input{font-size:16px}\n#txForm .pos-payment #standardTotal{font-size:24px;color:#fff}\n#txForm .pos-payment #txSubmit{width:100%;font-size:15px}\n#txForm .pos-fields .service-list{gap:6px}\n#txForm .pos-fields .service-option{padding:12px}\n.main .scanner{max-width:480px;margin:auto}\n.main .scan-state,.main .manual{max-width:480px;margin-left:auto;margin-right:auto}\n@media(min-width:900px){\n.main .nav{position:fixed;left:max(0px,calc((100vw - 1200px)/2));top:0;bottom:0;transform:none;width:152px;display:flex;flex-direction:column;justify-content:center;gap:8px;padding:12px;border-top:0;border-right:1px solid #303137}\n.main .nav button{flex-direction:row;justify-content:flex-start;padding:12px;gap:10px;text-align:left}\n.main .nav button i{margin:0}\n.main .topbar,.main .content{margin-left:152px}\n.main{padding-bottom:24px}\n}\n@media(max-width:759px){.main .quick{grid-template-columns:1.25fr 1fr}.main .quick button{padding:10px;gap:6px}.main .quick small{font-size:10px}.main .nav{padding-bottom:calc(8px + env(safe-area-inset-bottom))}}\n\n/* POS v4: cashier-first workspace */\n.main .pos-launch{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:0 0 20px}\n.main .pos-launch .btn{min-height:84px;font-size:17px;justify-content:center}\n.main .pos-launch .btn-primary{grid-column:1/-1;min-height:100px;font-size:23px}\n.main .pos-launch .btn .icon-svg{width:26px;height:26px}\n.main .metrics{margin-top:20px}\n.main .metric{padding:12px}\n.main .metric strong{font-size:22px}\n.main .pos-bookings{scroll-margin-top:90px}\n.main .pos-bookings .list{grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))}\n.sheet-wrap:has(#txForm){background:#08090b;align-items:stretch}\n.sheet:has(#txForm){width:100%;max-width:1440px;max-height:none;height:100%;border:0;border-radius:0;margin:auto;overflow:auto}\n.sheet:has(#txForm) .sheet-head{top:0;padding:12px 0;border-bottom:1px solid #303137}\n#txForm .pos-fields .service-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr));gap:10px}\n#txForm .pos-fields .service-option{min-height:90px;display:flex;flex-direction:column;align-items:flex-start;justify-content:space-between}\n#txForm .pos-fields .service-check{width:100%;align-items:flex-start}\n#txForm .pos-fields .service-price{font-size:16px;font-weight:800;padding-left:32px}\n#txForm .pos-payment{padding:20px}\n#txForm .pos-payment #txSubmit{min-height:60px}\n@media(min-width:900px){.main .pos-launch{grid-template-columns:2fr 1fr 1fr}.main .pos-launch .btn-primary{grid-column:auto;min-height:100px}.main .pos-launch .btn{min-height:100px}#txForm{grid-template-columns:minmax(0,1.6fr) minmax(300px,1fr)}}\n\n/* POS v5 — light retail workspace */\n:root{color-scheme:light;--bg:#f3f6fa;--panel:#fff;--panel2:#eef2f7;--line:#dbe2eb;--txt:#17243a;--muted:#53647a;--red:#1769e0;--red2:#1254b6;--shadow:none}\nhtml,body{background:#f3f6fa;color:#17243a}\n.main .topbar,.main .nav,.sheet,.sheet-head,.sheet-wrap:has(#txForm),.auth-card{background:#fff;color:#17243a;border-color:#dbe2eb}\n.main .content{background:#f3f6fa}\n.main .metric,.main .card,.main .account-box,.pricebox,#txForm .pos-payment,.service-option,.hist,.manual,.seg,.empty{background:#fff;color:#17243a;border-color:#dbe2eb;box-shadow:none}\n.main .nav button{color:#52647c}\n.main .nav button.active{background:#e6efff;color:#1459c4}\n.btn-primary,.catbtn.active,.paybtn.active{background:#1769e0;color:white;border-color:#1769e0;box-shadow:none}\n.btn-dark,.btn-ghost,.refresh,.close,.catbtn,.paybtn,.seg button,.staff-pill{background:#eef3f9;color:#243b57;border:1px solid #d5dfeb}\n.seg button.active{background:#dceaff;color:#1459c4}\n.field input,.field select,.field textarea,.searchrow input{background:#fff!important;color:#17243a!important;border-color:#cbd6e4!important}\n.field label,.row span,.sub,.meta,.code,.member-main small,.member-stats span,.hist small,.service-price,.main .metric span,.account-box label{color:#52647c}\n.tag{background:#edf2f8;color:#334a65}\n.badge.pending,.badge.unpaid,.badge.guest{background:#ffe7e9;color:#a61e36}\n.badge.in_progress,.badge.partial{background:#fff0ce;color:#825000}\n.badge.completed,.badge.paid{background:#dcf6e8;color:#14623d}\n.badge.registered{background:#e0ecff;color:#174eaa}\n.notice{background:#fff4db;color:#80520c;border-color:#e9cd8e}\n.main .job-bottom{border-color:#e0e6ef}\n.main .job .spg-work-block{background:#f5f8fc}\n.spg-work-heading,.spg-work-heading strong,.spg-work-step.spg-current .spg-work-label,.spg-work-step.spg-done .spg-work-label{color:#243b57}\n.spg-work-dot{background:#d8e1ed}\n.spg-work-step.spg-current .spg-work-dot{background:#1769e0}\n#txForm .pos-payment #standardTotal{color:#1459c4}\n#txForm .pos-fields .service-option:has(input:checked){background:#e8f1ff;border-color:#1769e0}\n.service-check input{accent-color:#1769e0}\n.main .pos-launch .btn-primary{background:#1769e0}\n.main .pos-launch .btn-dark{background:#fff}\n.main .metric.pending strong{color:#b53b40}.main .metric.progress strong{color:#946000}.main .metric.done strong{color:#16804b}\n.linkbtn{color:#1459c4}\n.auth .brand img,.mini-brand img{background:#101827}\n.main .quick small{color:#52647c}\n.main .nav{box-shadow:0 0 24px #203b6010}\n#txForm .pos-payment{border:1px solid #cbd9ec;background:#f7faff}\n.sheet:has(#txForm) .sheet-head{border-color:#dbe2eb}\n.spg-staff-shareloc{color:#1459c4!important;border-color:#a8c4ef!important}\n\n/* iPad compact density: avoid oversized launch cards and centered sidebar */\n.main .pos-launch{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:0 0 14px}\n.main .pos-launch .btn,.main .pos-launch .btn-primary{flex:0 1 auto;min-height:44px;height:auto;padding:10px 16px;font-size:13px;line-height:1.25;border-radius:8px;white-space:normal}\n.main .pos-launch .btn-primary{font-size:14px}\n.main .headline{margin-bottom:12px}\n.main .headline h2{font-size:22px}\n.main .headline p{font-size:12px}\n.main .metric{padding:10px 12px;border-radius:8px}\n.main .metric strong{font-size:20px}\n.main .metrics{margin-top:12px;gap:8px}\n.main .card{padding:12px;border-radius:10px}\n.main .empty{padding:16px;min-height:0}\n.main .section{margin-top:16px}\n.main .section-title h3{font-size:16px}\n@media(min-width:900px){\n#app{max-width:none}\n.main .nav{left:0;width:148px;top:64px;bottom:0;justify-content:flex-start;padding:16px 10px;gap:4px}\n.main .nav button{min-height:44px;padding:9px 10px;font-size:12px}\n.main .topbar{margin-left:0;min-height:56px;padding:8px 18px;z-index:30}\n.main .content{margin-left:148px;max-width:none;padding:16px 20px}\n.main .list{gap:10px}\n.main .pos-launch .btn,.main .pos-launch .btn-primary{min-height:44px;max-width:240px}\n}\n@media(min-width:760px) and (max-width:899px){.main .content{padding:16px}.main .pos-launch .btn{min-height:44px}}\n@media(max-width:759px){.main .pos-launch .btn,.main .pos-launch .btn-primary{flex:1 1 auto;min-height:44px;padding:10px;font-size:12px}.main .pos-launch .btn-primary{flex-basis:100%}}\n@media(max-width:899px){.main .nav{display:flex;overflow-x:auto;justify-content:flex-start;gap:2px}.main .nav button{flex:1 0 64px;min-width:64px}}@media(min-width:900px){.main .nav{overflow-y:auto}}#page>#txForm{margin-top:12px}#page>.sheet-head{position:static;padding:0 0 10px;background:transparent;border-bottom:1px solid #dbe2eb}#page>#txForm .pos-payment{top:76px}#page>#txForm .pos-fields .service-option{min-height:76px;padding:10px}#page>#txForm .pos-fields .service-price{font-size:14px}@media(min-width:900px){#page>#txForm{grid-template-columns:minmax(0,1.5fr) minmax(260px,1fr);gap:16px}}\n#page>.sheet-head .spg-cashier-scan{min-height:44px;padding:8px 14px;display:inline-flex;align-items:center;gap:8px;font-size:13px;color:#1459c4;background:#e6efff;border:1px solid #bfd3f2;border-radius:8px}#page>.sheet-head .spg-cashier-scan .icon-svg{width:20px;height:20px}";
function simplifyTechnicianHtml(html) {
  // Exact, presentation-only replacements; preserve upstream handlers and IDs.
  const edits = [
    ['>Beranda</button>', '>Kasir</button>'],
    ['<h2>Dashboard</h2><p>Operasional servis hari ini</p>', '<h2>Kasir</h2><p>Transaksi dan pekerjaan hari ini</p>'],
    ['Tambah Transaksi<small style="color:#ffe4e6">Layanan baru</small>', 'Transaksi Baru<small style="color:#ffe4e6">Pilih layanan</small>'],
    ['<form id="txForm"><div class="form-grid">', '<form id="txForm"><div class="pos-fields"><div class="form-grid">'],
    ['<div class="pricebox"><div class="row"><span>Total Harga Standar</span><strong id="standardTotal">', '</div><div class="pos-payment"><div class="pricebox"><div class="row"><span>Total Harga Standar</span><strong id="standardTotal">'],
    ['Konfirmasi & Simpan</button></form>', 'Simpan Transaksi</button></div></form>']
  ];
  // Apply transaction wrapper edits atomically or leave original markup intact.
  for (const [before, after] of edits.slice(0,3)) html=html.replace(before,after);
  const formEdits=edits.slice(3);
  if(formEdits.every(([before])=>html.split(before).length===2)) {
    for(const [before,after] of formEdits) html=html.replace(before,after);
  }
  const start=html.indexOf('<div class="quick"><button class="btn btn-dark" data-act="scan">');
  const end=start<0?-1:html.indexOf('<div class="section">',start);
  if(start>=0&&end>start){
    const launch='<div class="pos-launch"><button class="btn btn-primary" data-act="newtx">+ Transaksi Baru</button><button class="btn btn-dark" data-act="scan">Scan Member</button><button class="btn btn-dark" data-act="jobs">Pekerjaan &amp; Pembayaran</button></div>';
    html=html.slice(0,start)+launch+html.slice(end);
  }
  // Put cashier actions before operational counts, keeping the original live metrics.
  const m=html.indexOf('<div class="metrics">');
  const l=html.indexOf('<div class="pos-launch">');
  if(m>=0&&l>m){const e=html.indexOf('<div class="section">',l);if(e>l)html=html.slice(0,m)+html.slice(l,e)+html.slice(m,l)+html.slice(e);}
  html=html.replace('<h3>Booking</h3>','<h3>Booking Masuk</h3>');
  html=html.replace('content="#050505"','content="#f3f6fa"');
  return html;
}

function separateTechnicianPages(html){
  const nav='<button data-page="jobs">';
  const icon=(path)=>'<i><svg class="icon-svg" viewBox="0 0 24 24">'+path+'</svg></i>';
  const button=(page,label,path)=>'<button data-page="'+page+'">'+icon(path)+label+'</button>';
  const additions=button('cashier','Kasir','<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h3"/>')+button('bookings','Booking','<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18"/>');
  const render="if(state.page==='jobs')p.innerHTML=jobsHTML();";
  html=html.replace(/(<button\s+data-page="dashboard"[^>]*>[\s\S]*?<\/i>)[^<]*(<\/button>)/, '$1Dashboard$2');
  if(!html.includes(nav)||!html.includes(render))return html;
  html=html.replace('>Kasir</button>','>Dashboard</button>').replace('>Beranda</button>','>Dashboard</button>').replace(nav,additions+nav);
  html=html.replace('<h2>Kasir</h2><p>Transaksi dan pekerjaan hari ini</p>','<h2>Dashboard</h2><p>Ringkasan operasional hari ini</p>');
  html=html.replace(render,render+"if(state.page==='cashier')p.innerHTML=cashierHTML();if(state.page==='bookings')p.innerHTML=bookingsHTML();if(state.page==='history')p.innerHTML=historyHTML();");
  html=html.replace('<button data-page="account">',button('history','Riwayat','<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>')+'<button data-page="account">');
  html=html.replace('function dashboardHTML(){',`function cashierHTML(){return '<div class="headline"><div><h2>Kasir</h2><p>Transaksi layanan</p></div></div><div class="pos-launch"><button class="btn btn-primary" data-act="newtx">+ Transaksi Baru</button><button class="btn btn-dark" data-act="scan">Scan Member</button></div><div class="section"><div class="section-title"><h3>Konfirmasi Pembayaran</h3></div><div class="list">'+(confirmationItems().map(confirmationCard).join('')||'<div class="empty">Tidak ada pembayaran menunggu konfirmasi.</div>')+'</div></div>';}
function bookingsHTML(){return '<div class="headline"><div><h2>Booking</h2><p>Reservasi pelanggan</p></div><button class="refresh" data-act="refresh">↻</button></div><div class="list">'+(state.bookings.map(bookingCard).join('')||'<div class="empty">Tidak ada booking aktif.</div>')+'</div>';}
function historyHTML(){return '<div class="headline"><div><h2>Riwayat</h2><p>Pekerjaan selesai yang tersedia</p></div><button class="refresh" data-act="refresh">↻</button></div><div class="list">'+(state.jobs.filter(j=>j.work_status==='completed').map(jobCard).join('')||'<div class="empty">Belum ada pekerjaan selesai.</div>')+'</div>';}
function dashboardHTML(){`);
  html=html.replace('<div class="pos-launch"><button class="btn btn-primary" data-act="newtx">+ Transaksi Baru</button><button class="btn btn-dark" data-act="scan">Scan Member</button><button class="btn btn-dark" data-act="jobs">Pekerjaan &amp; Pembayaran</button></div>','');
  return html;
}
const DASHBOARD_LABEL_FIX = "(function(){function fix(){var nav=document.querySelector('.nav');if(!nav)return;var dash=nav.querySelector('[data-page=\"dashboard\"]');if(dash&&dash.lastChild&&dash.lastChild.nodeType===3&&dash.lastChild.textContent.trim()!=='Dashboard')dash.lastChild.textContent='Dashboard';var page=document.querySelector('#page');if(dash&&dash.classList.contains('active')&&page){var h=page.querySelector('.headline h2');if(h&&h.textContent==='Kasir')h.textContent='Dashboard';}}function start(){fix();var root=document.querySelector('#app');if(root)new MutationObserver(fix).observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();})();";
function phoneMemberSearch(html){
html=html.replace("Kode member manual</label><input id=\"manualQr\" placeholder=\"SPG-M-... atau hasil QR\">","Nomor WhatsApp Member</label><input id=\"manualQr\" type=\"tel\" inputmode=\"tel\" autocomplete=\"tel\" placeholder=\"08xxxxxxxxxx\">");
html=html.replace("if(a==='manualqr')await lookupQr($('#manualQr').value);","if(a==='manualqr')await lookupPhone($('#manualQr').value);");
html=html.replace("function bindPage(){","function bindPage(){const phone=$('#manualQr');if(phone)phone.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();document.querySelector('[data-act=manualqr]').click();}};");
html=html.replace("async function lookupQr(value){","function normalizeMemberPhone(v){let n=String(v||'').replace(/[^0-9]/g,'');if(n.startsWith('62'))n='0'+n.slice(2);else if(n.startsWith('8'))n='0'+n;return n;}\nasync function lookupPhone(value){const q=normalizeMemberPhone(value);const msg=$('#scanMsg');if(!/^08[0-9]{7,12}$/.test(q)){msg.textContent='Masukkan nomor WhatsApp yang valid.';return;}const btn=document.querySelector('[data-act=manualqr]');if(btn)btn.disabled=true;try{msg.textContent='Mencari member…';const matches=new Map();for(const term of [q,'62'+q.slice(1),'+62'+q.slice(1),q.slice(1)]){const d=await rpc('technician_search_members',{p_query:term,p_limit:100});for(const m of d.members||[]){if(normalizeMemberPhone(m.phone)===q)matches.set(m.id,m);}}if(!matches.size){msg.textContent='Member tidak ditemukan.';return;}if(matches.size>1){msg.textContent='Ada beberapa member dengan nomor ini. Pilih melalui menu Member.';return;}stopScanner();msg.textContent='';await openMember(matches.values().next().value.id);}catch(e){msg.textContent=errText(e);}finally{if(btn)btn.disabled=false;}}\nasync function lookupQr(value){");
html=html.replace("Gunakan kode member manual.","Cari member menggunakan nomor WhatsApp.");
html=html.replace("Kamera aktif. Pemindai QR otomatis belum didukung WebView ini; gunakan kode member manual.","Scan QR otomatis tidak didukung browser ini. Cari menggunakan nomor WhatsApp.");
return html;
}
function reuseScannerCamera(html){
html=html.replace("const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:1280}},audio:false});","const stream=await spgCameraStream();if(state.page!=='scan'){stream.getVideoTracks().forEach(t=>t.enabled=false);return;}stream.getVideoTracks().forEach(t=>t.enabled=true);");
html=html.replace("state.scanner.getTracks().forEach(t=>t.stop());state.scanner=null;","state.scanner.getTracks().forEach(t=>t.enabled=false);state.scanner=null;");
html=html.replace("async function startScanner(){","let spgCamera=null,spgCameraPending=null,spgCameraDenied=false;\nasync function spgCameraStream(){if(spgCamera?.getVideoTracks().some(t=>t.readyState==='live'))return spgCamera;if(spgCameraDenied)throw new Error('Izin kamera belum diberikan');if(!spgCameraPending)spgCameraPending=navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:1280}},audio:false}).then(s=>{spgCamera=s;return s;}).catch(e=>{if(e.name==='NotAllowedError')spgCameraDenied=true;throw e;}).finally(()=>{spgCameraPending=null;});return spgCameraPending;}\nfunction spgReleaseCamera(){stopScanner();if(spgCamera){spgCamera.getTracks().forEach(t=>t.stop());spgCamera=null;}}\nwindow.addEventListener('pagehide',spgReleaseCamera);\ndocument.addEventListener('visibilitychange',()=>{if(document.hidden)spgReleaseCamera();});\nasync function startScanner(){");
html=html.replace("if(a==='restartscan'){stopScanner();await startScanner();}","if(a==='restartscan'){spgCameraDenied=false;stopScanner();await startScanner();}");
html=html.replace("if(a==='logout')logout();","if(a==='logout'){spgReleaseCamera();logout();}");
return html;
}
function inlineCashier(html){
html=html.replace("<button data-page=\"scan\"><i><svg class=\"icon-svg\" viewBox=\"0 0 24 24\"><rect x=\"3\" y=\"3\" width=\"7\" height=\"7\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\"/><path d=\"M14 14h3v3h-3zM18 18h3v3h-3zM14 20h2M20 14h1v2\"/></svg></i>Scan QR</button>",'');
html=html.replace('<h2>Scan QR Member</h2><p>Kamera aktif otomatis</p>','<h2>Scan QR Member</h2><p>Scan QR atau cari nomor WhatsApp</p><button class="btn btn-dark" data-act="backcashier">Kembali ke Kasir</button>');
html=html.replace("if(a==='scan')go('scan');","if(a==='scan')go('scan');if(a==='backcashier')go('cashier');");
html=reuseScannerCamera(html);
html=phoneMemberSearch(html);
  const go="if(page==='scan')requestAnimationFrame(()=>startScanner());";
  const sheet="function openSheet(html){";
  const render="if(state.page==='cashier')p.innerHTML=cashierHTML();";
  if(!html.includes(go)||!html.includes(sheet)||!html.includes(render))return html;
  html=html.replace(render,"if(state.page==='cashier'){if(!p.querySelector('#txForm')){p.innerHTML='';openTransaction();}return;}");
  html=html.replace(sheet,sheet+"if(state.page==='cashier'&&html.includes('id=\"txForm\"')){const p=$('#page');p.innerHTML=html;p.querySelector('.sheet-head [data-close]')?.remove();const head=p.querySelector('.sheet-head');if(head){const scan=document.createElement('button');scan.type='button';scan.className='btn btn-dark spg-cashier-scan';scan.innerHTML=ico('qr')+' Scan Member';scan.onclick=()=>go('scan');head.appendChild(scan);}return;}");
  html=html.replace("function closeSheet(){stopScanner();$('#sheetRoot').innerHTML='';}","function closeSheet(){stopScanner();$('#sheetRoot').innerHTML='';if(state.page==='cashier'&&$('#page').querySelector('#txForm'))$('#page').innerHTML='';}");
  return html;
}
const CASHIER_SCAN_FALLBACK = "(function(){function add(){var form=document.querySelector('#txForm');if(!form)return;var head=form.previousElementSibling;if(!head||!head.classList.contains('sheet-head')||head.querySelector('.spg-cashier-scan'))return;var b=document.createElement('button');b.type='button';b.className='btn btn-dark spg-cashier-scan';b.textContent='Scan Member';b.onclick=function(){var n=document.querySelector('.nav [data-page=\"scan\"]');var close=head.querySelector('[data-close]');if(close)close.click();if(n)n.click();else if(typeof go==='function')go('scan');};head.appendChild(b);}function start(){add();new MutationObserver(add).observe(document.body,{childList:true,subtree:true});}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();})();";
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
      let result = inlineCashier(separateTechnicianPages(simplifyTechnicianHtml(html))).replace('<base href="' + APP_BASE + '">', '<base href="/">');
      // Only linkify displayed Sharelok notes in the staff browser; no data leaves this portal.
      const injection = '<style data-spg-technician-pos="v11">' + TECHNICIAN_POS_CSS + '</style>' + '<script data-spg-staff-shareloc="v1">' + STAFF_LINKIFIER + '</script>' + '<script data-spg-dashboard-fix="v8">' + DASHBOARD_LABEL_FIX + '</script>' + '<script data-spg-cashier-scan="v11">' + CASHIER_SCAN_FALLBACK + '</script>';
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
