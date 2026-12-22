@echo off
setlocal
cd /d "%~dp0"
echo SilkPort Market - http://127.0.0.1:3001
call npm.cmd run build
if errorlevel 1 (
  pause
  exit /b 1
)
powershell.exe -NoProfile -Command "& './SilkPort-Lokal.ps1'"
if errorlevel 1 pause
