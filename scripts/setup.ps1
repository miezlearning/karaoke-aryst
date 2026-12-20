<#
  Setup portable otomatis untuk komputer Windows baru/polos (tanpa admin/winget/Git).
  Dipanggil oleh Mulai-Karist.bat maupun 1-setup.bat.
  Memasang secara portabel ke folder tools\ bila belum tersedia:
    1. Node.js LTS (mode portabel ke tools\node\)
    2. ffmpeg (pakai salinan lokal jika ada, atau unduh ke tools\ffmpeg\bin\)
    3. yt-dlp.exe (unduh ke tools\yt-dlp.exe)
    4. Browser ringan portabel (Ungoogled Chromium ke tools\browser\)
    5. Dependensi npm (jika suatu saat ada)
  Seluruh isi folder ini bisa disalin lewat flashdisk ke PC lain tanpa setup ulang.
#>
param(
  [switch]$NoShortcuts,
  [switch]$SkipBrowser,
  [switch]$InstallBrowser,
  [switch]$BrowserOnly,
  [switch]$MpvOnly,
  [switch]$FindMpvOnly,
  [switch]$InstallMpv,
  [switch]$ForceMpv,
  [switch]$Quiet
)

$ErrorActionPreference = "Stop"
# Windows polos/PS 5.1 lama default ke TLS 1.0; GitHub & nodejs.org wajib TLS 1.2.
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch { }

