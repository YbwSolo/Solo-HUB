@echo off
rem Started by the "Solo Hub Relay" scheduled task. Runs the relay with no window and writes to relay.log.
cd /d "%~dp0"
if exist relay-port.txt set /p PORT=<relay-port.txt
if "%PORT%"=="" set PORT=8080
:run
if exist relay.log for %%F in (relay.log) do if %%~zF GTR 5000000 del relay.log
echo [%date% %time%] starting the relay on port %PORT% >> relay.log
call node update.mjs >> relay.log 2>&1
node server.mjs >> relay.log 2>&1
echo [%date% %time%] the relay stopped, starting it again >> relay.log
ping -n 4 127.0.0.1 >nul
goto run
