@echo off
cd /d "%~dp0"
echo Starts Phone Relay for Jaxxed and Wooting on this PC.
echo It only listens on 127.0.0.1:47826 and publishes to ntfy.sh.
echo Keep this folder in place if you enable startup.
choice /M "Also start Phone Relay when you sign in to Windows"
set "AUTO_RELAY=%errorlevel%"
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $exe=(Resolve-Path -LiteralPath '.\Phone Relay.exe').Path; if (!(Get-Process -Name 'Phone Relay' -ErrorAction SilentlyContinue | Where-Object {$_.Path -eq $exe})) { $p=Start-Process -FilePath $exe -PassThru; Start-Sleep -Seconds 2; if ($p.HasExited) {throw 'Relay stopped. Check whether port 47826 is in use.'} }; if ($env:AUTO_RELAY -eq '1') { $s=(New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath('Startup')) 'Shiny Fortnight Phone Relay.lnk')); $s.TargetPath=$exe; $s.Save() }"
if errorlevel 1 (echo Setup failed. Review the error above.) else (echo Phone Relay is running. Use Test phone alert in Chrome.)
pause
