@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Karist - Server Karaoke (jangan ditutup selama acara)

powershell -NoLogo -NoProfile -Command "try { $c = New-Object Net.Sockets.TcpClient; $ar = $c.BeginConnect('127.0.0.1', 3000, $null, $null); if ($ar.AsyncWaitHandle.WaitOne(350)) { $c.EndConnect($ar); $c.Close(); exit 0 } else { $c.Close(); exit 1 } } catch { exit 1 }"
if not errorlevel 1 goto already_running
goto check_tools

:already_running
echo ============================================================
echo  KARIST SUDAH BERJALAN DI http://localhost:3000
echo ============================================================
echo  [1] Buka Panel Operator di PC ini
echo  [2] Buka Layar TV di PC ini
echo  [3] Tutup jendela ini saja
echo.
choice /c 123 /n /m "Pilih tindakan [1 / 2 / 3]: "
if errorlevel 3 exit /b 0
if errorlevel 2 (
  call :open_browser "http://127.0.0.1:3000/display" app
  timeout /t 1 >nul
  exit /b 0
)
if errorlevel 1 (
  call :open_browser "http://localhost:3000" window
  timeout /t 1 >nul
  exit /b 0
)
exit /b 0

:check_tools
call :refresh_tool_paths
call :find_light_browser

set "HAS_NODE=0"
set "HAS_FFMPEG=0"
set "HAS_YTDLP=0"
set "HAS_BROWSER=0"
set "NEED_SETUP=0"

where node >nul 2>nul
if not errorlevel 1 set "HAS_NODE=1"
if "%HAS_NODE%"=="0" set "NEED_SETUP=1"

where ffmpeg >nul 2>nul
if not errorlevel 1 set "HAS_FFMPEG=1"
if "%HAS_FFMPEG%"=="0" set "NEED_SETUP=1"

if exist "%~dp0tools\yt-dlp.exe" for %%F in ("%~dp0tools\yt-dlp.exe") do if %%~zF GTR 0 set "HAS_YTDLP=1"
if "%HAS_YTDLP%"=="0" set "NEED_SETUP=1"

if exist "%~dp0tools\browser\chrome.exe" for %%F in ("%~dp0tools\browser\chrome.exe") do if %%~zF GTR 0 set "HAS_BROWSER=1"
call :find_mpv

echo ============================================================
echo  KARIST - PEMERIKSAAN KOMPONEN
echo ============================================================
if "%HAS_NODE%"=="1" (echo   [ADA]       Node.js) else (echo   [BELUM ADA] Node.js)
if "%HAS_FFMPEG%"=="1" (echo   [ADA]       ffmpeg) else (echo   [BELUM ADA] ffmpeg)
if "%HAS_YTDLP%"=="1" (echo   [ADA]       yt-dlp.exe) else (echo   [BELUM ADA] yt-dlp.exe)
if "%HAS_MPV%"=="1" (echo   [ADA]       Native Player mpv ^(%MPV_SOURCE%^)) else (echo   [OPSIONAL]  Native Player mpv ^(belum diunduh, hemat RAM untuk PC 4 GB^))
if "%HAS_BROWSER%"=="1" goto show_browser_ok
if exist "%~dp0data\.skip-browser-prompt" goto show_browser_opt
echo   [BELUM ADA] Browser ringan portabel (opsional)
if defined LIGHT_BROWSER_NAME echo               Browser sistem tersedia: %LIGHT_BROWSER_NAME%
goto after_checklist

:show_browser_ok
echo   [ADA]       Browser ringan portabel (tools\browser\chrome.exe)
goto after_checklist

:show_browser_opt
if defined LIGHT_BROWSER_NAME goto show_browser_opt_sys
echo   [OPSIONAL]  Browser ringan portabel (tidak dipasang)
goto after_checklist

:show_browser_opt_sys
echo   [OPSIONAL]  Browser ringan portabel (pakai %LIGHT_BROWSER_NAME%)
goto after_checklist

:after_checklist
if "%NEED_SETUP%"=="0" goto check_optional_browser

