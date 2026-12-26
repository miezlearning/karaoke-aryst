# Karist

Aplikasi karaoke lokal berbasis Node.js (nol dependensi npm) untuk mengatur antrian dari tablet, memutar musik latar saat panggung kosong, menampilkan video di layar TV, dan menerima permintaan lagu tamu lewat Wi-Fi LAN.

## Daftar Isi

- [Preview](#preview)
- [Fitur Utama](#fitur-utama)
- [Browser vs Native Player (`mpv`)](#browser-vs-native-player-mpv)
- [Cara Pakai](#cara-pakai)
- [Kelebihan dan Kekurangan](#kelebihan-dan-kekurangan)
- [Kebutuhan Sistem](#kebutuhan-sistem)
- [Cara Pasang dan Menjalankan](#cara-pasang-dan-menjalankan)
- [Referensi](#referensi)

## Preview

<p align="center">
  <img src="docs/preview.gif" alt="Demo singkat Karist" width="880" />
</p>

| Panel Operator (`/`) | Layar TV Musik Latar (`/display`) |
| :---: | :---: |
| <img src="docs/preview-operator.png" alt="Panel operator Karist" width="440" /> | <img src="docs/preview-bgm-tv.png" alt="Layar TV saat musik latar diputar" width="440" /> |
| **Hitung Mundur Panggung (`/display`)** | **Pilih Lagu Tamu (`/pilih`)** |
| <img src="docs/preview-display.png" alt="Hitung mundur giliran di layar TV" width="440" /> | <img src="docs/preview-pilih.png" alt="Halaman pilih lagu tamu" width="440" /> |

## Fitur Utama

| Bagian | Keterangan |
| :--- | :--- |
| Antrian dan panggung | Satu tiket per meja (1 sampai 2 lagu), pindah urutan, ganti lagu tanpa mengubah nomor, skip lagu atau meja, bel panggilan ke TV, dan hitung mundur yang baru mulai setelah layar TV siap. |
| Musik latar (BGM) | Diputar otomatis saat panggung kosong, dijeda saat ada antrian karaoke, lalu berlanjut kembali setelah antrian selesai. Mendukung audio panjang hingga 6 jam dengan pembacaan bertahap (`&range=`) agar loading dan seek cepat. |
| Pencarian dan `/pilih` | Cari lagu dari panel operator (termasuk filter nada pria/wanita) dan tampilkan hasilnya di layar TV. Tamu di jaringan yang sama bisa ikut membuat tiket lewat `/pilih`. |
| Antrian Live (`/antrian`) | Halaman publik khusus pelanggan untuk memantau lagu aktif, giliran meja berikutnya, estimasi tunggu, dan fitur sorot **Meja Saya** secara real-time tanpa kode akses (mendukung tema terang/gelap). |
| Rekap meja dan pisah tamu | Mengelompokkan lagu per meja lengkap dengan filter, salin teks, dan ekspor PNG. Jika meja masih tercatat di rekap, aplikasi mengingatkan operator untuk memisahkan tamu lama dan tamu baru. |
| Pemulihan error | Saat video gagal diputar, antrian ditahan agar operator bisa memilih Coba Putar Lagi, Cari Versi Lain, atau Lewati. Segmen ekor rusak pada HLS YouTube dipangkas otomatis agar video tidak berhenti di `00:00`. |
| Mode ringan PC 4 GB | Tersedia preset `480p Ringan`, deteksi otomatis `LOW_MEM_HOST` untuk PC RAM 6 GB ke bawah, pembatas proses `yt-dlp`, dan opsi pemutar TV berbasis `mpv`. |
| Tipografi TV jarak jauh | Browser `/display` dan overlay `mpv` memakai tipografi besar kontras tinggi untuk layar TV kafe jarak 5 sampai 10 meter tanpa menutup lirik video. |
| Laporan error & OOM Telegram | Pelaporan terbatasi (`telegram-reporter.js`) dengan konfigurasi lokal `data/telegram.json` atau relay URL, peringatan dini Pre-OOM disertai pembersihan cache otomatis, tangkapan crash fatal Node via `Mulai-Karist.bat`, dan antrean offline (`node telegram-reporter.js --test`). |

## Browser vs Native Player (`mpv`)

Karist menyediakan dua pilihan pemutar untuk layar TV yang bisa dipilih saat membuka `Mulai-Karist.bat`.

| Aspek | Browser (`/display`) | Native Player (`mpv`) |
| :--- | :--- | :--- |
| Pemakaian RAM | Sekitar 510 sampai 600 MB | Sekitar 175 sampai 290 MB (tergantung build dan resolusi) |
| Tampilan | Lengkap: piringan vinyl dengan cover lagu, blur latar, dan transisi web | Overlay vektor ringan: hitung mundur melingkar, layar idle dengan piringan vektor, ticker bawah, bel panggilan, hasil pencarian, dan kartu error |
| Aktivasi suara | Terkadang perlu klik **Aktifkan Layar** karena kebijakan autoplay browser | Langsung siap begitu jendela `mpv` terbuka |
| Lokasi layar TV | Bisa dibuka di perangkat lain lewat jaringan LAN (`/display`) | Tampil langsung di PC server (sambung HDMI ke TV) |
| Transisi lagu | Mendukung crossfade antar lagu | Berpindah langsung tanpa crossfade |
| Kebutuhan file | Pakai Chromium portabel opsional atau Edge/Chrome bawaan | Pakai `mpv.exe` yang sudah ada di PC (dicek otomatis di `tools\mpv`, `PATH`, Registry, `Downloads`, `Desktop`, `Documents`, dan folder `*mpv*`) atau unduh portabel sekitar 33 MB |

Saat memakai `mpv` yang sudah ada di PC, Karist menjalankannya dengan `--no-config` supaya konfigurasi atau shader eksternal tidak membuat berat atau bentrok dengan tampilan Karist. Jika `mpv.exe` tidak ditemukan atau gagal dijalankan, `Mulai-Karist.bat` mencegah mode `mpv` berjalan dan menyediakan pilihan unduh, pilih lokasi manual, atau kembali ke mode Browser.

### Perbandingan Tampilan

| Browser (`/display`) | Native Player (`mpv`) |
| :---: | :---: |
| **Musik latar / layar idle** | **Musik latar / layar idle** |
| <img src="docs/preview-bgm-tv.png" alt="Layar musik latar mode Browser" width="440" /> | <img src="docs/preview-mpv-bgm.png" alt="Layar musik latar mode Native Player mpv" width="440" /> |
| **Hitung mundur giliran** | **Hitung mundur giliran** |
| <img src="docs/preview-display.png" alt="Hitung mundur giliran mode Browser" width="440" /> | <img src="docs/preview-mpv-intro.png" alt="Hitung mundur giliran mode Native Player mpv" width="440" /> |
| **Perpindahan lagu ke-2 (1 antrian)** | **Perpindahan lagu ke-2 (1 antrian)** |
| <img src="docs/preview-display-same-ticket.png" alt="Perpindahan lagu ke-2 mode Browser" width="440" /> | <img src="docs/preview-mpv-same-ticket.png" alt="Perpindahan lagu ke-2 mode Native Player mpv" width="440" /> |

| Video, Ticker Bawah, dan Bel Panggil (`mpv`) | Kartu Tahan Error (`mpv`) |
| :---: | :---: |
| <img src="docs/preview-mpv-playing.jpg" alt="Video aktif dengan ticker bawah dan bel panggilan di mpv" width="440" /> | <img src="docs/preview-mpv-error.jpg" alt="Kartu tahan error saat video gagal diputar di mpv" width="440" /> |

## Cara Pakai

### 1. Membuat tiket dan memisahkan tamu baru di meja yang sama

<p align="center">
  <img src="docs/tutor-antrian.gif" alt="Tutorial membuat tiket dan memisahkan tamu baru" width="820" />
</p>

1. Pilih nomor meja di panel kiri. Meja bertitik menandakan sudah ada riwayat lagu di Rekap Meja, dan ringkasannya muncul di bawah daftar meja.
2. Cari lagu lewat tombol **Cari Lagu** atau tempel tautan YouTube untuk Lagu 1 (dan Lagu 2 jika perlu), lalu klik **Terbitkan Tiket**.
3. Jika meja tersebut belum ditutup, dialog konfirmasi akan menanyakan apakah pemesan masih **tamu yang sama** (gabung catatan) atau **tamu baru** (tutup catatan lama, buka catatan baru).

### 2. Memutar musik latar saat panggung kosong

<p align="center">
  <img src="docs/tutor-bgm.gif" alt="Tutorial mengatur musik latar di Karist" width="820" />
</p>

1. Klik tombol **Musik Latar** di panel operator, lalu tambahkan lagu atau kompilasi instrumental (hingga 6 jam) lewat pencarian judul atau tautan YouTube.
2. Saat tidak ada antrian karaoke dan layar TV aktif, tekan **Putar**. Volume, posisi lagu, dan perpindahan track diatur langsung dari dialog ini.
3. Ketika tiket karaoke masuk, musik latar otomatis dijeda dan baru berlanjut setelah seluruh tiket selesai.

## Kelebihan dan Kekurangan

<p align="center">
  <img src="docs/pros-cons.svg" alt="Kelebihan dan kekurangan Karist" width="900" />
</p>

Catatan: mengambil stream langsung dari YouTube melanggar Terms of Service YouTube, dan format player bisa berubah sewaktu-waktu. Karist juga bukan lisensi pertunjukan publik, sehingga penggunaan komersial tetap perlu menyesuaikan aturan konten yang berlaku.

## Kebutuhan Sistem

| Komponen | Minimum | Saran |
| :--- | :--- | :--- |
| Sistem operasi | Windows 10/11 64-bit | PC khusus dengan output HDMI ke TV |
| RAM dan penyimpanan | 4 GB RAM, 5 GB kosong | 8 GB RAM, SSD 20 GB kosong |
| Jaringan | Wi-Fi lokal 10 Mbps+ | Kabel LAN ke PC server, Wi-Fi 5 GHz untuk tablet dan tamu |
| Audio | Speaker atau mixer kabel | AUX 3.5 mm atau USB audio |
| Pemutar TV | Edge/Chrome yang ada atau `mpv.exe` | `mpv` untuk PC RAM 4 GB, Chromium portabel untuk tampilan web lengkap |

Pada PC dengan RAM 6 GB ke bawah, mode `LOW_MEM_HOST` aktif otomatis: resolusi dikunci ke `720p` (tersedia juga pilihan `480p Ringan` di Pengaturan), unduh cache latar dinonaktifkan, batas heap Node disetel ke `384 MB`, dan proses `yt-dlp` dibatasi 1 proses aktif sekaligus.

## Cara Pasang dan Menjalankan

### Windows (lewat skrip `.bat`)

1. Unduh repo lewat **Code -> Download ZIP** (atau `git clone`), lalu ekstrak ke folder pendek seperti `C:\Karist`.
2. Jalankan **`1-setup.bat`** sekali. Skrip memeriksa komponen yang sudah ada, lalu memasang Node.js portabel, `ffmpeg`, dan `yt-dlp.exe` ke folder `tools\`. Browser ringan portabel dan `mpv` bersifat opsional dan tidak diunduh otomatis tanpa konfirmasi.
3. Setiap mulai acara, buka **`Mulai-Karist.bat`**:
   - Tahap 1: pilih pemutar TV (`[1] Browser / Layar TV Web` atau `[2] Native Player mpv`). Jika `mpv` belum terdeteksi, tersedia pilihan unduh otomatis, pilih file manual, atau lanjut memakai Browser.
   - Tahap 2: pilih mode jalan (Server saja untuk operator di tablet, Server + Panel Operator di PC, atau Server + Layar TV).
4. Alamat akses:
   - Operator di PC: `http://localhost:3000`
   - Layar TV (mode Browser): `http://localhost:3000/display`
   - Tamu atau tablet di Wi-Fi yang sama: `http://<IP-LAN-PC>:3000/pilih` (atau `/` untuk operator)
   - Antrian Live tamu (tanpa kode akses): `http://<IP-LAN-PC>:3000/antrian`
5. Skrip pendukung:
   - **`Lihat-Kode-Akses.bat`**: menampilkan kode akses sekali pakai untuk perangkat baru.
   - **`3-update.bat`**: memperbarui aplikasi tanpa menghapus `data/`, `cache/`, dan `tools/`.

### Manual (Node.js 20+ sudah terpasang)

Pastikan `ffmpeg` dan `yt-dlp` sudah tersedia (`mpv` opsional):

```bash
git clone https://github.com/miezlearning/karaoke-aryst.git
cd karaoke-aryst
node --max-old-space-size=384 server.js
```

Catatan awal:

- Perangkat baru memerlukan aktivasi lisensi offline dan kode akses dari `data/kode-akses.txt`.
- Jika tablet atau HP tamu tidak bisa membuka server, izinkan port `3000` (TCP inbound) di Windows Firewall untuk jaringan Private.
- Agar alamat IP server tidak berubah-ubah, ikuti [docs/PANDUAN-IP-STATIS.md](docs/PANDUAN-IP-STATIS.md) (DHCP Reservation MAC Address di router, IP statis Windows, atau nama `.local`).

## Referensi

<details>
<summary>Pintasan keyboard dan environment variable</summary>

Pintasan berlaku saat kursor tidak berada di kolom input:

| Tombol | Fungsi |
| :--- | :--- |
| <kbd>Space</kbd> | Jeda atau lanjutkan lagu |
| <kbd>←</kbd> / <kbd>→</kbd> | Mundur atau maju 5 detik |
| <kbd>R</kbd> | Ulang lagu dari awal |

| Variable | Default | Fungsi |
| :--- | :--- | :--- |
| `PORT` | `3000` | Port server HTTP |
| `KARIST_PLAYER` | `browser` | Mode pemutar TV (`browser` atau `mpv`) |
| `MPV_PATH` | Otomatis | Override path file `mpv.exe` |
| `KARIST_LOW_MEM` | Otomatis (`<= 6 GB`) | Set ke `1` untuk memaksa mode hemat RAM |
| `MAX_HEIGHT` | `1080` (`720` di `LOW_MEM_HOST`) | Batas tinggi resolusi video (`480`, `720`, atau `1080`) |
| `MAX_SONG_SECONDS` | `600` | Batas durasi lagu karaoke (detik) |
| `TABLES` | `1-12` | Daftar meja, misalnya `1-8,VIP 1,Outdoor` |
| `YTDLP_PATH` | `tools/yt-dlp.exe` | Path binary `yt-dlp` |
| `DISPLAY_BROWSER_PATH` | Otomatis | Override path browser untuk layar TV |
| `KARIST_TELEGRAM_BOT_TOKEN` | Opsional | Token bot Telegram untuk laporan error/OOM (bisa juga diisi di `data/telegram.json`) |
| `KARIST_TELEGRAM_CHAT_ID` | Opsional | Chat ID tujuan laporan Telegram |
| `KARIST_TELEGRAM_RELAY_URL` | Opsional | URL relay HTTP opsional agar token bot tidak disimpan di PC klien |
| `KARIST_TELEGRAM_RELAY_SECRET` | Opsional | Secret header `X-Karist-Secret` untuk endpoint relay |

Untuk konfigurasi lokal tanpa env var, buat `data/telegram.json` lalu uji dengan `node telegram-reporter.js --test`.

</details>

<details>
<summary>Catatan troubleshooting</summary>

- Pada mode Browser, buka satu jendela `/display` saja dan biarkan terlihat di layar TV agar playback tidak ditahan oleh Chromium.
- Jika hitung mundur belum mulai atau suara TV belum keluar pada mode Browser, tekan **Aktifkan Layar** di panel operator atau klik sekali di jendela `/display`.
- Jika `mpv.exe` sudah pernah diunduh tapi lokasinya tidak standar, pilih opsi **`[L]`** di `Mulai-Karist.bat` untuk menunjuk file tersebut secara manual (tersimpan di `data\.mpv-path`).
- Jika lagu sering gagal dimuat setelah perubahan dari YouTube, perbarui `yt-dlp` lewat `scripts\setup-ytdlp.ps1`.
- Untuk mengosongkan cache media tanpa mengulang setup, gunakan tombol bersihkan cache di menu Pengaturan operator.

</details>
