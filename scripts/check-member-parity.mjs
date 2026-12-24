/**
 * Starpoint Garage Member integration smoke test.
 * The website bootloader loads the active Supabase member-app on every visit.
 * Its static fallback remains in GitHub for continuity during an outage.
 *
 * Run: node scripts/check-member-parity.mjs
 * No customer identities, credentials, JWTs, or secret API keys are used.
 */
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import vm from 'node:vm';

const endpoint = process.env.SPG_MEMBER_APP_URL ||
  'https://msvdxyicostwztisvbvl.supabase.co/functions/v1/member-app';
const memberAuth = 'https://msvdxyicostwztisvbvl.supabase.co/functions/v1/member-auth';
const siteOrigin = 'https://starpointgarage.com';
const expectedPhotos = [
  'signature-wash.webp', 'paint-correction.webp', 'deep-detailing.webp',
  'nano-coating-10h.webp', 'full-body-repaint.webp', 'helmet-care.webp',
  'wheel-repaint.webp', 'deep-tar-removal.webp', 'deep-rust-remover.webp',
  'ultimate-degreaser.webp', 'all-in-ala-carte.webp', 'car-care.webp',
];

function ensure(condition, message) {
  if (!condition) throw Error(message);
}
const read = (path) => readFile(resolve(process.cwd(), path), 'utf8');

async function request(url, init = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35000);
  try {
    return await fetch(url, { ...init, signal: controller.signal, redirect: 'error' });
  } finally {
    clearTimeout(timer);
  }
}