echo.
echo ============================================================
echo  KARIST - MENYIAPKAN KOMPONEN WAJIB OTOMATIS
echo  Menyiapkan komponen wajib yang belum ada ke folder tools\
echo  tanpa perlu instalasi manual atau izin admin.
echo  Browser ringan portabel tidak akan diunduh otomatis.
echo  Mohon tunggu dan jangan tutup jendela ini...
echo ============================================================
echo.
powershell -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup.ps1" -SkipBrowser
if errorlevel 1 goto setup_failed
call :refresh_tool_paths
where node >nul 2>nul
if errorlevel 1 goto node_missing
goto check_optional_browser

:setup_failed
echo.
echo [GAGAL] Setup belum selesai. Periksa koneksi internet lalu jalankan lagi Mulai-Karist.bat.
pause
exit /b 1

:node_missing
echo [GAGAL] Node.js tidak ditemukan. Jalankan 1-setup.bat untuk mengulang setup.
pause
exit /b 1

:check_optional_browser
if "%HAS_BROWSER%"=="1" goto choose_player
if exist "%~dp0data\.skip-browser-prompt" goto choose_player
echo.
echo ------------------------------------------------------------
echo  Browser ringan portabel (Ungoogled Chromium, ~130 MB) belum terpasang.
echo  Browser ini opsional untuk Layar TV agar lebih hemat RAM.
if defined LIGHT_BROWSER_NAME echo  Browser sistem yang tersedia: %LIGHT_BROWSER_NAME%
echo  [Y] Ya, unduh sekarang
echo  [T] Tidak, pakai browser yang ada (tanya lagi nanti)
echo  [J] Jangan tanya lagi (pakai browser sistem)
echo ------------------------------------------------------------
choice /c YTJ /n /m "Unduh browser ringan portabel? [Y / T / J]: "
if errorlevel 3 goto save_skip_browser
if errorlevel 2 goto choose_player
if errorlevel 1 goto install_light_browser
goto choose_player

:save_skip_browser
if not exist "%~dp0data" mkdir "%~dp0data"
echo skip>"%~dp0data\.skip-browser-prompt"
echo.
echo [INFO] Pilihan disimpan. Karist memakai browser yang tersedia.
goto choose_player

:install_light_browser
echo.
powershell -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup.ps1" -BrowserOnly
if errorlevel 1 goto install_light_browser_failed
if exist "%~dp0tools\browser\chrome.exe" for %%F in ("%~dp0tools\browser\chrome.exe") do if %%~zF GTR 0 set "HAS_BROWSER=1"
call :find_light_browser
goto choose_player

:install_light_browser_failed
echo.
echo [INFO] Unduhan browser ringan gagal atau dibatalkan. Karist tetap berjalan memakai browser yang ada.
goto choose_player

:choose_player
call :find_mpv
echo.
echo ============================================================
echo  PILIH PEMUTAR LAYAR TV
echo ============================================================
echo  [1] Browser / Layar TV Web  (tampilan lengkap: ticker, intro, musik latar)
if "%HAS_MPV%"=="1" (echo  [2] Native Player mpv       ^(hemat RAM, countdown ^& ticker aktif^) [TERPASANG]) else (echo  [2] Native Player mpv       ^(hemat RAM, countdown ^& ticker aktif^) [BELUM DITEMUKAN])
if "%HAS_MPV%"=="1" echo      Lokasi: %MPV_EXE%
echo.
choice /c 12 /n /m "Pilih pemutar [1 / 2]: "
if errorlevel 2 goto select_native_player
set "KARIST_PLAYER=browser"
goto choose_mode

:select_native_player
if "%HAS_MPV%"=="0" goto native_missing
set "HAS_VULKAN=0"
for %%D in ("%MPV_EXE%") do if exist "%%~dpDvulkan-1.dll" set "HAS_VULKAN=1"
if exist "%SystemRoot%\System32\vulkan-1.dll" set "HAS_VULKAN=1"
if "%HAS_VULKAN%"=="1" goto verify_selected_mpv
if /i "%MPV_EXE%"=="%~dp0tools\mpv\mpv.exe" goto repair_local_mpv_vulkan
if exist "%~dp0tools\mpv\vulkan-1.dll" (
  set "PATH=%~dp0tools\mpv;%PATH%"
  goto verify_selected_mpv
)
if exist "%~dp0tools\browser\vulkan-1.dll" (
  set "PATH=%~dp0tools\browser;%PATH%"
  goto verify_selected_mpv
)
echo.
echo [INFO] Komponen vulkan-1.dll belum ada di PC ini. Menyiapkan Native Player portabel + vulkan-1.dll...
powershell -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup.ps1" -MpvOnly
if errorlevel 1 goto native_broken
call :find_mpv
if "%HAS_MPV%"=="0" goto native_broken
goto verify_selected_mpv

