@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Setup Karaoke Queue (sekali saja) - JANGAN DITUTUP
echo ============================================================
echo  SETUP KARAOKE DIMULAI
echo  Jendela hitam ini sedang bekerja. Tahap yang sedang
echo  berjalan selalu tertulis di bawah. Jangan ditutup dan
echo  jangan tekan Ctrl+C. Bila muncul izin admin, klik YES.
echo  Tunggu sampai tertulis SELESAI, baru tekan tombol apa saja.
echo ============================================================
echo.
powershell -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup.ps1"
echo.
pause
