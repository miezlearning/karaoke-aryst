# Panduan IP Statis Karist

Agar alamat server Karist (Panel Operator, Layar TV, dan QR `/pilih`) tidak berubah-ubah setiap kali PC atau router di-restart, gunakan salah satu cara di bawah ini.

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

Windows 10/11, iPhone/iPad, dan Android versi baru (Android 12+) mendukung akses lewat nama host `.local`:

1. Buka **Settings → System → About → Rename this PC**.
2. Ganti nama PC menjadi pendek, misalnya **`karist`**, lalu restart PC.
3. Dari tablet operator atau HP tamu di jaringan yang sama, buka:
   - Panel Operator: `http://karist.local:3000`
   - Pilih Lagu Tamu: `http://karist.local:3000/pilih`

> **Catatan:** Sebagian HP Android lama mungkin belum mendukung `.local`. Karena itu, cara ini sebaiknya tetap digabung dengan Cara 1 atau Cara 2.

---

## Checklist Lapangan & Troubleshooting

- [ ] PC server tersambung ke router via **kabel LAN** (jika tersedia).
- [ ] Profil jaringan Windows disetel ke **Private** (bukan Public).
- [ ] Jika tablet atau HP tamu tidak bisa membuka `http://<IP>:3000`, izinkan **port `3000` (TCP Inbound)** di Windows Firewall untuk jaringan Private.
- [ ] Pastikan PC server terhubung ke **jaringan/subnet yang sama** dengan Wi-Fi tamu dan operator (tidak terpisah ke VLAN/Guest Isolation).
- [ ] Setelah update aplikasi di lokasi lewat `3-update.bat`, cek apakah `data/telegram.json` ada di PC lokasi dan jalankan:
  ```cmd
  node telegram-reporter.js --test
  ```
  untuk memastikan notifikasi error Telegram aktif dari jaringan lokasi.
- [ ] Setelah IP sudah dikunci, simpan bookmark Panel Operator dan cetak ulang QR `/pilih` memakai IP tetap tersebut.
