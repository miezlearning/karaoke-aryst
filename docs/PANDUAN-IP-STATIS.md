# Panduan IP Statis Karist

Agar alamat server Karist (Panel Operator, Layar TV, QR `/pilih`, dan Antrian Live `/antrian`) tidak berubah-ubah setiap kali PC atau router di-restart, gunakan salah satu cara di bawah ini.

## Ringkasan Rekomendasi

| Urutan | Metode | Cocok Untuk | Anti Bentrok |
| :--- | :--- | :--- | :--- |
| **1 (Utama)** | **DHCP Reservation (MAC Address) di Router** + kabel LAN | Lokasi tetap dengan akses login router | Ya (router mengamankan IP tersebut) |
| **2 (Cadangan)** | **IP Statis Manual di Windows 10/11** | Tidak punya akses login router | Perlu tes `ping` dulu |
| **3 (Bonus)** | **Nama `.local` (mDNS)** | Tambahan agar tidak perlu hafal angka IP | Mengikuti IP aktif |

> **Tips:** Bila memungkinkan, hubungkan PC server ke router menggunakan **kabel LAN**, bukan Wi-Fi. Koneksi jauh lebih stabil saat Wi-Fi dipenuhi HP tamu.

---

## Cara 1 (Rekomendasi Utama): Ikat MAC Address di Router

Dengan **DHCP Reservation** (sering juga disebut *Static DHCP* atau *IP & MAC Binding*), Windows PC tetap dibiarkan otomatis (DHCP), tetapi router selalu memberikan IP yang sama setiap kali PC dengan MAC Address tersebut terhubung.

### Langkah 1: Cek MAC Address dan IP Router di PC Karist

Buka Command Prompt (`cmd`), lalu jalankan:

```cmd
ipconfig /all
```

Cari adapter yang sedang dipakai (**Ethernet adapter** untuk kabel LAN, atau **Wireless LAN adapter Wi-Fi**), lalu catat:

- **Physical Address** (MAC Address, contoh: `A4-5E-60-12-34-56`)
- **Default Gateway** (IP router, contoh: `192.168.1.1`, `192.168.100.1`, atau `192.168.0.1`)

Alternatif singkat untuk melihat daftar MAC Address:

```cmd
getmac /v /fo list
```

### Langkah 2: Buka Halaman Admin Router

1. Buka browser di PC Karist.
2. Ketik alamat **Default Gateway** tadi (misalnya `http://192.168.1.1`).
3. Login dengan username dan password admin router (biasanya tertera di stiker bawah router).

### Langkah 3: Atur DHCP Reservation Sesuai Merek Router

| Merek Router | Lokasi Menu |
| :--- | :--- |
| **TP-Link** | `DHCP` → `Address Reservation` (atau `IP & MAC Binding`) |
| **ZTE (IndiHome)** | `Network` → `LAN` → `DHCP Binding` |
| **Huawei** | `LAN` → `DHCP Static IP Configuration` |
| **MikroTik (Winbox)** | `IP` → `DHCP Server` → `Leases` → klik kanan PC Karist → **`Make Static`** |

Isi data reservasi:

- **MAC Address**: MAC Address PC Karist yang sudah dicatat.
- **IP Address**: pilih angka di subnet yang sama dan mudah diingat, misalnya **`192.168.1.50`** atau **`192.168.100.50`**.
- **Simpan** pengaturan (*Save / Apply*).

### Langkah 4: Terapkan dan Cek Ulang

1. Cabut dan colok kembali kabel LAN (atau matikan lalu nyalakan Wi-Fi PC).
2. Jalankan `ipconfig` di `cmd` dan pastikan **IPv4 Address** sudah berubah ke IP yang direservasi.

---

## Cara 2 (Cadangan): IP Statis Manual di Windows 10/11

Gunakan cara ini hanya jika Anda **tidak memiliki akses** login ke router lokasi.

### Langkah 1: Catat Info Jaringan dan Tes IP Kosong

Jalankan di `cmd`:

```cmd
ipconfig /all
```

Catat **Subnet Mask** (biasanya `255.255.255.0`) dan **Default Gateway** (contoh: `192.168.1.1`).

Pilih IP angka tinggi agar jarang dipakai DHCP tamu, misalnya berakhiran **`.200`** (`192.168.1.200`), lalu tes di `cmd`:

```cmd
ping 192.168.1.200
```

Pastikan hasilnya **`Request timed out`** atau **`Destination host unreachable`** (berarti IP belum dipakai perangkat lain). Jika ada balasan `Reply from ...`, coba angka lain seperti `.201` atau `.205`.

