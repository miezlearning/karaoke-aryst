<div align="center">
  <img src="public/karist-logo.svg" alt="Logo Karist" width="64" height="64" />
  <h1>Karist</h1>
  <p>Aplikasi antrian karaoke lokal, layar TV panggung, dan panel operator LAN tanpa dependensi npm (<code>node:http</code> murni).</p>
  <p>
    <a href="#arsitektur-sistem">Arsitektur</a> ·
    <a href="#spesifikasi-perangkat">Spesifikasi</a> ·
    <a href="#apa-saja-yang-sudah-dibangun">Fitur</a> ·
    <a href="#catatan-lapangan--masalah-yang-pernah-ditemui">Catatan Lapangan</a> ·
    <a href="#instalasi--menjalankan">Instalasi</a> ·
    <a href="#referensi-teknis">Referensi Teknis</a>
  </p>
</div>

> [!WARNING]
> Mengambil stream YouTube langsung melanggar Terms of Service YouTube, dan perilaku player atau signature di sisi YouTube bisa berubah sewaktu-waktu. Untuk pemakaian komersial, Karist bukan lisensi pertunjukan publik: pastikan konten atau lisensi karaoke venue Anda sudah sesuai ketentuan hukum yang berlaku.

## Arsitektur Sistem

Karist berjalan penuh di satu komputer lokal sebagai server HTTP dan pemroses media. Tablet operator dan ponsel tamu terhubung lewat Wi-Fi LAN yang sama, sementara layar TV menampilkan output video terpisah lewat jendela browser ringan.

```mermaid
flowchart LR
  subgraph LAN["Perangkat di Wi-Fi LAN"]
    OP["Tablet Operator ('/', PWA, sesi 30 hari)"]
    GUEST["Tamu Pilih Lagu ('/pilih')"]
  end

  subgraph PC["Komputer Server / AIO Windows"]
    SRV["server.js (node:http, batas heap 384 MB)"]
    YTDLP["yt-dlp.exe + ffmpeg"]
    STATE["data/state.json & cache/"]
    TVWIN["Ungoogled Chromium / Edge ('/display', mode app)"]
  end

  subgraph OUT["Output Panggung"]
    TV["Layar TV (HDMI)"]
    AUD["Speaker / Mixer (kabel AUX atau USB)"]
  end

  OP -->|"REST + SSE realtime"| SRV
  GUEST -->|"Cari & kirim lagu"| SRV
  SRV --> YTDLP
  SRV --> STATE
  SRV -->|"HLS adaptif + SSE"| TVWIN
  TVWIN --> TV
  TVWIN --> AUD
```

## Spesifikasi Perangkat

Rangkuman di bawah disusun dari hasil uji coba langsung di komputer Lenovo All-in-One RAM 4 GB serta simulasi beban antrian penuh.

| Komponen | Minimum (teruji) | Rekomendasi |
| :--- | :--- | :--- |
| Perangkat server & TV | PC / All-in-One Windows 10/11 64-bit | PC khusus server dengan output HDMI ke TV |
| RAM | 4 GB (mode `LOW_MEM_HOST` aktif otomatis untuk RAM <= 6 GB)[^1] | 8 GB atau lebih |
| Penyimpanan | HDD/SSD dengan minimal 5 GB ruang kosong | SSD dengan 20 GB ruang kosong |
| Browser layar TV | Ungoogled Chromium portabel (`tools/browser/chrome.exe`) atau Edge dengan `--renderer-process-limit=2` | Ungoogled Chromium portabel terpasang dari `1-setup.bat` |
| Perangkat operator | Browser modern di tablet atau HP lewat LAN (mode `[1] Server saja` di PC) | Tablet khusus di meja kasir/operator dengan pintasan layar utama (PWA) |
| Jalur audio & mic | Speaker/mixer terhubung langsung via kabel | Kabel AUX 3.5 mm atau USB audio (hindari Bluetooth jika memakai mic eksternal/wireless) |
| Jaringan | Wi-Fi stabil 10 Mbps+ di satu LAN | Kabel LAN untuk PC server + Wi-Fi 5 GHz untuk tablet operator & tamu |
| Resolusi video | 720p H.264 (`avc1`), cache latar nonaktif[^2] | 720p atau 1080p H.264 sesuai koneksi venue |