:repair_local_mpv_vulkan
echo.
echo [INFO] Komponen vulkan-1.dll belum ada di PC ini. Menyiapkan otomatis untuk mpv...
powershell -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup.ps1" -MpvOnly
if errorlevel 1 goto native_broken
call :find_mpv
if "%HAS_MPV%"=="0" goto native_broken
goto verify_selected_mpv

:verify_selected_mpv
"%MPV_EXE%" --no-config --version >nul 2>nul
if errorlevel 1 goto native_broken
goto choose_native_mode

:native_missing
echo.
echo ------------------------------------------------------------
echo  [PERHATIAN] Native Player (mpv.exe) belum ditemukan di PC ini.
echo  Karist sudah mengecek tools\mpv, PATH, Downloads, Desktop,
echo  Documents, Program Files, WinGet, Scoop, dan folder *mpv*.
echo.
echo  [U] Unduh ^& pasang mpv otomatis sekarang (~33 MB, portabel)
echo  [L] Pilih lokasi mpv.exe manual (jika ada di folder lain)
echo  [B] Pakai mode Browser saja (aman)
echo  [M] Kembali ke menu pilihan pemutar
echo ------------------------------------------------------------
choice /c ULBM /n /m "Pilih tindakan [U / L / B / M]: "
if errorlevel 4 goto choose_player
if errorlevel 3 goto fallback_browser
if errorlevel 2 goto pick_mpv_manual
if errorlevel 1 goto install_mpv
goto choose_player

:native_broken
echo.
echo ------------------------------------------------------------
echo  [PERHATIAN] File mpv.exe ditemukan tetapi gagal dijalankan:
echo              %MPV_EXE%
echo  File mungkin rusak, diblokir antivirus, atau PC belum memiliki vulkan-1.dll.
echo.
echo  [U] Unduh ulang mpv portabel + vulkan-1.dll (~33 MB)
echo  [L] Pilih lokasi mpv.exe lain secara manual
echo  [B] Pakai mode Browser saja (aman)
echo  [M] Kembali ke menu pilihan pemutar
echo ------------------------------------------------------------
choice /c ULBM /n /m "Pilih tindakan [U / L / B / M]: "
if errorlevel 4 goto choose_player
if errorlevel 3 goto fallback_browser
if errorlevel 2 goto pick_mpv_manual
if errorlevel 1 goto reinstall_mpv
goto choose_player

:pick_mpv_manual
echo.
echo Membuka jendela pilih file mpv.exe...
set "PICKED_MPV="
for /f "usebackq delims=" %%P in (`powershell -NoLogo -NoProfile -Sta -Command "Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.OpenFileDialog; $d.Title = 'Pilih file mpv.exe'; $d.Filter = 'mpv.exe|mpv.exe|Executable (*.exe)|*.exe'; if ($d.ShowDialog() -eq 'OK') { Write-Output $d.FileName }"`) do set "PICKED_MPV=%%P"
if not defined PICKED_MPV (
  echo [INFO] Pemilihan file dibatalkan.
  goto choose_player
)
set "PICK_HAS_VULKAN=0"
for %%D in ("%PICKED_MPV%") do if exist "%%~dpDvulkan-1.dll" set "PICK_HAS_VULKAN=1"
if exist "%SystemRoot%\System32\vulkan-1.dll" set "PICK_HAS_VULKAN=1"
if "%PICK_HAS_VULKAN%"=="1" goto verify_picked_mpv
if exist "%~dp0tools\mpv\vulkan-1.dll" (
  set "PATH=%~dp0tools\mpv;%PATH%"
  goto verify_picked_mpv
)
if exist "%~dp0tools\browser\vulkan-1.dll" (
  set "PATH=%~dp0tools\browser;%PATH%"
  goto verify_picked_mpv
)
echo [GAGAL] Komponen vulkan-1.dll belum ada di PC ini sehingga mpv.exe tidak dapat dijalankan.
echo         Pilih opsi [U] untuk memasang mpv portabel beserta vulkan-1.dll otomatis.
goto choose_player

