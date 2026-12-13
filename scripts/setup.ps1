<# 
  Setup satu-klik untuk komputer baru/polos.
  Dipanggil oleh 1-setup.bat. Memasang (bila belum ada): Node.js LTS, ffmpeg,
  yt-dlp, dan dependensi npm. Tidak memasang software yang tidak terkait.
  Opsi: -NoShortcuts (jangan buat shortcut di Desktop)
#>
param(
  [switch]$NoShortcuts
)

$ErrorActionPreference = "Stop"
# Windows polos/PS 5.1 lama default ke TLS 1.0; GitHub & nodejs.org wajib TLS 1.2.
# Tanpa baris ini unduhan gagal: "Could not create SSL/TLS secure channel".
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch { }
Write-Host "Setup dimulai $(Get-Date -Format 'HH:mm:ss') - mohon tunggu, setiap tahap tertulis di sini." -ForegroundColor Green
$root = Split-Path -Parent $PSScriptRoot

function Write-Step($message) {
  Write-Host ""
  Write-Host "== $message" -ForegroundColor Cyan
}

function Test-Command($name) {
  return [bool](Get-Command $name -ErrorAction SilentlyContinue)
}

function Refresh-SessionPath {
  $machine = [Environment]::GetEnvironmentVariable("Path", "Machine")
  $user = [Environment]::GetEnvironmentVariable("Path", "User")
  $extra = @(
    (Join-Path $env:ProgramFiles "nodejs"),
    (Join-Path $env:LOCALAPPDATA "Microsoft\WinGet\Links"),
    (Join-Path $root "tools\ffmpeg\bin")
  ) | Where-Object { $_ -and (Test-Path $_) }

  $seen = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
  $parts = New-Object 'System.Collections.Generic.List[string]'
  $rawEntries = (($machine, $user, $env:Path) -join ";") -split ";"
  foreach ($entry in ($rawEntries + $extra)) {
    if (-not $entry) { continue }
    $trimmed = $entry.Trim()
    if (-not $trimmed) { continue }
    if ($seen.Add($trimmed)) {
      [void]$parts.Add($trimmed)
    }
  }
  $env:Path = $parts -join ";"
}