> [!TIP]
> Jika Anda memakai mic fisik atau mic wireless yang tersambung ke speaker/mixer, gunakan **kabel AUX 3.5 mm atau USB audio** dari PC ke sound system. Koneksi Bluetooth di PC All-in-One berbagi pita frekuensi dan penjadwalan audio dengan perangkat nirkabel sehingga nada mic mudah terdengar naik-turun saat sistem sibuk.

### Hasil Uji Beban Simulasi RAM 4 GB

Pengujian dijalankan terhadap salinan terisolasi `server.js` (`LOW_MEM_HOST = true`, batas heap Node.js `384 MB`), `navigator.deviceMemory = 4`, CPU throttle `2x`, `--renderer-process-limit=2`, 30 tiket riwayat awal, dan pemutaran video karaoke 720p H.264 aktif.

| Tahap uji | Memori Node.js | Memori Browser (proses) | JS Heap Display | JS Heap Operator |
| :--- | ---: | ---: | ---: | ---: |
| Baseline (siaga) | 47.9 MB | 584.8 MB (9 proses) | 1.7 MB | 0.9 MB |
| Puncak (13 tiket aktif, 18 slot `deferred`, video aktif) | 59.4 MB | 715.5 MB (10 proses) | 2.6 MB | 1.3 MB |
| Setelah skip lagu, skip meja, dan buka/filter Rekap Meja | 61.5 MB | 738.5 MB (9 proses) | 2.2 MB | 1.2 MB |

Catatan hasil yang terukur pada pengujian tersebut (`chrome.exe`, `task-2504`):

- Pemutaran di bawah serbuan 12 tiket baru (22 lagu) tetap berjalan `3.75` ke `7.77` detik (`4.02` detik dalam `4` detik).
- Seek ke detik `45` langsung berlanjut di `48.54` detik (`paused: false`), jeda dan lanjut merespons normal, dan bel panggilan tampil tanpa gaya merah error.
- Skip lagu ke slot berikutnya (`1.23` detik) dan skip meja ke tiket berikutnya (`1.19` detik) masing-masing tetap menjaga `activeDecoders: 1` dengan `readyState: 4`.
- Tab `Rekap Meja` merender `10` kartu meja, filter `Meja 1` menyaring menjadi `1` kartu, dan tab Antrian memuat `12` kartu tiket dengan overflow horizontal `0 px`.
- Jumlah `decodeErrors: 0`, `maxDecoders: 1`, `helpers: 0`, serta nol exception atau console error di Display maupun Operator.

## Apa Saja yang Sudah Dibangun

