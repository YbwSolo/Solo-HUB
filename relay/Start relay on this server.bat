@echo off
title Solo Hub relay
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get it from https://nodejs.org then run this again.
  pause
  exit /b 1
)
if not exist node_modules\ws call npm install --omit=dev --no-audit --no-fund
if not exist src\bo1\protocol.js call node ..\scripts\fetch-zombies.mjs relay
if "%PORT%"=="" set PORT=8080
:run
call node update.mjs
node server.mjs
echo The relay stopped. Starting it again in 3 seconds. Close this window to stop it.
timeout /t 3 >nul
goto run
