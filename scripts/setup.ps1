<#
  Setup portable otomatis untuk komputer Windows baru/polos (tanpa admin/winget/Git).
  Dipanggil oleh Mulai-Karist.bat maupun 1-setup.bat.
  Memasang secara portabel ke folder tools\ bila belum tersedia:
    1. Node.js LTS (mode portabel ke tools\node\)
    2. ffmpeg (pakai salinan lokal jika ada, atau unduh ke tools\ffmpeg\bin\)
    3. yt-dlp.exe (unduh ke tools\yt-dlp.exe)
    4. Dependensi npm (jika suatu saat ada)
  Seluruh isi folder ini bisa disalin lewat flashdisk ke PC lain tanpa setup ulang.
#>
param(
  [switch]$NoShortcuts,
  [switch]$Quiet
)

$ErrorActionPreference = "Stop"
# Windows polos/PS 5.1 lama default ke TLS 1.0; GitHub & nodejs.org wajib TLS 1.2.
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch { }

$root = Split-Path -Parent $PSScriptRoot
if (-not $Quiet) {
  Write-Host "Setup Karist dimulai $(Get-Date -Format 'HH:mm:ss') - mohon tunggu, setiap tahap tertulis di sini." -ForegroundColor Green
}

function Write-Step($message) {
  if ($Quiet) { return }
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
    (Join-Path $root "tools\node"),
    (Join-Path $root "tools\ffmpeg\bin"),
    (Join-Path $root "tools\ffmpeg"),
    (Join-Path $env:ProgramFiles "nodejs"),
    "C:\ffmpeg\bin",
    "C:\fmmpeg\bin"
  ) | Where-Object { $_ -and (Test-Path $_) }

  $seen = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
  $parts = New-Object 'System.Collections.Generic.List[string]'
  $rawEntries = (($extra -join ";") + ";" + ($env:Path, $user, $machine -join ";")) -split ";"
  foreach ($entry in $rawEntries) {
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

function Download-File($url, $dest) {
  $curl = Get-Command curl.exe -ErrorAction SilentlyContinue
  $maxTries = 3
  for ($attempt = 1; $attempt -le $maxTries; $attempt++) {
    if (Test-Path -LiteralPath $dest) { Remove-Item -LiteralPath $dest -Force -ErrorAction SilentlyContinue }
    $ok = $false

    if ($curl) {
      $prevPref = $ErrorActionPreference
      $ErrorActionPreference = "Continue"
      try {
        & $curl.Source -L --fail --retry 2 --progress-bar -o $dest $url
        if ($LASTEXITCODE -eq 0 -and (Test-Path -LiteralPath $dest) -and ((Get-Item -LiteralPath $dest).Length -gt 0)) {
          $ok = $true
        }
      } finally {
        $ErrorActionPreference = $prevPref
      }
    }

    if (-not $ok) {
      $prevProgress = $ProgressPreference
      $ProgressPreference = "SilentlyContinue"
      try {
        Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $dest
        if ((Test-Path -LiteralPath $dest) -and ((Get-Item -LiteralPath $dest).Length -gt 0)) {
          $ok = $true
        }
      } catch {
        $ok = $false
      } finally {
        $ProgressPreference = $prevProgress
      }
    }

    if ($ok) { return }
    if (Test-Path -LiteralPath $dest) { Remove-Item -LiteralPath $dest -Force -ErrorAction SilentlyContinue }
    if ($attempt -lt $maxTries) {
      Write-Host "Unduhan gagal (percobaan $attempt/$maxTries), mengulang dalam 2 detik..." -ForegroundColor Yellow
      Start-Sleep -Seconds 2
    }
  }
  throw "Gagal mengunduh file setelah $maxTries percobaan: $url"
}

function Install-PortableNode {
  Write-Step "Menyiapkan Node.js LTS portabel (tanpa izin admin)..."
  $prevProgress = $ProgressPreference
  $ProgressPreference = "SilentlyContinue"
  try {
    $index = Invoke-RestMethod -Uri "https://nodejs.org/dist/index.json"
  } finally {
    $ProgressPreference = $prevProgress
  }
  $arch = if ([Environment]::Is64BitOperatingSystem) { "x64" } else { "x86" }
  $lts = $index | Where-Object { $_.lts -and ($_.files -contains "win-$arch-zip") } | Select-Object -First 1
  if (-not $lts) { throw "Versi LTS Node.js tidak ditemukan di nodejs.org." }

  $zipName = "node-$($lts.version)-win-$arch.zip"
  $zipDest = Join-Path $env:TEMP $zipName
  $extract = Join-Path $env:TEMP "karist-node-extract"
  Write-Host "Mengunduh Node.js $($lts.version) ($zipName)..."
  Download-File "https://nodejs.org/dist/$($lts.version)/$zipName" $zipDest

  if (Test-Path $extract) { Remove-Item $extract -Recurse -Force }
  $prevProgress2 = $ProgressPreference
  $ProgressPreference = "SilentlyContinue"
  try {
    Expand-Archive -Path $zipDest -DestinationPath $extract -Force
  } finally {
    $ProgressPreference = $prevProgress2
  }
  $nodeExe = Get-ChildItem $extract -Recurse -Filter "node.exe" | Select-Object -First 1
  if (-not $nodeExe) { throw "node.exe tidak ditemukan di arsip yang diunduh." }

  $targetNode = Join-Path $root "tools\node"
  New-Item -ItemType Directory -Force -Path $targetNode | Out-Null
  Copy-Item (Join-Path $nodeExe.DirectoryName "*") $targetNode -Recurse -Force
  Remove-Item -LiteralPath $zipDest -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $extract -Recurse -Force -ErrorAction SilentlyContinue
  Add-ToUserPath $targetNode
}

function Install-PortableFfmpeg {
  Write-Step "Menyiapkan ffmpeg portabel ke tools\ffmpeg\bin (~119 MB)..."
  $zip = Join-Path $env:TEMP "karist-ffmpeg-essentials.zip"
  $extract = Join-Path $env:TEMP "karist-ffmpeg-extract"
  Download-File "https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip" $zip

  if (Test-Path $extract) { Remove-Item $extract -Recurse -Force }
  $prevProgress = $ProgressPreference
  $ProgressPreference = "SilentlyContinue"
  try {
    Expand-Archive -Path $zip -DestinationPath $extract -Force
  } finally {
    $ProgressPreference = $prevProgress
  }
  $bin = Get-ChildItem $extract -Recurse -Filter "ffmpeg.exe" | Select-Object -First 1
  if (-not $bin) { throw "ffmpeg.exe tidak ditemukan di arsip yang diunduh." }

  $targetBin = Join-Path $root "tools\ffmpeg\bin"
  New-Item -ItemType Directory -Force -Path $targetBin | Out-Null
  Copy-Item (Join-Path $bin.DirectoryName "*") $targetBin -Force
  Remove-Item -LiteralPath $zip -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $extract -Recurse -Force -ErrorAction SilentlyContinue
  Add-ToUserPath $targetBin
}

function Test-NpmDepsInstalled {
  $pkgPath = Join-Path $root "package.json"
  if (-not (Test-Path $pkgPath)) { return $true }
  $pkg = Get-Content -Raw $pkgPath | ConvertFrom-Json
  $depsProp = $pkg.PSObject.Properties["dependencies"]
  if (-not $depsProp -or -not $depsProp.Value) { return $true }
  $props = $depsProp.Value.PSObject.Properties
  if (-not $props -or $props.Count -eq 0) { return $true }
  foreach ($prop in $props) {
    $depPkg = Join-Path $root ("node_modules\" + $prop.Name + "\package.json")
    if (-not (Test-Path $depPkg)) { return $false }
  }
  return $true
}

function Has-NpmDeps {
  $pkgPath = Join-Path $root "package.json"
  if (-not (Test-Path $pkgPath)) { return $false }
  $pkg = Get-Content -Raw $pkgPath | ConvertFrom-Json
  $depsProp = $pkg.PSObject.Properties["dependencies"]
  return [bool]($depsProp -and $depsProp.Value -and $depsProp.Value.PSObject.Properties.Count -gt 0)
}

Set-Location $root
Refresh-SessionPath
if (-not $Quiet) {
  Write-Host "Folder Karist: $root" -ForegroundColor Green
}

# 1. Node.js (utamakan portabel tools\node atau instalasi yang sudah ada)
$localNodeExe = Join-Path $root "tools\node\node.exe"
if ((Test-Path $localNodeExe) -or (Test-Command node)) {
  Refresh-SessionPath
  Write-Step "Node.js siap: $(& node --version)"
} else {
  Install-PortableNode
  Refresh-SessionPath
  if (-not (Test-Command node)) {
    throw "Node.js tetap tidak ditemukan setelah ekstraksi ke tools\node."
  }
  Write-Step "Node.js portabel terpasang: $(& node --version)"
}

# 2. ffmpeg
$foundFfmpegDir = Find-LocalFfmpeg
if ($foundFfmpegDir) {
  Add-ToUserPath $foundFfmpegDir
  if (-not (Test-FfmpegWorks)) {
    throw "ffmpeg ditemukan di $foundFfmpegDir tapi gagal dijalankan. Pastikan seluruh file di folder bin ikut tersalin."
  }
  Write-Step "ffmpeg lokal siap: $foundFfmpegDir"
} elseif (Test-Command ffmpeg) {
  $ffmpegCmd = Get-Command ffmpeg -ErrorAction SilentlyContinue
  if (-not (Test-FfmpegWorks)) {
    throw "ffmpeg ditemukan di $($ffmpegCmd.Source) tapi gagal dijalankan."
  }
  Write-Step "ffmpeg sistem siap: $($ffmpegCmd.Source)"
} else {
  Install-PortableFfmpeg
  Refresh-SessionPath
  if (-not (Test-FfmpegWorks)) {
    throw "ffmpeg tetap gagal dijalankan setelah pemasangan portabel."
  }
  Write-Step "ffmpeg portabel siap di tools\ffmpeg\bin."
}

# 3. yt-dlp.exe
$ytdlpExe = Join-Path $root "tools\yt-dlp.exe"
if (Test-Path $ytdlpExe) {
  Write-Step "Mesin unduh lagu siap: $ytdlpExe"
} else {
  Write-Step "Menyiapkan mesin unduh lagu (tools\yt-dlp.exe)..."
  & (Join-Path $PSScriptRoot "setup-ytdlp.ps1")
  if (-not (Test-Path $ytdlpExe)) {
    throw "yt-dlp.exe tidak berhasil disiapkan di tools\. Periksa koneksi internet, lalu jalankan lagi."
  }
}

# 4. Dependensi npm (kosong secara default)
if (-not (Has-NpmDeps)) {
  Write-Step "Mode ringan aktif (0 dependensi npm tambahan)."
} elseif (Test-NpmDepsInstalled) {
  Write-Step "Dependensi aplikasi (npm) sudah terpasang."
} else {
  Write-Step "Memasang dependensi aplikasi (npm)..."
  if (Test-Path (Join-Path $root "package-lock.json")) {
    & npm.cmd ci
  } else {
    & npm.cmd install
  }
  if ($LASTEXITCODE -ne 0) { throw "npm gagal memasang dependensi (exit code $LASTEXITCODE)." }
}

# 5. Shortcut Desktop (opsional)
if (-not $NoShortcuts) {
  $desktop = [Environment]::GetFolderPath("Desktop")
  if ($desktop -and (Test-Path $desktop)) {
    @(
      @{ Name = "Karist - Operator.url"; Url = "http://localhost:3000" },
      @{ Name = "Karist - Layar TV.url"; Url = "http://localhost:3000/display" }
    ) | ForEach-Object {
      $content = "[InternetShortcut]`r`nURL=$($_.Url)`r`n"
      Set-Content -LiteralPath (Join-Path $desktop $_.Name) -Value $content -Encoding ASCII
    }
    Write-Step "Shortcut 'Karist - Operator' dan 'Karist - Layar TV' dibuat di Desktop."
  }
}

if (-not $Quiet) {
  Write-Host ""
  Write-Host "SELESAI. Folder Karist kini siap pakai dan bisa disalin langsung ke PC lain." -ForegroundColor Green
  Write-Host "Jalankan Mulai-Karist.bat untuk menyalakan aplikasi."
  Write-Host "Operator : http://localhost:3000"
  Write-Host "Layar TV : http://localhost:3000/display"
}