:verify_picked_mpv
"%PICKED_MPV%" --no-config --version >nul 2>nul
if errorlevel 1 (
  echo [GAGAL] File yang dipilih gagal dijalankan sebagai mpv: %PICKED_MPV%
  goto choose_player
)
if not exist "%~dp0data" mkdir "%~dp0data"
>"%~dp0data\.mpv-path" echo %PICKED_MPV%
set "MPV_EXE=%PICKED_MPV%"
set "HAS_MPV=1"
set "MPV_SOURCE=manual"
echo [BERHASIL] Lokasi mpv.exe disimpan: %MPV_EXE%
goto choose_native_mode

:install_mpv
echo.
powershell -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup.ps1" -MpvOnly
if errorlevel 1 goto install_mpv_failed
goto verify_mpv_after_install

:reinstall_mpv
echo.
powershell -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup.ps1" -MpvOnly -ForceMpv
if errorlevel 1 goto install_mpv_failed
goto verify_mpv_after_install

:verify_mpv_after_install
call :find_mpv
if "%HAS_MPV%"=="0" goto install_mpv_failed
"%MPV_EXE%" --no-config --version >nul 2>nul
if errorlevel 1 goto install_mpv_failed
echo.
echo [BERHASIL] Native Player (mpv) siap dipakai: %MPV_EXE%
goto choose_native_mode

:install_mpv_failed
echo.
echo ------------------------------------------------------------
echo  [GAGAL] Native Player (mpv) gagal diunduh atau gagal dijalankan.
echo  Periksa koneksi internet Anda lalu coba lagi, atau pakai Browser.
echo.
echo  [C] Coba unduh lagi
echo  [B] Lanjut pakai mode Browser saja (aman)
echo ------------------------------------------------------------
choice /c CB /n /m "Pilih tindakan [C / B]: "
if errorlevel 2 goto fallback_browser
goto install_mpv

:fallback_browser
set "KARIST_PLAYER=browser"
echo.
echo [INFO] Beralih ke mode Browser (aman).
goto choose_mode

:choose_native_mode
set "KARIST_PLAYER=mpv"
echo.
echo ============================================================
echo  KARIST SIAP DIGUNAKAN (NATIVE PLAYER MPV)
echo  Operator : http://localhost:3000
echo  Layar TV : Jendela Native Player (mpv) otomatis terbuka
echo ============================================================
echo  [1] Server + Native Player mpv saja (Operator di HP/Tablet - paling hemat RAM)
echo  [2] Server + Native Player mpv + Buka Panel Operator di PC ini
echo  [3] Kembali ke pilihan pemutar
echo.
choice /c 123 /n /m "Pilih mode [1 / 2 / 3]: "
if errorlevel 3 goto choose_player
if errorlevel 2 goto mode_native_operator
goto start_server

:mode_native_operator
call :open_browser_delayed "http://localhost:3000" window
goto start_server

:choose_mode
set "KARIST_PLAYER=browser"
echo.
echo ============================================================
echo  KARIST SIAP DIGUNAKAN (MODE BROWSER)
echo  Operator : http://localhost:3000
echo  Layar TV : http://localhost:3000/display
echo ============================================================
echo  [1] Server saja (Hemat RAM - Operator di Tablet)
echo  [2] Server + Buka Panel Operator di PC ini
echo  [3] Server + Buka Layar TV saja di PC ini
echo.
choice /c 123 /n /m "Pilih mode [1 / 2 / 3]: "
if errorlevel 3 goto mode_tv
if errorlevel 2 goto mode_operator
goto start_server

:mode_tv
call :open_browser_delayed "http://127.0.0.1:3000/display" app
goto start_server

:mode_operator
call :open_browser_delayed "http://localhost:3000" window
goto start_server

:start_server
echo.
if /i "%KARIST_PLAYER%"=="mpv" (echo Membuka jendela server Karist [Native Player mpv, batas heap 384 MB]...) else (echo Membuka jendela server Karist [Mode Browser, batas heap 384 MB]...)
if not exist "%~dp0data\crash-reports" mkdir "%~dp0data\crash-reports"
start "Karist - Server Karaoke (Tekan Ctrl+C sekali untuk berhenti)" /d "%~dp0" cmd /v:on /c "node --max-old-space-size=384 --report-on-fatalerror --report-directory=data\crash-reports server.js & set ec=!errorlevel! & if !ec! neq 0 node --max-old-space-size=64 telegram-reporter.js --post-crash !ec!"
exit /b 0

