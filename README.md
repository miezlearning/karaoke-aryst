# Karaoke Queue

Aplikasi antrian karaoke lokal dengan playback langsung dari YouTube memakai `yt-dlp`, tanpa iklan dan tanpa dependensi npm (`node:http` native). Dirancang mengikuti panduan visual di [DESIGN.md](DESIGN.md) dengan mode tema gelap dan terang di konsol operator.

## Peringatan penting

- Mengambil stream YouTube langsung melanggar Terms of Service YouTube.
- YouTube bisa mengubah player, PO token, atau signature kapan saja. Prototype ini bisa rusak sewaktu-waktu.
- Untuk venue komersial, ini bukan lisensi pertunjukan publik. Gunakan konten yang kamu punya haknya, atau lisensi karaoke yang sesuai.
- Jangan jadikan jalur ini fondasi produk yang dijual ke banyak venue tanpa keputusan hukum dan operasional yang jelas.

## Yang sudah jalan

- Satu kertas = satu tiket = satu nomor antrian.
- Satu tiket berisi 1 atau 2 lagu.
- Lagu diunduh lewat `yt-dlp`, digabung dengan `ffmpeg`, lalu diputar di browser.
- Ganti lagu ke-2 saat lagu ke-1 sedang diputar, tanpa mengubah nomor antrian.
- Ganti lagu saat masih menunggu, termasuk saat unduhan awal belum selesai.
- Skip lagu, no-show, batalkan tiket, reset sesi.
- Kontrol player dari operator: jeda/lanjutkan, seek lewat slider atau tombol −5/+5 detik, ulang dari awal, volume dan mute TV, progres lagu (berjalan/sisa), status koneksi layar, dan info lagu berikutnya. Pintasan keyboard saat tidak sedang mengetik: `Space` jeda/lanjut, `←`/`→` mundur/maju 5 detik, `R` ulang dari awal.
- Pilihan meja berupa tombol, bukan input teks. Ada opsi nama meja lain untuk meja khusus.
- Pencarian YouTube di operator: tombol **Cari** di lagu 1, lagu 2, dan dialog ganti lagu. Hasil tampil sebagai daftar dengan thumbnail, judul, dan durasi. Ada filter nada **Semua / Pria / Wanita**.
- Layar TV terpisah. Kartu now playing hanya muncul sebentar di awal lagu; kartu lagu berikutnya muncul di 20 detik terakhir dan menampilkan nomor, meja, serta judul lagu berikutnya.
- State disimpan di `data/state.json`, jadi tahan restart — termasuk posisi lagu, status jeda, volume, dan mute. Layar TV melapor tiap detik, jadi refresh atau buka ulang `/display` (bahkan dari browser/perangkat lain) melanjutkan dari posisi terakhir, bukan dari awal.
- Media disajikan dengan dukungan HTTP range, jadi bisa di-seek.
- Update realtime lewat SSE.

## Bedanya dengan Stream Tube

Stream Tube memakai Rust + GPUI + libmpv dan memutar stream adaptif langsung. Prototype ini memakai `yt-dlp` untuk mengunduh file MP4 lokal lebih dulu, lalu browser memutar file itu.

Kenapa begitu:

- Browser tidak perlu menangani DASH/HLS dan sinkronisasi video/audio terpisah.
- Lebih stabil untuk demo dan antrian.
- Bisa di-seek, di-pause, dan overlay UI lebih mudah.
- Tetap tanpa iklan karena yang diambil adalah file stream, bukan halaman YouTube.

Kalau nanti butuh true streaming, player bisa diganti ke adapter `mpv` tanpa mengubah model antrian.

## Kebutuhan

- Node.js 20 atau lebih baru.
- `ffmpeg` di `PATH`.
- `yt-dlp.exe` di folder `tools/`, atau set `YTDLP_PATH`.
- Koneksi internet saat menyiapkan lagu.

## Instalasi di komputer baru (rekomendasi)

Untuk komputer venue yang masih polos (belum ada Node.js/ffmpeg/Git/winget sama sekali), cukup:

