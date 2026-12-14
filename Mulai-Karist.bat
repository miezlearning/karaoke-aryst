@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Karist - Server Karaoke (jangan ditutup selama acara)

powershell -NoLogo -NoProfile -Command "try { $c = New-Object Net.Sockets.TcpClient; $ar = $c.BeginConnect('127.0.0.1', 3000, $null, $null); if ($ar.AsyncWaitHandle.WaitOne(350)) { $c.EndConnect($ar); $c.Close(); exit 0 } else { $c.Close(); exit 1 } } catch { exit 1 }"
if not errorlevel 1 (
  echo ============================================================
  echo  Karist sudah berjalan di http://localhost:3000
  echo  Membuka panel Operator di browser...
  echo ============================================================
  start "" "http://localhost:3000"
  timeout /t 2 >nul
  exit /b 0
)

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
  powershell -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup.ps1"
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

echo.
echo ============================================================
echo  KARIST SIAP DIGUNAKAN
echo  Operator : http://localhost:3000
echo  Layar TV : http://localhost:3000/display
echo  Biarkan jendela ini tetap menyala selama karaoke berlangsung.
echo ============================================================
echo.

start "" powershell -NoLogo -NoProfile -Command "Start-Sleep -Seconds 2; Start-Process 'http://localhost:3000'"
node server.js
echo.
echo Server Karist berhenti.
pause
