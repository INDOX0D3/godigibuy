# SilkPort Market | Audit pra-rilis

**20 Desember 2026 — tunda peluncuran publik dengan uang asli.** Demo lokal bisa dilakukan dengan akun dan data fiktif. Tidak ada deployment dalam audit ini.

## Penghalang peluncuran

| Area | Temuan | Kriteria siap rilis |
| --- | --- | --- |
| Pembayaran | QRIS checkout, rekber dan top up masih simulasi. src.jsx membuat kode demo dan transactions.js langsung mencatat pembayaran lokal. | Uji integrasi penyedia pembayaran. Kredit saldo dan pesanan harus menunggu verifikasi pembayaran. Uji batal, gagal, kedaluwarsa, pemberitahuan ganda, dan rekonsiliasi nominal. |
| Withdraw | Konfirmasi admin mengubah status di aplikasi. Pencatatan lokal belum membuktikan transfer bank telah terjadi. | Untuk transfer manual, cocokkan mutasi, catat referensi transfer unik dan uji penanganan transfer gagal serta pembayaran ganda. Pastikan saldo dan audit log cocok. |
| Lingkungan produksi | server.mjs melayani localhost. Sesi ada di memori dan hilang saat restart. Instalasi awal memuat katalog contoh atau mengimpor data lokal. | Siapkan staging terpisah, domain dan HTTPS, konfigurasi asal permintaan, kredensial baru, dan database bersih. Verifikasi akun, produk, saldo awal serta perilaku sesudah restart. Pisahkan seluruh saldo simulasi dari produksi. |
| Pemulihan | Uji snapshot lokal lolos. Belum ada bukti backup terjadwal, pemulihan layanan di server tujuan atau uji rollback. | Pulihkan salinan terpisah di staging. Cocokkan saldo, pesanan, akun, lampiran dan antrean withdraw. Catat waktu pemulihan, petugas penanggung jawab dan langkah pembatalan rilis. |

## Kekurangan fitur dan operasional

- **Akun dan dukungan** — verifikasi email opsional, penggantian dan reset password serta tiket bantuan sudah tersedia di versi lokal. Uji pengiriman SMTP nyata dan siapkan kanal bantuan untuk pengguna yang kehilangan akses email.
- **Pesanan** — chat pribadi, pesanan, komplain, dispute dan tiket memakai antrean email. Diskusi Publik hanya menampilkan notifikasi di website. Tetapkan petugas pemantau antrean dan penanganan pesanan saat salah satu akun disuspend.
- **Koreksi saldo** — alasan, konfirmasi dan audit log sudah tersedia. Untuk uang asli, evaluasi batas koreksi dan persetujuan petugas kedua.
- **Informasi pembeli** — draf privasi dan ketentuan tersedia dari footer serta registrasi. Tinjau isinya sebelum produksi.
- **Kapasitas** — data marketplace masih disimpan sebagai satu dokumen JSON di SQLite. Banyak operasi memakai versi data yang sama. Uji beban dan konflik penulisan di staging.

## Perbaikan dan hasil pengujian

1. Editor produk mendeteksi perubahan stok saat draf terbuka. Seller bisa memakai stok terbaru tanpa menghapus isian lain. Server memeriksa stok dan revisi produk.
2. Batas nominal top up, rekber manual dan biaya rekber disamakan dengan validasi server. Form produk membatasi panjang teks sesuai backend.
3. Rekber manual yang menunggu persetujuan dihitung sebagai dana tertahan. Pembatalan menghapus nominal tersebut dari dana tertahan.
4. Saat API gagal memuat ulang, halaman mempertahankan data terakhir. Chat yang ditolak karena konflik versi dicoba sekali lagi setelah pemeriksaan akun dan ruang. Pembayaran tidak dikirim ulang otomatis.

| Pengujian lokal | Hasil |
| --- | --- |
| Build, aturan 72 jam, rilis rekber, refund satu kali, stok dan koreksi saldo | Lulus |
| Registrasi, suspend, transaksi antarbuyer, moderasi, chat, komplain dan withdraw | Lulus |
| Guest 5, buyer 18, seller 12, admin 15 pada 10 lebar layar 320–1440 piksel | 500 kombinasi lulus pemeriksaan layout |
| Registrasi tanpa OTP, tautan verifikasi sekali pakai, reset dan ganti password, notifikasi dan tiket | Lulus dengan kotak email lokal |
| Gangguan API, toko tutup dan konflik versi | Respons 503, 422 dan 409 disengaja untuk menguji penanganan kegagalan |
| Snapshot SQLite sementara | Pemeriksaan integritas dan perbandingan isi delapan tabel lulus |
| npm audit | 0 temuan dependensi yang dilaporkan saat pemeriksaan |

Untuk mengulang, jalankan **npm.cmd run test:ui** dan **npm.cmd audit** dari PowerShell sesuai LOKAL.md. Hasil visual tersimpan di inspection-local. Lingkungan uji memakai Node.js 26.15.1, Chrome dan database sementara.

Pengujian ini belum mencakup pemulihan seluruh layanan, uji beban, perangkat fisik, pengujian keamanan menyeluruh atau transaksi bank asli.
