@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Karist - Kode Akses Aktif
set "CODE_FILE=%~dp0data\kode-akses.txt"

if not exist "%CODE_FILE%" (
  echo File kode akses belum ditemukan.
  echo Jalankan Mulai-Karist.bat terlebih dahulu.
  pause
  exit /b 1
)

echo ============================================================
type "%CODE_FILE%"
echo ============================================================
echo.

powershell -NoLogo -NoProfile -Command "$raw = Get-Content -Raw -LiteralPath '%CODE_FILE%'; if ($raw -match 'Kode Akses\s*:\s*([0-9 ]+)') { $code = ($matches[1] -replace '\D',''); if ($code.Length -eq 6) { Set-Clipboard -Value $code; Write-Host ('Kode ' + $code + ' sudah disalin ke Clipboard (Ctrl+V).') -ForegroundColor Green } }"
echo.
pause