| Area | Kemampuan utama |
| :--- | :--- |
| Antrian & panggung | Satu tiket per meja berisi 1 sampai 2 lagu, ganti lagu 1 atau 2 kapan saja tanpa mengubah nomor, naik/turun urutan, skip lagu, skip meja, no-show, batalkan tiket, bel panggilan ke TV, state tahan restart di `data/state.json`, serta pembaruan realtime lewat SSE. |
| Pemutaran & mesin HLS | Streaming adaptif lewat `Hls.js` dengan prioritas codec H.264 (`avc1`) 720p di host RAM rendah, lookahead adaptif dengan penandaan slot `deferred`, manifest prewarm, prioritas proses `yt-dlp` rendah dan throttle cache latar, pemulihan otomatis 1x saat terjadi `PIPELINE_ERROR_DECODE`, mode 1 decoder aktif (`LOW_MEM_DISPLAY`) yang melepas deck lama sebelum memasang stream baru, serta stall watchdog. |
| Layar TV (jarak 10 sampai 20 m) | Tema gelap grafit dengan aksen lime dan tipografi besar agar terbaca dari jauh, showcase piringan vinyl berputar untuk musik latar, hitung mundur transisi meja dan lagu yang bisa diatur dari Pengaturan, dock ticker pintar, pencerminan pencarian lagu operator ke TV, dan tombol `Aktifkan Layar` jarak jauh dari panel operator. |
| Musik latar (BGM) | Mode streaming audio-only (profil `visionos` dengan fallback proxy), mendukung video panjang hingga 6 jam (`H:MM:SS`), retry otomatis dari posisi terakhir jika putus di tengah, serta transisi halus saat panggung kosong atau mulai ada antrian. |
| Operator & tablet ramah lansia | Mode teks besar, tombol stepper besar, pencegahan keluar tidak sengaja pada tombol Back browser, manifest PWA mandiri (`manifest-operator.webmanifest` dan `manifest-pilih.webmanifest`), sesi login 30 hari, halaman tamu `/pilih`, dan tab **Rekap Meja** terpadu dengan urutan natural (`Meja 1` sampai `Meja 10`), filter per meja, serta salin teks rekap per meja atau seluruh sesi. |
| Setup & launcher | `1-setup.bat` mengecek dulu komponen yang sudah ada (`[ADA]` / `[BELUM ADA]`) untuk Node.js portabel, `ffmpeg`, `yt-dlp.exe`, dan Ungoogled Chromium portabel (`tools/browser/`). `Mulai-Karist.bat` memberi pilihan 3 mode mulai tanpa memaksa unduh browser saat acara, menjalankan server dengan `--max-old-space-size=384`, dilengkapi `3-update.bat` dan `Lihat-Kode-Akses.bat`. |

## Catatan Lapangan & Masalah yang Pernah Ditemui

| Gejala di lapangan | Akar masalah | Solusi di Karist atau operasional |
| :--- | :--- | :--- |
| Nada mic fisik naik-turun atau tidak stabil | Speaker tersambung ke PC AIO lewat Bluetooth saat mic dipakai bersamaan | Pindahkan jalur audio speaker/mixer ke kabel AUX 3.5 mm atau USB audio. |
| `PIPELINE_ERROR_DECODE` dan pesan memori habis (`Out of Memory`) | Host RAM 4 GB menjalankan browser berat, dua decoder video sekaligus, dan codec berat | Mode `LOW_MEM_HOST` aktif otomatis, prioritas H.264 `avc1` 720p, Ungoogled Chromium portabel dengan `--renderer-process-limit=2`, batas heap Node `384 MB`, pelepasan deck lama sebelum memasang stream baru, serta retry otomatis 1x saat decode error. |
| Video tersendat saat menambah antrian baru, seek, atau transisi | Proses `yt-dlp` dan unduhan latar berebut CPU dan bandwidth dengan stream aktif | Prioritas proses `yt-dlp` diturunkan, unduhan latar diberi batas laju (`BG_CACHE_LIMIT_RATE`), dan persiapan lagu di luar jendela lookahead ditunda sebagai slot `deferred`. |
| Musik latar lama disiapkan dan boros penyimpanan | Kompilasi musik latar atau audio panjang hingga beberapa jam diunduh penuh sebelum diputar | BGM diubah menjadi streaming-first khusus audio-only hingga batas durasi 6 jam, dengan retry dari posisi terakhir bila koneksi putus. |
| Layar TV diam di `readyState: 0` saat tab `/display` tertutup tab lain | Chromium menunda `sourceopen` MediaSource pada tab tersembunyi (`visibilityState: "hidden"`)[^3] | Buka `/display` di jendela terpisah yang selalu terlihat di layar TV (bukan di tab belakang). |
| Operator lansia bingung saat tidak sengaja menekan tombol Back atau sesi keluar | Navigasi browser tablet biasa dan masa sesi login terlalu singkat | Tambahkan penjaga tombol Back, manifest PWA terpisah agar tampil seperti aplikasi, mode teks besar, dan sesi perangkat 30 hari. |
| Rekap lagu per meja terpecah di daftar riwayat | Riwayat ditampilkan per tiket, bukan dikelompokkan berdasarkan meja | Satukan ke tab **Rekap Meja** dengan penggabungan otomatis per meja, hitungan lagu diputar/aktif/dilewati, filter meja, dan tombol salin teks. |
| Layar TV menampilkan blok putih 1/3 sisi kanan dan garis vertikal tipis | Gangguan perangkat keras panel TV (T-Con, kabel LVDS/COF, atau panel), bukan RAM PC atau Karist | Periksa kabel HDMI, coba TV/monitor lain, atau jadwalkan servis panel TV. |

