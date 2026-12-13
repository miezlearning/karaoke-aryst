@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Setup Karaoke Queue (sekali saja)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup.ps1"
echo.
pause