1. Unduh repo ini (bisa lewat tombol **Code → Download ZIP** di GitHub tanpa perlu Git), lalu ekstrak di folder pilihan, misalnya `C:\karaoke`.
2. Klik dua kali **`1-setup.bat`** — sekali saja. Script ini bekerja **tanpa `winget` dan tanpa `git`**: bila `winget` tidak ada, otomatis mengunduh Node.js LTS resmi (atau versi portabel ke `tools\node\` bila tanpa izin admin), mengunduh ffmpeg resmi (atau memakai salinan lokal yang sudah ada), mengunduh `yt-dlp.exe`, dan membuat shortcut **Operator Karaoke** + **Layar TV Karaoke** di Desktop. Karena server kini berjalan dengan Node.js murni (zero-dependency), tidak perlu `npm install`.
3. Klik dua kali **`2-mulai.bat`** setiap acara. Server berjalan di jendela itu (jangan ditutup selama acara) dan browser operator terbuka otomatis.
4. Untuk memperbarui aplikasi di kemudian hari tanpa perlu Git, klik dua kali **`3-update.bat`** (file di `data/`, `cache/`, `tools/`, dan `node_modules/` tetap aman).

Catatan: aplikasi ini tidak bisa dipindah ke GitHub Pages atau Vercel. Keduanya adalah hosting statis/serverless, sedangkan aplikasi butuh server lokal yang berjalan terus-menerus, menjalankan `yt-dlp`/`ffmpeg`, mengunduh lagu di background (bisa bermenit-menit), menyimpan antrean, dan melayani file video. Hosting statis/serverless hanya cocok sebagai halaman unduhan menuju repo/release ini.

Tips hemat unduhan: kalau internet di lokasi pelan, salin folder `bin` dari ffmpeg yang sudah terpasang di komputer lain ke `tools\ffmpeg\bin\` atau `C:\ffmpeg\bin\` (seluruh isi folder, termasuk file `.dll` — jangan hanya `ffmpeg.exe`), lalu jalankan `1-setup.bat`. Baik `1-setup.bat` maupun `2-mulai.bat` otomatis mendeteksi salinan tersebut (atau `ffmpeg` yang sudah ada di `PATH`) dan melewati unduhan ffmpeg. Hal yang sama berlaku untuk `yt-dlp.exe`: letakkan di `tools/` dan setup akan memakainya langsung.

## Menjalankan manual (komputer dev)

Prasyarat: Node.js 20+, `ffmpeg` di PATH, `yt-dlp.exe` di `tools/`.

```powershell
cd "C:\Users\Miez\Documents\Programming\Karaoke System"
node server.js
```

Buka:

- Operator: http://localhost:3000
- Layar TV: http://localhost:3000/display

Di layar TV, klik **Aktifkan layar** sekali. Ini diperlukan browser untuk mengizinkan autoplay.

Kalau `yt-dlp` belum ada:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup-ytdlp.ps1
```

Atau letakkan manual `yt-dlp.exe` di `tools/`.

## Alur pakai

1. Di operator, klik tombol meja. Kalau meja tidak ada di daftar, pakai **Nama meja lain...**.
2. Untuk setiap lagu, tempel URL YouTube atau tekan **Cari**. Di dialog pencarian, pilih nada **Semua / Pria / Wanita**, lalu pilih versi karaoke yang tepat.
3. Tekan **Terbitkan dan antrikan**.
3. Tunggu status lagu menjadi **Siap**. File sedang diunduh di background.
4. Kalau belum ada lagu yang diputar, server otomatis memutar tiket pertama yang siap. Kalau tidak, tekan **Putar berikutnya**.
5. Saat lagu ke-1 sedang diputar, tombol **Ganti** pada lagu ke-2 masih muncul. Itu untuk kasus pelanggan berubah pikiran.
6. Setelah lagu ke-2 selesai, tiket selesai dan antrian lanjut.

## Konfigurasi

Environment variable:

| Variable | Default | Arti |
|---|---|---|
| `PORT` | `3000` | Port server |
| `MAX_HEIGHT` | `1080` | Batas tinggi video |
| `MAX_SONG_SECONDS` | `600` | Batas durasi lagu |
| `YTDLP_PATH` | `tools/yt-dlp.exe` | Lokasi binary yt-dlp |
| `TABLES` | `1-12` | Daftar tombol meja. Bisa rentang (`1-12`) atau label dipisah koma (`Meja 1,VIP 1,Outdoor`) |

Contoh:

```powershell
$env:MAX_HEIGHT = "480"
npm start
```

Contoh daftar meja khusus:

```powershell
$env:TABLES = "1-8,VIP 1,VIP 2,Outdoor"
npm start
```

## Struktur

```
server.js           Server Express, state antrian, API, SSE, media range
public/index.html   Operator console
public/display.html Layar TV
public/operator.js  Logika operator
public/display.js   Logika player dan overlay
public/style.css    Tampilan operator dan layar
data/state.json     State runtime, dibuat otomatis
cache/              File MP4 hasil unduhan
tools/yt-dlp.exe    Binary yt-dlp
```

## API singkat

| Method | Path | Fungsi |
|---|---|---|
| `GET` | `/api/config` | Daftar meja untuk operator |
| `GET` | `/api/state` | State saat ini |
| `GET` | `/api/search?q=...&pitch=male\|female` | Cari lagu di YouTube, maksimal 10 hasil |
| `GET` | `/api/events` | SSE realtime |
| `POST` | `/api/tickets` | Buat tiket, body `{label, songs: [url, url]}` |
| `POST` | `/api/tickets/:id/slots/:slot/replace` | Ganti lagu, body `{url}` |
| `POST` | `/api/tickets/:id/skip` | Skip lagu yang sedang diputar |
| `POST` | `/api/tickets/:id/no-show` | Tandai no-show |
| `POST` | `/api/tickets/:id/void` | Batalkan tiket |
| `POST` | `/api/play/next` | Putar tiket berikutnya |
| `POST` | `/api/play/ended` | Dipanggil player saat lagu selesai |
| `POST` | `/api/play/error` | Dipanggil player saat video gagal |
| `POST` | `/api/play/progress` | Laporan posisi dari layar TV, body `{ticketId, slotNo, position, seekId, playing, blocked}` |
| `POST` | `/api/play/pause` / `/resume` | Jeda / lanjutkan lagu |
| `POST` | `/api/play/seek` | Lompat ke posisi, body `{position}` (detik) |
| `POST` | `/api/play/restart` | Ulang dari awal dan putar |
| `POST` | `/api/play/volume` | Atur volume/mute TV, body `{volume, muted}` |
| `POST` | `/api/session/reset` | Reset sesi |

## Kalau video tidak mau diputar

1. Pastikan layar TV sudah diklik **Aktifkan layar** sekali. Kalau kartu operator menunjukkan “Layar TV tidak melapor”, buka kembali `/display` di TV — pause/seek tidak akan sampai selama layar tertutup atau mati.
2. Kalau lagu dijeda operator tapi TV tetap berbunyi, cek ada berapa tab `/display` yang terbuka: hanya satu yang boleh aktif, dan tab/baris lain yang terbuka bisa saling menimpa laporan posisi.
3. Cek `tools\yt-dlp.exe --version` dan `ffmpeg -version`.
4. Kalau unduhan lama gagal, hapus file `cache\<videoId>.mp4` lalu ganti lagu lagi.
5. Kalau YouTube mengubah sesuatu, perbarui `yt-dlp` dengan menjalankan ulang `scripts\setup-ytdlp.ps1`.
6. Untuk akses dari TV lain di LAN, izinkan port 3000 di Windows Firewall.

## Batasan prototype

- Tidak ada login. Jangan buka ke internet publik.
- Antrian bergantung pada halaman `/display` yang tetap terbuka. Kalau TV atau browser mati, lagu tidak mengirim sinyal selesai; operator harus menekan **Skip lagu**.
- Hanya buka satu `/display`. Dua layar akan memutar audio yang sama bersamaan.
- Posisi playback dilaporkan layar TV ke server tiap detik. Akurasinya tergantung laporan terakhir: kalau TV mati mendadak, posisi bisa tertinggal sampai ±1 detik. Kontrol pause/seek hanya bisa diterapkan selama satu `/display` terbuka dan terhubung; kalau layar tidak melapor >5 detik, operator melihat peringatan dan kontrol transien dinonaktifkan (volume/mute tetap tersimpan di server dan diterapkan saat layar kembali).
- Slot lagu 2 opsional. Kalau aturan venue mewajibkan 2 lagu, isi keduanya; validasi wajib 2 lagu belum diterapkan.
- Pencarian memakai `yt-dlp ytsearch`, bukan YouTube Data API. Hasil bisa berubah dan tidak ada preview audio.
- Belum ada printer kertas atau QR.
- Belum ada self-order dari meja atau pembayaran QRIS.
- Belum ada batas maksimal tiket aktif per orang.
- Belum ada timer panggilan dan no-show otomatis.
- Belum ada multi-room atau multi-venue.
- Belum ada ubah key atau tempo.
- Setiap lagu diunduh penuh, jadi butuh disk dan waktu tunggu.
- File cache tidak pernah dibersihkan otomatis.
- Satu lagu yang gagal bisa membuat tiket menunggu sampai operator mengganti atau membatalkan.

## Konsep self-order QRIS (belum dibuat)

Alurnya bisa seperti ini:

1. Setiap meja punya QR permanen yang membuka halaman pesanan, misalnya `/order?table=7`.
2. Tamu mencari lagu dengan pencarian yang sama, memilih versi karaoke, lalu memilih 1–2 lagu.
3. Tamu membayar lewat QRIS. Setelah pembayaran terkonfirmasi, tiket otomatis masuk antrian dengan nomor baru.
4. Operator tetap bisa mengganti versi lagu, menolak pesanan, atau refund kalau lagu tidak tersedia.

Yang dibutuhkan untuk QRIS sungguhan: merchant QRIS dan payment gateway (Midtrans, Xendit, DOKU, dan sejenisnya), endpoint webhook publik dengan verifikasi signature, idempotensi, expiry, rekonsiliasi, serta kebijakan refund. QRIS statis dari bank tidak memberi konfirmasi otomatis.

Catatan penting: pembayaran membuat penggunaan konten YouTube makin jelas komersial. Jangan aktifkan QRIS untuk publik sebelum lisensi konten dan kepatuhan hukumnya beres. Tahap yang lebih aman: self-order tanpa bayar dulu, pesanan masuk sebagai **pending** dan disetujui operator, baru kemudian tambah QRIS di sandbox.

## Langkah berikutnya yang masuk akal

1. Self-order dari meja tanpa pembayaran, dengan persetujuan operator.
2. Cetak kertas dengan nomor besar dan QR meja.
3. SQLite dan event log untuk audit.
4. Timer panggilan, no-show otomatis, dan kebijakan lock.
5. Peran operator, host, dan manager.
6. QRIS sandbox dan rekonsiliasi pembayaran.
7. Adapter `mpv` untuk true streaming.
8. Multi-room dan deployment satu perangkat per venue.