> [!IMPORTANT]
> Di PC dengan RAM 4 GB, patuhi dua aturan operasional ini: selalu buka **hanya satu** jendela `/display` yang aktif, dan biarkan jendela tersebut **tetap terlihat** (bukan tertutup di tab belakang). Saat memakai tablet untuk operator, pilih mode `[1] Server saja` di `Mulai-Karist.bat`.

## Instalasi & Menjalankan

1. Unduh repository ini (lewat **Code -> Download ZIP** di GitHub atau `git clone`), lalu ekstrak ke folder tanpa path yang rumit, misalnya `C:\Karist`.
2. Jalankan **`1-setup.bat`** sekali saja. Skrip memeriksa komponen yang sudah ada terlebih dahulu (`[ADA]` / `[BELUM ADA]`), lalu hanya mengunduh yang belum tersedia: Node.js portabel (jika belum ada di sistem), `ffmpeg`, `yt-dlp.exe`, dan Ungoogled Chromium portabel ke `tools\browser\`.
3. Setiap kali acara mulai, jalankan **`Mulai-Karist.bat`** dan pilih salah satu mode:
   - `[1] Server saja (Hemat RAM - Operator di Tablet)`: paling ringan untuk PC RAM 4 GB.
   - `[2] Server + Buka Panel Operator di PC ini`: menjalankan server sekaligus membuka konsol operator.
   - `[3] Server + Buka Layar TV saja di PC ini`: menjalankan server sekaligus membuka `/display` dalam mode jendela aplikasi.
4. Untuk melihat kode akses operator atau perangkat baru, jalankan **`Lihat-Kode-Akses.bat`**.
5. Untuk memperbarui aplikasi di kemudian hari tanpa menghapus `data/`, `cache/`, atau `tools/`, jalankan **`3-update.bat`**.

<details>
<summary>Menjalankan manual (pengembang) & tips hemat kuota</summary>

Prasyarat manual: Node.js 20+, `ffmpeg` di `PATH` atau `tools\ffmpeg\bin\`, dan `yt-dlp.exe` di `tools\`.

```powershell
cd "C:\Users\Miez\Documents\Programming\Karaoke System"
node --max-old-space-size=384 server.js
```

Alamat default:

- Operator: `http://localhost:3000`
- Layar TV: `http://localhost:3000/display`
- Pilih lagu tamu (LAN): `http://<IP-LAN-PC>:3000/pilih`

