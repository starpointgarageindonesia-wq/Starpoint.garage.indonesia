# Tahap 8 — Pemeriksaan Operasional Member, Owner, dan Teknisi

**Tanggal:** 23 Desember 2026. **Platform:** seluruh akses menggunakan website, bukan APK. **Domain Member:** \`https://starpointgarage.com\` → tombol **Member**. **Owner:** \`https://owner.starpointgarage.com\`. **Teknisi:** \`https://teknisi.starpointgarage.com\` (kedua domain pernah mengembalikan pemeriksaan \`/health\` terverifikasi melalui GitHub Actions).

## Ringkasan: apa yang sudah diuji

- Pengujian Tahap 7: delapan simulasi Chromium HP/iPad lulus dengan booking, Home Service, voucher/point, status dan navigasi; data simulasi, bukan transaksi produksi.
- Domain utama Member dan enam aset web berhasil dicocokkan dengan kode di GitHub.
- Kode Worker Owner dan Teknisi telah diperbarui: \`/health\` memeriksa HTML Supabase, tidak lagi hanya menjawab \`ok:true\` tanpa mengecek backend.
- Keduanya memiliki peningkatan DOM-only untuk catatan bertanda \`Sharelok: https://...\`, menghasilkan tautan aman \`Buka sharelok di Maps\`. Ini hanya terjadi bila **catatan booking telah ditampilkan oleh backend di halaman staf**; tidak dapat memperbaiki catatan yang tidak dikirim atau disembunyikan oleh RPC. Tes Chromium berbasis fixture lulus 12/12 (HP dan iPad).
- Workflow \`.github/workflows/stage8-staff-ops.yml\` menguji perilaku Worker (upstream sehat, HTTP 503, MIME rusak, gangguan jaringan), sumber backend yang sama, serta membaca halaman login asli \`owner-app\` dan \`technician-app\` tanpa login/ubah data. Workflow memiliki jadwal tiap 6 jam; tetap periksa apakah GitHub Actions berjalan.
- Perubahan branch bukan jaminan sudah terpasang di Cloudflare. Selain \`/health\`, pengujian Stage 8 juga mengecek apakah helper sharelok baru benar-benar terdapat pada HTML domain staf.

## Status deployment aktual (23 Desember 2026)

- **Member:** 12/12 pengujian Chromium sintetis pada HP/iPad lulus; file website utama terverifikasi.
- **Owner:** `https://owner.starpointgarage.com/health` menghasilkan status backend terverifikasi; HTML publik Owner sudah menyertakan helper `data-spg-staff-shareloc="v1"`.
- **Teknisi:** `https://teknisi.starpointgarage.com/health` menghasilkan status backend terverifikasi, **tetapi HTML publik belum memuat helper sharelok terbaru** walaupun branch `deploy-teknisi-spg-2026` sudah diperbarui (commit `b527a682211034f836b2239ff74825b5c245b789`).
- **Go/No-Go:** NO-GO untuk finalisasi Home Service lintas tiga portal hingga deployment Teknisi telah diperbarui dan transaksi percobaan membuktikan alamat/sharelok dibaca staf.
- **Bukti:** GitHub Actions `https://github.com/starpointgarageindonesia-wq/Starpoint.garage.indonesia/actions/runs/51217634814` menandai perbedaan deployment sebagai kegagalan rilis, bukan menyembunyikannya.

**Tindakan pada Cloudflare:** cari Worker `teknisi`, periksa konfigurasi Git source/branch `deploy-teknisi-spg-2026`, lalu pastikan deployment terbaru memuat perubahan `src/index.js` pada commit tersebut atau versi sesudahnya. Verifikasi halaman web tanpa login berisi marker `data-spg-staff-shareloc="v1"` dan `/health` menampilkan `"upstream":"verified"`. Jika Worker tidak terhubung otomatis ke GitHub, lakukan deploy melalui workflow Cloudflare yang telah diotorisasi pemilik. Jangan menempelkan token Cloudflare ke chat atau repository.

## Hambatan kritis

