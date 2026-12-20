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

echo ============================================================
echo  KARIST - PEMERIKSAAN KOMPONEN
echo ============================================================
if "%HAS_NODE%"=="1" (echo   [ADA]       Node.js) else (echo   [BELUM ADA] Node.js)
if "%HAS_FFMPEG%"=="1" (echo   [ADA]       ffmpeg) else (echo   [BELUM ADA] ffmpeg)
if "%HAS_YTDLP%"=="1" (echo   [ADA]       yt-dlp.exe) else (echo   [BELUM ADA] yt-dlp.exe)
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
if "%HAS_BROWSER%"=="1" goto choose_mode
if exist "%~dp0data\.skip-browser-prompt" goto choose_mode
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
if errorlevel 2 goto choose_mode
if errorlevel 1 goto install_light_browser
goto choose_mode

:save_skip_browser
if not exist "%~dp0data" mkdir "%~dp0data"
echo skip>"%~dp0data\.skip-browser-prompt"
echo.
echo [INFO] Pilihan disimpan. Karist memakai browser yang tersedia.
goto choose_mode

:install_light_browser
echo.
powershell -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup.ps1" -BrowserOnly
if errorlevel 1 goto install_light_browser_failed
if exist "%~dp0tools\browser\chrome.exe" for %%F in ("%~dp0tools\browser\chrome.exe") do if %%~zF GTR 0 set "HAS_BROWSER=1"
call :find_light_browser
goto choose_mode

:install_light_browser_failed
echo.
echo [INFO] Unduhan browser ringan gagal atau dibatalkan. Karist tetap berjalan memakai browser yang ada.
goto choose_mode

:choose_mode
echo.
echo ============================================================
echo  KARIST SIAP DIGUNAKAN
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
echo Membuka jendela server Karist (batas heap 384 MB)...
start "Karist - Server Karaoke (Tekan Ctrl+C sekali untuk berhenti)" /d "%~dp0" node --max-old-space-size=384 server.js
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
  start "" "%LIGHT_BROWSER%" --user-data-dir="%~dp0data\display-profile" --autoplay-policy=no-user-gesture-required --no-first-run --no-default-browser-check --disable-session-crashed-bubble --disable-extensions --disable-sync --disable-background-networking --disable-default-apps --disable-component-update --disable-features=msEdgeSidebarV2,msHubApps,Translate --metrics-recording-only --renderer-process-limit=2 --start-maximized --app="%TARGET_URL%"
) else (
  start "" "%LIGHT_BROWSER%" --user-data-dir="%~dp0data\display-profile" --autoplay-policy=no-user-gesture-required --no-first-run --no-default-browser-check --disable-session-crashed-bubble --disable-extensions --disable-sync --disable-background-networking --disable-default-apps --disable-component-update --disable-features=msEdgeSidebarV2,msHubApps,Translate --metrics-recording-only --renderer-process-limit=2 "%TARGET_URL%"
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
  start "" /min powershell -WindowStyle Hidden -NoLogo -NoProfile -Command "Start-Sleep -Seconds 2; $q = [char]34; $b = '%LIGHT_BROWSER%'; $p = '%~dp0data\display-profile'; Start-Process -FilePath $b -ArgumentList @('--user-data-dir=' + $q + $p + $q, '--autoplay-policy=no-user-gesture-required', '--no-first-run', '--no-default-browser-check', '--disable-session-crashed-bubble', '--disable-extensions', '--disable-sync', '--disable-background-networking', '--disable-default-apps', '--disable-component-update', '--disable-features=msEdgeSidebarV2,msHubApps,Translate', '--metrics-recording-only', '--renderer-process-limit=2', '--start-maximized', '--app=%TARGET_URL%')"
) else (
  start "" /min powershell -WindowStyle Hidden -NoLogo -NoProfile -Command "Start-Sleep -Seconds 2; $q = [char]34; $b = '%LIGHT_BROWSER%'; $p = '%~dp0data\display-profile'; Start-Process -FilePath $b -ArgumentList @('--user-data-dir=' + $q + $p + $q, '--autoplay-policy=no-user-gesture-required', '--no-first-run', '--no-default-browser-check', '--disable-session-crashed-bubble', '--disable-extensions', '--disable-sync', '--disable-background-networking', '--disable-default-apps', '--disable-component-update', '--disable-features=msEdgeSidebarV2,msHubApps,Translate', '--metrics-recording-only', '--renderer-process-limit=2', '%TARGET_URL%')"
)
goto :eof