$root = Split-Path -Parent $PSScriptRoot
if (-not $Quiet -and -not $FindMpvOnly) {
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

function Test-NonEmptyFile($path) {
  if (-not $path -or -not (Test-Path -LiteralPath $path)) { return $false }
  try {
    return ((Get-Item -LiteralPath $path).Length -gt 0)
  } catch {
    return $false
  }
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

function Find-SystemChromium {
  $pf = if ($env:ProgramFiles) { $env:ProgramFiles } else { "C:\Program Files" }
  $pf86 = if (${env:ProgramFiles(x86)}) { ${env:ProgramFiles(x86)} } else { "C:\Program Files (x86)" }
  $local = if ($env:LOCALAPPDATA) { $env:LOCALAPPDATA } else { "" }
  $candidates = @(
    (Join-Path $pf86 "Microsoft\Edge\Application\msedge.exe"),
    (Join-Path $pf "Microsoft\Edge\Application\msedge.exe"),
    $(if ($local) { Join-Path $local "Microsoft\Edge\Application\msedge.exe" }),
    (Join-Path $pf "Google\Chrome\Application\chrome.exe"),
    (Join-Path $pf86 "Google\Chrome\Application\chrome.exe"),
    $(if ($local) { Join-Path $local "Google\Chrome\Application\chrome.exe" })
  ) | Where-Object { $_ }
  foreach ($exe in $candidates) {
    if (Test-Path -LiteralPath $exe) { return $exe }
  }
  return $null
}

function Install-PortableBrowser {
  Write-Step "Menyiapkan browser ringan portabel (Ungoogled Chromium ke tools\browser\)..."
  $prevProgress = $ProgressPreference
  $ProgressPreference = "SilentlyContinue"
  try {
    $release = Invoke-RestMethod `
      -Uri "https://api.github.com/repos/ungoogled-software/ungoogled-chromium-windows/releases/latest" `
      -Headers @{ "User-Agent" = "Karist-Setup" }
  } finally {
    $ProgressPreference = $prevProgress
  }

  $arch = if ([Environment]::Is64BitOperatingSystem) { "x64" } else { "x86" }
  $pattern = "windows_$arch\.zip$"
  $asset = $release.assets | Where-Object { $_.name -match $pattern } | Select-Object -First 1
  if (-not $asset -or -not $asset.browser_download_url) {
    throw "Arsip Ungoogled Chromium ($arch) tidak ditemukan di GitHub Releases."
  }

  $zipDest = Join-Path $env:TEMP $asset.name
  $extract = Join-Path $env:TEMP "karist-browser-extract"
  $sizeMb = [math]::Round($asset.size / 1MB, 1)
  Write-Host "Mengunduh $($asset.name) (~$sizeMb MB)..."
  Download-File $asset.browser_download_url $zipDest

  if (Test-Path -LiteralPath $extract) { Remove-Item -LiteralPath $extract -Recurse -Force }
  $prevProgress2 = $ProgressPreference
  $ProgressPreference = "SilentlyContinue"
  try {
    Expand-Archive -Path $zipDest -DestinationPath $extract -Force
  } finally {
    $ProgressPreference = $prevProgress2
  }
  $chromeExe = Get-ChildItem -LiteralPath $extract -Recurse -Filter "chrome.exe" | Select-Object -First 1
  if (-not $chromeExe) { throw "chrome.exe tidak ditemukan di arsip browser yang diunduh." }

  $targetDir = Join-Path $root "tools\browser"
  if (Test-Path -LiteralPath $targetDir) { Remove-Item -LiteralPath $targetDir -Recurse -Force }
  New-Item -ItemType Directory -Force -Path $targetDir | Out-Null
  Copy-Item (Join-Path $chromeExe.DirectoryName "*") $targetDir -Recurse -Force
  Remove-Item -LiteralPath $zipDest -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $extract -Recurse -Force -ErrorAction SilentlyContinue
}

function Get-PeArch($filePath) {
  if (-not (Test-NonEmptyFile $filePath)) { return $null }
  $fs = $null
  $br = $null
  try {
    $fs = [System.IO.File]::OpenRead($filePath)
    $br = New-Object System.IO.BinaryReader($fs)
    if ($fs.Length -lt 0x40) { return $null }
    $fs.Position = 0x3C
    $peOffset = $br.ReadInt32()
    if ($peOffset -lt 0 -or ($peOffset + 6) -gt $fs.Length) { return $null }
    $fs.Position = $peOffset
    $sig = $br.ReadUInt32()
    if ($sig -ne 0x00004550) { return $null }
    $machine = $br.ReadUInt16()
    if ($machine -eq 0x8664) { return "x64" }
    if ($machine -eq 0x014C) { return "x86" }
    return $null
  } catch {
    return $null
  } finally {
    if ($br) { $br.Close() }
    if ($fs) { $fs.Close() }
  }
}

function Find-SystemVulkanDll($arch) {
  $sysRoot = if ($env:SystemRoot) { $env:SystemRoot } else { "C:\Windows" }
  $candidates = @()
  if ([Environment]::Is64BitOperatingSystem) {
    if ($arch -eq "x64") {
      if (-not [Environment]::Is64BitProcess) {
        $candidates += (Join-Path $sysRoot "Sysnative\vulkan-1.dll")
      }
      $candidates += (Join-Path $sysRoot "System32\vulkan-1.dll")
    } elseif ($arch -eq "x86") {
      $candidates += (Join-Path $sysRoot "SysWOW64\vulkan-1.dll")
    }
  } else {
    $candidates += (Join-Path $sysRoot "System32\vulkan-1.dll")
  }
  foreach ($cand in $candidates) {
    if ((Test-NonEmptyFile $cand) -and ((Get-PeArch $cand) -eq $arch)) {
      return $cand
    }
  }
  return $null
}

function Find-BundledVulkanDll($arch) {
  $candidates = @(
    (Join-Path $root "tools\mpv\vulkan-1.dll"),
    (Join-Path $root "tools\browser\vulkan-1.dll")
  )
  foreach ($cand in $candidates) {
    if ((Test-NonEmptyFile $cand) -and ((Get-PeArch $cand) -eq $arch)) {
      return $cand
    }
  }
  return $null
}

function Test-VulkanDllAvailable($mpvExe) {
  $arch = Get-PeArch $mpvExe
  if (-not $arch) {
    $arch = if ([Environment]::Is64BitOperatingSystem) { "x64" } else { "x86" }
  }
  $mpvDir = Split-Path -Parent $mpvExe
  if ($mpvDir) {
    $localDll = Join-Path $mpvDir "vulkan-1.dll"
    if ((Test-NonEmptyFile $localDll) -and ((Get-PeArch $localDll) -eq $arch)) {
      return $true
    }
  }
  if (Find-SystemVulkanDll $arch) { return $true }
  foreach ($entry in ($env:Path -split ";")) {
    if (-not $entry) { continue }
    $trimmed = $entry.Trim()
    if (-not $trimmed) { continue }
    $pathDll = Join-Path $trimmed "vulkan-1.dll"
    if ((Test-NonEmptyFile $pathDll) -and ((Get-PeArch $pathDll) -eq $arch)) {
      return $true
    }
  }
  return $false
}

function Ensure-MpvVulkanDll($mpvDir) {
  if (-not $mpvDir -or -not (Test-Path -LiteralPath $mpvDir)) {
    throw "Folder mpv tidak ditemukan: $mpvDir"
  }
  $mpvExe = Join-Path $mpvDir "mpv.exe"
  $arch = Get-PeArch $mpvExe
  if (-not $arch) {
    $arch = if ([Environment]::Is64BitOperatingSystem) { "x64" } else { "x86" }
  }
  $targetDll = Join-Path $mpvDir "vulkan-1.dll"
  if ((Test-NonEmptyFile $targetDll) -and ((Get-PeArch $targetDll) -eq $arch)) {
    return $true
  }

  # Sumber 1 (offline): salinan vulkan-1.dll dari browser ringan portabel
  $browserDll = Join-Path $root "tools\browser\vulkan-1.dll"
  if ((Test-NonEmptyFile $browserDll) -and ((Get-PeArch $browserDll) -eq $arch)) {
    Copy-Item -LiteralPath $browserDll -Destination $targetDll -Force
    if (-not $Quiet) {
      Write-Host "Menyalin vulkan-1.dll ($arch) dari tools\browser\ ke tools\mpv\..." -ForegroundColor Green
    }
    return $true
  }

  # Sumber 2 (offline): salinan vulkan-1.dll dari Windows agar folder portable siap disalin ke PC lain
  $sysDll = Find-SystemVulkanDll $arch
  if ($sysDll) {
    Copy-Item -LiteralPath $sysDll -Destination $targetDll -Force
    if (-not $Quiet) {
      Write-Host "Menyalin vulkan-1.dll ($arch) dari sistem ke tools\mpv\ untuk portabilitas..." -ForegroundColor Green
    }
    return $true
  }

  # Sumber 3 (online): LunarG / Khronos Vulkan Runtime Components resmi (tanpa admin)
  if (-not $Quiet) {
    Write-Host "Mengunduh komponen resmi vulkan-1.dll ($arch) dari LunarG..." -ForegroundColor Cyan
  }
  $zipPath = Join-Path $env:TEMP "karist-vulkan-rt.zip"
  $zip = $null
  try {
    $downloaded = $false
    try {
      Download-File "https://sdk.lunarg.com/sdk/download/latest/windows/vulkan-runtime-components.zip" $zipPath
      $downloaded = $true
    } catch {
      $downloaded = $false
    }
    if (-not $downloaded) {
      $prevProgress = $ProgressPreference
      $ProgressPreference = "SilentlyContinue"
      try {
        $ver = (Invoke-RestMethod -Uri "https://vulkan.lunarg.com/sdk/latest/windows.txt").ToString().Trim()
      } finally {
        $ProgressPreference = $prevProgress
      }
      if (-not $ver) {
        throw "Tidak dapat menentukan versi terbaru Vulkan Runtime dari LunarG."
      }
      Download-File "https://sdk.lunarg.com/sdk/download/$ver/windows/vulkan-runtime-components.zip" $zipPath
    }

    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
    $pattern = "(^|[\\/])$arch[\\/]vulkan-1\.dll$"
    $entry = $zip.Entries | Where-Object { $_.FullName -match $pattern } | Select-Object -First 1
    if (-not $entry) {
      throw "File $arch/vulkan-1.dll tidak ditemukan di dalam arsip Vulkan Runtime LunarG."
    }
    [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $targetDll, $true)
  } finally {
    if ($zip) { $zip.Dispose() }
    Remove-Item -LiteralPath $zipPath -Force -ErrorAction SilentlyContinue
  }

  if (-not (Test-NonEmptyFile $targetDll) -or ((Get-PeArch $targetDll) -ne $arch)) {
    throw "vulkan-1.dll gagal disiapkan atau arsitektur tidak cocok ($arch)."
  }
  if (-not $Quiet) {
    Write-Host "vulkan-1.dll ($arch) berhasil dipasang di $targetDll." -ForegroundColor Green
  }
  return $true
}

function Test-MpvWorks($exePath) {
  if (-not (Test-NonEmptyFile $exePath)) { return $false }
  $arch = Get-PeArch $exePath
  if (-not $arch) {
    $arch = if ([Environment]::Is64BitOperatingSystem) { "x64" } else { "x86" }
  }
  $prevPath = $env:Path
  $tempPathAdded = $false
  if (-not (Test-VulkanDllAvailable $exePath)) {
    $bundled = Find-BundledVulkanDll $arch
    if (-not $bundled) {
      return $false
    }
    $bundledDir = Split-Path -Parent $bundled
    $env:Path = "$bundledDir;$prevPath"
    $tempPathAdded = $true
  }
  try {
    & cmd /c "`"$exePath`" --no-config --version >nul 2>nul"
    return ($LASTEXITCODE -eq 0)
  } finally {
    if ($tempPathAdded) {
      $env:Path = $prevPath
    }
  }
}

function Save-MpvPathCache($exePath) {
  if (-not $exePath) { return }
  $localMpv = Join-Path $root "tools\mpv\mpv.exe"
  if ([string]::Equals($exePath, $localMpv, [System.StringComparison]::OrdinalIgnoreCase)) { return }
  try {
    $dataDir = Join-Path $root "data"
    if (-not (Test-Path -LiteralPath $dataDir)) {
      New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
    }
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText((Join-Path $dataDir ".mpv-path"), "$exePath`r`n", $utf8NoBom)
  } catch {
    # Abaikan jika cache path tidak bisa ditulis.
  }
}

function Find-MpvExe {
  $cacheFile = Join-Path $root "data\.mpv-path"
  if (Test-Path -LiteralPath $cacheFile) {
    try {
      $cached = (Get-Content -LiteralPath $cacheFile -ErrorAction SilentlyContinue | ForEach-Object { ([string]$_).Trim() } | Where-Object { $_ } | Select-Object -First 1)
      if ($cached -and (Test-MpvWorks $cached)) {
        return $cached
      }
    } catch { }
  }

  # 1. Folder portabel tools\mpv\ dan subfolder tools\*\mpv.exe
  $localMpv = Join-Path $root "tools\mpv\mpv.exe"
  if (Test-MpvWorks $localMpv) { return $localMpv }
  $toolsDir = Join-Path $root "tools"
  if (Test-Path -LiteralPath $toolsDir) {
    $hitTools = Get-ChildItem -LiteralPath $toolsDir -Filter "mpv.exe" -Recurse -Depth 2 -ErrorAction SilentlyContinue | Where-Object { $_.Length -gt 0 } | Select-Object -First 1
    if ($hitTools -and (Test-MpvWorks $hitTools.FullName)) {
      Save-MpvPathCache $hitTools.FullName
      return $hitTools.FullName
    }
  }

  # 2. PATH sistem
  $cmd = Get-Command mpv -ErrorAction SilentlyContinue
  if ($cmd -and $cmd.Source -and (Test-MpvWorks $cmd.Source)) {
    Save-MpvPathCache $cmd.Source
    return $cmd.Source
  }

  # 3. Registry App Paths
  foreach ($regKey in @(
    "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\mpv.exe",
    "HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\mpv.exe"
  )) {
    try {
      $prop = Get-ItemProperty -Path $regKey -ErrorAction SilentlyContinue
      if ($prop -and $prop.'(default)' -and (Test-MpvWorks $prop.'(default)')) {
        Save-MpvPathCache $prop.'(default)'
        return $prop.'(default)'
      }
    } catch { }
  }

  # 4. Lokasi instalasi umum secara langsung
  $pf = if ($env:ProgramFiles) { $env:ProgramFiles } else { "C:\Program Files" }
  $pf86 = if (${env:ProgramFiles(x86)}) { ${env:ProgramFiles(x86)} } else { "C:\Program Files (x86)" }
  $local = if ($env:LOCALAPPDATA) { $env:LOCALAPPDATA } else { "" }
  $up = if ($env:USERPROFILE) { $env:USERPROFILE } else { "" }
  $direct = @(
    "C:\mpv\mpv.exe",
    "D:\mpv\mpv.exe",
    "E:\mpv\mpv.exe",
    (Join-Path $pf "mpv\mpv.exe"),
    (Join-Path $pf86 "mpv\mpv.exe"),
    (Join-Path $pf "mpv.net\mpv.exe"),
    $(if ($local) { Join-Path $local "Programs\mpv\mpv.exe" }),
    $(if ($local) { Join-Path $local "mpv\mpv.exe" }),
    $(if ($up) { Join-Path $up "scoop\shims\mpv.exe" }),
    $(if ($up) { Join-Path $up "scoop\apps\mpv\current\mpv.exe" }),
    "C:\ProgramData\chocolatey\bin\mpv.exe"
  ) | Where-Object { $_ }
  foreach ($cand in $direct) {
    if (Test-MpvWorks $cand) {
      Save-MpvPathCache $cand
      return $cand
    }
  }

  # 5. Pindai cepat folder pengguna & WinGet
  $scanRoots = @(
    $(if ($up) { Join-Path $up "Downloads" }),
    $(if ($up) { Join-Path $up "Desktop" }),
    $(if ($up) { Join-Path $up "Documents" }),
    $(if ($local) { Join-Path $local "Programs" }),
    $(if ($local) { Join-Path $local "Microsoft\WinGet\Packages" })
  ) | Where-Object { $_ -and (Test-Path -LiteralPath $_) }
  foreach ($scanRoot in $scanRoots) {
    $hits = Get-ChildItem -LiteralPath $scanRoot -Filter "mpv.exe" -Recurse -Depth 4 -ErrorAction SilentlyContinue | Where-Object { $_.Length -gt 0 }
    foreach ($hit in $hits) {
      if (Test-MpvWorks $hit.FullName) {
        Save-MpvPathCache $hit.FullName
        return $hit.FullName
      }
    }
  }

  # 6. Subfolder *mpv* di Program Files dan root drive
  foreach ($parent in @($pf, $pf86, "C:\", "D:\", "E:\")) {
    if (-not $parent -or -not (Test-Path -LiteralPath $parent)) { continue }
    $mpvDirs = Get-ChildItem -LiteralPath $parent -Directory -Filter "*mpv*" -ErrorAction SilentlyContinue
    foreach ($dir in $mpvDirs) {
      $hits = Get-ChildItem -LiteralPath $dir.FullName -Filter "mpv.exe" -Recurse -Depth 3 -ErrorAction SilentlyContinue | Where-Object { $_.Length -gt 0 }
      foreach ($hit in $hits) {
        if (Test-MpvWorks $hit.FullName) {
          Save-MpvPathCache $hit.FullName
          return $hit.FullName
        }
      }
    }
  }

  return $null
}

function Expand-7zArchive($archivePath, $destDir) {
  if (Test-Path -LiteralPath $destDir) { Remove-Item -LiteralPath $destDir -Recurse -Force }
  New-Item -ItemType Directory -Force -Path $destDir | Out-Null

  $sevenZ = Get-Command 7z -ErrorAction SilentlyContinue
  if ($sevenZ) {
    $prev = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
      & $sevenZ.Source x "-o$destDir" -y $archivePath | Out-Null
      if ($LASTEXITCODE -eq 0) { return }
    } finally {
      $ErrorActionPreference = $prev
    }
  }

  $tar = Get-Command tar.exe -ErrorAction SilentlyContinue
  if ($tar) {
    $prev = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
      & $tar.Source -xf $archivePath -C $destDir
      if ($LASTEXITCODE -eq 0) { return }
    } finally {
      $ErrorActionPreference = $prev
    }
  }

  $sevenZr = Join-Path $env:TEMP "karist-7zr.exe"
  if (-not (Test-NonEmptyFile $sevenZr)) {
    Write-Host "Mengunduh alat ekstraksi ringan (7zr.exe)..." -ForegroundColor Cyan
    Download-File "https://www.7-zip.org/a/7zr.exe" $sevenZr
  }
  $prev = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try {
    & $sevenZr x "-o$destDir" -y $archivePath | Out-Null
    if ($LASTEXITCODE -ne 0) {
      throw "Gagal mengekstrak arsip 7z (exit code $LASTEXITCODE)."
    }
  } finally {
    $ErrorActionPreference = $prev
  }
}

function Install-PortableMpv {
  Write-Step "Menyiapkan Native Player portabel (mpv ke tools\mpv\)..."
  $prevProgress = $ProgressPreference
  $ProgressPreference = "SilentlyContinue"
  try {
    $release = Invoke-RestMethod `
      -Uri "https://api.github.com/repos/shinchiro/mpv-winbuild-cmake/releases/latest" `
      -Headers @{ "User-Agent" = "Karist-Setup" }
  } finally {
    $ProgressPreference = $prevProgress
  }

  $is64 = [Environment]::Is64BitOperatingSystem
  $asset = $null
  if ($is64) {
    $asset = $release.assets | Where-Object { $_.name -match '^mpv-x86_64-(?!v3).*\.7z$' } | Select-Object -First 1
    if (-not $asset) {
      $asset = $release.assets | Where-Object { $_.name -match '^mpv-x86_64-.*\.7z$' } | Select-Object -First 1
    }
  } else {
    $asset = $release.assets | Where-Object { $_.name -match '^mpv-i686-.*\.7z$' } | Select-Object -First 1
  }
  if (-not $asset -or -not $asset.browser_download_url) {
    throw "Arsip mpv Windows tidak ditemukan di GitHub Releases (shinchiro/mpv-winbuild-cmake)."
  }

  $archiveDest = Join-Path $env:TEMP $asset.name
  $extractDir = Join-Path $env:TEMP "karist-mpv-extract"
  $targetDir = Join-Path $root "tools\mpv"
  $sizeMb = [math]::Round($asset.size / 1MB, 1)
  Write-Host "Mengunduh $($asset.name) (~$sizeMb MB)..."

  try {
    Download-File $asset.browser_download_url $archiveDest
    Write-Host "Mengekstrak mpv ke tools\mpv\..."
    Expand-7zArchive $archiveDest $extractDir
    $mpvExe = Get-ChildItem -LiteralPath $extractDir -Recurse -Filter "mpv.exe" | Select-Object -First 1
    if (-not $mpvExe) {
      throw "mpv.exe tidak ditemukan di dalam arsip yang diunduh."
    }
    if (Test-Path -LiteralPath $targetDir) { Remove-Item -LiteralPath $targetDir -Recurse -Force }
    New-Item -ItemType Directory -Force -Path $targetDir | Out-Null
    Copy-Item (Join-Path $mpvExe.DirectoryName "*") $targetDir -Recurse -Force
    Ensure-MpvVulkanDll $targetDir | Out-Null
    $installedExe = Join-Path $targetDir "mpv.exe"
    if (-not (Test-MpvWorks $installedExe)) {
      throw "mpv.exe gagal dijalankan setelah ekstraksi."
    }
    $staleCache = Join-Path $root "data\.mpv-path"
    if (Test-Path -LiteralPath $staleCache) {
      Remove-Item -LiteralPath $staleCache -Force -ErrorAction SilentlyContinue
    }
  } finally {
    Remove-Item -LiteralPath $archiveDest -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $extractDir -Recurse -Force -ErrorAction SilentlyContinue
  }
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
if (-not $Quiet -and -not $FindMpvOnly) {
  Write-Host "Folder Karist: $root" -ForegroundColor Green
}

if ($FindMpvOnly) {
  $foundMpvOnly = Find-MpvExe
  if ($foundMpvOnly) {
    Write-Output $foundMpvOnly
    exit 0
  }
  exit 1
}

# Pemeriksaan awal seluruh kebutuhan sebelum mengunduh apa pun
$skipPromptMarker = Join-Path $root "data\.skip-browser-prompt"
$localNodeExe = Join-Path $root "tools\node\node.exe"
$hasLocalNode = Test-NonEmptyFile $localNodeExe
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
$hasNode = $hasLocalNode -or [bool]$nodeCmd
$foundFfmpegDir = Find-LocalFfmpeg
$ffmpegCmd = Get-Command ffmpeg -ErrorAction SilentlyContinue
$hasFfmpeg = [bool]($foundFfmpegDir -or $ffmpegCmd)
$ytdlpExe = Join-Path $root "tools\yt-dlp.exe"
$hasYtdlp = Test-NonEmptyFile $ytdlpExe
$localBrowserExe = Join-Path $root "tools\browser\chrome.exe"
$hasBrowser = Test-NonEmptyFile $localBrowserExe
$sysBrowser = Find-SystemChromium
$mpvExeFound = Find-MpvExe
$hasMpv = [bool]($mpvExeFound -and (Test-MpvWorks $mpvExeFound))

if ($MpvOnly) {
  $localMpvDir = Join-Path $root "tools\mpv"
  $localMpvExe = Join-Path $localMpvDir "mpv.exe"
  if ($hasMpv -and -not $ForceMpv) {
    if ([string]::Equals($mpvExeFound, $localMpvExe, [System.StringComparison]::OrdinalIgnoreCase)) {
      try {
        Ensure-MpvVulkanDll $localMpvDir | Out-Null
      } catch {
        # Tidak menghalangi jika vulkan-1.dll sudah ada di sistem.
      }
    }
    Save-MpvPathCache $mpvExeFound
    Write-Step "Native Player (mpv) sudah tersedia di PC ini: $mpvExeFound (tidak perlu mengunduh ulang)."
    exit 0
  }
  if (-not $ForceMpv -and (Test-NonEmptyFile $localMpvExe) -and (-not (Test-VulkanDllAvailable $localMpvExe))) {
    try {
      Write-Step "Melengkapi vulkan-1.dll untuk Native Player (mpv)..."
      Ensure-MpvVulkanDll $localMpvDir | Out-Null
      if (Test-MpvWorks $localMpvExe) {
        $staleCache = Join-Path $root "data\.mpv-path"
        if (Test-Path -LiteralPath $staleCache) {
          Remove-Item -LiteralPath $staleCache -Force -ErrorAction SilentlyContinue
        }
        Write-Step "Native Player (mpv) siap di $localMpvExe"
        exit 0
      }
    } catch {
      Write-Host "Gagal melengkapi vulkan-1.dll ($($_.Exception.Message)). Mencoba unduh ulang mpv portabel..." -ForegroundColor Yellow
    }
  }
  try {
    Install-PortableMpv
    Write-Step "Native Player (mpv) siap di $localMpvExe"
    exit 0
  } catch {
    Write-Host "Gagal menyiapkan Native Player (mpv): $($_.Exception.Message)" -ForegroundColor Yellow
    exit 1
  }
}

if ($BrowserOnly) {
  if ($hasBrowser) {
    if (Test-Path -LiteralPath $skipPromptMarker) {
      Remove-Item -LiteralPath $skipPromptMarker -Force -ErrorAction SilentlyContinue
    }
    Write-Step "Browser ringan portabel sudah tersedia: $localBrowserExe"
    exit 0
  }
  try {
    Install-PortableBrowser
    if (-not (Test-NonEmptyFile $localBrowserExe)) {
      throw "chrome.exe tetap tidak ditemukan di tools\browser\ setelah ekstraksi."
    }
    if (Test-Path -LiteralPath $skipPromptMarker) {
      Remove-Item -LiteralPath $skipPromptMarker -Force -ErrorAction SilentlyContinue
    }
    Write-Step "Browser ringan portabel terpasang di tools\browser\."
    exit 0
  } catch {
    if ($sysBrowser) {
      Write-Host "Gagal mengunduh browser ringan portabel ($($_.Exception.Message)). Aplikasi tetap bisa memakai browser sistem: $sysBrowser" -ForegroundColor Yellow
    } else {
      Write-Host "Gagal mengunduh browser ringan portabel ($($_.Exception.Message))." -ForegroundColor Yellow
    }
    exit 1
  }
}

$nodeDetail = if ($hasLocalNode) { "tools\node\node.exe" } elseif ($nodeCmd) { $nodeCmd.Source } else { "" }
$ffmpegDetail = if ($foundFfmpegDir) { Join-Path $foundFfmpegDir "ffmpeg.exe" } elseif ($ffmpegCmd) { $ffmpegCmd.Source } else { "" }
$browserDetail = if ($hasBrowser) {
  "tools\browser\chrome.exe"
} elseif ($sysBrowser) {
  "opsional, fallback: $sysBrowser"
} else {
  "opsional"
}

if (-not $Quiet) {
  Write-Step "Memeriksa kebutuhan Karist..."
  $items = @(
    @{ Name = "Node.js"; Ok = $hasNode; Skip = $false; Optional = $false; Detail = $nodeDetail },
    @{ Name = "ffmpeg"; Ok = $hasFfmpeg; Skip = $false; Optional = $false; Detail = $ffmpegDetail },
    @{ Name = "yt-dlp.exe"; Ok = $hasYtdlp; Skip = $false; Optional = $false; Detail = $(if ($hasYtdlp) { "tools\yt-dlp.exe" } else { "" }) },
    @{ Name = "Browser ringan portabel (Ungoogled Chromium)"; Ok = $hasBrowser; Skip = [bool]$SkipBrowser; Optional = $true; Detail = $browserDetail },
    @{ Name = "Native Player mpv (opsional, hemat RAM)"; Ok = $hasMpv; Skip = (-not [bool]$InstallMpv); Optional = $true; Detail = $(if ($hasMpv) { $mpvExeFound } else { "opsional, khusus PC RAM kecil" }) }
  )
  foreach ($item in $items) {
    $suffix = if ($item.Detail) { " ($($item.Detail))" } else { "" }
    if ($item.Ok) {
      Write-Host "  [ADA]       $($item.Name)$suffix" -ForegroundColor Green
    } elseif ($item.Optional -and $item.Skip) {
      Write-Host "  [BELUM ADA] $($item.Name)$suffix" -ForegroundColor DarkGray
    } else {
      Write-Host "  [BELUM ADA] $($item.Name)$suffix" -ForegroundColor Yellow
    }
  }
  $missingRequired = @($items | Where-Object { -not $_.Ok -and -not $_.Optional }).Count
  if ($missingRequired -eq 0 -and $hasBrowser) {
    Write-Host "Semua komponen sudah tersedia, tidak perlu mengunduh." -ForegroundColor Green
  } elseif ($missingRequired -eq 0) {
    Write-Host "Semua komponen wajib sudah tersedia." -ForegroundColor Green
  }
}

# 1. Node.js (utamakan portabel tools\node atau instalasi yang sudah ada)
if ($hasNode) {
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
if ($hasYtdlp) {
  Write-Step "Mesin unduh lagu siap: $ytdlpExe"
} else {
  Write-Step "Menyiapkan mesin unduh lagu (tools\yt-dlp.exe)..."
  & (Join-Path $PSScriptRoot "setup-ytdlp.ps1")
  if (-not (Test-Path $ytdlpExe)) {
    throw "yt-dlp.exe tidak berhasil disiapkan di tools\. Periksa koneksi internet, lalu jalankan lagi."
  }
}

# 4. Browser ringan portabel (Ungoogled Chromium -> tools\browser\chrome.exe)
if ($hasBrowser) {
  if (Test-Path -LiteralPath $skipPromptMarker) {
    Remove-Item -LiteralPath $skipPromptMarker -Force -ErrorAction SilentlyContinue
  }
  Write-Step "Browser ringan portabel siap: $localBrowserExe"
} elseif ($SkipBrowser) {
  Write-Step "Browser ringan portabel belum terpasang (opsional, tidak diunduh otomatis)."
} else {
  $shouldInstallBrowser = [bool]$InstallBrowser
  if (-not $shouldInstallBrowser) {
    Write-Step "Browser ringan portabel (opsional)"
    Write-Host "Ungoogled Chromium (~130 MB) opsional untuk Layar TV agar lebih hemat RAM."
    if ($sysBrowser) {
      Write-Host "Browser sistem terdeteksi: $sysBrowser"
    }
    $answer = ""
    try {
      $raw = Read-Host "Unduh browser ringan portabel sekarang? [Y/T] (default: T)"
      if ($null -ne $raw) { $answer = ([string]$raw).Trim() }
    } catch {
      $answer = ""
    }
    $shouldInstallBrowser = ($answer -match '^[Yy]')
  }

  if ($shouldInstallBrowser) {
    try {
      Install-PortableBrowser
      if (-not (Test-NonEmptyFile $localBrowserExe)) {
        throw "chrome.exe tetap tidak ditemukan di tools\browser\ setelah ekstraksi."
      }
      if (Test-Path -LiteralPath $skipPromptMarker) {
        Remove-Item -LiteralPath $skipPromptMarker -Force -ErrorAction SilentlyContinue
      }
      Write-Step "Browser ringan portabel terpasang di tools\browser\."
    } catch {
      if ($sysBrowser) {
        Write-Host "Gagal mengunduh browser ringan portabel ($($_.Exception.Message)). Aplikasi tetap bisa memakai browser sistem yang sudah ada: $sysBrowser" -ForegroundColor Yellow
      } else {
        throw
      }
    }
  } else {
    if ($sysBrowser) {
      Write-Host "Browser ringan portabel tidak diunduh. Layar TV akan memakai: $sysBrowser" -ForegroundColor Yellow
    } else {
      Write-Host "Browser ringan portabel tidak diunduh (bisa dipasang kapan saja lewat 1-setup.bat)." -ForegroundColor Yellow
    }
  }
}

# 4b. Native Player mpv (opsional, hanya dipasang jika diminta lewat -InstallMpv atau -MpvOnly)
if ($InstallMpv -and (-not $hasMpv -or $ForceMpv)) {
  try {
    Install-PortableMpv
    $hasMpv = $true
    Write-Step "Native Player (mpv) terpasang di tools\mpv\."
  } catch {
    Write-Host "Gagal mengunduh Native Player (mpv): $($_.Exception.Message). Mode Browser tetap bisa dipakai." -ForegroundColor Yellow
  }
}

# 5. Dependensi npm (kosong secara default)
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

# 6. Shortcut Desktop (opsional)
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
