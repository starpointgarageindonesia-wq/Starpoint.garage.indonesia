# Starpoint Garage — Sinkronisasi Tiga Portal Web (23 Desember 2026)

**Domain:** `starpointgarage.com` (tombol Member), `owner.starpointgarage.com`, `teknisi.starpointgarage.com`.
**Backend operasional:** Supabase project `msvdxyicostwztisvbvl`. Jangan mengubah database lain dengan nama mirip.

## Backend dan sinkronisasi
- Semua portal terhubung ke Supabase project sama.
- Member booking memakai `member_create_booking_v2`; Owner membaca `owner_bookings` / `owner_home_service_locations`; Teknisi membaca `technician_bookings` / `technician_jobs`.
- Migrasi `spg_member_home_service_structured_sync_20261223` memasang trigger pada `bookings.notes` yang mengisi kolom resmi `is_home_service`, `home_service_address`, `home_service_maps_url`, dan koordinat (jika URL memungkinkan).
- Layanan Home Service masih perlu konfirmasi jangkauan, jadwal, dan biaya kunjungan dari admin; tidak menambahkan biaya otomatis atau membuat DP tanpa persetujuan.

## Notifikasi
- `public.notifications` dan `public.technician_notification_events` tetap menjadi sumber peristiwa.
- `private.spg_push_subscriptions`, `private.spg_push_queue`, dan `private.spg_push_config` menyimpan data Web Push dan kunci privat **di backend**, tidak di browser/GitHub.
- Edge Function `spg-web-push`: `/config` mengirim kunci publik VAPID; `/subscribe` dan `/unsubscribe` memerlukan JWT sah; `/test` memungkinkan tes dengan pembatasan 5 menit; `/deliver` hanya dapat dipanggil dengan token jadwal internal.
- Cron `starpoint-web-push-dispatch` memeriksa antrean tiap menit. Pengiriman melalui protokol Web Push, walaupun tab website ditutup.
- Member memuat `public/assets/spg-push-client-v3.js` (versi asset untuk menghindari cache lama); Owner/Teknisi melayani kode yang setara di `/spg-push-client.js` masing-masing. Izin hanya diminta setelah tombol ditekan. `public/spg-push-sw.js` menangani push dan klik notifikasi.
- Owner dan Teknisi melayani Service Worker masing-masing di domain sendiri (scope tidak lintas subdomain).
- **iPhone/iPad:** buka di Safari → Bagikan → Tambahkan ke Layar Utama → buka dari ikon Layar Utama → tekan **Aktifkan Notifikasi**. Situs tetap web, tidak memakai APK.
- Pengujian API tanpa identitas (VAPID/CORS/penolakan anonim/cron) lulus. Pengujian *delivery* ke perangkat asli masih memerlukan pengguna aktif yang mengizinkan push.

## Audit tanpa perubahan data pelanggan
- Seluruh tabel `public` yang diperiksa memakai RLS.
- Hasil pemeriksaan agregat pada saat audit: transaksi bernilai negatif/overpaid = 0, pekerjaan ganda per booking = 0, booking memadukan voucher dan poin = 0, booking Home Service dengan alamat/Maps kosong = 0.
- Belum ada subscription aktif saat verifikasi; angka awal kiriman adalah 0. Tidak ada customer yang diberi push secara diam-diam.
- Fungsi `SECURITY DEFINER` tetap memerlukan audit individual; **jangan mencabut hak eksekusi semua RPC sekaligus** karena dapat memutus portal.
- Uji Member A/B, Owner/Teknisi, transaksi pembayaran nyata dan audit backup tetap wajib dilakukan dengan akun uji; jangan gunakan akun pelanggan.

## Gerbang rilis
- GitHub `scripts/check-spg-push-api.mjs` memeriksa VAPID, CORS, dan akses anonim.
- GitHub `scripts/check-member-production.mjs` memverifikasi aset Member/Service Worker.
- GitHub `scripts/check-stage8-staff.mjs` harus menemukan script sharelok dan opt-in push **di HTML domain Owner dan Teknisi yang benar-benar tayang**. Perubahan branch GitHub saja bukan bukti Cloudflare sudah deploy.
- Jika salah satu domain masih menyajikan HTML lama, hasilnya **NO-GO**, dan Cloudflare Worker perlu dideploy dari branch yang benar.

