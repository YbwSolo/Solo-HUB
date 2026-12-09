@echo off
title Solo Hub relay setup
cd /d "%~dp0"
net session >nul 2>nul
if errorlevel 1 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0always-on.ps1" -Remove
echo.
pause
