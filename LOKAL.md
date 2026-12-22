# SilkPort Market lokal

Gunakan Node.js 26 di Windows. Dengan `SILKPORT_LOCAL_QRIS=1` dan `AUTOGOPAY_API_KEY` di `.env`, checkout, rekber dan top up memakai QRIS asli. Jangan mengekspos server lokal ini ke internet. Pencairan dan transfer bank tidak terhubung ke gateway.

Saat pertama dijalankan, database terpisah di `%LOCALAPPDATA%\SilkPortMarket\qris-live` menyalin akun dan produk seller terdaftar. Saldo dan riwayat simulasi tidak ikut. Biarkan server berjalan untuk pemeriksaan status setiap 10 detik. Transaksi yang perlu diperiksa dicatat di log admin. Cocokkan dengan dashboard merchant sebelum mengambil tindakan. Jangan bayar ulang.

## Menjalankan

Di Windows, klik dua kali `Jalankan-SilkPort.cmd`. Setelah build, periksa daftar server SilkPort lokal di port 3000 dan 3001. Ketik Y lalu Enter untuk menggantinya dengan satu server di port 3001. Biarkan terminal terbuka. Launcher membuka beranda setelah API siap.

Buka PowerShell di folder project dan jalankan `npm.cmd start`. Perintah ini membangun frontend dan menjalankan backend. Jika dependensi belum terpasang, jalankan `npm.cmd ci` dahulu. Gunakan `npm.cmd run serve` untuk menjalankan hasil build yang sudah ada. Cukup jalankan satu server pada port 3001.

- Katalog di [SilkPort Market](http://127.0.0.1:3001/)
- Login di [Masuk](http://127.0.0.1:3001/#login)
- Dashboard di [Admin](http://127.0.0.1:3001/#admin)
- Registrasi pembeli di [Daftar](http://127.0.0.1:3001/#register)

Akun admin `cawlye` sudah diinisialisasi di komputer ini. Admin dapat membuka Seller → Tambah seller untuk membuat toko baru atau mengaktifkan login toko bawaan. Pilih toko, isi email dan password. Untuk menguji beberapa akun sekaligus gunakan profil browser terpisah.

Gunakan Ctrl+C untuk menghentikan server yang dijalankan dari terminal. Sesi login berakhir saat server dimatikan atau setelah 12 jam. Buka kembali terminal di folder ini dan jalankan `npm.cmd start` setelah restart komputer.

## Penyimpanan

Database SQLite ada di `%LOCALAPPDATA%\SilkPortMarket\market.sqlite`. Database memuat akun, transaksi, lampiran dan data rekening. File ini tidak termasuk dalam folder project. Cadangkan folder data saat server berhenti. Jangan membagikan database atau file demo yang berisi data transaksi.

Hanya pada inisialisasi pertama, server mengimpor data dari `.market.json` dan `.discussion.jsonl` bila tersedia. Pada mesin baru tanpa database, set variabel lingkungan `SILKPORT_ADMIN_PASSWORD` saat inisialisasi pertama. Mengubah variabel tersebut tidak mengganti password admin yang sudah ada. Gunakan `SILKPORT_EMPTY=1` saat inisialisasi untuk melewati impor dan memakai katalog contoh tanpa transaksi lama.

## Pengembangan

### Email dan akun

Setelah pembaruan dependensi, gunakan `npm.cmd ci` jika memindahkan proyek ke komputer baru. Registrasi buyer membuat sesi dan langsung masuk ke beranda. Email verifikasi bersifat opsional. Seller baru juga menerima tautan verifikasi. Untuk akun yang dibuat sebelumnya, buka **Menu akun → Pengaturan akun → Kirim ulang tautan**. Admin tanpa alamat email dapat mengganti password dari dashboard.

Tanpa konfigurasi SMTP, email disimpan di antrean uji lokal di SQLite. Buka PowerShell di folder proyek dan jalankan perintah berikut dengan alamat akun uji milikmu.

```powershell
npm.cmd run mail:local -- buyer@example.test
```

Buka tautan dari hasil perintah di browser. Jangan bagikan hasilnya. Tautan verifikasi berlaku 24 jam dan tautan reset 30 menit. Penggunaan tautan membatalkan tautan lain dengan tujuan yang sama. Penggantian password memutus seluruh sesi akun. Notifikasi email aktif secara default dan bisa dimatikan di pengaturan akun. Alamat yang belum diverifikasi menerima pemberitahuan ringkas tanpa isi pesan atau detail transaksi. Diskusi Publik hanya memakai penanda di website, termasuk saat ada sebutan username.

Ketika layanan email siap, server dapat membaca **SILKPORT_SMTP_URL**, **SILKPORT_MAIL_FROM** dan **SILKPORT_SITE_URL** dari lingkungan proses. Tidak ada pemuat berkas .env otomatis. Ketiganya harus terisi agar pengiriman nyata aktif. Antrean uji tidak ikut dikirim. Sebelum produksi, verifikasi pengiriman dan penerimaan lewat akun uji di staging, termasuk kegagalan pengiriman dan tautan yang sudah kedaluwarsa.

### Tiket dan informasi pengguna

Buyer dan seller dapat membuka **Menu akun → Tiket bantuan**. Admin membaca, membalas dan menutup tiket di **Tiket bantuan**. Pengguna harus masuk untuk mengirim tiket. Bantuan transaksi tetap diajukan melalui fitur Komplain atau Dispute di chat pesanan. Halaman privasi dan ketentuan layanan merupakan draf untuk versi lokal.

### Menjalankan tes

Jalankan `npm.cmd run dev` dengan backend port 3001 tetap berjalan jika memerlukan pemutakhiran frontend Vite. Jalankan `npm.cmd test` untuk membangun frontend dan menguji alur tiga peran memakai Chrome dan database sementara. Bila lokasi Chrome berbeda, set `CHROME_PATH`.

