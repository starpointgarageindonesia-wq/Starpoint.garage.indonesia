# Starpoint Garage — Member Web Tahap 7: Release & Acceptance

Tanggal: 23 Desember 2026
Lingkungan: https://starpointgarage.com → tombol **Member** (Cloudflare canonical URL `/member`).
Platform: **web** untuk Member, Owner, dan Teknisi. Bukan aplikasi terpasang.

## Pemeriksaan otomatis yang telah lulus

1. Integrasi HTML Member dan Supabase (workflow Check Starpoint Member integration).
2. Validasi Home Service: alamat, sharelok, batasan domain Google Maps/Apple Maps, pencegahan catatan ganda.
3. Voucher dan Starpoint Point: tidak bersamaan, validasi saldo, kedaluwarsa dan Free Ala Carte.
4. Sinkronisasi booking, status pekerjaan, pembayaran, notifikasi dan pemulihan koneksi.
5. Perlindungan browser: nominal tagihan, format bukti transfer, pembersihan data saat ganti akun, transaksi ganda dalam satu tab.
6. Responsivitas dan aksesibilitas: navigasi, formulir HP, dialog, fokus dan promo.
7. Pengujian Chromium sintetis: 4 skenario × 2 viewport (390×844 dan 820×1180) = **8/8 lulus**.
8. Pemeriksaan produksi read-only: tombol Member, pengalihan URL dan enam file fitur di domain publik cocok dengan repository.

Bukti utama: https://github.com/starpointgarageindonesia-wq/Starpoint.garage.indonesia/actions/runs/51213486281
Pengujian integrasi: https://github.com/starpointgarageindonesia-wq/Starpoint.garage.indonesia/actions/runs/51213482524

## Batas verifikasi

**Jangan menyatakan seluruh transaksi produksi telah lolos E2E** hanya dari workflow ini.
Tes Chromium mengintersep semua request Supabase dengan data sintetis, tanpa melakukan booking/pembayaran sungguhan.
Tes publik membaca halaman dan file statis, bukan mencoba login pada akun pelanggan nyata.

Belum dilakukan karena akses langsung ke project Supabase operasional `msvdxyicostwztisvbvl` tidak tersedia:
- Pengujian negatif kepemilikan data: Member A tidak dapat membaca/mengubah data Member B (RLS dan semua SECURITY DEFINER RPC).
- Booking nyata: Member membuat booking Home Service → Owner menerima alamat dan tautan sharelok → Teknisi mendapat tugas → Member melihat status terbaru.
- Pengujian pembayaran nyata: upload bukti ke Storage privat, verifikasi Owner/Teknisi, nominal outstanding, pembayaran parsial, penolakan, refund dan idempotency lintas perangkat.
- Penukaran voucher/poin secara bersamaan dari dua perangkat dan rollback jika booking dibatalkan.
- Pengujian native Safari pada iPhone/iPad (Chromium mensimulasikan viewport, bukan WebKit).
- Kontrol kesiapan rilis: izin akses Owner/Teknisi dan penerimaan pekerjaan pada akun uji masing-masing.

## Penerimaan operasional manual (hanya dengan akun uji dan persetujuan pemilik)

- [ ] Masuk dan keluar di Safari iPhone, Chrome Android dan Safari iPad.
- [ ] Daftar / lupa password tanpa akun ganda; sesi berakhir aman.
- [ ] Booking Garage: pilih motor, layanan, jadwal; Owner/Teknisi menerima pekerjaan yang sama tepat satu kali.
- [ ] Booking Home Service: isi alamat dan sharelok; Owner/Teknisi dapat melihat/membuka tautan peta yang sama.
- [ ] Voucher aktif, expired, Free Ala Carte, poin, dan larangan kombinasi diuji dari dua perangkat.
- [ ] Bayar DP dan pelunasan menggunakan bukti uji; jangan salah menganggap "bukti dikirim" sebagai "lunas".
- [ ] Owner/Teknisi ubah status Belum Dikerjakan → Proses → Selesai; Member tersinkron.
- [ ] Pembatalan, jadwal ulang, dan refund/DP hangus sesuai aturan bisnis.
- [ ] Logout dan pergantian akun membuang data akun sebelumnya dari tampilan.
- [ ] Uji kasus Member A vs Member B untuk semua RPC dan Storage privat.
- [ ] Periksa aksesibilitas, layar kecil, koneksi buruk dan izin lokasi ditolak.

## Aturan rilis ke depan

- Jalankan workflow **Check Starpoint Member integration** dan **Starpoint Member release smoke** untuk perubahan Member.
- Gagal di salah satu pengujian → jangan menyatakan rilis selesai.
- Jangan gunakan project Supabase lain yang sekadar memiliki nama mirip; seluruh aplikasi operasional mengarah ke `msvdxyicostwztisvbvl`.
- Jangan menyimpan kredensial akun uji pelanggan atau service-role key di repository.
- Cek ulang deploy produksi setelah commit, termasuk path canonical `/member`.
- Jika rilis menyebabkan regresi, pulihkan commit GitHub sebelumnya yang diketahui lulus, lalu verifikasi aset publik kembali.

## Artefak pengujian

Workflow browser menyimpan HTML report, screenshot pada kegagalan, dan Playwright trace hingga 7 hari.