function Add-ToUserPath($dir) {
  $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
  $entries = New-Object 'System.Collections.Generic.List[string]'
  $seen = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
  foreach ($entry in ($userPath -split ";")) {
    if (-not $entry) { continue }
    $trimmed = $entry.Trim()
    if (-not $trimmed) { continue }
    $normalized = $trimmed.TrimEnd("\")
    if ($seen.Add($normalized)) {
      [void]$entries.Add($trimmed)
    }
  }
  $targetNorm = $dir.Trim().TrimEnd("\")
  if ($seen.Add($targetNorm)) {
    [void]$entries.Add($dir.Trim())
    [Environment]::SetEnvironmentVariable("Path", ($entries -join ";"), "User")
  }
  Refresh-SessionPath
}

function Find-LocalFfmpeg {
  $candidates = @(
    (Join-Path $root "tools\ffmpeg\bin"),
    (Join-Path $root "tools\ffmpeg"),
    "C:\ffmpeg\bin",
    "C:\ffmpeg",
    "C:\fmmpeg\bin",
    "C:\fmmpeg",
    (Join-Path $env:ProgramFiles "ffmpeg\bin")
  )
  foreach ($dir in $candidates) {
    if ($dir -and (Test-Path (Join-Path $dir "ffmpeg.exe"))) {
      return $dir
    }
  }
  return $null
}

function Test-FfmpegWorks {
  $cmd = Get-Command ffmpeg -ErrorAction SilentlyContinue
  if (-not $cmd) { return $false }
  & cmd /c "`"$($cmd.Source)`" -version >nul 2>nul"
  return ($LASTEXITCODE -eq 0)
}

function Install-WithWinget($id, $label) {
  Write-Step "Memasang $label lewat winget... (bila muncul izin admin/UAC, klik YES; progress bar akan berjalan di sini)"
  & winget install --id $id --exact --silent --accept-package-agreements --accept-source-agreements
  if ($LASTEXITCODE -ne 0) {
    throw "Instalasi $label lewat winget gagal (exit code $LASTEXITCODE). Coba lagi nanti atau pasang manual: $label."
  }
  Refresh-SessionPath
}

function Install-NodeFallback {
  Write-Step "winget tidak tersedia, mengunduh installer Node.js LTS resmi..."
  $index = Invoke-RestMethod -Uri "https://nodejs.org/dist/index.json"
  $lts = $index | Where-Object { $_.lts } | Select-Object -First 1
  if (-not $lts) { throw "Versi LTS Node.js tidak ditemukan di nodejs.org." }
  $msi = "node-$($lts.version)-x64.msi"
  $dest = Join-Path $env:TEMP $msi
  Invoke-WebRequest -UseBasicParsing -Uri "https://nodejs.org/dist/$($lts.version)/$msi" -OutFile $dest
  Write-Host "Menjalankan installer Node.js $($lts.version) (butuh izin admin)..."
  $proc = Start-Process msiexec.exe -ArgumentList "/i `"$dest`" /quiet /norestart" -Verb RunAs -Wait -PassThru
  if ($proc.ExitCode -ne 0) { throw "Installer Node.js gagal (exit code $($proc.ExitCode))." }
  Refresh-SessionPath
}

function Install-FfmpegFallback {
  Write-Step "winget tidak tersedia, mengunduh ffmpeg (build essentials)..."
  $zip = Join-Path $env:TEMP "ffmpeg-essentials.zip"
  Invoke-WebRequest -UseBasicParsing -Uri "https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip" -OutFile $zip
  $extract = Join-Path $env:TEMP "ffmpeg-extract"
  if (Test-Path $extract) { Remove-Item $extract -Recurse -Force }
  Expand-Archive -Path $zip -DestinationPath $extract
  $bin = Get-ChildItem $extract -Recurse -Filter "ffmpeg.exe" | Select-Object -First 1
  if (-not $bin) { throw "ffmpeg.exe tidak ditemukan di arsip yang diunduh." }
  $targetBin = Join-Path $root "tools\ffmpeg\bin"
  New-Item -ItemType Directory -Force -Path $targetBin | Out-Null
  Copy-Item (Join-Path $bin.DirectoryName "*") $targetBin -Force
  # Daftarkan ke PATH pengguna agar yt-dlp bisa menemukan ffmpeg di semua sesi.
  Add-ToUserPath $targetBin
}

Set-Location $root
Refresh-SessionPath
Write-Host "Setup Karaoke Queue di: $root" -ForegroundColor Green

# 1. Node.js
if (Test-Command node) {
  Write-Step "Node.js sudah terpasang: $(& node --version)"
} else {
  if (Test-Command winget) {
    Install-WithWinget "OpenJS.NodeJS.LTS" "Node.js LTS"
  } else {
    Install-NodeFallback
  }
  if (-not (Test-Command node)) { Refresh-SessionPath }
  if (-not (Test-Command node)) { throw "Node.js tetap tidak ditemukan setelah instalasi. Tutup jendela ini, buka terminal baru, lalu jalankan lagi 1-setup.bat." }
  Write-Step "Node.js terpasang: $(& node --version)"
}

# 2. ffmpeg (dibutuhkan yt-dlp untuk menggabungkan video+audio)
$ffmpegCmd = Get-Command ffmpeg -ErrorAction SilentlyContinue
if ($ffmpegCmd) {
  if (-not (Test-FfmpegWorks)) {
    throw "ffmpeg ditemukan di $($ffmpegCmd.Source) tapi tidak bisa dijalankan. Pastikan seluruh isi folder bin ikut tersalin (termasuk file .dll), lalu jalankan lagi."
  }
  Write-Step "ffmpeg sudah terpasang: $($ffmpegCmd.Source)"
} else {
  $foundFfmpegDir = Find-LocalFfmpeg
  if ($foundFfmpegDir) {
    # Salinan lokal dari komputer lain (mis. lewat USB) - lewati unduhan 119 MB.
    Write-Step "ffmpeg ditemukan di $foundFfmpegDir - memakai salinan ini, unduhan dilewati."
    Add-ToUserPath $foundFfmpegDir
    if (-not (Test-FfmpegWorks)) {
      throw "ffmpeg ditemukan di $foundFfmpegDir tapi tidak bisa dijalankan. Pastikan seluruh isi folder bin ikut tersalin (termasuk file .dll), lalu jalankan lagi."
    }
    Write-Step "ffmpeg lokal siap dipakai."
  } else {
    if (Test-Command winget) {
      Install-WithWinget "Gyan.FFmpeg" "ffmpeg"
    } else {
      Install-FfmpegFallback
    }
    if (-not (Test-Command ffmpeg)) { Refresh-SessionPath }
    if (-not (Test-Command ffmpeg)) { throw "ffmpeg tetap tidak ditemukan setelah instalasi. Pasang manual dari https://ffmpeg.org/download.html lalu jalankan lagi 1-setup.bat." }
    Write-Step "ffmpeg terpasang."
  }
}

# 3. yt-dlp (script lama: unduh yt-dlp.exe ke tools/)
Write-Step "Menyiapkan yt-dlp..."
& (Join-Path $PSScriptRoot "setup-ytdlp.ps1")
if (-not (Test-Path (Join-Path $root "tools\yt-dlp.exe"))) {
  throw "yt-dlp.exe tidak berhasil disiapkan di tools\. Periksa koneksi internet, lalu jalankan lagi."
}

# 4. Dependensi npm (hanya express)
Write-Step "Memasang dependensi aplikasi (npm)..."
if (Test-Path (Join-Path $root "package-lock.json")) {
  & npm ci
} else {
  & npm install
}
if ($LASTEXITCODE -ne 0) { throw "npm gagal memasang dependensi (exit code $LASTEXITCODE). Periksa koneksi internet, lalu jalankan lagi." }

# 5. Shortcut Desktop (opsional)
if (-not $NoShortcuts) {
  $desktop = [Environment]::GetFolderPath("Desktop")
  @(
    @{ Name = "Operator Karaoke.url"; Url = "http://localhost:3000" },
    @{ Name = "Layar TV Karaoke.url"; Url = "http://localhost:3000/display" }
  ) | ForEach-Object {
    $content = "[InternetShortcut]`r`nURL=$($_.Url)`r`n"
    Set-Content -LiteralPath (Join-Path $desktop $_.Name) -Value $content -Encoding ASCII
  }
  Write-Step "Shortcut 'Operator Karaoke' dan 'Layar TV Karaoke' dibuat di Desktop."
}

Write-Host ""
Write-Host "SELESAI. Jalankan 2-mulai.bat untuk menyalakan aplikasi." -ForegroundColor Green
Write-Host "Operator : http://localhost:3000"
Write-Host "Layar TV : http://localhost:3000/display   (klik Aktifkan layar sekali di TV)"
