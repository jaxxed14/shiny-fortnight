@echo off
cd /d "%~dp0"
echo This registers a task for your user account that checks the public
echo jaxxed14/shiny-fortnight repo every hour while signed in.
echo New extension code will run with the existing Chrome permissions.
echo Keep this folder in place. Run Disable hourly updates.cmd to stop.
choice /M "Enable hourly checks"
if errorlevel 2 exit /b
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $exe=(Resolve-Path -LiteralPath '.\Check updates.exe').Path; $action=New-ScheduledTaskAction -Execute $exe -Argument 'scheduled'; $trigger=New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Hours 1); $settings=New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew; $user=New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited; Register-ScheduledTask -TaskName 'Jaxxed and Wooting extension checks' -Action $action -Trigger $trigger -Settings $settings -Principal $user -Force"
if errorlevel 1 (echo Setup failed. Use Check updates.exe manually.) else (echo Enabled. See status.txt after the first minute.)
pause
