@echo off
cd /d "%~dp0"
echo Membuka demo SilkPort untuk teman. Gunakan data fiktif.
call npm.cmd run share
if errorlevel 1 pause