:refresh_tool_paths
if exist "%~dp0tools\node\node.exe" set "PATH=%~dp0tools\node;%PATH%"
if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
if exist "%~dp0tools\ffmpeg\bin\ffmpeg.exe" set "PATH=%~dp0tools\ffmpeg\bin;%PATH%"
if exist "%~dp0tools\ffmpeg\ffmpeg.exe" set "PATH=%~dp0tools\ffmpeg;%PATH%"
if exist "C:\ffmpeg\bin\ffmpeg.exe" set "PATH=C:\ffmpeg\bin;%PATH%"
if exist "C:\ffmpeg\ffmpeg.exe" set "PATH=C:\ffmpeg;%PATH%"
if exist "C:\fmmpeg\bin\ffmpeg.exe" set "PATH=C:\fmmpeg\bin;%PATH%"
if exist "C:\fmmpeg\ffmpeg.exe" set "PATH=C:\fmmpeg;%PATH%"
if exist "%ProgramFiles%\ffmpeg\bin\ffmpeg.exe" set "PATH=%ProgramFiles%\ffmpeg\bin;%PATH%"
goto :eof

:find_mpv
set "HAS_MPV=0"
set "MPV_EXE="
set "MPV_SOURCE="
if exist "%~dp0tools\mpv\mpv.exe" for %%F in ("%~dp0tools\mpv\mpv.exe") do if %%~zF GTR 0 goto found_portable_mpv
if exist "%~dp0data\.mpv-path" for /f "usebackq delims=" %%S in ("%~dp0data\.mpv-path") do if not defined MPV_EXE if exist "%%S" for %%F in ("%%S") do if %%~zF GTR 0 set "MPV_EXE=%%S"
if defined MPV_EXE goto found_saved_mpv
for /f "delims=" %%M in ('where mpv 2^>nul') do if not defined MPV_EXE set "MPV_EXE=%%M"
if defined MPV_EXE goto found_path_mpv
for /f "usebackq delims=" %%D in (`powershell -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup.ps1" -FindMpvOnly 2^>nul`) do if not defined MPV_EXE set "MPV_EXE=%%D"
if defined MPV_EXE goto found_detected_mpv
goto :eof

:found_portable_mpv
set "HAS_MPV=1"
set "MPV_EXE=%~dp0tools\mpv\mpv.exe"
set "MPV_SOURCE=tools\mpv"
goto :eof

:found_saved_mpv
set "HAS_MPV=1"
set "MPV_SOURCE=tersimpan"
goto :eof

:found_path_mpv
set "HAS_MPV=1"
set "MPV_SOURCE=PATH"
goto :eof

:found_detected_mpv
set "HAS_MPV=1"
set "MPV_SOURCE=ditemukan di PC"
goto :eof

:find_light_browser
set "LIGHT_BROWSER="
set "LIGHT_BROWSER_NAME="
if exist "%~dp0tools\browser\chrome.exe" for %%F in ("%~dp0tools\browser\chrome.exe") do if %%~zF GTR 0 goto found_portable_browser
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" goto found_edge_x86
if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" goto found_edge_pf
if exist "%LocalAppData%\Microsoft\Edge\Application\msedge.exe" goto found_edge_local
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" goto found_chrome_pf
if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" goto found_chrome_x86
if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" goto found_chrome_local
goto :eof

:found_portable_browser
set "LIGHT_BROWSER=%~dp0tools\browser\chrome.exe"
set "LIGHT_BROWSER_NAME=Chromium Portabel"
goto :eof

:found_edge_x86
set "LIGHT_BROWSER=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
set "LIGHT_BROWSER_NAME=Microsoft Edge"
goto :eof

:found_edge_pf
set "LIGHT_BROWSER=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
set "LIGHT_BROWSER_NAME=Microsoft Edge"
goto :eof

:found_edge_local
set "LIGHT_BROWSER=%LocalAppData%\Microsoft\Edge\Application\msedge.exe"
set "LIGHT_BROWSER_NAME=Microsoft Edge"
goto :eof

:found_chrome_pf
set "LIGHT_BROWSER=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
set "LIGHT_BROWSER_NAME=Google Chrome"
goto :eof

:found_chrome_x86
set "LIGHT_BROWSER=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
set "LIGHT_BROWSER_NAME=Google Chrome"
goto :eof

