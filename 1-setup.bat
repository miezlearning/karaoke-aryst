@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Setup Karist (sekali saja) - JANGAN DITUTUP
echo ============================================================
echo  SETUP KARIST DIMULAI (MODE PORTABEL TANPA ADMIN)
echo  Jendela ini sedang menyiapkan Node.js, ffmpeg, yt-dlp, dan browser
echo  ringan portabel ke folder tools\. Tunggu sampai tertulis SELESAI.
echo ============================================================
echo.
powershell -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup.ps1"
echo.
pause