### Langkah 2: Set IP Statis di Windows Settings

1. Buka **Settings → Network & internet → Ethernet** (atau **Wi-Fi**).
2. Pada **IP assignment**, klik **Edit** → ubah ke **Manual**.
3. Nyalakan **IPv4**, lalu isi:
   - **IP address**: misalnya `192.168.1.200` *(sesuaikan 3 angka depan dengan Default Gateway)*
   - **Subnet mask**: `255.255.255.0` *(atau **Subnet prefix length**: `24`)*
   - **Gateway**: sesuai **Default Gateway** hasil `ipconfig`
   - **Preferred DNS**: `8.8.8.8`
   - **Alternate DNS**: `1.1.1.1`
4. Klik **Save**.

### Mengembalikan ke Otomatis (Jika PC Pindah Jaringan)

Jika suatu hari PC dibawa pulang atau pindah Wi-Fi lain, kembalikan **IP assignment** ke **Automatic (DHCP)** agar langsung terhubung ke internet.

---

## Cara 3 (Bonus): Pakai Nama `.local` (mDNS)

Ketika PC server berpindah antara kabel LAN (`192.168.1.x`) dan Wi-Fi Direct / Mobile Hotspot Windows (`192.168.137.1`), angka IP keduanya tidak bisa dibuat sama karena berbeda subnet. Dalam kondisi seperti ini, satu-satunya cara agar alamat tetap sama di kedua koneksi adalah memakai nama host `.local` (selama mDNS berjalan lancar).

Windows 10/11, iPhone/iPad, dan Android versi baru (Android 12+) mendukung akses lewat nama host `.local`.

### Cara Mengganti Nama PC (Windows 11 & Windows 10)

Pilih salah satu cara berikut untuk mengganti nama PC menjadi pendek tanpa spasi, misalnya **`karist`**:

1. **Lewat Settings (Windows 11 & Windows 10):**
   Buka **Settings → System → About → Rename this PC**, isi `karist`, lalu restart PC.
2. **Lewat dialog klasik (cadangan Windows 10):**
   Tekan `Win + R`, ketik `sysdm.cpl`, lalu tekan Enter. Buka tab **Computer Name** → klik **Change...** → ubah **Computer name** menjadi `karist` → **OK** → restart PC.
3. **Lewat PowerShell (Run as Administrator):**
   ```powershell
   Rename-Computer -NewName "karist" -Restart
   ```

> **Aman untuk lisensi:** Mengganti nama PC tidak membatalkan lisensi offline Karist karena identitas perangkat membaca Windows `MachineGuid`, bukan nama host.

### Alamat Akses `.local`

Dari tablet operator atau HP tamu di jaringan yang sama, buka:

- Panel Operator: `http://karist.local:3000`
- Layar TV (mode Browser): `http://karist.local:3000/display`
- Pilih Lagu Tamu: `http://karist.local:3000/pilih`
- Antrian Live Tamu: `http://karist.local:3000/antrian`

> **Catatan:** Layanan mDNS bawaan Windows 10/11 (`Dnscache`) tidak selalu konsisten menjawab permintaan dari HP. Jika `.local` sering tidak ditemukan di HP, pasang **Apple Bonjour Print Services for Windows** di PC server agar siaran `.local` lebih stabil. Untuk QR meja yang dicetak (`/pilih` dan `/antrian`), tetap utamakan **Cara 1 (DHCP Reservation)** atau **Cara 2 (IP Statis)** sebagai alamat utama.

---

## Checklist Lapangan & Troubleshooting (Panduan Teknisi Jaringan)

- [ ] PC server tersambung ke router via **kabel LAN** (jika tersedia).
- [ ] Profil jaringan Windows disetel ke **Private** (bukan Public).
- [ ] Tidak ada rule **Block** tersembunyi untuk `node.exe` di Windows Defender Firewall, dan port **`3000` (TCP Inbound)** sudah **Allow**.
- [ ] Pastikan PC server terhubung ke **jaringan/subnet yang sama** dengan Wi-Fi tamu dan operator (tidak terpisah ke VLAN/Guest Isolation).
- [ ] Setelah update aplikasi di lokasi lewat `3-update.bat`, cek apakah `data/telegram.json` ada di PC lokasi dan jalankan:
  ```cmd
  node telegram-reporter.js --test
  ```
  untuk memastikan notifikasi error Telegram aktif dari jaringan lokasi.
- [ ] Setelah IP sudah dikunci, simpan bookmark Panel Operator dan cetak ulang QR `/pilih` serta `/antrian` memakai IP tetap tersebut.