:found_chrome_local
set "LIGHT_BROWSER=%LocalAppData%\Google\Chrome\Application\chrome.exe"
set "LIGHT_BROWSER_NAME=Google Chrome"
goto :eof

:open_browser
set "TARGET_URL=%~1"
set "OPEN_MODE=%~2"
call :find_light_browser
if not defined LIGHT_BROWSER (
  start "" "%TARGET_URL%"
  goto :eof
)
if "%OPEN_MODE%"=="app" (
  start "" "%LIGHT_BROWSER%" --user-data-dir="%~dp0data\display-profile" --autoplay-policy=no-user-gesture-required --no-first-run --no-default-browser-check --disable-session-crashed-bubble --disable-extensions --disable-sync --disable-background-networking --disable-default-apps --disable-component-update --disable-features=msEdgeSidebarV2,msHubApps,Translate,BackForwardCache,MediaRouter,OptimizationHints --disk-cache-size=16777216 --media-cache-size=16777216 --disable-gpu-shader-disk-cache --metrics-recording-only --renderer-process-limit=2 --js-flags=--max-old-space-size=192 --start-maximized --app="%TARGET_URL%"
) else (
  start "" "%LIGHT_BROWSER%" --user-data-dir="%~dp0data\display-profile" --autoplay-policy=no-user-gesture-required --no-first-run --no-default-browser-check --disable-session-crashed-bubble --disable-extensions --disable-sync --disable-background-networking --disable-default-apps --disable-component-update --disable-features=msEdgeSidebarV2,msHubApps,Translate,BackForwardCache,MediaRouter,OptimizationHints --disk-cache-size=16777216 --media-cache-size=16777216 --disable-gpu-shader-disk-cache --metrics-recording-only --renderer-process-limit=2 --js-flags=--max-old-space-size=192 "%TARGET_URL%"
)
goto :eof

:open_browser_delayed
set "TARGET_URL=%~1"
set "OPEN_MODE=%~2"
call :find_light_browser
if not defined LIGHT_BROWSER (
  start "" /min powershell -WindowStyle Hidden -NoLogo -NoProfile -Command "Start-Sleep -Seconds 2; Start-Process '%TARGET_URL%'"
  goto :eof
)
if "%OPEN_MODE%"=="app" (
  start "" /min powershell -WindowStyle Hidden -NoLogo -NoProfile -Command "Start-Sleep -Seconds 2; $q = [char]34; $b = '%LIGHT_BROWSER%'; $p = '%~dp0data\display-profile'; Start-Process -FilePath $b -ArgumentList @('--user-data-dir=' + $q + $p + $q, '--autoplay-policy=no-user-gesture-required', '--no-first-run', '--no-default-browser-check', '--disable-session-crashed-bubble', '--disable-extensions', '--disable-sync', '--disable-background-networking', '--disable-default-apps', '--disable-component-update', '--disable-features=msEdgeSidebarV2,msHubApps,Translate,BackForwardCache,MediaRouter,OptimizationHints', '--disk-cache-size=16777216', '--media-cache-size=16777216', '--disable-gpu-shader-disk-cache', '--metrics-recording-only', '--renderer-process-limit=2', '--js-flags=--max-old-space-size=192', '--start-maximized', '--app=%TARGET_URL%')"
) else (
  start "" /min powershell -WindowStyle Hidden -NoLogo -NoProfile -Command "Start-Sleep -Seconds 2; $q = [char]34; $b = '%LIGHT_BROWSER%'; $p = '%~dp0data\display-profile'; Start-Process -FilePath $b -ArgumentList @('--user-data-dir=' + $q + $p + $q, '--autoplay-policy=no-user-gesture-required', '--no-first-run', '--no-default-browser-check', '--disable-session-crashed-bubble', '--disable-extensions', '--disable-sync', '--disable-background-networking', '--disable-default-apps', '--disable-component-update', '--disable-features=msEdgeSidebarV2,msHubApps,Translate,BackForwardCache,MediaRouter,OptimizationHints', '--disk-cache-size=16777216', '--media-cache-size=16777216', '--disable-gpu-shader-disk-cache', '--metrics-recording-only', '--renderer-process-limit=2', '--js-flags=--max-old-space-size=192', '%TARGET_URL%')"
)
goto :eof
