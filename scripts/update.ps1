<#
  Update aplikasi dari GitHub.
  Jika ada Git dan folder .git, memakai `git pull --ff-only`.
  Jika komputer polos (tanpa Git / diunduh sebagai ZIP), mengunduh ZIP branch terbaru
  dari GitHub dan menimpa file aplikasi sambil menjaga data/, cache/, tools/, node_modules/.
#>
param(
  [string]$RepoUrl = "https://github.com/miezlearning/karaoke-aryst",
  [string]$Branch = "main"
)

$ErrorActionPreference = "Stop"
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch { }

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

function Write-Step($message) {
  Write-Host ""
  Write-Host "== $message" -ForegroundColor Cyan
}

function Download-File($url, $dest) {
  $curl = Get-Command curl.exe -ErrorAction SilentlyContinue
  if ($curl) {
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
      & $curl.Source -L --fail --progress-bar -o $dest $url
      if ($LASTEXITCODE -eq 0 -and (Test-Path $dest) -and ((Get-Item $dest).Length -gt 0)) {
        return
      }
    } finally {
      $ErrorActionPreference = $prevPref
    }
    Write-Host "curl.exe gagal mengunduh ($url), mencoba metode PowerShell..." -ForegroundColor Yellow
  }
  $prevProgress = $ProgressPreference
  $ProgressPreference = "SilentlyContinue"
  try {
    Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $dest
  } finally {
    $ProgressPreference = $prevProgress
  }
}

function Get-FileHashSafe($path) {
  if (-not (Test-Path -LiteralPath $path)) { return "" }
  return (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash
}

function Copy-UpdateFromZip($zipUrl, $targetRoot) {
  $zip = Join-Path $env:TEMP "karaoke-update.zip"
  $extract = Join-Path $env:TEMP "karaoke-update-extract"
  if (Test-Path $zip) { Remove-Item -LiteralPath $zip -Force }
  if (Test-Path $extract) { Remove-Item -LiteralPath $extract -Recurse -Force }

  Write-Step "Mengunduh pembaruan dari $zipUrl ..."
  Download-File $zipUrl $zip

  Write-Step "Mengekstrak arsip pembaruan..."
  $prevProgress = $ProgressPreference
  $ProgressPreference = "SilentlyContinue"
  try {
    Expand-Archive -LiteralPath $zip -DestinationPath $extract -Force
  } finally {
    $ProgressPreference = $prevProgress
  }

  $extractedRoot = Get-ChildItem -LiteralPath $extract -Directory | Select-Object -First 1
  if (-not $extractedRoot) {
    throw "Folder hasil ekstrak tidak ditemukan di arsip pembaruan."
  }

  $protectedTop = @("data", "cache", "tools", "node_modules", "owner-keys", ".git")
  $sourceRootPath = $extractedRoot.FullName.TrimEnd("\")
  $copied = 0

  Write-Step "Menyalin file aplikasi (data, cache, tools, dan node_modules tetap aman)..."
  $files = Get-ChildItem -LiteralPath $sourceRootPath -Recurse -File -Force
  foreach ($file in $files) {
    $relPath = $file.FullName.Substring($sourceRootPath.Length).TrimStart("\", "/")
    if (-not $relPath) { continue }
    $topDir = ($relPath -split "[\\/]")[0]
    if ($protectedTop -contains $topDir.ToLowerInvariant()) { continue }

    $destPath = Join-Path $targetRoot $relPath
    $destDir = Split-Path -Parent $destPath
    if (-not (Test-Path -LiteralPath $destDir)) {
      New-Item -ItemType Directory -Force -Path $destDir | Out-Null
    }
    Copy-Item -LiteralPath $file.FullName -Destination $destPath -Force
    $copied++
  }

  Remove-Item -LiteralPath $zip -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $extract -Recurse -Force -ErrorAction SilentlyContinue
  Write-Host "$copied file berhasil diperbarui."
}

$pkgBefore = Get-FileHashSafe (Join-Path $root "package.json")
$lockBefore = Get-FileHashSafe (Join-Path $root "package-lock.json")

$hasGitDir = Test-Path (Join-Path $root ".git")
$gitCmd = Get-Command git -ErrorAction SilentlyContinue
if ($hasGitDir -and $gitCmd) {
  Write-Step "Git terdeteksi, menarik pembaruan lewat git pull..."
  & git pull --ff-only
  if ($LASTEXITCODE -ne 0) {
    throw "git pull gagal (exit code $LASTEXITCODE). Pastikan tidak ada konflik lokal."
  }
} else {
  $zipUrl = "$RepoUrl/archive/refs/heads/$Branch.zip"
  Copy-UpdateFromZip $zipUrl $root
}

function Has-NpmDeps($pkgPath) {
  if (-not (Test-Path -LiteralPath $pkgPath)) { return $false }
  $pkg = Get-Content -Raw -LiteralPath $pkgPath | ConvertFrom-Json
  $depsProp = $pkg.PSObject.Properties["dependencies"]
  return [bool]($depsProp -and $depsProp.Value -and $depsProp.Value.PSObject.Properties.Count -gt 0)
}

$pkgPath = Join-Path $root "package.json"
$pkgAfter = Get-FileHashSafe $pkgPath
$lockAfter = Get-FileHashSafe (Join-Path $root "package-lock.json")
$hasDeps = Has-NpmDeps $pkgPath
$needsNpm = $hasDeps -and (($pkgBefore -ne $pkgAfter) -or ($lockBefore -ne $lockAfter) -or (-not (Test-Path (Join-Path $root "node_modules"))))

if ($needsNpm) {
  $extraNode = @(
    (Join-Path $root "tools\node"),
    (Join-Path $env:ProgramFiles "nodejs")
  ) | Where-Object { $_ -and (Test-Path $_) }
  if ($extraNode) {
    $env:Path = (($extraNode -join ";") + ";" + $env:Path)
  }
  $npmCmd = Get-Command npm.cmd -ErrorAction SilentlyContinue
  if ($npmCmd) {
    Write-Step "Memperbarui dependensi npm..."
    if (Test-Path (Join-Path $root "package-lock.json")) {
      & $npmCmd.Source ci
    } else {
      & $npmCmd.Source install
    }
    if ($LASTEXITCODE -ne 0) {
      throw "npm gagal memperbarui dependensi (exit code $LASTEXITCODE)."
    }
  } else {
    Write-Host "Dependensi berubah tapi npm belum terpasang. Jalankan 1-setup.bat setelah ini." -ForegroundColor Yellow
  }
}

Write-Host ""
Write-Host "UPDATE SELESAI. Tutup server lama (jika masih menyala) lalu jalankan Mulai-Karist.bat." -ForegroundColor Green
