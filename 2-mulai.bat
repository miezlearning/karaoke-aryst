@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Karaoke Queue - Server (jangan ditutup selama acara)

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js belum terpasang. Jalankan 1-setup.bat terlebih dahulu.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Memasang dependensi untuk pertama kali...
  if exist package-lock.json (npm ci) else (npm install)
  if errorlevel 1 (
    echo Gagal memasang dependensi. Periksa koneksi internet.
    pause
    exit /b 1
  )
)

where ffmpeg >nul 2>nul
if not errorlevel 1 goto :ffmpeg_ready
for %%D in ("%~dp0tools\ffmpeg\bin" "%~dp0tools\ffmpeg" "C:\ffmpeg\bin" "C:\ffmpeg" "C:\fmmpeg\bin" "C:\fmmpeg" "%ProgramFiles%\ffmpeg\bin") do if exist "%%~D\ffmpeg.exe" (
  set "FFMPEG_BIN=%%~D"
  goto :ffmpeg_add
)
goto :ffmpeg_ready
:ffmpeg_add
set "PATH=%FFMPEG_BIN%;%PATH%"
:ffmpeg_ready

start "" powershell -NoProfile -Command "Start-Sleep -Seconds 2; Start-Process 'http://localhost:3000'"
echo Membuka operator di browser... Server berjalan di jendela ini. Tekan Ctrl+C untuk berhenti.
npm start
pause
