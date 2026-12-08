@echo off
title Solo Hub relay
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get it from https://nodejs.org then run this again.
  pause
  exit /b 1
)
echo Installing the deploy tool...
call npm install --no-audit --no-fund
echo Getting the zombies relay...
call node ..\scripts\fetch-zombies.mjs relay
if errorlevel 1 (
  echo Could not download the zombies relay files. Check your internet and run this again.
  pause
  exit /b 1
)
echo.
echo A browser window opens next. Sign in to Cloudflare and press Allow.
call npx wrangler login
echo.
echo Deploying...
call npx wrangler deploy
echo.
echo Copy the https://solo-hub-relay....workers.dev address above
echo and paste it into Solo Hub, Settings, Online relay.
pause