### A. HP / Tablet Tidak Bisa Membuka Server (`http://<IP>:3000`), Padahal Jalan di PC

Dua penyebab paling sering di lapangan:

1. **Ada aturan Inbound `Block` untuk `node.exe` di Windows Firewall.** Ini terjadi jika popup izin Firewall pertama kali sempat ditutup atau dibatalkan (`Cancel`). Di Windows Firewall, aturan **`Block` selalu menang** di atas aturan **`Allow`**, bahkan jika port `3000` sudah dibuka manual.
2. **Profil jaringan Wi-Fi/LAN masih `Public`**, bukan `Private`.

**Perbaikan cepat lewat PowerShell (Run as Administrator):**

```powershell
# 1. Ubah profil jaringan aktif menjadi Private
Get-NetConnectionProfile | Set-NetConnectionProfile -NetworkCategory Private

# 2. Hapus aturan Inbound Block tersembunyi pada node.exe
Get-NetFirewallApplicationFilter |
  Where-Object { $_.Program -like "*\node.exe" } |
  Get-NetFirewallRule |
  Where-Object { $_.Direction -eq "Inbound" -and $_.Action -eq "Block" } |
  Remove-NetFirewallRule

# 3. Izinkan port 3000 (TCP Inbound) untuk Karist
New-NetFirewallRule -DisplayName "Karist Server TCP 3000" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private,Public

# 4. (Opsional) Izinkan port UDP 5353 untuk siaran .local (mDNS)
New-NetFirewallRule -DisplayName "Karist mDNS UDP 5353" -Direction Inbound -Protocol UDP -LocalPort 5353 -Action Allow -Profile Private,Public
```

**Alternatif manual lewat GUI:**

- Buka **Settings → Network & internet** → pilih Wi-Fi atau Ethernet yang aktif → **Properties** → ubah **Network profile** ke **Private**.
- Tekan `Win + R` → ketik `wf.msc` → buka **Inbound Rules** → cari semua baris **Node.js JavaScript Runtime** dengan ikon merah (**Block**) lalu hapus (**Delete**).

**Verifikasi dasar sebelum tes dari HP:**

1. Jalankan `ipconfig` di `cmd` dan catat **IPv4 Address** pada adapter fisik LAN/Wi-Fi (bukan adapter virtual).
2. Pastikan server mendengarkan di semua antarmuka (`0.0.0.0:3000`):
   ```cmd
   netstat -ano | findstr :3000
   ```
3. Tes langsung memakai angka IP fisik dari browser HP terlebih dahulu: `http://<IP-FISIK>:3000/antrian`.

### B. `.local` Bisa Dibuka di Laptop Sendiri, tetapi Gagal di HP

Jika `http://karist.local:3000` terbuka normal di laptop server tetapi gagal dari HP, periksa poin berikut:

- **Adapter virtual aktif (Tailscale, VPN, WSL, Hyper-V, VirtualBox):**
  Adapter virtual sering membuat Windows mengarahkan `<nama>.local` ke alamat link-local (`169.254.x.x`) atau IP tunnel (`100.x.x.x`). Di laptop sendiri alamat itu tetap terhubung, tetapi di HP pasti gagal. Cek dengan perintah:
  ```cmd
  ping -4 karist.local
  ```
  Pastikan IP yang muncul sama dengan subnet fisik LAN/Wi-Fi (misalnya `192.168.1.x`). Jika mengarah ke `169.254.x.x` atau `100.x.x.x`, nonaktifkan Tailscale/VPN selama acara atau gunakan IP statis (**Cara 1**).
- **AP Isolation / Client Isolation / Guest Wi-Fi pada router:**
  Teknisi jaringan perlu menonaktifkan **AP Isolation** / **Client Isolation** atau mengizinkan akses dari Wi-Fi tamu ke IP LAN server port TCP `3000` di subnet yang sama.
- **Pengaturan HP tamu:**
  Pastikan HP terhubung ke Wi-Fi lokasi (data seluler boleh dimatikan saat tes), VPN di HP nonaktif, dan **Private DNS** di Android diatur ke **Otomatis / Mati** jika nama `.local` tidak terbaca.
- **Responder mDNS Windows kurang responsif:**
  Jika tes angka IP (`http://<IP-FISIK>:3000/antrian`) berhasil di HP tetapi `.local` tetap *timeout*, pasang **Apple Bonjour Print Services for Windows** di PC server, atau alihkan QR tamu ke IP statis hasil **Cara 1**.