Kalau internet venue lambat, salin folder `bin` milik `ffmpeg` (beserta seluruh file `.dll`, bukan hanya `ffmpeg.exe`) ke `tools\ffmpeg\bin\` atau `C:\ffmpeg\bin\`, dan salin `yt-dlp.exe` ke `tools\`. Skrip `1-setup.bat` dan `Mulai-Karist.bat` akan langsung mendeteksinya dan melewati unduhan.

Aplikasi ini tidak bisa dipindah ke GitHub Pages atau Vercel karena membutuhkan server lokal yang terus menyala untuk menjalankan `yt-dlp`/`ffmpeg`, menyimpan state antrian, melayani SSE realtime, dan menyalurkan segmen video HLS.

</details>

## Referensi Teknis

<details>
<summary>Pintasan keyboard operator</summary>

Berlaku saat fokus tidak berada di dalam kolom teks:

| Tombol | Fungsi |
| :--- | :--- |
| <kbd>Space</kbd> | Jeda atau lanjutkan lagu yang sedang diputar |
| <kbd>←</kbd> / <kbd>→</kbd> | Mundur atau maju `5` detik |
| <kbd>R</kbd> | Ulang lagu dari awal |

</details>

<details>
<summary>Konfigurasi environment variable</summary>

| Variable | Default | Fungsi |
| :--- | :--- | :--- |
| `PORT` | `3000` | Port server HTTP |
| `MAX_HEIGHT` | `1080` (`720` di `LOW_MEM_HOST`) | Batas tinggi resolusi video |
| `MAX_SONG_SECONDS` | `600` | Batas durasi lagu karaoke (detik) |
| `YTDLP_PATH` | `tools/yt-dlp.exe` | Lokasi binary `yt-dlp` |
| `TABLES` | `1-12` | Daftar tombol meja, bisa rentang (`1-12`) atau dipisah koma (`Meja 1,VIP 1,Outdoor`) |
| `BG_CACHE_LIMIT_RATE` | `2M` | Batas kecepatan unduhan cache latar |
| `DISPLAY_BROWSER_PATH` | Otomatis (`tools/browser/chrome.exe` -> Edge -> Chromium) | Override lokasi browser untuk peluncur layar TV |

Contoh menjalankan dengan batas resolusi dan daftar meja khusus:

```powershell
$env:MAX_HEIGHT = "720"
$env:TABLES = "1-8,VIP 1,VIP 2,Outdoor"
node --max-old-space-size=384 server.js
```

</details>

<details>
<summary>Struktur folder proyek</summary>

```text
server.js                           Server Node.js native, API, SSE, HLS proxy, state antrian
1-setup.bat                         Cek komponen awal dan setup otomatis tanpa git/winget
Mulai-Karist.bat                    Launcher utama dengan menu 3 mode dan batas heap 384 MB
2-mulai.bat                         Launcher alternatif lama
3-update.bat                        Pembaruan aplikasi tanpa menimpa data/, cache/, dan tools/
Lihat-Kode-Akses.bat                Menampilkan kode akses lokal dari data/kode-akses.txt
scripts/setup.ps1                   Instalasi Node.js, ffmpeg, yt-dlp, dan Ungoogled Chromium portabel
scripts/setup-ytdlp.ps1             Unduh/perbarui yt-dlp.exe saja
scripts/update.ps1                  Logika pembaruan repository ZIP
public/index.html                   Konsol operator
public/operator.js                  Logika operator, kontrol player, BGM, dan Rekap Meja
public/display.html                 Layar TV
public/display.js                   Player HLS, single-decoder guard, BGM vinyl, dan overlay TV
public/pilih.html                   Halaman pilih lagu untuk tamu di LAN
public/pilih.js                     Logika pencarian dan antrian tamu
public/style.css                    Gaya operator, layar TV, tema gelap/terang, dan skala teks besar
public/pilih.css                    Gaya halaman pilih lagu tamu
public/manifest-operator.webmanifest PWA manifest konsol operator
public/manifest-pilih.webmanifest    PWA manifest halaman pilih lagu
public/vendor/hls.light.min.js      Hls.js lokal tanpa CDN
data/                               State runtime (state.json), sesi auth, lisensi, dan kode akses
cache/                              Cache media lokal (dibersihkan berkala otomatis)
tools/                              Binary portabel (node, ffmpeg, yt-dlp.exe, browser/)
```

</details>

<details>
<summary>Ringkasan endpoint API</summary>

| Method | Path | Fungsi |
| :--- | :--- | :--- |
| `GET` | `/api/config` | Daftar meja dan konfigurasi operator |
| `GET` | `/api/state` | State lengkap termasuk antrian, playback, BGM, dan `tableRecap` |
| `GET` | `/api/search` / `/api/suggest` | Pencarian lagu YouTube dan saran ketikan |
| `GET` | `/api/events` | Stream SSE realtime (`operator`, `display`, `customer`) |
| `GET` | `/api/auth/status` | Status autentikasi sesi perangkat |
| `POST` | `/api/auth/login` / `/logout` / `/rotate` / `/revoke-all` | Manajemen sesi dan kode akses |
| `POST` | `/api/license/activate` | Aktivasi lisensi perangkat |
| `POST` | `/api/tickets` | Buat tiket baru (`{ label, songs }`) |
| `POST` | `/api/tickets/:id/slots/:slot/replace` | Ganti lagu di slot tiket |
| `DELETE` | `/api/tickets/:id/slots/:slot` | Hapus satu slot lagu |
| `POST` | `/api/tickets/:id/move` | Ubah urutan antrian tiket |
| `POST` | `/api/tickets/:id/skip` / `/no-show` / `/void` | Skip lagu, tandai no-show, atau batalkan tiket |
| `POST` | `/api/play/next` / `/start-now` / `/ended` / `/error` | Transisi pemutaran dan laporan akhir/gagal lagu |
| `POST` | `/api/play/pause` / `/resume` / `/restart` / `/seek` / `/volume` | Kontrol player TV |
| `POST` | `/api/play/progress` | Laporan posisi berkala dari `/display` |
| `POST` | `/api/display/activate` / `/bell` / `/search` / `/status` | Aktivasi layar TV jarak jauh, bel panggilan, cermin pencarian, dan status |
| `POST` | `/api/display/prefs` / `/api/settings` | Simpan pengaturan layar, durasi intro, dan cache |
| `POST` | `/api/bgm/tracks` / `/toggle` / `/select` / `/next` / `/prev` / `/seek` / `/volume` / `/progress` | Kontrol dan daftar musik latar streaming |
| `DELETE` | `/api/bgm/tracks/:id` | Hapus lagu dari daftar musik latar |
| `POST` | `/api/cache/clear` / `/api/session/reset` | Bersihkan cache atau reset sesi acara |

</details>

<details>
<summary>Troubleshooting cepat</summary>

- **Layar TV tidak berbunyi atau Operator menampilkan layar belum aktif**: tekan tombol **Aktifkan Layar** di panel operator, atau klik tombol aktivasi langsung di jendela `/display`.
- **Pause atau seek tidak berefek**: pastikan hanya ada satu jendela `/display` yang terbuka agar tidak saling menimpa laporan posisi.
- **Lagu gagal diputar terus-menerus**: cek `tools\yt-dlp.exe --version` dan `ffmpeg -version`, lalu perbarui `yt-dlp` lewat `scripts\setup-ytdlp.ps1` bila YouTube mengubah format player.
- **Perangkat LAN tidak bisa membuka alamat server**: izinkan port `3000` (inbound TCP) di Windows Firewall untuk jaringan Private.
- **Cache ingin dikosongkan tanpa mengulang setup**: gunakan tombol bersihkan cache di Pengaturan operator atau endpoint `POST /api/cache/clear`.

</details>

---

[^1]: Di `server.js`, `LOW_MEM_HOST` aktif otomatis saat total RAM sistem `<= 6 GiB`. Mode ini menurunkan default `maxHeight` ke `720`, menonaktifkan `backgroundCacheEnabled`, memperketat batas cache di memori, dan menambahkan `--renderer-process-limit=2` saat meluncurkan browser layar TV.
[^2]: Fungsi `hlsStreamSelector()` memprioritaskan `vcodec^=avc1` (H.264, format YouTube `95` pada 720p) agar proses dekode tetap ringan di perangkat grafis terintegrasi dibandingkan VP9 atau AV1.
[^3]: Pada pengujian headless Chromium, tab `/display` dengan `document.visibilityState === "hidden"` tidak memicu event `sourceopen` MediaSource (sehingga `Hls.Events.MEDIA_ATTACHED` tidak berjalan sampai tab terlihat).
