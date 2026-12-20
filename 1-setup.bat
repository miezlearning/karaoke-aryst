@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Setup Karist (sekali saja) - JANGAN DITUTUP
echo ============================================================
echo  SETUP KARIST DIMULAI (MODE PORTABEL TANPA ADMIN)
echo  Jendela ini memeriksa dan menyiapkan Node.js, ffmpeg, dan yt-dlp
echo  ke folder tools\. Browser ringan portabel bersifat opsional dan
echo  akan ditanyakan terlebih dahulu jika belum terpasang.
echo ============================================================
echo.
powershell -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup.ps1"
echo.
pause
