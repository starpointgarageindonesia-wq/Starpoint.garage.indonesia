# Starpoint Garage — Berita Acara Pengujian Web Terintegrasi
**Tanggal:** 23 Desember 2026 (WIB).
**Portal:** https://starpointgarage.com (tombol Member), https://owner.starpointgarage.com, https://teknisi.starpointgarage.com.
**Project Supabase operasional:** `msvdxyicostwztisvbvl`. Tidak menggunakan APK.

## A. Selesai dan terbukti di project produksi
1. **Data Member dan RLS:** simulasi `authenticated` dua identitas Member melalui `SET LOCAL ROLE authenticated` dan claim sub, di `BEGIN TRANSACTION READ ONLY`. Member B hanya bisa membaca booking sendiri. Booking, pembayaran dan notifikasi Member A tidak terlihat bagi Member B. Semua hasil: `true`, tanpa menampilkan data pelanggan dan diakhiri `ROLLBACK`.
2. **Otorisasi antar peran:** Member ditolak oleh `owner_home_service_locations()`, serta `technician_jobs()` mengembalikan `authorized:false`. Owner sah dapat membaca `owner_bookings()`, `owner_home_service_locations()`, `owner_notifications()`. Teknisi sah dapat membaca `technician_bookings()`, `technician_jobs()`. Hasil semua lulus (transaksi `READ ONLY`, `ROLLBACK`).
3. **Home Service riil di logika backend:** booking QA dibuat sementara lewat `member_create_booking_v2()`, dengan catatan berpenanda `[SPG_HOME_SERVICE]`, alamat lengkap dan URL Google Maps. Trigger produksi mengisi `is_home_service`, `home_service_address`, `home_service_maps_url`, koordinat. **Owner dan Teknisi membaca booking ID sama beserta alamat/URL peta sama** pada fungsi masing-masing. Semua hasil `true`, diakhiri `ROLLBACK`.
4. **Integritas keuangan (audit agregat, tanpa ubah data):** ketidaksesuaian `amount_paid` dan ledger pembayaran = 0; nominal negatif/overpaid = 0; pekerjaan ganda per booking = 0; DP telah dikonfirmasi tetapi belum masuk ledger pekerjaan = 0; duplikasi sumber DP terkonfirmasi = 0; kombinasi voucher dan poin pada booking = 0; booking Home Service dengan lokasi wajib kosong = 0.
5. **Hasil rollback:** booking QA tersisa 0, pekerjaan QA tersisa 0, metadata bukti pembayaran QA tersisa 0; tidak ada transaksi/uang pelanggan diubah.
6. **Push notifikasi:** endpoint `spg-web-push`, pendaftaran yang memvalidasi JWT+role, antrean privat, pemicu notifikasi booking/pembayaran, scheduler setiap menit, VAPID, Service Worker & tombol `Aktifkan Notifikasi` tersedia. Pengujian keamanan API menolak anonim dan dispatch tanpa token. Tidak ada perangkat berlangganan saat audit: **0 subscription, 0 pesan antre**.
7. **Kerahasiaan browser push:** klien sekarang mengikat subscription ke identitas akun dan membersihkannya saat logout/pergantian akun. Pengujian browser sintetik Member HP/iPad mencakup perpindahan akun dan tombol reset, 16 skenario lulus; lihat run GitHub terbaru.

## B. Keterbatasan yang tidak disamarkan
- **Push diterima saat halaman tertutup di HP nyata:** belum terbukti sampai akun yang sah menekan `Aktifkan Notifikasi` dan `Tes Notifikasi` pada perangkatnya. iPhone/iPad perlu membuka portal melalui ikon di Layar Utama.
- **Pembayaran transfer sungguhan dan upload bukti valid:** audit SQL maupun uji dengan metadata pembayaran simulasi bukan bukti dana diterima. Uji penuh tidak dijalankan karena tidak tersedia akun/bukti uji terotorisasi dan upaya membuat metadata pembayaran simulasi di produksi tidak diizinkan pemeriksaan keselamatan.
- **Cloudflare static site dan dua Worker staf:** workflow rilis harus berhasil mengonfirmasi **kode yang benar-benar sedang tayang**, bukan semata GitHub branch. Skrip CI sekarang mencoba ulang beberapa kali selama rollout terbatas, tetapi tetap gagal jika versi publik tidak cocok.
- Hasil `SET LOCAL ROLE` menguji kebijakan database dalam simulasi claim, bukan validasi JWT sungguhan melalui login pelanggan dua perangkat. Pengujian login E2E tetap penting.
- **Backup/restore database dan peninjauan seluruh `SECURITY DEFINER` RPC** belum terverifikasi; jangan klaim 100% final untuk keamanan produksi.

