# Sets the Solo Hub relay up as a Windows scheduled task that starts with the server,
# runs without anyone logged in, and is started again if it ever stops.
param([int]$Port = 8080, [switch]$Remove)

$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$name = "Solo Hub Relay"

function Stop-Relay {
    $task = Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
    if ($task) { Stop-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue }
    # The window from "Start relay on this server.bat" and the service loop both restart the relay, so they go first.
    Get-CimInstance Win32_Process -Filter "Name='cmd.exe'" |
        Where-Object { $_.CommandLine -and ($_.CommandLine -like "*Start relay on this server*" -or $_.CommandLine -like "*relay-service.bat*") } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Seconds 1
    Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
        ForEach-Object { Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue } |
        Where-Object { $_.ProcessName -eq "node" } |
        ForEach-Object { Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Seconds 1
}

if ($Remove) {
    if (Test-Path (Join-Path $dir "relay-port.txt")) { $Port = [int](Get-Content (Join-Path $dir "relay-port.txt") | Select-Object -First 1) }
    Stop-Relay
    Unregister-ScheduledTask -TaskName $name -Confirm:$false -ErrorAction SilentlyContinue
    Write-Host "The always-on relay is removed. Use 'Start relay on this server.bat' to run it in a window again."
    exit 0
}

Write-Host "Stopping any relay that is already running..."
Stop-Relay
Set-Content -Path (Join-Path $dir "relay-port.txt") -Value $Port -Encoding ASCII

try {
    $action = New-ScheduledTaskAction -Execute "cmd.exe" -Argument ('/c ""' + (Join-Path $dir "relay-service.bat") + '""') -WorkingDirectory $dir
    $trigger = New-ScheduledTaskTrigger -AtStartup
    $principal = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest
    $settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew
    Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Force -ErrorAction Stop | Out-Null
} catch {
    Write-Host ("Could not create the scheduled task: " + $_.Exception.Message) -ForegroundColor Red
    Write-Host "Nothing else was changed. Run 'Start relay on this server.bat' to bring the relay back in a window."
    exit 1
}

if (-not (Get-NetFirewallRule -DisplayName $name -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -DisplayName $name -Direction Inbound -Action Allow -Protocol TCP -LocalPort $Port -ErrorAction SilentlyContinue | Out-Null
}

Start-ScheduledTask -TaskName $name
Write-Host "Starting the relay..."
$health = $null
for ($i = 0; $i -lt 30 -and -not $health; $i++) {
    Start-Sleep -Seconds 1
    try { $health = Invoke-RestMethod -Uri ("http://127.0.0.1:" + $Port + "/health") -TimeoutSec 2 } catch { }
}

if ($health -and $health.ok) {
    Write-Host ""
    Write-Host ("The relay is running on port " + $Port + " and will start by itself whenever this server starts.") -ForegroundColor Green
    Write-Host ("Friends and messages: " + [bool]$health.social + "   Dead Ink co-op: " + [bool]$health.coop + "   Zombies co-op: " + [bool]$health.zombies)
    Write-Host "You can close this window and log off. It keeps running, and it updates itself."
    Write-Host "Its log is relay.log in this folder. 'Stop always-on relay.bat' turns this off."
} else {
    Write-Host ""
    Write-Host "The task was created but the relay did not answer within 30 seconds." -ForegroundColor Yellow
    Write-Host "Open relay.log in this folder to see why, or run 'Stop always-on relay.bat' and go back to the window version."
}
