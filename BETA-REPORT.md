# SilkPort Market · Laporan kesiapan beta

## 1. Fitur yang sudah ada

Aplikasi mempertahankan React, Vite, Express dan SQLite. Katalog, favorit, foto produk, moderasi manual, halaman toko dan detail, QRIS simulasi, saldo, Rekber, chat, laporan, refund, penarikan, tiket dan email sudah tersedia. Aturan dana tetap sama. Langsung Bayar selesai saat konfirmasi buyer atau setelah 72 jam sejak pengiriman. Rekber memerlukan rilis admin. Waktu tunggu dispute 30 menit dan batas pelaporan 30 hari untuk Rekber serta 7 hari untuk komplain langsung tetap berlaku.

## 2. Perubahan

- [TongDigi](https://tongdigi.com/) digunakan sebagai referensi pencarian, kategori game dan penemuan produk terbaru. Banner kapal, warna navy, gold dan putih dipertahankan. Produk Game memuat top up, voucher, akun, item dan kategori lain. Katalog menyediakan 20 item per halaman.
- Beranda memakai data produk yang disetujui dan pesanan katalog selesai. Aktivitas terakhir menampilkan nama produk dan tanggal. Penjualan mandiri, pembatalan dan refund tidak dihitung sebagai penjualan katalog. Tidak ada ulasan atau transaksi buatan untuk mengisi bagian kosong.
- Promosi beranda dikelola admin dengan judul dan tautan ke produk yang dipilih. Foto menggunakan thumbnail produk. Pendaftaran seller memakai tiket khusus dan persetujuan manual melalui fitur Tambah seller. Buyer tetap memakai akun lamanya. Admin membuat akun seller terpisah menggunakan username dan email unik.
- Badge verifikasi hanya muncul setelah tindakan admin yang tercatat. Verifikasi email terpisah. Tanggal bergabung dicatat untuk seller baru. Persentase sukses dihitung dari pesanan selesai dibagi seluruh pesanan yang berakhir, termasuk pembatalan dan refund. Estimasi respons memakai selisih pesan pertama buyer dan balasan seller per ruang yang masih tersimpan.
- Status online memerlukan sesi aktif dan aktivitas kurang dari dua menit. Penutupan otomatis setelah 24 jam terpisah dari tutup manual, jadwal dan suspend. Peringatan pada jam ke-23 mengikuti preferensi email, dengan pengingat di dashboard saat sesi tersedia. Login atau aktivitas mengaktifkan kembali toko yang tutup otomatis sesuai jadwal. Pesanan lama tetap dapat diproses ketika toko tutup.
- Seller dapat mengatur durasi, deskripsi, garansi dan stok per variasi. Kosongkan seluruh stok variasi untuk memakai stok bersama. Estimasi pengiriman diisi seller. Produk tanpa estimasi mengarahkan buyer untuk bertanya.
- Rekber memakai pencarian username lengkap, preview penerima dan persetujuan kedua pihak pada tahap masing-masing. Riwayat transaksi, fee dan status dana tersedia di chat. Harga dan biaya dihitung ulang di server.

## 3. Bug yang diperbaiki

- Deskripsi paket Netflix 3 bulan sebelumnya menyebut 1 bulan. Sekarang detail, checkout dan stok mengikuti pilihan. Deskripsi bebas dari seller tetap perlu diperiksa saat moderasi.
- Checkout menolak nominal yang berbeda, stok kosong dan toko tutup. Stok variasi dikembalikan saat refund. Percobaan ulang memakai ID pembelian atau ID top up yang sama selama formulir masih aktif.
- Daftar buyer dan nama transaksi Rekber mandiri tidak lagi dikirim ke katalog publik. Admin dapat memantau chat pesanan, sedangkan lampiran detail pengiriman dibatasi untuk para pihak. Foto katalog tidak lagi memerlukan penyusunan seluruh respons dashboard untuk pemeriksaan izin.
- Simulasi terisolasi dari production. Kategori pada 320 dan 390 piksel diperbaiki setelah audit mendeteksi pemotongan. Navigasi bawah tidak ditumpuk dengan tombol produk, checkout atau ruang chat.

## 4. File

| Area | File |
| --- | --- |
| UI dan navigasi | `src.jsx`, `Beta.jsx`, `beta.css`, `Market.jsx`, `Account.jsx`, `Admin.jsx`, `SellerOrders.jsx` |
| Data dan aturan | `server.mjs`, `transactions.js`, `shopHours.js`, `variants.js`, `limits.js`, `seed.js` |
| Lingkungan | `config.mjs`, `share-preview.mjs`, `beta-local.mjs`, `DEPLOYMENT.md` |
| Pengujian | `settlement.test.mjs`, `local.test.mjs`, `mail.test.mjs`, `ui-audit.mjs`, `deployment.test.mjs` |
| Laporan | `BETA-REPORT.md` |

Tidak ada dependensi baru atau penggantian skema SQL. Data tambahan tersimpan pada dokumen marketplace yang sudah ada. Tidak ditemukan AGENTS.md di workspace.

## 5. Pengujian

Untuk mencoba hasil build terbaru di komputer sendiri, jalankan `node beta-local.mjs` di terminal interaktif dan buka `http://127.0.0.1:3012`. Setiap sesi membuat folder sementara baru dan mencetak password admin acak hanya ke terminal. Hentikan dengan Ctrl+C. Folder data uji tetap ada di direktori sementara. Server yang sudah berjalan di port 3001 memerlukan restart agar backend baru ikut dipakai.

- `npm run test:ui` menguji build, transaksi, 5 halaman tamu, 19 buyer, 12 seller dan 16 admin pada lebar 320, 360, 390, 520, 741, 768, 820, 1024, 1280 dan 1440 piksel di Chrome. Pemeriksaan otomatis mencakup overflow dan posisi elemen utama. Alur utama diuji dengan tindakan pengguna, termasuk pesan, saldo, pengiriman, rilis, laporan, refund, email lokal dan tiket.
- `npm run test:deployment` menguji migrasi, rollback, restart tanpa password bootstrap, cookie aman, penolakan pembayaran simulasi di production dan health check.
- `node share-preview.mjs --test` menguji gerbang demo lokal dengan respons 401 dan 200 tanpa membuka tunnel.
- Database pengujian terpisah. Konfigurasi SQLite lokal dibaca dalam mode read-only untuk dua nilai biaya. Platform 3% dan Rekber Rp5.000 sesuai UI. Top up minimal Rp5.000, biaya simulasi 1%. Pada produk Rp105.000, biaya platform Rp3.150 menghasilkan total langsung Rp108.150 atau Rp113.150 dengan Rekber.

## 6. Sebelum menerima transaksi nyata

1. Provider pembayaran dan kontrak belum tersedia. Konfirmasi skema biaya kepada provider. [Bank Indonesia](https://www.bi.go.id/id/publikasi/ruang-media/cerita-bi/Pages/mdr-qris.aspx) menyatakan MDR QRIS ditanggung merchant. Jangan meneruskan 1% simulasi sebagai MDR kepada konsumen. Integrasikan konfirmasi server, penanganan pembayaran kedaluwarsa, deduplikasi, refund dan rekonsiliasi sebelum mengaktifkan pembayaran.
2. Uji volume, HTTPS, SMTP nyata, pemulihan backup serta batas trafik dan unggahan di staging. Audit browser lokal belum membuktikan kapasitas VPS RAM 4 GB. SQLite masih menyimpan satu dokumen pasar dan browser mengambil pembaruan berkala. Hindari banyak replika.
3. Siapkan prosedur pemeriksaan identitas seller, penarikan manual dan koreksi saldo. Data seller lama tanpa tanggal pendaftaran tidak diberi tanggal perkiraan. Pertahankan pembatasan akses beta dan gunakan data fiktif.
