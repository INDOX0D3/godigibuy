# Perubahan lokal 22 Desember 2026

## P0
- Checkpoint e8a9152 sebelum perubahan. Snapshot SQLite eksternal lewat VACUUM INTO, perbandingan market.data identik dan integrity_check ok. node snapshot.mjs <source.sqlite> <folder-baru-di-luar-project> menghasilkan salinan market.sqlite tanpa menimpa data. Uji kedua terhadap salinan QRIS 49 ms. Jangan jalankan server dari salinan berisi pembayaran nyata.
- NODE_ENV development mempertahankan QRIS lokal loopback. test dan preview untuk simulasi, staging memakai SILKPORT_DATA/staging dan persyaratan HTTPS setara production. Kedua mode terakhir menolak simulasi dan QRIS lokal. Salah ketik mode ditolak.
- Admin dapat meminta verifikasi ulang setelah kendala pencatatan diselesaikan. Hanya untuk kasus pembayaran diterima. Bukti merchant, jumlah, pemilik, aturan produk, stok dan referensi diperiksa ulang. Jeda 30 detik, log permintaan dan proteksi transaksi ganda. Tidak ada kredit manual baru atau kebijakan refund baru.
- SILKPORT_UI_AUDIT=1 npm test lulus di Windows Node 26 (inspection-local/p0.log). 52 rute peran × 10 lebar, transaksi, email lokal, deployment proses Node. Setelah tambahan fixture order, node --test local-qris.test.mjs lulus 4/4 termasuk retry bersamaan dan perubahan harga/garansi setelah invoice. Semua respons merchant tiruan. Tidak mengirim kredensial atau menjalankan remote CI.
