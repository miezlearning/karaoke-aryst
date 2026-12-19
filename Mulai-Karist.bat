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
set "NEED_SETUP=0"
if exist "%~dp0tools\node\node.exe" set "PATH=%~dp0tools\node;%PATH%"
where node >nul 2>nul
if errorlevel 1 set "NEED_SETUP=1"

for %%D in ("%~dp0tools\ffmpeg\bin" "%~dp0tools\ffmpeg" "C:\ffmpeg\bin" "C:\ffmpeg" "C:\fmmpeg\bin" "C:\fmmpeg" "%ProgramFiles%\ffmpeg\bin") do if exist "%%~D\ffmpeg.exe" set "PATH=%%~D;%PATH%"
where ffmpeg >nul 2>nul
if errorlevel 1 set "NEED_SETUP=1"

if not exist "%~dp0tools\yt-dlp.exe" set "NEED_SETUP=1"

if "%NEED_SETUP%"=="1" (
  echo ============================================================
  echo  KARIST - MENYIAPKAN KOMPONEN OTOMATIS (SEKALI SAJA)
  echo  Komputer baru terdeteksi. Menyiapkan komponen portabel ke
  echo  folder tools\ tanpa perlu instalasi manual atau izin admin.
  echo  Mohon tunggu dan jangan tutup jendela ini...
  echo ============================================================
  echo.
  powershell -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup.ps1" -SkipBrowser
  if errorlevel 1 (
    echo.
    echo [GAGAL] Setup belum selesai. Periksa koneksi internet lalu jalankan lagi Mulai-Karist.bat.
    pause
    exit /b 1
  )
  if exist "%~dp0tools\node\node.exe" set "PATH=%~dp0tools\node;%PATH%"
  for %%D in ("%~dp0tools\ffmpeg\bin" "%~dp0tools\ffmpeg" "C:\ffmpeg\bin" "C:\ffmpeg" "C:\fmmpeg\bin" "C:\fmmpeg") do if exist "%%~D\ffmpeg.exe" set "PATH=%%~D;%PATH%"
)

where node >nul 2>nul
if errorlevel 1 (
  echo [GAGAL] Node.js tidak ditemukan. Jalankan 1-setup.bat untuk mengulang setup.
  pause
  exit /b 1
)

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
if errorlevel 3 (
  call :open_browser_delayed "http://127.0.0.1:3000/display" app
  goto start_server
)
if errorlevel 2 (
  call :open_browser_delayed "http://localhost:3000" window
  goto start_server
)
if errorlevel 1 goto start_server

:start_server
echo.
echo Membuka jendela server Karist (batas heap 384 MB)...
start "Karist - Server Karaoke (Tekan Ctrl+C sekali untuk berhenti)" /d "%~dp0" node --max-old-space-size=384 server.js
exit /b 0

:find_light_browser
set "LIGHT_BROWSER="
if exist "%~dp0tools\browser\chrome.exe" (
  set "LIGHT_BROWSER=%~dp0tools\browser\chrome.exe"
  goto :eof
)
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
  set "LIGHT_BROWSER=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
  goto :eof
)
if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" (
  set "LIGHT_BROWSER=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
  goto :eof
)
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
