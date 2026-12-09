@echo off
title Solo Hub relay setup
cd /d "%~dp0"
if not exist server.mjs (
  echo This file belongs in the relay folder, next to "Start relay on this server.bat".
  echo Move it there and run it again.
  pause
  exit /b 1
)
net session >nul 2>nul
if errorlevel 1 (
  echo Asking Windows for administrator rights...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get it from https://nodejs.org then run this again.
  pause
  exit /b 1
)
if "%PORT%"=="" set PORT=8080
if not exist node_modules\ws call npm install --omit=dev --no-audit --no-fund
if not exist src\bo1\protocol.js call node ..\scripts\fetch-zombies.mjs relay
echo Getting the newest relay files...
powershell -NoProfile -Command "try { [Net.ServicePointManager]::SecurityProtocol = 'Tls12'; Invoke-WebRequest -UseBasicParsing 'https://raw.githubusercontent.com/YbwSolo/Solo-HUB/main/relay/update.mjs' -OutFile 'update.mjs' } catch { Write-Host 'Could not download update.mjs, using the one already here.' }"
call node update.mjs
if not exist always-on.ps1 (
  echo The setup files did not download. Check this server's internet connection and run this again.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0always-on.ps1" -Port %PORT%
echo.
pause