## Hasil rilis publik terakhir yang terverifikasi

- **Member**, `https://starpointgarage.com/member`: [GitHub Actions SUCCESS](https://github.com/starpointgarageindonesia-wq/Starpoint.garage.indonesia/actions/runs/51281638994). Pada eksekusi ulang, tujuh aset publik sesuai hash GitHub dan 16 uji Chromium untuk HP/tablet lulus, termasuk perubahan akun dan opt-in push.
- **Owner dan Teknisi**, `owner.starpointgarage.com` dan `teknisi.starpointgarage.com`: [GitHub Actions SUCCESS](https://github.com/starpointgarageindonesia-wq/Starpoint.garage.indonesia/actions/runs/51281639078). Kedua domain mengirim HTML live dengan helper sharelok dan Web Push versi terbaru, serta `/health` memverifikasi Supabase.
- **API Web Push**: [GitHub Actions SUCCESS](https://github.com/starpointgarageindonesia-wq/Starpoint.garage.indonesia/actions/runs/51260974164); VAPID publik, pendaftaran/tombol tes memerlukan autentikasi, dan dispatch internal ditolak jika tidak berwenang.
- **Cloudflare website utama**: Git-based deployment bawaan berhasil menyajikan versi sumber terbaru. GitHub workflow `.github/workflows/deploy-starpoint-cloudflare.yml` disediakan **hanya untuk manual emergency deploy**, tidak berjalan otomatis agar tidak memicu deployment ganda. Jika digunakan, memerlukan `CLOUDFLARE_API_TOKEN` dan `CLOUDFLARE_ACCOUNT_ID` yang disimpan sebagai GitHub Secrets. Keduanya belum dikonfigurasi pada pemeriksaan pertama, jadi manual emergency deploy saat itu tidak dilakukan.
- **Batasnya:** seluruh penanda SUCCESS di atas membuktikan rilis source dan pengujian sintetik/data production read-only. Bukan bukti push sungguhan diterima HP pelanggan atau bukti pemindahan uang sungguhan.

## C. Langkah penerimaan perangkat (tanpa berbagi password kepada ChatGPT)
1. Masuk melalui tombol Member pada website utama; Owner dan Teknisi masuk ke domainnya sendiri.
2. Tekan **Aktifkan Notifikasi** di ketiga portal. Pada iPhone/iPad, gunakan Bagikan → Tambah ke Layar Utama → buka dari ikon.
3. Tekan **Tes Notifikasi**, lalu tutup halaman. Periksa notifikasi pada perangkat masing-masing; cek status permission bila gagal.
4. Lakukan booking Home Service dengan akun uji yang sah, isi alamat dan sharelok; cek ID booking, alamat, Maps di Pekerjaan Owner dan Teknisi. Status harus berubah pada Member setelah teknisi menyelesaikan pekerjaan.
5. Uji pembayaran dengan metode dan bukti **uji yang sah**, periksa ledger dan status konfirmasi; jangan memproses transfer dana nyata hanya untuk QA.
6. Uji logout dan pergantian akun, lalu pastikan tidak ada notifikasi akun terdahulu pada perangkat bersama.

## D. Bukti GitHub
- Member UI & 16 tes sintetik: workflow `member-release.yml`; cek run terbaru.
- Staff custom-domain & sharelok, hash browser Web Push: workflow `stage8-staff-ops.yml`.
- API VAPID/authorization & worker push event: workflow `spg-web-push-smoke.yml`.
- Audit data produksi dilakukan dengan konektor Supabase yang berwenang, tidak memakai database project lain dan tidak menyimpan rahasia di repository.

**Aturan keputusan:** Lulus untuk kontrak backend, RLS baca, Home Service terstruktur, dan audit agregat. Status **belum FINAL untuk transaksi uang dan push pada perangkat nyata** sebelum penerimaan perangkat dan verifikasi deploy terbaru dilaksanakan.
