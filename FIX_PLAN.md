# Checklist perbaikan SilkPort Market

Semua usulan menunggu persetujuan. Centang hanya setelah ada hasil uji, tanggal, penanggung jawab dan tautan bukti yang bebas rahasia.

## P0 — sebelum membuka akses publik atau menerima uang

- [ ] SEC-01 · Pemilik merchant dan operasi · Cabut token yang pernah dibagikan, rotasi sandi admin, invalidasi sesi lama dan cek riwayat akses. Bukti berupa waktu pencabutan dan daftar sesi yang telah ditutup tanpa token.
- [ ] FIN-01 · Backend dan operasi · Pisahkan kredensial, DB, mode simulasi dan adapter produksi. Verifikasi kontrak biaya, kode unik, total dan kedaluwarsa bersama provider. Lulus bila image staging bisa menjalankan checkout saldo, QRIS langsung, rekber dan top-up lewat sandbox serta menolak simulasi dalam mode produksi.
- [ ] FIN-02 · Backend dan keuangan · Tetapkan prosedur untuk pembayaran diterima tetapi pencatatan gagal. Uji stok habis, toko tutup, harga berubah, invoice terlambat, respons tidak lengkap dan restart. Setiap pembayaran punya tepat satu hasil akhir yang dapat ditelusuri ke pesanan atau pengembalian. Jangan menandai sukses hanya dari klik buyer.
- [ ] FIN-03 · QA · Masukkan tes QRIS dan deployment ke gate CI. Buktikan satu kredit untuk event berulang, saldo tidak negatif, fee satu kali, harga dan garansi sesuai snapshot, dana rekber hanya dirilis admin, serta refund dan withdrawal tidak terhitung dua kali.
- [ ] OPS-01 · Operasi · Tetapkan RPO/RTO. Backup terenkripsi di luar VPS, restore ke volume terpisah, cek integritas, lampiran, saldo, order aktif dan transaksi provider setelah snapshot. Uji rollback image tanpa menyentuh produksi.

## P1 — syarat kelulusan staging

- [ ] SEC-02 · Keamanan · Dokumentasikan sesi dan pembatasan login saat restart. Verifikasi matriks izin buyer/seller/admin, isolasi room, file dan data bank dengan akun uji, cookie HTTPS serta konfigurasi reverse proxy. Selesaikan review keamanan independen.
- [ ] FILE-01 dan FILE-02 · Backend · Samakan batas file, validasi isi sesuai konteks dan batasi dimensi. Uji unggahan batal, gagal submit dan pemakaian ulang bukti. Laporan referensi yatim harus bisa dijalankan tanpa menghapus berkas.
- [ ] DATA-01 · Performa · Jalankan image pada batas RAM 4 GB dengan volume transaksi representatif, checkout bersamaan dan chat aktif. Ukur p95/p99, CPU, RSS, event-loop lag, konflik versi, ukuran respons dan query per rute. Tentukan ambang dan kapasitas beta sebelum uji. Optimalkan polling dan pagination berdasarkan data.
- [ ] DATA-02 · Keuangan dan data · Cocokkan transaksi sukses, saldo tersedia, saldo ditahan, fee, refund, kode unik dan nilai transfer bersih per akun. Selisih tak terjelaskan harus nol. Dokumentasikan penanganan duplikat dan referensi hilang.
- [ ] QA-01 · QA · Gunakan penantian berbasis kondisi DOM. Jalankan ulang suite tanpa hook lokal hingga konsisten. Tambah regresi seller mendaftar, moderasi, perubahan fee, halaman kosong, gangguan koneksi dan keputusan admin yang diaudit.
- [ ] QA mobile · Uji Android dan iOS fisik, zoom, pembaca layar, navigasi keyboard, fokus modal, sticky action, unggah, kontras dan invoice pada tujuh lebar wajib. Tidak boleh ada aksi pembayaran atau bantuan tertutup.

## P2 — penyempurnaan terjadwal

- [ ] UX-01 · Gunakan kontrol foto yang sama di profil dan editor produk. Bandingkan screenshot sebelum dan sesudah pada 320, 390 dan 768 px.
- [ ] UX-02 · Sepakati glosarium aksi dan status Indonesia, lalu periksa buyer, seller, admin serta email tanpa mengubah nilai API.
- [ ] Engineering · Tinjau unused imports, duplikasi format nominal, cache aset, pemecahan bundle dan rencana migrasi bertahap bila profil beban menunjukkan kebutuhan.

## Keputusan rilis

- [ ] Pemilik produk, keuangan, QA dan operasi menyetujui bukti P0/P1. Catat versi image, batas kapasitas, kontak insiden, prosedur menghentikan pembayaran baru sambil menjaga rekonsiliasi order berjalan, dan waktu evaluasi ulang.

## Pelaksanaan lokal 22 Desember — P0

- [x] Backup terverifikasi dev dan qris-live, checkpoint Git e8a9152. Restore terpisah snapshot QRIS lolos integrity_check dan foreign_key_check.
- [x] FIN-01 pemisahan konfigurasi. Development lokal dipertahankan, staging memakai subdirektori sendiri, produksi dan staging tidak mengizinkan QRIS lokal atau simulasi.
- [x] FIN-02 pengecekan ulang admin untuk pembayaran terverifikasi yang gagal dicatat. Tidak ada tombol override sukses. Transaksi yang tidak dapat dipenuhi tetap perlu keputusan pemilik untuk kebijakan pengembalian.
- [x] FIN-03 tes QRIS dan deployment masuk npm test dan workflow CI. CI remote belum dieksekusi.
- [ ] SEC-01 pemilik merotasi token merchant dan sandi, mencabut sesi, memeriksa log. OPS-01 pemilik menentukan lokasi backup terenkripsi luar mesin dan RPO/RTO. Jangan aktifkan pembayaran publik.

## P1 lokal
- [x] QA-01 tunggu preview terhapus. Audit responsif mencakup 12 lebar.
- [x] SEC-02 counter login SQLite, identitas akun konsisten untuk email dan username, sesi tetap dalam memori. Pengujian cookie dan header produksi lulus.
- [x] FILE-01 limit bersama 5.000.000 byte, tipe dan dimensi gambar, header dan akhir PDF. Validasi struktur awal, bukan antivirus atau dekode penuh.
- [x] FILE-02 / DATA-02 laporan referensi tanpa penghapusan, rekonstruksi data dan pengecekan saldo dari dua snapshot.
- [x] DATA-01 pembacaan GET memakai snapshot, polling kondisional dan pagination inbox. Pengukuran lokal ada di CHANGELOG.
- [ ] Uji beban tulis campuran di VPS target, validasi fisik perangkat, pentest independen, tahap lanjutan DATA_MIGRATION.md. Belum ada persetujuan untuk cutover.

## P2 lokal
- [x] UX-01 kontrol foto profil dan tombol Ganti foto, Simpan foto, Hapus foto. Pemeriksaan ukuran 320, 390, 768 dan uji unggah.
- [x] UX-02 label kata sandi, Ajukan penarikan serta status moderasi dalam bahasa Indonesia. Enum internal tetap sama.
- [x] Tes persaingan permintaan pada 5.000 room sintetis. Saldo dan stok sesuai setelah satu top-up dan satu pesanan berhasil.
- [ ] Pekerjaan operasional dan batasan P0/P1 yang terbuka tetap berlaku. Tidak ada klaim siap produksi.
