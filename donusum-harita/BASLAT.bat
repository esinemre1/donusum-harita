@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ========================================================
echo   DONUSUM HARITA SISTEMI BASLATILIYOR...
echo   Tarayici acilmazsa: http://localhost:3456
echo ========================================================
start "" "http://localhost:3456"
node server.js
pause
