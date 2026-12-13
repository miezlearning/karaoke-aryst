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

if exist "%~dp0tools\ffmpeg\bin\ffmpeg.exe" set "PATH=%~dp0tools\ffmpeg\bin;%PATH%"

start "" powershell -NoProfile -Command "Start-Sleep -Seconds 2; Start-Process 'http://localhost:3000'"
echo Membuka operator di browser... Server berjalan di jendela ini. Tekan Ctrl+C untuk berhenti.
npm start
pause
