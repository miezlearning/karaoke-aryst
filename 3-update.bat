@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Update Karist
echo ============================================================
echo  UPDATE KARIST DIMULAI
echo  Menarik pembaruan terbaru dari GitHub (tanpa butuh Git).
echo  Data antrian, cache video, dan folder tools tetap aman.
echo ============================================================
echo.
powershell -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\update.ps1"
echo.
pause
