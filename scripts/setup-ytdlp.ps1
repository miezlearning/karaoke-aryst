$ErrorActionPreference = "Stop"
# Windows polos/PS 5.1 lama default ke TLS 1.0; GitHub wajib TLS 1.2.
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch { }

$root = Split-Path -Parent $PSScriptRoot
$tools = Join-Path $root "tools"
$target = Join-Path $tools "yt-dlp.exe"

New-Item -ItemType Directory -Force -Path $tools | Out-Null

if (Test-Path $target) {
  Write-Host "Mesin unduh sudah ada: $target"
  & $target --version
  return
}

$prevProgress = $ProgressPreference
$ProgressPreference = "SilentlyContinue"
try {
  $release = Invoke-RestMethod `
    -Uri "https://api.github.com/repos/yt-dlp/yt-dlp/releases/latest" `
    -Headers @{ "User-Agent" = "karist" }
} finally {
  $ProgressPreference = $prevProgress
}

$asset = $release.assets |
  Where-Object { $_.name -eq "yt-dlp.exe" } |
  Select-Object -First 1

if (-not $asset) {
  throw "Asset yt-dlp.exe tidak ditemukan di rilis terbaru."
}

Write-Host "Mengunduh $($asset.name) ($([math]::Round($asset.size / 1MB, 1)) MB)..."
$curl = Get-Command curl.exe -ErrorAction SilentlyContinue
$maxTries = 3
$downloaded = $false
for ($attempt = 1; $attempt -le $maxTries; $attempt++) {
  if (Test-Path -LiteralPath $target) { Remove-Item -LiteralPath $target -Force -ErrorAction SilentlyContinue }
  if ($curl) {
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
      & $curl.Source -L --fail --retry 2 --progress-bar -o $target $asset.browser_download_url
      if ($LASTEXITCODE -eq 0 -and (Test-Path -LiteralPath $target) -and ((Get-Item -LiteralPath $target).Length -gt 0)) {
        $downloaded = $true
      }
    } finally {
      $ErrorActionPreference = $prevPref
    }
  }
  if (-not $downloaded) {
    $prevProgress2 = $ProgressPreference
    $ProgressPreference = "SilentlyContinue"
    try {
      Invoke-WebRequest -UseBasicParsing -Uri $asset.browser_download_url -OutFile $target
      if ((Test-Path -LiteralPath $target) -and ((Get-Item -LiteralPath $target).Length -gt 0)) {
        $downloaded = $true
      }
    } catch {
      $downloaded = $false
    } finally {
      $ProgressPreference = $prevProgress2
    }
  }
  if ($downloaded) { break }
  if ($attempt -lt $maxTries) {
    Write-Host "Unduhan gagal (percobaan $attempt/$maxTries), mengulang dalam 2 detik..." -ForegroundColor Yellow
    Start-Sleep -Seconds 2
  }
}

if (-not $downloaded) {
  throw "Gagal mengunduh yt-dlp.exe setelah $maxTries percobaan."
}

Write-Host "Selesai: $target"
& $target --version
