$ErrorActionPreference = "Stop"
# Windows polos/PS 5.1 lama default ke TLS 1.0; GitHub wajib TLS 1.2.
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch { }

$root = Split-Path -Parent $PSScriptRoot
$tools = Join-Path $root "tools"
$target = Join-Path $tools "yt-dlp.exe"

New-Item -ItemType Directory -Force -Path $tools | Out-Null

if (Test-Path $target) {
  Write-Host "yt-dlp sudah ada: $target"
  & $target --version
  return
}

$release = Invoke-RestMethod `
  -Uri "https://api.github.com/repos/yt-dlp/yt-dlp/releases/latest" `
  -Headers @{ "User-Agent" = "karaoke-prototype" }

$asset = $release.assets |
  Where-Object { $_.name -eq "yt-dlp.exe" } |
  Select-Object -First 1

if (-not $asset) {
  throw "Asset yt-dlp.exe tidak ditemukan di release terbaru."
}

Write-Host "Mengunduh $($asset.name) ($([math]::Round($asset.size / 1MB, 1)) MB)..."
Invoke-WebRequest -UseBasicParsing -Uri $asset.browser_download_url -OutFile $target
Write-Host "Selesai: $target"
& $target --version
