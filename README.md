<div align="center">
  <img src="public/karist-logo.svg" alt="Logo Karist" width="56" height="56" />
  <h1>Karist</h1>
  <p><strong>Satu PC biasa, jadi sistem karaoke lokal tanpa ribet.</strong></p>
  <p>Atur antrian dari tablet, tampilkan panggung di layar TV terpisah, dan biarkan tamu ikut pilih lagu lewat Wi-Fi LAN. Nol dependensi npm, teruji di Windows RAM 4 GB.</p>
  <p>
    <a href="#preview">Preview</a> ·
    <a href="#kelebihan--kekurangan">Kelebihan &amp; Kekurangan</a> ·
    <a href="#kebutuhan">Kebutuhan</a> ·
    <a href="#cara-pasang">Cara Pasang</a> ·
    <a href="#referensi">Referensi</a>
  </p>
</div>

## Preview

<p align="center">
  <img src="docs/preview.gif" alt="Demo singkat Karist: panel operator, peringatan meja duplikat, rekap meja, dan hitung mundur layar TV" width="880" />
</p>

| Panel Operator (`/`) | Layar TV Panggung (`/display`) |
| :---: | :---: |
| <img src="docs/preview-operator.png" alt="Tampilan panel operator Karist" width="440" /> | <img src="docs/preview-display.png" alt="Tampilan hitung mundur layar TV Karist" width="440" /> |

Tamu juga bisa mencari dan mengirim lagu sendiri dari browser HP lewat `http://<IP-LAN-PC>:3000/pilih`.

## Kelebihan & Kekurangan

<p align="center">
  <img src="docs/pros-cons.svg" alt="Perbandingan kelebihan dan kekurangan Karist" width="900" />
</p>

> [!WARNING]
> Mengambil stream langsung dari YouTube melanggar Terms of Service YouTube, dan format player bisa berubah sewaktu-waktu. Karist juga bukan lisensi pertunjukan publik, jadi untuk pemakaian komersial tetap sesuaikan izin konten dengan aturan tempat Anda.

## Kebutuhan

| Komponen | Minimum | Saran |
| :--- | :--- | :--- |
| Sistem | Windows 10/11 64-bit | PC khusus dengan output HDMI ke TV |
| RAM & ruang | 4 GB RAM, 5 GB kosong | 8 GB RAM, SSD 20 GB kosong |
| Jaringan | Wi-Fi lokal 10 Mbps+ | Kabel LAN ke PC server, Wi-Fi 5 GHz untuk tablet & tamu |
| Audio & mic | Speaker/mixer via kabel | AUX 3.5 mm atau USB audio (hindari Bluetooth bila pakai mic) |
| Browser TV | Edge atau Chrome yang sudah ada | Ungoogled Chromium portabel (opsional, hemat RAM) |

Di PC dengan RAM 6 GB atau kurang, mode `LOW_MEM_HOST` aktif otomatis: resolusi dikunci ke 720p H.264, cache latar dimatikan, dan batas heap Node dijaga di 384 MB.

## Cara Pasang

### Windows (cara cepat lewat `.bat`)

1. Unduh repo lewat **Code -> Download ZIP** (atau `git clone`), lalu ekstrak ke folder pendek seperti `C:\Karist`.
2. Jalankan **`1-setup.bat`** sekali saja. Skrip mengecek dulu komponen yang sudah ada (`[ADA]` / `[BELUM ADA]`), lalu menyiapkan Node.js portabel, `ffmpeg`, dan `yt-dlp.exe` ke folder `tools\`. Browser ringan portabel bersifat opsional dan akan ditanyakan dulu sebelum diunduh.
3. Setiap mulai acara, buka **`Mulai-Karist.bat`** dan pilih mode:
   - `[1] Server saja`: paling ringan untuk PC RAM 4 GB saat operator memakai tablet.
   - `[2] Server + Panel Operator`: buka server dan panel operator di PC yang sama.
   - `[3] Server + Layar TV`: buka server dan jendela `/display` untuk layar TV.
4. Buka alamat sesuai perangkat:
   - Operator di PC: `http://localhost:3000`
   - Layar TV di PC: `http://localhost:3000/display`
   - Tamu / tablet di Wi-Fi yang sama: `http://<IP-LAN-PC>:3000/pilih` (atau `/` untuk operator)
5. Untuk melihat kode akses perangkat baru, jalankan **`Lihat-Kode-Akses.bat`**. Untuk memperbarui aplikasi tanpa menyentuh `data/`, `cache/`, dan `tools/`, jalankan **`3-update.bat`**.

### Pasang manual (sudah ada Node.js / macOS / Linux)

Pastikan sudah ada Node.js 20+, `ffmpeg`, dan `yt-dlp` di komputer Anda:

```bash
git clone https://github.com/miezlearning/karaoke-aryst.git
cd karaoke-aryst
node --max-old-space-size=384 server.js
```

Dua hal singkat saat pertama kali jalan:

- Perangkat baru perlu aktivasi lisensi offline dan kode akses operator dari `data/kode-akses.txt`.
- Kalau tablet atau HP tamu tidak bisa membuka server, izinkan port `3000` (TCP inbound) di Windows Firewall untuk jaringan Private.

## Referensi

<details>
<summary>Pintasan keyboard &amp; environment variable</summary>

Pintasan berlaku saat kursor tidak berada di kolom input:

| Tombol | Fungsi |
| :--- | :--- |
| <kbd>Space</kbd> | Jeda atau lanjutkan lagu |
| <kbd>←</kbd> / <kbd>→</kbd> | Mundur atau maju 5 detik |
| <kbd>R</kbd> | Ulang lagu dari awal |

| Variable | Default | Fungsi |
| :--- | :--- | :--- |
| `PORT` | `3000` | Port server HTTP |
| `MAX_HEIGHT` | `1080` (`720` di `LOW_MEM_HOST`) | Batas tinggi resolusi video |
| `MAX_SONG_SECONDS` | `600` | Batas durasi lagu karaoke (detik) |
| `TABLES` | `1-12` | Daftar meja, misalnya `1-8,VIP 1,Outdoor` |
| `YTDLP_PATH` | `tools/yt-dlp.exe` | Path binary `yt-dlp` |
| `DISPLAY_BROWSER_PATH` | Otomatis | Override path browser untuk layar TV |

</details>

<details>
<summary>Catatan lapangan &amp; troubleshooting</summary>

- Buka satu jendela `/display` saja dan biarkan terlihat di layar TV. Tab yang tertutup di belakang membuat Chromium menahan playback.
- Jika hitungan mundur tidak mulai atau TV belum berbunyi, tekan tombol **Aktifkan Layar** di panel operator atau klik langsung di jendela `/display`.
- Bila lagu sering gagal dimuat setelah YouTube berubah, perbarui `yt-dlp` lewat `scripts\setup-ytdlp.ps1`.
- Untuk mengosongkan cache media tanpa mengulang setup, pakai tombol bersihkan cache di menu Pengaturan operator.

</details>
