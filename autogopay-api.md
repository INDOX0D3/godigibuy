# AutoGoPay API

Dokumentasi lengkap API AutoGoPay dalam satu file Markdown. Berikan file ini ke asisten AI Anda sebagai konteks untuk membuat integrasi.

- Base URL: `https://v1-gateway.autogopay.site`
- Autentikasi: header `Authorization: Bearer YOUR_API_KEY` di setiap request
- Format: JSON. Respons berbentuk `{"success": bool, "message": string, "data": ...}`
- Versi web: https://autogopay.site/docs

Ganti `YOUR_API_KEY` dengan API key dari dashboard. Jangan menempelkan API key asli ke chat AI.

## Dokumentasi API

_Buat QRIS dinamis dengan satu endpoint. Pembayaran terdeteksi otomatis, webhook terkirim sendiri._

> **Info penting: batasi generate QRIS**
>
> Set limit di server Anda: **maksimal 1–2 kali generate QRIS per transaksi**. Buat QRIS baru hanya jika pembayaran sebelumnya sudah **SUCCESS** atau QRIS lama sudah **EXPIRED**. Generate berulang untuk transaksi yang sama dianggap spam oleh provider dan bisa membuat akun merchant Anda **diblokir**. Lihat [aturan generate QRIS](#aturan-generate-qris).

### Quick start

1. Ambil API key dari halaman Autentikasi atau dashboard.
2. Set callback URL di dashboard untuk menerima webhook.
3. Generate QRIS. Sistem melakukan auto-polling dan webhook masuk otomatis saat dibayar.

### Provider

| Provider | Untuk apa | Mulai dari |
| --- | --- | --- |
| GoPay | QRIS dinamis merchant GoPay, riwayat transaksi, payment link | GoPay & QRIS |
| OVO | Riwayat, bayar QRIS, transfer bank dan sesama OVO | OVO |
| ShopeePay | QRIS merchant ShopeePay dan mutasi | ShopeePay |
| QRIS Interactive | QRIS dengan cek status manual | QRIS Interactive |
| InstaQRIS | QRIS statis dengan cek mutasi | InstaQRIS |
| BCA Merchant | QRIS dinamis dari outlet BCA dan cek mutasi | BCA Merchant |
| Binance Pay | Terima USDT via Binance Pay, deteksi otomatis + webhook | Binance Pay |

### Aturan generate QRIS

Provider pembayaran memantau pola pembuatan QRIS. Terlalu sering generate untuk transaksi yang sama bisa dianggap spam, dan akun merchant Anda yang kena blokir, bukan AutoGoPay.

1. **Satu transaksi, satu QRIS.** Simpan `transaction_id` atau `order_id` di sistem Anda, lalu tampilkan ulang QRIS yang sama bila pelanggan me-refresh halaman.
2. **Maksimal 1–2 kali generate per transaksi.** Generate kedua hanya untuk keadaan darurat, misalnya QRIS pertama gagal tampil.
3. **QRIS baru hanya boleh dibuat bila** pembayaran sebelumnya sudah SUCCESS, atau QRIS lama sudah EXPIRED (sekitar 15 menit).
4. **Jangan generate di dalam loop atau retry otomatis.** Kalau request gagal, cek dulu statusnya sebelum membuat yang baru.
5. **Batasi tombol di sisi pelanggan.** Nonaktifkan tombol "Bayar" setelah diklik, dan beri jeda sebelum bisa dicoba lagi.

Contoh logika sederhana di server Anda:

```js
const order = await db.orders.find(orderId);

if (order.qris && order.qrisStatus === 'pending' && !order.qrisExpired) {
  return order.qris;               // tampilkan QRIS yang sama
}
if (order.generateCount >= 2) {
  throw new Error('Batas generate QRIS untuk transaksi ini tercapai');
}

const qris = await autogopay.generateQris(order.amount);
await db.orders.update(orderId, { qris, qrisStatus: 'pending', generateCount: order.generateCount + 1 });
return qris;
```

---

## Autentikasi

_Semua request wajib memakai API key di header Authorization._

<AuthHeader />

Kalau kamu sudah masuk di autogopay.site, header di atas otomatis berisi API key kamu. Kalau belum, ganti `YOUR_API_KEY` dengan API key dari dashboard.

> **Jaga API key**
>
> API key juga dipakai sebagai secret untuk signature webhook. Jangan taruh di kode frontend atau repository publik.
### Whitelist IP

Opsional. Kamu bisa membatasi API key supaya hanya diterima dari IP server kamu. Kalau API key bocor, request dari IP lain ditolak dengan status `403`.

1. Cek IP publik server kamu dengan menjalankan `curl -4 ifconfig.me` di server tersebut (untuk IPv6: `curl -6 ifconfig.me`).
2. Di dashboard, buka **Pengaturan → Whitelist IP**, masukkan IP itu, lalu klik **Tambah**.

Aturannya:

- Hanya IP publik tunggal (IPv4 atau IPv6), contoh `31.97.51.6`. Range/CIDR, `localhost`, dan IP jaringan privat tidak didukung. Maksimal 20 IP.
- Daftar kosong berarti API key bisa dipakai dari IP mana pun.
- Dashboard autogopay.site, termasuk tombol **Coba** di dokumentasi ini, tetap bisa dipakai dari mana saja karena memakai session login.
- Kalau server kamu pindah atau IP-nya berubah, tambahkan IP baru dulu, baru hapus IP lama.

Respons kalau IP tidak diizinkan:

```json
{ "success": false, "message": "IP not allowed: 6.6.6.6" }
```

> **Whitelist tidak melindungi webhook**
>
> Whitelist IP hanya membatasi request yang masuk ke API AutoGopay. Untuk menolak webhook palsu, server kamu tetap harus memverifikasi signature.

---

## Webhook

_Notifikasi POST ke callback URL saat transaksi GoPay, ShopeePay, atau QRIS Interactive dibayar._

> **Auto poller**
>
> Sistem cek status pembayaran GoPay dan ShopeePay otomatis: tiap 3 detik di 2 menit pertama, tiap 5 detik sampai menit ke-5, lalu tiap 10 detik, maksimal 15 menit. Webhook terkirim otomatis saat dibayar, tidak perlu cek manual. Untuk QRIS Interactive, webhook terkirim saat kamu cek status via `/interactive/qris/status`.

### Header

| Header | Nilai |
| --- | --- |
| `Content-Type` | `application/json` |
| `User-Agent` | `AutoGopay-Callback/1.0` |
| `X-Callback-Event` | `transaction.received` |
| `X-Signature` | HMAC-SHA256 dari raw body, secret = API key |

### Payload

```json title="POST callback_url"
{
  "event": "transaction.received",
  "timestamp": "2024-03-29 14:30:45",
  "transaction": {
    "transaction_id": "TRX-001",
    "order_id": "ORDER-001",
    "amount": 50000,
    "status": "PAID",
    "payment_method": "QRIS",
    "paid_at": "2024-03-29 14:30:40"
  }
}
```

#### payment_method

| Nilai | Provider |
| --- | --- |
| `QRIS` | GoPay QRIS (dari `/qris/generate`) |
| `QRIS_SHOPEEPAY` | ShopeePay QRIS (dari `/shopeepay/qris/create`) |
| `QRIS_INTERACTIVE` | QRIS Interactive (dari `/interactive/qris/create`) |

### Verifikasi signature

> **Wajib**
>
> Verifikasi header `X-Signature` di setiap webhook. Gunakan HMAC-SHA256 atas raw body dengan API key sebagai secret. Tolak request yang tidak cocok.

**PHP**

```php
<?php
$payload = file_get_contents('php://input');
$signature = $_SERVER['HTTP_X_SIGNATURE'] ?? '';
$apiKey = 'your_api_key_here';

// Verify signature (REQUIRED!)
$expected = hash_hmac('sha256', $payload, $apiKey);
if (!hash_equals($expected, $signature)) {
    http_response_code(401);
    exit('Invalid signature');
}

$data = json_decode($payload, true);
if ($data['event'] === 'transaction.received') {
    $tx = $data['transaction'];
    $provider = match($tx['payment_method']) {
        'QRIS' => 'GoPay',
        'QRIS_SHOPEEPAY' => 'ShopeePay',
        'QRIS_INTERACTIVE' => 'QRIS Interactive',
        default => 'Unknown'
    };

    // Process payment
    // $tx['transaction_id'], $tx['amount'], $tx['status'], $provider
}

echo json_encode(['success' => true]);
```

**Node.js**

```js
const crypto = require('crypto');
app.post('/webhook', (req, res) => {
  const signature = req.headers['x-signature'];
  const expected = crypto.createHmac('sha256', API_KEY)
    .update(JSON.stringify(req.body)).digest('hex');

  if (signature !== expected) return res.status(401).end();

  const { transaction } = req.body;
  const provider = transaction.payment_method === 'QRIS' ? 'GoPay' : 'ShopeePay';

  if (transaction.status === 'PAID') {
    // Process payment
    console.log(`[${provider}] Payment: ${transaction.transaction_id}`);
  }
  res.json({ success: true });
});
```

### Checklist

- HTTPS wajib di production.
- Balas HTTP 200 dalam 10 detik.
- Cek duplikat `transaction_id` sebelum memproses.
- Auto-poller: 3 detik, lalu 5 detik, lalu 10 detik, maksimal 15 menit.
- Bedakan provider dari `payment_method`.

---

## GoPay & QRIS

_QRIS dinamis merchant GoPay, riwayat transaksi, dan payment link._

| Endpoint | Fungsi |
| --- | --- |
| `POST /transactions` | Daftar transaksi terbaru |
| `POST /qris/generate` | Buat QRIS baru + payment link |
| `POST /qris/status` | Cek status pembayaran |
| `POST /qris/cancel` | Batalkan QRIS pending |

Lihat juga Payment Link untuk halaman bayar siap pakai.

---

## GoPay & QRIS: Daftar Transaksi

_Ambil daftar transaksi GoPay terbaru._

```bash
curl -X POST https://v1-gateway.autogopay.site/transactions \
  -H "Authorization: Bearer YOUR_API_KEY"
```

### Response

```json
{
  "success": true,
  "data": {
    "transactions": [
      {
        "id": "TRX-001",
        "time": "2024-03-18 15:16:33",
        "amount": 50000,
        "currency": "IDR",
        "payment_type": "qris",
        "status": "settlement",
        "issuer": "gopay"
      }
    ]
  }
}
```

---

## GoPay & QRIS: Generate QRIS

_Buat QRIS baru. Kirim amount, terima QR code. Sistem auto-detect pembayaran dan kirim webhook._

> **Batasi generate QRIS**
>
> Maksimal 1–2 kali per transaksi. Buat QRIS baru hanya jika pembayaran sebelumnya SUCCESS atau QRIS lama sudah EXPIRED, supaya tidak dianggap spam dan akun merchant tidak diblokir. Aturan lengkap.

> **Auto poller aktif**
>
> Status dicek otomatis mulai tiap 3 detik, makin jarang hingga 10 detik, maksimal 15 menit. Webhook dikirim otomatis saat dibayar.

```bash
curl -X POST https://v1-gateway.autogopay.site/qris/generate \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"amount":10000}'
```

### Parameter

| Parameter | Tipe | Wajib | Keterangan |
| --- | --- | --- | --- |
| `amount` | integer | ya | Jumlah dalam IDR (1 – 10.000.000) |

### Response

```json
{
  "success": true,
  "message": "QRIS created successfully",
  "data": {
    "transaction_id": "53bc6ed2-441d-4bd0-bc39-11fdfff5fedb",
    "order_id": "AUTOGOPAY-1774618440-2411",
    "amount": 10000,
    "transaction_status": "pending",
    "qr_string": "00020101021226610014COM.GO-JEK.WWW...",
    "qr_url": "https://v1-gateway.autogopay.site/qris/53bc6ed2-441d-4bd0-bc39-11fdfff5fedb/qr-code",
    "checkout_url": "https://autogopay.site/pay/abc123def456",
    "transaction_time": "2026-03-27 20:34:00",
    "expiry_time": "2026-03-27 20:49:00"
  }
}
```

> **checkout_url**
>
> Kirim URL ini ke customer. Customer klik, scan QR, bayar. Status di halaman terupdate otomatis. Detail di Payment Link.

---

## GoPay & QRIS: Payment Link

_Setiap QRIS mendapat payment link yang bisa dikirim ke customer._

### Cara pakai

1. Panggil `POST /qris/generate`.
2. Ambil `checkout_url` dari response.
3. Kirim ke customer (WhatsApp, email, SMS).
4. Customer bayar, webhook masuk otomatis.

### Format URL

```text
https://autogopay.site/pay/<token>
```

Token dibuat otomatis dan unik per transaksi.

### Isi halaman

- QR code siap di-scan.
- Countdown sampai expiry.
- Deteksi pembayaran otomatis (mulai tiap 3 detik, makin jarang hingga 10 detik).
- Status berubah sendiri tanpa reload.
- Responsif di mobile dan desktop.

---

## GoPay & QRIS: Status Transaksi

_Cek status pembayaran QRIS GoPay._

```bash
curl -X POST https://v1-gateway.autogopay.site/qris/status \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"transaction_id":"your_transaction_id"}'
```

### Nilai status

| Status | Arti |
| --- | --- |
| `pending` | Menunggu pembayaran |
| `settlement` | Sudah dibayar |
| `expire` | Lewat batas waktu |
| `cancel` | Dibatalkan |

---

## GoPay & QRIS: Cancel QRIS

_Batalkan transaksi QRIS yang masih pending._

```bash
curl -X POST https://v1-gateway.autogopay.site/qris/cancel \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"transaction_id":"your_transaction_id"}'
```

---

## OVO

_Riwayat transaksi, bayar QRIS, dan transfer dari akun OVO yang terhubung._

| Endpoint | Fungsi |
| --- | --- |
| `GET /ovo/transactions` | Riwayat transaksi masuk dan keluar |
| `POST /ovo/qris/preview` | Baca QRIS sebelum bayar |
| `POST /ovo/qris/confirm` | Eksekusi pembayaran QRIS |
| `GET /ovo/banks` | Daftar bank tujuan transfer |
| `POST /ovo/transfer/inquiry` | Cek nama rekening + biaya |
| `POST /ovo/transfer/execute` | Transfer ke bank |
| `POST /ovo/transfer/ovo/inquiry` | Cek nama akun OVO tujuan |
| `POST /ovo/transfer/ovo/execute` | Transfer sesama OVO |

> **PIN**
>
> Endpoint yang memindahkan uang butuh PIN OVO 6 digit. PIN salah 3 kali bisa mengunci akun OVO.

---

## OVO: Riwayat Transaksi

_Ambil riwayat transaksi OVO, masuk dan keluar._

```bash
curl -X GET https://v1-gateway.autogopay.site/ovo/transactions?page=1&limit=10 \
  -H "Authorization: Bearer YOUR_API_KEY"
```

### Query

| Parameter | Tipe | Wajib | Keterangan |
| --- | --- | --- | --- |
| `page` | integer | tidak | Halaman. Default 1. |
| `limit` | integer | tidak | Jumlah per halaman. Default 10, maksimal 50. |

### Response

```json
{
  "success": true,
  "message": "Transaction history retrieved",
  "data": [
    { "description": "Top Up", "source": "Bank CIMB", "amount": 10000, "fee": 2000, "date": "2026-05-19", "time": "20:54:34", "status": "SUCCESS", "type": "in" },
    { "description": "Pembayaran", "source": "Axis", "amount": 1100, "fee": 0, "date": "2026-05-05", "time": "20:47:42", "status": "SUCCESS", "type": "out" }
  ]
}
```

| Field | Arti |
| --- | --- |
| `type` | `in` (masuk) atau `out` (keluar) |
| `source` | Sumber transaksi |
| `amount` | Jumlah dalam IDR |
| `fee` | Biaya transaksi |
| `status` | `SUCCESS` atau `PENDING` |

---

## OVO: Preview QRIS

_Baca QRIS dan dapatkan info merchant serta nominal sebelum membayar lewat OVO._

```bash
curl -X POST https://v1-gateway.autogopay.site/ovo/qris/preview \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"qr_string":"00020101021226...","amount":5000}'
```

### Parameter

| Parameter | Tipe | Wajib | Keterangan |
| --- | --- | --- | --- |
| `qr_string` | string | ya | String QRIS dari hasil scan QR code. |
| `amount` | integer | tidak | Nominal bayar. Terdeteksi otomatis dari QR; kirim hanya untuk override. |

### Response

**Nominal terdeteksi**

```json
{
  "success": true,
  "message": "QRIS preview ready. Confirm to proceed with payment.",
  "data": {
    "checkout_id": "ck_abc123",
    "scan_id": "sc_xyz789",
    "qr_type": "dynamic",
    "is_dynamic": true,
    "merchant_name": "TOKO SEJAHTERA",
    "merchant_city": "JAKARTA",
    "amount": 50000
  }
}
```

**QR statis tanpa nominal**

```json
{
  "success": true,
  "message": "QRIS preview ready. Amount required for payment.",
  "data": {
    "preview_id": "pending_sc_xyz789",
    "scan_id": "sc_xyz789",
    "qr_type": "static",
    "is_dynamic": false,
    "merchant_name": "WARUNG MAKAN",
    "merchant_city": "BANDUNG",
    "amount": 0,
    "amount_required": true,
    "message": "Static QRIS without embedded amount. Please provide 'amount' in confirm request."
  }
}
```

> **Flow 2 tahap**
>
> - Ada `checkout_id` → panggil confirm dengan `checkout_id` + `pin`.
> - Ada `preview_id` dan `amount_required: true` → panggil confirm dengan `preview_id` + `amount` + `pin`.

---

## OVO: Konfirmasi QRIS

_Eksekusi pembayaran QRIS OVO setelah preview._

`POST /ovo/qris/confirm`

### Contoh request

**Nominal terdeteksi**

```bash
curl -X POST https://v1-gateway.autogopay.site/ovo/qris/confirm \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"checkout_id":"ck_abc123","pin":"123456"}'
```

**QR statis (preview_id)**

```bash
curl -X POST https://v1-gateway.autogopay.site/ovo/qris/confirm \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"preview_id":"pending_sc_xyz789","amount":25000,"pin":"123456"}'
```

**Pakai OVO Nabung**

```bash
curl -X POST https://v1-gateway.autogopay.site/ovo/qris/confirm \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"checkout_id":"ck_abc123","pin":"123456","payment_method":"OVO Nabung"}'
```

### Parameter

| Parameter | Tipe | Wajib | Keterangan |
| --- | --- | --- | --- |
| `checkout_id` | string | tidak | Kondisional. Dari response preview jika nominal terdeteksi. |
| `preview_id` | string | tidak | Kondisional. Dari response preview jika amount_required: true. |
| `amount` | integer | tidak | Kondisional. Wajib jika memakai preview_id. |
| `pin` | string | ya | PIN OVO 6 digit. |
| `payment_method` | string | tidak | Sumber dana: "OVO Cash" (default) atau "OVO Nabung". |

### Response

**200 Berhasil**

```json
{
  "success": true,
  "message": "QRIS payment successful",
  "data": { "amount": 50000, "checkout_id": "ck_abc123", "payment_method": "OVO Cash" }
}
```

**Saldo tidak cukup**

```json
{
  "success": false,
  "message": "Insufficient OVO Nabung balance",
  "data": { "payment_method": "OVO Nabung", "balance": 15000, "amount_required": 50000, "shortage": 35000 }
}
```

> **Catatan**
>
> - Kirim `checkout_id` **atau** `preview_id`, tidak keduanya.
> - `checkout_id` / `preview_id` berlaku 10 menit setelah preview.
> - Saldo dicek di sumber dana yang dipilih sebelum bayar; jika kurang, request ditolak.
> - PIN salah 3 kali bisa mengunci akun OVO.

---

## OVO: Daftar Bank

_Daftar bank yang didukung untuk transfer via OVO._

```bash
curl -X GET https://v1-gateway.autogopay.site/ovo/banks \
  -H "Authorization: Bearer YOUR_API_KEY"
```

### Response

```json
{
  "success": true,
  "message": "Bank list retrieved",
  "data": [
    { "code": "014", "name": "BANK BCA" },
    { "code": "002", "name": "BANK BRI" },
    { "code": "008", "name": "BANK MANDIRI" },
    { "code": "009", "name": "BANK BNI" },
    { "code": "022", "name": "BANK CIMB NIAGA" }
  ]
}
```

---

## OVO: Transfer Inquiry

_Cek nama penerima dan biaya admin sebelum transfer bank via OVO._

```bash
curl -X POST https://v1-gateway.autogopay.site/ovo/transfer/inquiry \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"bank_code":"008","account_number":"1234567890","amount":10000}'
```

### Parameter

| Parameter | Tipe | Wajib | Keterangan |
| --- | --- | --- | --- |
| `bank_code` | string | ya | Kode bank dari /ovo/banks. |
| `account_number` | string | ya | Nomor rekening tujuan. |
| `amount` | integer | ya | Nominal transfer, minimal Rp 10.000. |

### Response

```json
{
  "success": true,
  "message": "Bank inquiry successful",
  "data": {
    "bank_code": "008",
    "account_number": "1234567890",
    "account_name": "NA** PE**RI*A",
    "amount": 10000,
    "admin_fee": 2500,
    "total_amount": 12500
  }
}
```

---

## OVO: Transfer Bank

_Eksekusi transfer bank dari saldo OVO._

```bash
curl -X POST https://v1-gateway.autogopay.site/ovo/transfer/execute \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"bank_code":"008","bank_name":"BANK MANDIRI","account_number":"1234567890","account_name":"NAMA PENERIMA","amount":10000,"pin":"123456","notes":"pembayaran"}'
```

### Parameter

| Parameter | Tipe | Wajib | Keterangan |
| --- | --- | --- | --- |
| `bank_code` | string | ya | Kode bank. |
| `bank_name` | string | tidak | Nama bank. Terisi otomatis dari inquiry. |
| `account_number` | string | ya | Nomor rekening tujuan. |
| `account_name` | string | tidak | Nama penerima. Terisi otomatis dari inquiry. |
| `amount` | integer | ya | Nominal transfer, minimal Rp 10.000. |
| `pin` | string | ya | PIN OVO 6 digit. |
| `notes` | string | tidak | Catatan transfer. |

### Response

**200 Berhasil**

```json
{
  "success": true,
  "message": "Transfer successful",
  "data": {
    "amount": 10000,
    "admin_fee": 2500,
    "total_amount": 12500,
    "bank_code": "008",
    "bank_name": "BANK MANDIRI",
    "account_number": "1234567890",
    "account_name": "NAMA PENERIMA",
    "reference_id": "p01-260613-c2f2b39d-92e7-4382-8cd9-6d44409f1ddc"
  }
}
```

**Saldo tidak cukup**

```json
{
  "success": false,
  "message": "Insufficient OVO Cash balance",
  "data": { "ovo_cash_balance": 5000, "amount": 10000, "admin_fee": 2500, "total_required": 12500, "shortage": 7500 }
}
```

> **Catatan**
>
> - Fitur transfer harus diaktifkan admin.
> - Minimal transfer Rp 10.000. Biaya admin Rp 2.500 dipotong dari saldo OVO.
> - PIN salah 3 kali bisa mengunci akun OVO.

### Flow yang disarankan

1. `GET /ovo/banks` → ambil kode bank.
2. `POST /ovo/transfer/inquiry` → cek nama penerima + biaya.
3. Tampilkan nama dan total ke user untuk konfirmasi.
4. `POST /ovo/transfer/execute` → eksekusi.

---

## OVO: Transfer OVO – Inquiry

_Cek nama pemilik akun OVO tujuan berdasarkan nomor HP._

```bash
curl -X POST https://v1-gateway.autogopay.site/ovo/transfer/ovo/inquiry \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"mobile":"081234567890","amount":18000}'
```

### Parameter

| Parameter | Tipe | Wajib | Keterangan |
| --- | --- | --- | --- |
| `mobile` | string | ya | Nomor HP tujuan, format 08xxxx. |
| `amount` | integer | ya | Nominal yang akan dikirim. |

### Response

```json
{
  "success": true,
  "message": "OVO inquiry successful",
  "data": { "mobile": "081234567890", "full_name": "Nama Penerima", "nick_name": "Nama Penerima", "amount": 18000 }
}
```

---

## OVO: Transfer sesama OVO

_Kirim saldo OVO Cash ke pengguna OVO lain lewat nomor HP._

```bash
curl -X POST https://v1-gateway.autogopay.site/ovo/transfer/ovo/execute \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"mobile":"081234567890","amount":18000,"pin":"123456","message":"tf test"}'
```

### Parameter

| Parameter | Tipe | Wajib | Keterangan |
| --- | --- | --- | --- |
| `mobile` | string | ya | Nomor HP tujuan. |
| `amount` | integer | ya | Nominal transfer. |
| `pin` | string | ya | PIN OVO 6 digit. |
| `message` | string | tidak | Pesan atau catatan transfer. |

### Response

**200 Berhasil**

```json
{
  "success": true,
  "message": "Transfer successful",
  "data": { "amount": 18000, "mobile": "081234567890", "full_name": "Nama Penerima", "reference_id": "p01-260911-bd34dbf1-04f7-4e12-ba11-ed94e32d661c" }
}
```

**Saldo tidak cukup**

```json
{
  "success": false,
  "message": "Insufficient OVO Cash balance",
  "data": { "ovo_cash_balance": 5000, "amount": 18000, "shortage": 13000 }
}
```

> **Catatan**
>
> - Fitur transfer harus diaktifkan admin.
> - Dana ditarik dari saldo OVO Cash.
> - PIN salah 3 kali bisa mengunci akun OVO.

---

## ShopeePay

_Terima pembayaran QRIS lewat akun ShopeePay Merchant yang terhubung._

| Endpoint | Fungsi |
| --- | --- |
| `GET /shopeepay/status` | Cek koneksi dan validitas token |
| `GET /shopeepay/transactions` | Riwayat transaksi merchant |
| `POST /shopeepay/qris/create` | Buat QRIS dari nominal |
| `GET /shopeepay/qris/status` | Cek status pembayaran QRIS |

> **Auto poller**
>
> Setiap QRIS yang dibuat dipantau otomatis mulai tiap 3 detik, makin jarang hingga 10 detik, maksimal 15 menit. Webhook dikirim ke callback URL kamu saat pembayaran masuk, jadi polling manual sifatnya opsional.
Butuh contoh utuh? Lihat contoh bot pembayaran.

---

## ShopeePay: Status ShopeePay

_Cek status koneksi ShopeePay dan validitas token._

```bash
curl -X GET https://v1-gateway.autogopay.site/shopeepay/status \
  -H "Authorization: Bearer YOUR_API_KEY"
```

### Response

```json
{
  "success": true,
  "message": "ShopeePay status",
  "data": {
    "connected": true,
    "token_valid": true,
    "store_id": "22864392"
  }
}
```

| Field | Arti |
| --- | --- |
| `connected` | Kredensial (token + store_id) sudah tersimpan |
| `token_valid` | Kredensial masih bisa dipakai |
| `store_id` | ID toko (`x-store-id`) yang terhubung |

---

## ShopeePay: Transaksi ShopeePay

_Ambil daftar transaksi ShopeePay merchant terbaru._

```bash
curl -X GET https://v1-gateway.autogopay.site/shopeepay/transactions?limit=10 \
  -H "Authorization: Bearer YOUR_API_KEY"
```

### Query

| Parameter | Tipe | Wajib | Keterangan |
| --- | --- | --- | --- |
| `limit` | integer | tidak | Jumlah transaksi. Default 10, maksimal 100. |

### Response

```json
{
  "success": true,
  "message": "Transactions retrieved",
  "data": {
    "transactions": [
      { "order_sn": "146870215961274447", "title": "Pembayaran Diterima", "amount": 10, "is_money_in": true, "date": "04 Agustus 2026 11:38", "status": 1, "router_id": 1 },
      { "order_sn": "134139758211217542", "title": "Pembayaran Diterima", "amount": 50, "is_money_in": true, "date": "01 Agustus 2026 10:25", "status": 1, "router_id": 2 }
    ]
  }
}
```

| Field | Arti |
| --- | --- |
| `order_sn` | Nomor order, dipakai untuk cek status |
| `amount` | Nominal dalam rupiah |
| `is_money_in` | `true` = dana masuk, `false` = dana keluar |
| `router_id` | Dipakai bersama `order_sn` di endpoint status QRIS |

---

## ShopeePay: Generate QRIS ShopeePay

_Buat QRIS dari akun ShopeePay Merchant._

> **Batasi generate QRIS**
>
> Maksimal 1–2 kali per transaksi. Buat QRIS baru hanya jika pembayaran sebelumnya SUCCESS atau QRIS lama sudah EXPIRED, supaya tidak dianggap spam dan akun merchant tidak diblokir. Aturan lengkap.

> **Auto poller aktif**
>
> Saat QRIS dibuat, sistem mengecek status mulai tiap 3 detik, makin jarang hingga 10 detik, maksimal 15 menit. Webhook dikirim otomatis ke callback URL saat pembayaran masuk.

```bash
curl -X POST https://v1-gateway.autogopay.site/shopeepay/qris/create \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"amount":50000}'
```

### Body

| Parameter | Tipe | Wajib | Keterangan |
| --- | --- | --- | --- |
| `amount` | integer | ya | Nominal dalam IDR. Maksimal 10.000.000. |

### Response

```json
{
  "success": true,
  "message": "QRIS created successfully",
  "data": {
    "amount": 50000,
    "order_sn": "162264876479351110",
    "nmid": "ID1026499740938",
    "qr_string": "00020101021226610016ID.CO.SHOPEE.WWW...",
    "qr_url": "https://v1-gateway.autogopay.site/shopeepay/qr/6ff2cd1d04c5e4e7",
    "transaction_time": "2026-06-11 14:30:00",
    "expiry_time": "2026-06-11 14:45:00"
  }
}
```

| Field | Arti |
| --- | --- |
| `order_sn` | Nomor order QRIS. Pakai untuk cek status pembayaran. |
| `qr_url` | URL gambar QR (PNG). Kedaluwarsa otomatis setelah 15 menit. |
| `qr_string` | Raw QRIS string kalau mau render QR sendiri |
| `nmid` | National Merchant ID |
| `expiry_time` | Waktu QR kedaluwarsa (WIB). Setelah ini `qr_url` mengembalikan 404. |

---

## ShopeePay: Status QRIS ShopeePay

_Cek status pembayaran QRIS ShopeePay berdasarkan order_sn._

> **Manual check (opsional)**
>
> Webhook sudah dikirim otomatis via auto-poller. Endpoint ini untuk pengecekan manual atau debugging.

```bash
curl -X GET https://v1-gateway.autogopay.site/shopeepay/qris/status?order_sn=162264876479351110 \
  -H "Authorization: Bearer YOUR_API_KEY"
```

### Query

| Parameter | Tipe | Wajib | Keterangan |
| --- | --- | --- | --- |
| `order_sn` | string | ya | order_sn dari generate QRIS. |
| `router_id` | integer | tidak | Router transaksi. Default 1. |

### Response

```json
{
  "success": true,
  "message": "Status retrieved",
  "data": {
    "order_sn": "162264876479351110",
    "status": "success",
    "order_status": 1,
    "paid": true,
    "amount": 50000,
    "paid_at": "2026-08-04 11:39:10"
  }
}
```

| Status | order_status | Arti |
| --- | --- | --- |
| `pending` | `2` | Belum dibayar |
| `success` | `1` | Pembayaran diterima |

`paid` bernilai `true` begitu pembayaran diterima (`order_status` 1).

---

## ShopeePay: Contoh Bot Pembayaran

_Contoh bot pembayaran otomatis dengan QRIS ShopeePay di Node.js dan Python._

### Alur

1. Buat QRIS dengan nominal yang diinginkan, simpan `order_sn` dari response.
2. Tampilkan `qr_url` ke pelanggan.
3. Polling `GET /shopeepay/qris/status?order_sn=...` setiap 5 detik.
4. Jika `paid` bernilai `true` (`order_status` 1), pembayaran berhasil.

**Node.js**

```js
// ShopeePay Payment Bot - Node.js
const API_URL = 'https://v1-gateway.autogopay.site';
const API_KEY = 'agp_API_KEY_KAMU';

const headers = {
  'Content-Type': 'application/json',
  Authorization: `Bearer ${API_KEY}`,
};

// Langkah 1: buat QRIS (cukup kirim nominal)
async function buatQRIS(nominal) {
  const res = await fetch(`${API_URL}/shopeepay/qris/create`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ amount: nominal }),
  });
  const data = await res.json();
  if (!data.success) throw new Error(data.message);
  return data.data;
}

// Langkah 2: cek status pembayaran berdasarkan order_sn
async function cekStatus(orderSn) {
  const params = new URLSearchParams({ order_sn: orderSn });
  const res = await fetch(`${API_URL}/shopeepay/qris/status?${params}`, { headers });
  const data = await res.json();
  return data.success ? data.data : null;
}

async function buatPembayaran(nominal) {
  const qris = await buatQRIS(nominal);
  console.log(`URL QR: ${qris.qr_url}`);
  console.log(`Order SN: ${qris.order_sn}`);

  // Cek setiap 5 detik selama 15 menit
  const maksPercobaan = 180;
  for (let i = 0; i < maksPercobaan; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const status = await cekStatus(qris.order_sn);
    if (status?.paid) {
      console.log(`Pembayaran berhasil: Rp ${status.amount} pada ${status.paid_at}`);
      return { sukses: true, pembayaran: status };
    }
  }
  console.log('Pembayaran kedaluwarsa');
  return { sukses: false };
}

buatPembayaran(10000).then((hasil) => console.log(hasil));
```

**Python**

```python
"""ShopeePay Payment Bot - Python"""
import time
import requests

API_URL = "https://v1-gateway.autogopay.site"
API_KEY = "agp_API_KEY_KAMU"

headers = {
    "Content-Type": "application/json",
    "Authorization": f"Bearer {API_KEY}",
}

def buat_qris(nominal: int) -> dict:
    """Langkah 1: buat QRIS (cukup kirim nominal)"""
    res = requests.post(f"{API_URL}/shopeepay/qris/create", headers=headers, json={"amount": nominal})
    data = res.json()
    if not data.get("success"):
        raise Exception(data.get("message", "Gagal membuat QRIS"))
    return data["data"]

def cek_status(order_sn: str) -> dict | None:
    """Langkah 2: cek status pembayaran berdasarkan order_sn"""
    res = requests.get(f"{API_URL}/shopeepay/qris/status", headers=headers, params={"order_sn": order_sn})
    data = res.json()
    return data.get("data") if data.get("success") else None

def buat_pembayaran(nominal: int) -> dict:
    qris = buat_qris(nominal)
    print(f"URL QR: {qris['qr_url']}")
    print(f"Order SN: {qris['order_sn']}")

    # Cek setiap 5 detik selama 15 menit
    for _ in range(180):
        time.sleep(5)
        status = cek_status(qris["order_sn"])
        if status and status.get("paid"):
            print(f"Pembayaran berhasil: Rp {status['amount']} pada {status.get('paid_at', '-')}")
            return {"sukses": True, "pembayaran": status}

    print("Pembayaran kedaluwarsa")
    return {"sukses": False}

if __name__ == "__main__":
    print(buat_pembayaran(10000))
```

### Tips

- Ganti `API_KEY` dengan milikmu dari dashboard.
- Setiap QRIS punya `order_sn` sendiri, jadi tidak perlu nominal unik.
- Polling 5 detik cukup responsif tanpa membebani server.
- QR kedaluwarsa setelah 15 menit. Sesuaikan batas loop.
- Kalau sudah memasang webhook, polling tidak wajib.

---

## QRIS Interactive

_QRIS dinamis lewat akun merchant Interactive._

| Endpoint | Fungsi |
| --- | --- |
| `GET /interactive/status` | Cek koneksi akun merchant |
| `POST /interactive/qris/create` | Buat QRIS dari nominal |
| `POST /interactive/qris/status` | Cek status pembayaran |

Akun Interactive harus dihubungkan dulu di halaman Interactive pada dashboard.

---

## QRIS Interactive: Status Interactive

_Cek status koneksi akun merchant Interactive._

```bash
curl -X GET https://v1-gateway.autogopay.site/interactive/status \
  -H "Authorization: Bearer YOUR_API_KEY"
```

### Response

**Terhubung**

```json
{
  "success": true,
  "data": {
    "connected": true,
    "mid": "127602881",
    "appid": "MP01M145485F20240530101"
  }
}
```

**Belum terhubung**

```json
{
  "success": true,
  "data": { "connected": false }
}
```

---

## QRIS Interactive: Generate QRIS Interactive

_Buat QRIS dinamis dengan nominal custom lewat Interactive._

> **Batasi generate QRIS**
>
> Maksimal 1–2 kali per transaksi. Buat QRIS baru hanya jika pembayaran sebelumnya SUCCESS atau QRIS lama sudah EXPIRED, supaya tidak dianggap spam dan akun merchant tidak diblokir. Aturan lengkap.

> **Batas**
>
> Nominal maksimal Rp 10.000.000 per transaksi. QRIS berlaku 15 menit setelah dibuat.

```bash
curl -X POST https://v1-gateway.autogopay.site/interactive/qris/create \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"amount":10000}'
```

### Body

| Parameter | Tipe | Wajib | Keterangan |
| --- | --- | --- | --- |
| `amount` | integer | ya | Nominal dalam IDR. Maksimal 10.000.000. |

### Response

```json
{
  "success": true,
  "message": "QRIS created successfully",
  "data": {
    "amount": 10000,
    "qr_string": "00020101021226760024ID.CO.SPEEDCASH.MERCHANT...",
    "qr_url": "https://v1-gateway.autogopay.site/interactive/qr/42904806",
    "invoice_id": "42904806",
    "ref_no": "INTR6a9122e85ff5c",
    "timestamp": "2026-08-28 12:55:52",
    "expired_date": "2026-08-28 13:55:52"
  }
}
```

- `qr_url` bisa langsung dipakai di tag `<img>` tanpa autentikasi.
- Simpan `invoice_id` dan `ref_no` untuk cek status.

---

## QRIS Interactive: Cek Status Interactive

_Cek status pembayaran QRIS Interactive dengan invoice_id dan ref_no._

```bash
curl -X POST https://v1-gateway.autogopay.site/interactive/qris/status \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"invoice_id":"42844055","ref_no":"INTR6a8fca6ec0bcd"}'
```

### Body

| Parameter | Tipe | Wajib | Keterangan |
| --- | --- | --- | --- |
| `invoice_id` | string | ya | invoice_id dari generate QRIS. |
| `ref_no` | string | ya | ref_no dari generate QRIS. |

### Response

**Sudah dibayar**

```json
{
  "success": true,
  "message": "Transaction successful",
  "data": {
    "invoice_id": "42844055",
    "ref_no": "INTR6a8fca6ec0bcd",
    "status": "success",
    "issuer_name": "Mandiri",
    "customer_name": "NAMA PEMBAYAR",
    "paid_at": "2026-08-27 12:26:29",
    "amount": 1000,
    "tran_id": "602232633",
    "rrn": "608273178312"
  }
}
```

**Pending**

```json
{
  "success": false,
  "message": "Transaction pending",
  "data": {
    "invoice_id": "42844055",
    "ref_no": "INTR6a8fca6ec0bcd",
    "status": "pending"
  }
}
```

### Pola polling

Polling endpoint ini setiap 3 sampai 5 detik sampai `status` menjadi `success`, atau berhenti setelah 15 menit.

```js
async function tungguPembayaran(invoiceId, refNo) {
  const maksPercobaan = 300; // 15 menit dengan interval 3 detik
  for (let i = 0; i < maksPercobaan; i++) {
    const res = await fetch('https://v1-gateway.autogopay.site/interactive/qris/status', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer agp_API_KEY_KAMU',
      },
      body: JSON.stringify({ invoice_id: invoiceId, ref_no: refNo }),
    });
    const data = await res.json();
    if (data.success && data.data.status === 'success') return data.data;
    await new Promise((r) => setTimeout(r, 3000));
  }
  return null; // timeout
}
```

---

## InstaQRIS

_QRIS dinamis lewat InstaQRIS (PT Bank Mega)._

| Endpoint | Fungsi |
| --- | --- |
| `POST /instaqris/create` | Buat QRIS dari nominal |
| `GET /instaqris/transactions` | Mutasi transaksi masuk |

Akun InstaQRIS harus dihubungkan dulu di halaman InstaQRIS pada dashboard.

---

## InstaQRIS: Generate QRIS InstaQRIS

_Buat QRIS dinamis dengan nominal custom lewat InstaQRIS._

> **Batasi generate QRIS**
>
> Maksimal 1–2 kali per transaksi. Buat QRIS baru hanya jika pembayaran sebelumnya SUCCESS atau QRIS lama sudah EXPIRED, supaya tidak dianggap spam dan akun merchant tidak diblokir. Aturan lengkap.

> **Batas**
>
> Nominal maksimal Rp 10.000.000. QRIS berlaku sekitar 15 menit.

```bash
curl -X POST https://v1-gateway.autogopay.site/instaqris/create \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"amount":10000}'
```

### Body

| Parameter | Tipe | Wajib | Keterangan |
| --- | --- | --- | --- |
| `amount` | integer | ya | Nominal dalam rupiah (1 sampai 10.000.000). |

### Response

```json
{
  "success": true,
  "message": "QRIS created successfully",
  "data": {
    "amount": 10000,
    "bill_number": "17886121700461",
    "expires_in": 900,
    "outlet_id": "127652670",
    "qr_url": "https://v1-gateway.autogopay.site/instaqris/qr/17886121700461"
  }
}
```

### Memakai qr_url

`qr_url` bisa langsung dipakai sebagai `src` di tag `<img>` atau dibuka di browser selama 15 menit.

```html
<img src="https://v1-gateway.autogopay.site/instaqris/qr/17886121700461" alt="QRIS pembayaran" />
```

---

## InstaQRIS: Mutasi InstaQRIS

_Ambil riwayat transaksi masuk InstaQRIS untuk rentang tanggal tertentu._

```bash
curl -X GET https://v1-gateway.autogopay.site/instaqris/transactions?start_date=2026-09-05&end_date=2026-09-05 \
  -H "Authorization: Bearer YOUR_API_KEY"
```

### Query

| Parameter | Tipe | Wajib | Keterangan |
| --- | --- | --- | --- |
| `start_date` | YYYY-MM-DD | tidak | Tanggal mulai. Default hari ini. |
| `end_date` | YYYY-MM-DD | tidak | Tanggal akhir. Default hari ini. |

### Response

```json
{
  "success": true,
  "data": {
    "transactions": [
      {
        "amount": 10,
        "bill": "93600815",
        "brand": "via Mandiri",
        "buyer": "NAMA PEMBELI - 609053974222",
        "date": "2026-09-05T12:11:29.729Z",
        "id": "605543868",
        "issuer": "Mandiri",
        "name": "Terima Pembayaran",
        "rc": "00",
        "time": "19:11:29",
        "type": "IN"
      }
    ]
  }
}
```

---

## BCA Merchant

_Buat QRIS dari outlet BCA Merchant dan cek mutasi transaksi masuk._

| Endpoint | Fungsi |
| --- | --- |
| `POST /bca/qris/create` | Buat QRIS dinamis dari nominal |
| `GET /bca/transactions` | Cek mutasi transaksi masuk per tanggal |

Sebelum memakai endpoint di atas, hubungkan akun BCA Merchant dan pilih outlet di menu **BCA Merchant** pada dashboard.

> **Tanpa cek status otomatis**
>
> BCA Merchant tidak menyediakan cek status per QRIS. Tidak ada auto poller dan tidak ada webhook untuk provider ini. Untuk memastikan pembayaran masuk, cocokkan nominal dan waktu di mutasi.

---

## BCA Merchant: Generate QRIS BCA

_Buat QRIS dinamis dengan nominal persis dari QRIS statis outlet BCA Merchant._

> **Batasi generate QRIS**
>
> Maksimal 1–2 kali per transaksi. Buat QRIS baru hanya jika pembayaran sebelumnya SUCCESS atau QRIS lama sudah EXPIRED, supaya tidak dianggap spam dan akun merchant tidak diblokir. Aturan lengkap.

```bash
curl -X POST https://v1-gateway.autogopay.site/bca/qris/create \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"amount":50000}'
```

### Body

| Parameter | Tipe | Wajib | Keterangan |
| --- | --- | --- | --- |
| `amount` | integer | ya | Nominal dalam IDR, 1 sampai 10.000.000. Dibayar persis sesuai nominal ini. |

### Response

```json
{
  "success": true,
  "message": "QRIS BCA dibuat",
  "data": {
    "transaction_id": "BCA-3F9A1C7E52D04B8A",
    "amount": 50000,
    "qr_string": "00020101021226...5405500005802ID...6304A1B2",
    "qr_url": "https://v1-gateway.autogopay.site/bca/qr/BCA-3F9A1C7E52D04B8A",
    "transaction_time": "2026-10-16 10:30:00",
    "expiry_time": "2026-10-16 10:45:00"
  }
}
```

| Field | Arti |
| --- | --- |
| `transaction_id` | ID QRIS di AutoGoPay. Tidak muncul di mutasi BCA. |
| `amount` | Nominal yang harus dibayar |
| `qr_string` | Raw QRIS string kalau mau render QR sendiri |
| `qr_url` | URL gambar QR (PNG). Setelah `expiry_time`, URL ini mengembalikan 410. |
| `expiry_time` | Batas berlaku `qr_url` (WIB) |

> **Cara cek pembayaran**
>
> Setelah pelanggan membayar, panggil mutasi untuk tanggal hari ini dan cari transaksi dengan nominal yang sama. Kalau ada beberapa pembayaran dengan nominal sama di waktu berdekatan, bedakan lewat waktu transaksinya.

### Error

| Status | Pesan |
| --- | --- |
| 400 | `Nominal harus antara 1 dan 10.000.000` |
| 400 | `Akun BCA belum terhubung` atau `Pilih outlet BCA dulu` |
| 401 | `API key is required` atau API key tidak valid |
| 403 | Masa aktif langganan habis |

---

## BCA Merchant: Mutasi BCA

_Ambil daftar transaksi masuk ke outlet BCA Merchant per tanggal._

```bash
curl -X GET https://v1-gateway.autogopay.site/bca/transactions?date=2026-10-16&page=1 \
  -H "Authorization: Bearer YOUR_API_KEY"
```

### Query

| Parameter | Tipe | Wajib | Keterangan |
| --- | --- | --- | --- |
| `date` | string | tidak | Tanggal format YYYY-MM-DD (WIB). Default hari ini. |
| `page` | integer | tidak | Nomor halaman, mulai dari 1. Satu halaman berisi maksimal 50 transaksi. |

### Response

```json
{
  "success": true,
  "data": {
    "date": "2026-10-16",
    "page": 1,
    "transactions": [
      { "...": "data transaksi apa adanya dari BCA" }
    ]
  }
}
```

| Field | Arti |
| --- | --- |
| `date` | Tanggal mutasi yang diambil |
| `page` | Halaman yang diambil |
| `transactions` | Daftar transaksi dari outlet yang dipilih |

> **Format item mengikuti BCA**
>
> Isi setiap item di `transactions` diteruskan apa adanya dari BCA Merchant, tanpa diubah. Nama field-nya ditentukan BCA dan bisa berubah. Ambil nominal, waktu, dan nomor referensi dari field yang tersedia di respons kamu.

Kalau `transactions` berisi 50 item, kemungkinan masih ada halaman berikutnya. Naikkan `page` sampai jumlah item kurang dari 50.

### Error

| Status | Pesan |
| --- | --- |
| 400 | `Format tanggal harus YYYY-MM-DD` |
| 400 | `Akun BCA belum terhubung` atau `Pilih outlet BCA dulu` |
| 502 | BCA sedang tidak bisa dihubungi, coba lagi |

---

## Binance Pay
_Terima pembayaran Binance Pay (USDT) memakai API key read-only akun Binance Anda sendiri. Pembayaran terdeteksi otomatis dari mutasi, webhook terkirim sendiri._


| Endpoint | Fungsi |
| --- | --- |
| `POST /binance/create` | Buat transaksi langsung dalam USDT, nominal bayar unik |
| `GET /binance/transactions` | Riwayat mutasi Binance Pay |
| `POST /binance/connect` | Hubungkan akun Binance (API key + secret + Binance ID) |
| `GET /binance/status` | Cek status koneksi Binance |
| `POST /binance/disconnect` | Putuskan akun Binance |

## Cara kerja

Ini bukan checkout resmi Binance Pay dan tidak ada QR/order dari Binance. Alurnya:

1. Anda menghubungkan akun Binance sendiri memakai API key **read-only** (hanya izin **Enable Reading**). Key tidak bisa trading dan tidak bisa menarik dana.
2. `POST /binance/create` menerima nominal langsung dalam USDT (`amount_usdt`, maks 4 angka desimal) lalu menambahkan kode unik 0.0001–0.0999 USDT menjadi nominal bayar **unik**. Tanpa konversi mata uang.
3. Tampilkan `pay_amount` (USDT) dan `binance_id` tujuan ke pembeli. Pembeli transfer manual lewat Binance Pay dengan nominal **persis** itu.
4. Sistem mencocokkan mutasi masuk tiap ±20 detik. Bila cocok, transaksi lunas dan webhook callback terkirim dengan `payment_method: "BINANCE_PAY"`.

> **Nominal harus persis**
>
> Pembayaran dicocokkan dari nominal uniknya. Transfer nominal bulat tanpa kode unik, atau salah satu digit saja, **tidak akan terdeteksi lunas**. Tampilkan `pay_amount` apa adanya ke pembeli dan tekankan transfer tepat sampai angka terakhir.

## Syarat

- Akun AutoGoPay sudah aktivasi (activation key) dan masa aktifnya berlaku, sama seperti provider lain. Semua endpoint `/binance/*` menolak user yang belum aktivasi/kedaluwarsa.
- Akun Binance: KYC selesai, 2FA aktif, pernah deposit ke Spot Wallet.
- API key Binance tipe **System generated** dengan izin **Enable Reading saja**. Key berizin withdraw/trading/futures/transfer/options ditolak saat connect dan tidak disimpan.
- Kunci IP key ke IP server AutoGoPay (*Restrict access to trusted IPs only*) bila opsi tersedia.

Panduan bergambar mengambil API key ada di menu **Binance Pay** pada dashboard.

## Masa berlaku

Transaksi berlaku 15 menit (`expires_at`). Pembayaran yang masuk sampai 30 menit sesudah kedaluwarsa masih diterima sebagai lunas terlambat. Limit transfer pembeli mengikuti level KYC akun Binance mereka.

---

## Binance Pay: Buat Transaksi Binance Pay
_Buat transaksi Binance Pay langsung dalam USDT. Respons berisi nominal USDT unik yang harus ditransfer pembeli._

Base URL: `https://v1-gateway.autogopay.site` · Header: `Authorization: Bearer <API_KEY>`

```bash
curl -X POST https://v1-gateway.autogopay.site/binance/create \
  -H "Authorization: Bearer <API_KEY>" \
  -H "Content-Type: application/json" \
  -d '{"amount_usdt":10.5,"order_id":"INV-123"}'
```

## Body

| Parameter | Tipe | Wajib | Keterangan |
| --- | --- | --- | --- |
| `amount_usdt` | number | ya | Nominal dalam USDT, boleh desimal, maksimal 4 angka desimal. Harus lebih dari 0. |
| `order_id` | string | tidak | ID order Anda, maksimal 64 karakter. Ikut dikirim di webhook. |

Nominal langsung dalam USDT, tanpa konversi mata uang. Sistem menambahkan kode unik 0.0001–0.0999 USDT ke `amount_usdt` supaya tidak bentrok dengan transaksi pending lain milik Anda; hasil akhirnya adalah `pay_amount`.

## Response

```json
{
  "success": true,
  "message": "Transaksi Binance Pay dibuat",
  "data": {
    "transaction_id": "BNB-0123456789ABCDEF",
    "order_id": "INV-123",
    "amount_usdt": "10.5",
    "pay_amount": "10.5427",
    "pay_currency": "USDT",
    "binance_id": "123456789",
    "payment_method": "BINANCE_PAY",
    "status": "pending",
    "transaction_time": "2026-12-17 19:30:00",
    "expires_at": 1765971900,
    "expiry_time": "2026-12-17 19:45:00",
    "instructions": [
      "Buka aplikasi Binance, masuk ke menu Pay lalu pilih Send/Kirim.",
      "Pilih kirim ke Binance ID, lalu masukkan ID tujuan: 123456789.",
      "Pilih mata uang USDT.",
      "Masukkan nominal persis 10.5427 USDT. Jangan dibulatkan, angka di belakang koma adalah kode unik penanda pembayaranmu.",
      "Konfirmasi pengiriman dan selesaikan sebelum 2026-12-17 19:45:00 WIB."
    ],
    "warning": "Nominal harus persis 10.5427 USDT termasuk angka di belakang koma. Nominal yang berbeda tidak akan terdeteksi otomatis sebagai pembayaran lunas."
  }
}
```

| Field | Arti |
| --- | --- |
| `transaction_id` | ID transaksi di AutoGoPay, format `BNB-...` |
| `amount_usdt` | Nominal USDT yang Anda kirim |
| `pay_amount` | Nominal USDT **persis** yang wajib ditransfer pembeli, termasuk kode unik |
| `binance_id` | Binance ID tujuan transfer (milik Anda) |
| `expires_at` | Batas berlaku transaksi (unix), 15 menit. Pembayaran sampai 30 menit sesudahnya masih diterima |
| `expiry_time` | Batas berlaku yang sama dalam waktu WIB |
| `instructions` | Langkah pembayaran Bahasa Indonesia siap tampil ke pembeli, sudah berisi Binance ID, nominal persis, dan batas waktu transaksi ini |
| `warning` | Satu kalimat peringatan bahwa nominal harus persis termasuk angka di belakang koma |

Tampilkan `instructions` + `warning` langsung ke pembeli, tidak perlu menyusun instruksi transfer sendiri. Konfirmasi lunas bisa telat sampai ±20 detik karena deteksi lewat polling mutasi.

## Webhook

Saat pembayaran cocok, callback POST dikirim ke URL callback Anda (header `X-Signature`, sama seperti provider lain):

```json
{
  "transaction_id": "BNB-0123456789ABCDEF",
  "order_id": "INV-123",
  "amount_usdt": "10.5",
  "status": "PAID",
  "payment_method": "BINANCE_PAY",
  "pay_amount": "10.5427",
  "pay_currency": "USDT",
  "binance_transaction_id": "...",
  "payer_name": "Pembeli",
  "paid_at": "2026-12-17 19:31:00"
}
```

> **Nominal salah tidak lunas**
>
> Transfer yang nominalnya tidak persis sama dengan `pay_amount` — termasuk nominal bulat tanpa kode unik — tidak melunasi transaksi dan tidak memicu webhook.

## Error

| Status | Pesan |
| --- | --- |
| 400 | `amount_usdt` <= 0, lebih dari 4 angka desimal, atau akun Binance belum terhubung |
| 401 | `API key is required` atau API key tidak valid |
| 403 | Masa aktif langganan habis / belum aktivasi |

---

## Binance Pay: Mutasi Binance Pay
_Riwayat mutasi Binance Pay akun Anda, diambil memakai API key read-only yang terhubung._


```bash
curl -X GET "https://v1-gateway.autogopay.site/binance/transactions?limit=20" \
  -H "Authorization: Bearer <API_KEY>"
```

## Query

| Parameter | Tipe | Wajib | Keterangan |
| --- | --- | --- | --- |
| `limit` | integer | tidak | Jumlah mutasi terbaru, maksimal 100. |

## Response

```json
{
  "success": true,
  "message": "Mutasi Binance Pay diambil",
  "data": {
    "transactions": [
      {
        "transaction_id": "...",
        "order_type": "PAY",
        "amount": "10.0427",
        "currency": "USDT",
        "is_money_in": true,
        "payer_name": "Pembeli",
        "transaction_time": "2026-12-17 19:31:00"
      }
    ]
  }
}
```

| Field | Arti |
| --- | --- |
| `transaction_id` | ID mutasi di Binance |
| `order_type` | Jenis mutasi Binance, mis. `PAY` |
| `amount` | Nominal mutasi (string desimal) |
| `currency` | Mata uang mutasi, mis. `USDT` |
| `is_money_in` | `true` bila dana masuk |
| `payer_name` | Nama pengirim bila tersedia dari Binance |
| `transaction_time` | Waktu mutasi (WIB) |

Untuk memastikan transaksi Anda lunas, andalkan webhook `BINANCE_PAY` — endpoint ini untuk melihat riwayat dan mencocokkan manual bila perlu.