Akses Supabase yang terhubung ke chat ini **tidak berwenang** mengelola project operasi yang dituju ketiga web portal, \`msvdxyicostwztisvbvl\`. Project berbeda bernama \`starpoint-garage-production\` dengan ID \`lscwmlxsvmakhnzknvrr\` **bukan** bukti atau pengganti project tersebut. Tidak ada query perubahan ataupun migrasi yang dilakukan.

**Jangan mengklaim transaksi produksi, keamanan antar akun, atau sinkronisasi lengkap telah lulus** sampai benar-benar diuji.

## Audit database (read-only)

1. Buka Dashboard Supabase dan **verifikasi project ID di URL: \`msvdxyicostwztisvbvl\`**.
2. Siapkan cadangan dan pastikan fasilitas pemulihan database sesuai paket layanan; salinan source GitHub **bukan** backup data pelanggan.
3. Jalankan **hanya pembacaan** yang tersedia di \`ops/stage8-supabase-security-audit.sql\` melalui SQL Editor project yang benar. Review RLS pada semua tabel \`public\`, \`SECURITY DEFINER\` untuk semua RPC sensitif, \`GRANT EXECUTE\`, view berprivilege, dan bucket bukti transfer.
4. Jika terdapat celah, buat patch migrasi setelah memeriksa skema riil dan membuat cadangan. **Jangan menyalin kebijakan RLS generik** tanpa memahami ownership Member, Owner, dan Teknisi.
5. Untuk uji Member A vs Member B gunakan akun uji berbeda dan request terbatas. Pastikan A tidak dapat mengambil profile, kendaraan, booking, history, poin, voucher, bukti pembayaran, atau perubahan milik B, baik dengan mengganti ID di request maupun lewat Storage. Pastikan staf hanya memiliki izin sesuai perannya.

Dokumentasi referensi: https://supabase.com/docs/guides/database/postgres/row-level-security dan https://supabase.com/docs/guides/storage/security/access-control.

## Skenario penerimaan lintas peran (tidak dilaksanakan tanpa akun uji + izin)

| ID | Langkah dengan data uji | Bukti yang harus ada | Status |
| --- | --- | --- | --- |
| O01 | Member login web → keluar → akun Member B login | Profil/history/booking A tidak terlihat di B | Perlu uji produksi |
| O02 | Member booking di Garage | Booking ID sama terlihat di Owner, lalu Teknisi; slot hanya dikurangi satu kali | Perlu uji produksi |
| O03 | Member booking Home Service, mengisi alamat lengkap + sharelok | \`p_notes\` tersimpan; **Owner dan Teknisi benar-benar menampilkan alamat serta tombol Maps**. Jika catatan tidak dikembalikan pada RPC staf, fitur **belum siap** | Perlu uji produksi |
| O04 | Booking Home Service area di luar jangkauan / jadwal penuh | Admin mengonfirmasi kelayakan dan biaya kunjungan **sebelum meminta DP**; tidak otomatis menerima pekerjaan | Perlu uji produksi |
| O05 | Owner menerima booking dan menugaskan Teknisi | Perubahan penugasan dan jadwal terlihat pada semua web | Perlu uji produksi |
| O06 | Teknisi update Belum Dikerjakan → Proses → Selesai | Member memuat status baru, tidak mengganti status pembayaran | Perlu uji produksi |
| O07 | Member bayar DP manual + upload bukti | Bukti menunggu verifikasi; saldo tidak otomatis dihitung lunas sebelum disahkan | Perlu uji produksi |
| O08 | Owner mengonfirmasi/menolak DP, lalu pelunasan | Histori ledger dan nominal terbayar persis satu kali, saldo tidak negatif | Perlu uji produksi |
| O09 | Voucher 10%, Free Ala Carte, poin; dua browser mengirim bersamaan | Tidak bisa menggabungkan voucher dan poin; sekali redeem; rollback jika pembatalan valid | Perlu uji produksi |
| O10 | Jadwal ulang dan batal dengan DP hangus sesuai kebijakan | Tidak ada double-slot, riwayat dan laporan kas akurat | Perlu uji produksi |
| O11 | Login/booking pada Safari iPhone dan iPad | Visual, keyboard, Maps dan izin lokasi berfungsi; tidak hanya simulasi Chromium | Perlu uji perangkat |
| O12 | Putuskan koneksi / Supabase gangguan | Status lama diberi peringatan; tidak ada transaksi palsu atau duplikasi | Perlu uji produksi |
| O13 | Periksa cross-role IDOR/RLS dengan Member A/B dan Teknisi lain | 403/404/no-row untuk resource yang bukan miliknya sesuai policy | Perlu uji produksi |
| O14 | Restore backup ke lingkungan terpisah | Pemulihan booking, pembayaran, dan ledger diverifikasi dengan akun uji | Perlu persiapan backup |

**Penting:** halaman Booking umum di website utama saat ini mengirim permintaan ke WhatsApp, bukan otomatis mencatat booking di database Member. Alur ini harus dibedakan dengan booking login Member agar tidak menimbulkan dua sumber kebenaran.

## Aturan keputusan operasional

**Lulus terbatas:** source website, loading, aset, proteksi browser, dan health check selesai diperiksa.

**Belum boleh dinyatakan final:** bila O03, O07–O09, O13, atau uji pemulihan belum lulus. Kegagalan menampilkan alamat Home Service pada Owner/Teknisi merupakan **release blocker** meskipun tombol booking Member sukses.

**Go-live:** hanya setelah uji transaksi terisolasi dan keamanan produksi didokumentasikan, fungsi keuangan Owner akurat, serta jangkauan dan biaya Home Service telah disetujui Owner.

## SOP jika terjadi gangguan

1. Cek run terbaru GitHub Actions: \`member-parity.yml\`, \`member-release.yml\`, \`stage8-staff-ops.yml\`.
2. Cek \`/health\` pada domain Owner dan domain Teknisi yang benar; nilai \`ok:true\` hanya valid bila \`upstream:"verified"\`.
3. Jika API Supabase sedang bermasalah, **hentikan sementara konfirmasi/pelunasan** agar tidak menimbulkan transaksi ganda, lalu cocokkan catatan pembayaran setelah layanan pulih.
4. Jangan otomatis mengganti transaksi atau menghapus catatan; simpan audit log dan bukti.
5. Jika kerusakan hanya pada kode HTML, rollback ke commit website terakhir yang lulus dan pastikan aset publik cocok. Jika data rusak, gunakan prosedur pemulihan database, bukan rollback kode Git.
6. Verifikasi ulang O02–O09 setelah pemulihan.

## Tidak termasuk dan tidak dilakukan

- Tidak menggunakan TinyFish, APK, atau Google Play.
- Tidak mengubah saldo kas, transaksi, RLS, voucher, poin, atau data Member nyata.
- Tidak membuat booking, mengambil lokasi pengguna, atau mengirim pembayaran produksi.
- Tidak menganggap \`starpoint-garage-production\` yang terhubung sebagai database operasional tanpa kesesuaian ID.
