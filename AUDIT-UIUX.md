# Audit UI/UX sebelum rombak — 28 Desember 2026

Cakupan: 26 rute (tamu, buyer, seller, admin) pada 390 dan 1280 px, database sementara berisi katalog contoh tanpa transaksi. Screenshot "sebelum" ada di inspection-local/uiux-before/. Halaman berisi data (pesanan, chat, ulasan), modal, perangkat fisik, keyboard dan pembaca layar belum diperiksa.

## Sudah baik (pertahankan)
- Tidak ada overflow horizontal, gambar rusak, atau input tanpa label di semua rute yang diperiksa.
- Navigasi bawah di mobile dan rincian biaya checkout jelas.

## Temuan
| Prioritas | Temuan | Arah rombak |
| --- | --- | --- |
| P1 | Banyak kontrol bertinggi di bawah 40px: home mobile 49 dari 69 (termasuk tautan footer), checkout 9 dari 9, orders 25 dari 30. | Tinggi minimum kontrol 44px di mobile. |
| P1 | h1 hanya ada di home, detail produk dan admin. Login, checkout, wallet, orders, chat, rekber, akun dan seller tidak punya. | Satu h1 per halaman. |
| P1 | Admin tampak seperti produk lain: logo, warna tombol utama (biru vs navy) dan kerangka berbeda. | Satu set token warna dan komponen untuk semua peran. |
| P2 | Teks di bawah 12px: sampai 18 elemen di home mobile. | Skala huruf 12/14/16/20/24/32. |
| P2 | Empty state tidak seragam: orders hanya satu baris teks, chat dan seller punya ikon serta tombol aksi. | Satu komponen empty state. |
| P2 | Footer penuh tampil di halaman kerja seperti Pesanan pada mobile. | Footer ringkas di halaman akun/transaksi. |
| P3 | Kontras di bawah 4,5 pada beberapa teks (Market 3.0, rating 3.1). | Gelapkan warna emas untuk teks kecil. |

## Utang struktur yang memengaruhi rombak
- src.jsx 4.245 baris; fungsi App mulai baris 1483 dan memuat sebagian besar halaman.
- CSS sekitar 7.300 baris di 6 berkas, 307 warna hex unik, sekitar 30 nilai font-size dan lebih dari 20 breakpoint.
- local.test.mjs bergantung pada nama kelas dan teks tombol, jadi rombak akan mematahkan banyak selektornya.

## Urutan yang disarankan
1. Commit kondisi sekarang sebagai titik balik.
2. Token warna, huruf, jarak dan breakpoint.
3. Komponen dasar: tombol, input, kartu, empty state, header halaman.
4. Pecah halaman keluar dari App satu per satu, mulai home, produk, checkout.
5. Seller, lalu admin.

## Status tes
- Lulus: build, settlement, QRIS (simulasi), media, deployment, mail. npm audit 0 temuan.
- Belum lulus: local.test.mjs. Gagal karena timeout di titik yang berbeda-beda pada mesin RAM 1,8 GB. Dugaan kekurangan sumber daya, belum terbukti; jalankan di mesin lebih besar sebelum rombak.

Penghalang rilis dari AUDIT_REPORT.md (pembayaran produksi, backup dan restore, rotasi rahasia) tidak diperiksa ulang.
