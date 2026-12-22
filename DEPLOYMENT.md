# SilkPort Market di Dokploy

Gunakan staging dengan akses terbatas dan data fiktif. Compose menjalankan mode production. Katalog baru kosong, impor file lokal diabaikan, checkout berbayar, Rekber baru dan top up simulasi ditolak server. Chat, pengelolaan produk dan fungsi akun tetap tersedia. Penarikan manual hanya mencatat keputusan admin. Jangan menerima uang atau rekening asli sebelum integrasi pembayaran dan rekonsiliasi diuji.

Untuk mencoba seluruh alur simulasi gunakan server lokal atau demo sementara dari `npm run share`. Demo membuat database terpisah dan menggunakan cookie HTTPS. Setiap database memiliki penanda lingkungan. Server menolak pemakaian lintas lingkungan dan menolak database lama dengan riwayat finansial yang belum diklasifikasikan saat startup production. Simpan backup, periksa data lama dan lakukan rekonsiliasi terpisah. Jangan menghapus penanda atau menyalin saldo simulasi ke production.

## Konfigurasi pertama

1. Buat layanan **Docker Compose** dari repository di Dokploy. Pilih `./docker-compose.yml` dengan root proyek sebagai konteks build. Gunakan satu replika pada satu host dengan disk lokal persisten. Aktifkan **Isolated Deployments** agar Dokploy mengelola jaringan proxy.
2. Di [Domains Dokploy](https://docs.dokploy.com/docs/core/docker-compose/domains), pilih service **market**, port internal **3001**, path `/`, HTTPS dan sertifikat yang valid. Arahkan DNS ke server. Pertahankan header Host asli, arahkan HTTP ke HTTPS dan batasi akses staging melalui proxy. Tidak perlu membuka 3001 di firewall. Terapkan batas laju permintaan di proxy, khususnya untuk autentikasi.
3. Isi **Environment** di Dokploy menggunakan tabel berikut. Simpan rahasia di pengelola sandi dan batasi akses ke panel, log serta Docker daemon. Jangan memasukkan rahasia ke Git, parameter build, variabel VITE_, screenshot atau output Compose. Gunakan kredensial baru yang belum pernah dibagikan.
4. Deploy. Periksa status healthy dan buka `/healthz` melalui domain HTTPS. Harapkan HTTP 200 dengan `{"ok":true}`. Coba login admin. Hapus kedua variabel admin dari Environment lalu lakukan redeploy. Pastikan login masih berhasil. Jika bootstrap diminta ulang, periksa volume sebelum membuat admin baru.

| Variabel | Isi |
| --- | --- |
| SILKPORT_SITE_URL | Origin HTTPS tunggal, misalnya `https://market.example.com`, tanpa path |
| SILKPORT_SMTP_URL | URL SMTP dari penyedia, gunakan SMTPS port 465 atau SMTP dengan STARTTLS port 587. Encode karakter khusus pada username dan password sebagai persen. Tanpa query string. |
| SILKPORT_MAIL_FROM | Alamat pengirim yang disahkan penyedia |
| SILKPORT_ADMIN_NAME | Saat inisialisasi admin pertama, 3–32 karakter, awali dengan huruf atau angka |
| SILKPORT_ADMIN_PASSWORD | Saat inisialisasi pertama, gunakan 32 byte acak dalam bentuk hex |

Compose menetapkan mode production, host, port dan lokasi data. Aplikasi berjalan sebagai user node dengan filesystem read-only selain volume dan ruang sementara. Cookie sesi memerlukan HTTPS. Sesi tersimpan di memori sehingga pengguna perlu login ulang setelah restart. Health check memeriksa HTTP dan data utama SQLite. Uji pengiriman email verifikasi ke akun internal secara terpisah.

## Database dan pemulihan

Volume bernama `market_data` menyimpan `/data/market.sqlite`, WAL, lampiran dan antrean email. Pertahankan nama proyek Compose, volume dan host. Jangan menjalankan `docker compose down -v`. Pisahkan volume staging dan production.

Saat startup, aplikasi menerapkan skrip bernomor di `migrations/` dalam transaksi sebelum menerima trafik. Riwayat serta checksum disimpan di `schema_migrations`. Tambahkan skrip berikutnya sebagai `004_nama.sql` tanpa BEGIN atau COMMIT. Jangan ubah skrip yang sudah diterapkan. Perintah manual jika diperlukan dari direktori Compose dengan Environment yang sama

```sh
docker compose config --quiet
docker compose build --pull
docker compose run --rm market node server.mjs --migrate
docker compose up -d --wait
docker compose exec -T market node healthcheck.mjs
```

Sebelum pembaruan, hentikan service dan buat snapshot seluruh volume termasuk file WAL. Jadwalkan backup konsisten di luar host, terenkripsi dan dibatasi aksesnya. Untuk rollback, hentikan service, pulihkan snapshot ke volume kosong dengan izin baca-tulis UID/GID 1000 dan gunakan versi aplikasi yang sesuai. Uji pemulihan di staging terisolasi dengan pengiriman email dibatasi. Verifikasi akun, pesanan, saldo, lampiran dan antrean. Hindari menimpa data baru saat rollback.

## Verifikasi sebelum rilis

Gunakan Node.js 26, `npm ci`, `npm run test:deployment` dan `npm run test:ui` dengan Chrome. Workflow GitHub Actions `Container smoke test` menguji build, migrasi dan pembuatan ulang container tanpa kredensial bootstrap. Pastikan workflow lulus dan jalankan uji domain, SMTP, backup dan pemulihan di server tujuan.

Periksa daftar file dan diff yang akan di-commit. File lokal yang pernah dilacak Git tetap perlu dikeluarkan dari indeks dan rahasia yang pernah terpapar harus diganti. File `.env.example` hanya memuat nama variabel dan nilai nonrahasia.