## Bukti pengujian kode dan deployment (23 Desember 2026)
- **Member publik:** loader `/member`, tujuh aset frontend, manifest dan Service Worker cocok dengan GitHub; **14 tes Chromium sintetis lulus** pada simulasi HP dan iPad, termasuk booking Home Service, voucher/poin, pekerjaan, notifikasi opt-in, tes dan unsubscribe. [Hasil CI Member](https://github.com/starpointgarageindonesia-wq/Starpoint.garage.indonesia/actions/runs/51260570914).
- **Owner + Teknisi publik:** pemeriksaan `/health`, login Supabase, tombol Web Push, tautan sharelok, Service Worker, dan hash skrip browser sesuai sumber pada kedua domain. [Hasil CI staf](https://github.com/starpointgarageindonesia-wq/Starpoint.garage.indonesia/actions/runs/51260698901).
- **API keamanan push:** kunci publik, CORS, penolakan pendaftaran tanpa akun, penolakan tes notifikasi tanpa akun, dan larangan pemanggilan dispatch tanpa token diuji. [Hasil CI API](https://github.com/starpointgarageindonesia-wq/Starpoint.garage.indonesia/actions/runs/51260840212).
- **Cron:** `starpoint-web-push-dispatch` aktif setiap menit; eksekusi `cron.job_run_details` dan HTTP dari `pg_net` menunjukkan berhasil 200. Data subscription 0 pada pemeriksaan; belum ada pemberitahuan nyata yang dapat dikirim sampai pengguna memilih **Aktifkan Notifikasi** di browser.
- **RLS:** kebijakan RLS SELECT booking/pembayaran dan transaksi memeriksa kepemilikan Member atau peran staf. Notifikasi SELECT dibatasi `user_id=auth.uid()`. Audit spesifik `SECURITY DEFINER` dan uji dua akun sungguhan tetap diperlukan.
- **Batas penerimaan:** Hasil otomatis membuktikan kontrak antarsistem, bukan penerimaan transfer uang nyata, hak akses dua akun di browser, atau pemberitahuan pada perangkat fisik yang sudah menutup browser. Uji end-to-end dengan akun uji tetap wajib.

### Tes notifikasi perangkat
1. Masuk ke web masing-masing role (Member / Owner / Teknisi).
2. Tekan **Aktifkan Notifikasi**, setujui izin browser.
3. Tekan **Tes Notifikasi**, lalu tutup website. Notifikasi akan diproses oleh pengiriman terjadwal; akun hanya boleh menjalankan tes sekali dalam 5 menit.
4. Jika memakai iPhone/iPad, jalankan portal dari ikon yang sudah ditambahkan ke **Layar Utama**, bukan tab Safari biasa.
5. Setelah diterima, uji booking baru → Owner dan Teknisi menerima, konfirmasi → Member menerima, perubahan status pengerjaan dan pembayaran juga tersinkron.
6. Jika satu tahap gagal, gunakan catatan perangkat/permissions dan periksa `spg_push_queue` serta GitHub Actions; jangan menyatakan push selesai pada perangkat sebelum bukti diterima.

## Sumber dan backup kode
- Edge Function: `supabase/functions/spg-web-push/index.ts`; versi live ada di project `msvdxyicostwztisvbvl`.
- Git branches staf: `deploy-owner-spg-2026`, `deploy-teknisi-spg-2026`.
- Migrasi Supabase: `spg_member_home_service_structured_sync_20261223`, `spg_webpush_private_storage_roles_delivery_20261223`, `spg_webpush_dispatch_cron_20261223`, `spg_webpush_technician_booking_confirmation_20261223`, `spg_webpush_auth_test_notification_20261223`.

**Privasi:** Service Worker tidak menyimpan riwayat pekerjaan atau bukti pembayaran untuk akses offline. Subscription memakai endpoint terenkripsi, dan akses pencatatan event dibatasi backend. Periksa kebijakan privasi sebelum peluncuran publik.