async function run() {
  const [home, homeRoot, portal, portalRoot, backup, backupRoot] = await Promise.all([
    read('public/index.html'), read('index.html'),
    read('public/member.html'), read('member.html'),
    read('public/member-backup.html'), read('member-backup.html'),
  ]);
  ensure(home === homeRoot, 'Main website root and published copy differ.');
  ensure(portal === portalRoot, 'Member loader root and published copy differ.');
  ensure(backup === backupRoot, 'Member fallback root and published copy differ.');
  ensure(/class="member-button"[\s\S]{0,260}id="languageToggle"/.test(home),
    'Keep Member button separate, adjacent to language control.');
  ensure(portal.includes(endpoint), 'Member loader has wrong Supabase source.');
  ensure(portal.includes('document.write(page)'), 'Live UI loading is missing.');
  ensure(portal.includes('spg-website-member-deeplink'), 'Member signup deep-link is missing.');
  ensure(portal.includes('member-home-service.js'), 'Member home-service web extension is not mounted.');
  ensure(backup.includes('member-home-service.js'), 'Member backup lacks home-service booking fields.');
  ensure(portal.includes('member-benefits.js') && backup.includes('member-benefits.js'),
    'Voucher and Starpoint Point extension must be loaded by live and fallback Member.');
  ensure(portal.includes('member-work-sync.js') && backup.includes('member-work-sync.js'),
    'Member work status refresh must be loaded in live and fallback.');
  ensure(portal.includes('member-security.js') && backup.includes('member-security.js'),
    'Payment and session security module must be loaded in both Member versions.');
  ensure(portal.includes('member-ux.js') && backup.includes('member-ux.js') &&
         portal.includes('member-ux.css') && backup.includes('member-ux.css'),
    'Member accessibility and responsive design must be loaded in live and backup.');
  ensure(portal.includes('spg-push-client-v5.js') && backup.includes('spg-push-client-v5.js') &&
         portal.includes('spg-member.webmanifest') && backup.includes('spg-member.webmanifest'),
    'Member web push integration must appear in both live and fallback UI.');
  const simpleCss=await read('public/assets/member-simple-v1.css');
  const simpleJs=await read('public/assets/member-simple-v1.js');
  ensure(simpleCss.includes('--spg-simple-red:#f23541') &&
         simpleCss.includes('#mainScreen>.nav button.qr-main') &&
         simpleCss.includes('transform:none!important') &&
         simpleJs.includes('"Aktivitas"') && simpleJs.includes('"Layanan Populer"'),
    'Simplified Member UI contract is incomplete.');
  const pushClient=await read('public/assets/spg-push-client-v5.js');
  const pushSw=await read('public/spg-push-sw.js');
  ensure(pushClient.includes('Notification.requestPermission()') &&
         pushClient.includes('btn.addEventListener("click",toggle)') &&
         pushClient.includes('spg_member_session') &&
         pushSw.includes('addEventListener("push"'),
    'Member browser push must be opt-in and use a real Service Worker.');
  const uxScript=await read('public/assets/member-ux.js');
  const uxStyle=await read('public/assets/member-ux.css');
  ensure(uxScript.includes('enhanceModal') && uxScript.includes('enhancePromo') &&
         uxScript.includes('goTo(page)') && uxStyle.includes('prefers-reduced-motion'),
    'Member must support accessible dialogs, quick booking and reduced-motion browsing.');
  const security=await read('public/assets/member-security.js');
  ensure(security.includes('secureProof') && security.includes('validatePayment') &&
         security.includes('member_submit_booking_payment') &&
         security.includes('member_submit_job_payment'), 'Member payment validation is incomplete.');
  const headers=await read('public/_headers');
  ensure(headers.includes('/member.html') && headers.includes('/member-backup.html') &&
         headers.includes('Cache-Control: no-store') &&
         headers.includes('X-Frame-Options: DENY') &&
         headers.includes('Permissions-Policy: geolocation=(self), camera=(self)'),
    'Security and privacy response headers missing.');
  const workSyncScript=await read('public/assets/member-work-sync.js');
  ensure(workSyncScript.includes('member_bookings') && workSyncScript.includes('member_history') &&
         workSyncScript.includes('member_notifications') && workSyncScript.includes('currentModalOpen()'),
    'Status refresh must use existing protected Supabase RPCs and preserve open sheets.');
  const benefitScript = await read('public/assets/member-benefits.js');
  ensure(benefitScript.includes('validateBenefits') &&
         benefitScript.includes('Gunakan Voucher') &&
         benefitScript.includes('blockInvalidBooking'),
    'Member voucher/point validation and booking shortcut are missing.');
  const homeScript = await read('public/assets/member-home-service.js');
  ensure(homeScript.includes('spgHsAddress') && homeScript.includes('spgHsMap') &&
         homeScript.includes('getCurrentPosition') && !homeScript.includes("rpc('member_create_booking_v2'"),
    'Home Service must use the existing Member booking RPC and notes.');
  ensure(portal.includes('/member-backup.html'), 'Static fallback is not configured.');
  ensure(portal.includes('id="retryLoad"') && portal.includes('id="loadError"'),
    'Visible recovery action is missing from Member loader.');
  ensure(!portal.includes('location.replace(fallback +'),
    'Member loader must not silently switch to an outdated fallback.');
  ensure(portal.includes('mime !== "text/html" && mime !== "text/plain"'),
    'Member loader lacks the Supabase text/plain HTML compatibility fix.');
  ensure(portal.includes('id="savedLoad"') && portal.includes('function openSaved()') &&
         portal.includes('name="spg-ui-source" content="cached-supabase"'),
    'Member verified recovery UI is missing.');
  ensure(backup.includes('spg-ui-source" content="fallback-snapshot"') &&
         backup.includes('spg-backup-banner-script'),
    'Backup must clearly identify itself as a legacy snapshot.');
  ensure(!/sb_secret_|service[_-]?role.{0,12}[:=]/i.test(portal),
    'Do not expose a privileged API key in public website.');
  ensure(backup.includes('id="authScreen"') && backup.includes('id="mainScreen"'),
    'Static Member fallback lacks login or dashboard.');

  for (const file of expectedPhotos) {
    ensure(portal.includes('/assets/app-services/' + file),
      'Bootloader image mapping missing: ' + file);
    const bytes = await readFile(resolve('public/assets/app-services', file));
    ensure(bytes.length > 1000 && bytes.toString('ascii', 0, 4) === 'RIFF',
      'WebP catalog asset is missing or corrupt: ' + file);
  }

  const scripts = [...portal.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
  ensure(scripts.length === 1, 'Expected one bootloader script.');
  const boot = scripts[0][1];
  new vm.Script(boot, { filename: 'member-loader.js' });
  const first = boot.indexOf('var endpoint =');
  const last = boot.indexOf('var originalFallback =');
  ensure(first >= 0 && last > first, 'Member UI transformer could not be located.');
  const testStore = new Map();
  const localStorage = {
    getItem: (key) => testStore.get(key) ?? null,
    setItem: (key, val) => testStore.set(key, String(val)),
    removeItem: (key) => testStore.delete(key),
  };
  const {prepare, getLastVerified, saveVerified} = vm.runInNewContext(
    '(function(){' + boot.slice(first, last) +
    '\nreturn {prepare, getLastVerified, saveVerified};})()',
    {localStorage},
  );
  for (const invalid of ['{"error":"unavailable"}', '<html><body>not Starpoint</body></html>']) {
    let rejected = false;
    try { prepare(invalid); } catch { rejected = true; }
    ensure(rejected, 'Member loader accepted an invalid response body.');
  }

  const response = await request(endpoint, {
    headers: { Accept: 'text/html', Origin: siteOrigin },
    cache: 'no-store',
  });
  ensure(response.ok, 'Supabase member-app unavailable: HTTP ' + response.status);
  const mime = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const cors = response.headers.get('access-control-allow-origin');
  console.log('Member UI response: HTTP', response.status, 'MIME:', mime || 'missing',
              'CORS:', cors || 'missing');
  ensure(mime === 'text/html' || mime === 'text/plain',
    'Member UI returned unexpected MIME: ' + (mime || 'missing'));
  ensure(cors === '*' || cors === siteOrigin,
    'Browser CORS access to member-app is not allowed (CORS: '+(cors||'missing')+').');
  const remote = await response.text();
  ensure(/^\s*<!doctype html[\s>]/i.test(remote),
    'Supabase member-app returned a non-HTML body.');
  const rendered = prepare(remote);
  saveVerified(rendered);
  ensure(getLastVerified()?.html === rendered,
    'Verified Member UI is not recoverable from local storage.');
  const saved = JSON.parse(testStore.get('spg_member_verified_ui_v1'));
  testStore.set('spg_member_verified_ui_v1',
    JSON.stringify({...saved, savedAt: Date.now() - 4 * 24 * 60 * 60 * 1000}));
  ensure(getLastVerified() === null,
    'Expired Member UI must not be offered for recovery.');
  testStore.set('spg_member_verified_ui_v1',
    JSON.stringify({...saved, html: '<!doctype html><html>fake</html>'}));
  ensure(getLastVerified() === null,
    'Invalid cached Member HTML must be rejected.');
  saveVerified(rendered);

  ensure(rendered.includes('<base href="/">'), 'Website base URL rewriting failed.');
  ensure(rendered.includes('spg-live-member-web-fixes'), 'Browser-safe header CSS missing.');
  ensure(rendered.includes('spg-website-member-deeplink'), 'Registration deep-link injection failed.');
  ensure(rendered.includes('src="/assets/member-home-service.js"'),
    'Live Member did not load Home Service booking controls.');
  ensure(rendered.includes('src="/assets/member-benefits.js?v=20261224-sync-off-v2"'),
    'Live Member did not load voucher/point protection.');
  ensure(rendered.includes('src="/assets/member-work-sync.js?v=20261224-sync-off-v2"') && rendered.includes('spg-hide-legacy-sync-v2'),
    'Live Member did not load status synchronization.');
  ensure(rendered.includes('src="/assets/member-security.js"'),
    'Live Member did not load payment protection.');
  ensure(rendered.includes('src="/assets/member-ux.js"') &&
         rendered.includes('href="/assets/member-ux.css"'),
    'Live Member did not load responsive UX and accessibility improvements.');
  ensure(rendered.includes('src="/assets/member-simple-v1.js"') &&
         rendered.includes('href="/assets/member-simple-v1.css?v=20261224-sync-off-v2"'),
    'Live Member did not load the simplified visual layer.');
  ensure(rendered.includes('src="/assets/spg-push-client-v5.js"') &&
         rendered.includes('href="/spg-member.webmanifest"'),
    'Live Member did not load opt-in browser push notification controls.');
  ensure(rendered.includes('id="authScreen"') && rendered.includes('id="mainScreen"'),
    'Live Member login or dashboard missing.');
  ensure(rendered.includes('/rest/v1/rpc/'), 'Member Supabase RPC requests not found.');
  ensure(rendered.includes('/functions/v1/member-auth'),
    'Member authentication endpoint missing.');
  // Cireng Indi-style product contract: new UI releases must not silently
  // drop core Member booking, payment, reward, or history integration.
  const requiredMemberFlows = {
    bookingQuote: 'member_booking_quote',
    bookingCreate: 'member_create_booking_v2',
    voucher: 'member_vouchers',
    points: 'member_points',
    voucherUse: 'member_use_voucher',
    pointRedemption: 'member_redeem_points',
    payment: 'member_submit_job_payment',
    workHistory: 'member_history',
    notifications: 'member_notifications',
  };
  for (const [feature, marker] of Object.entries(requiredMemberFlows)) {
    ensure(rendered.includes(marker),
      'Member feature contract missing: ' + feature + ' (' + marker + ')');
  }
  ensure(rendered.length < 350000,
    'Website optimization failed: images might still be embedded in HTML.');

  for (const file of expectedPhotos) {
    ensure(rendered.includes('/assets/app-services/' + file),
      'Live Member output has no local image reference: ' + file);
  }
  const embeddedScripts = [...rendered.matchAll(/<script(?:\s+[^>]*)?>([\s\S]*?)<\/script>/gi)];
  for (const [i, script] of embeddedScripts.entries()) {
    if (script[1].trim()) new vm.Script(script[1], { filename: 'member-live-inline-' + i + '.js' });
  }

  const preflight = await request(memberAuth, {
    method: 'OPTIONS',
    headers: {
      Origin: siteOrigin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type,apikey,authorization',
    },
  });
  ensure(preflight.ok, 'Member Auth CORS preflight failed: HTTP ' + preflight.status);
  ensure(preflight.headers.get('access-control-allow-origin') === siteOrigin,
    'Member Auth does not accept starpointgarage.com origin.');

  console.log('PASS: GitHub home, Member loader and fallback copies match.');
  console.log('PASS: 12 Member catalog photos available in WebP.');
  console.log('PASS: Supabase Member UI loads, transforms and compiles (text/html or text/plain).');
  console.log('PASS: Invalid upstream bodies are rejected and fallback is explicitly labeled.');
  console.log('PASS: Cireng-style trusted UI cache, expiry checks and rejection of tampered cache.');
  console.log('PASS: Supabase Member Auth allows the website origin.');
  console.log('PASS: Member website uses the active Starpoint Supabase APIs.');
  console.log('PASS: Booking, payments, vouchers, points, notifications, and history contracts remain present.');
}

run().catch((error) => {
  console.error('FAIL:', error?.message || error);
  process.exitCode = 1;
});
