@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $exe=(Resolve-Path -LiteralPath '.\Phone Relay.exe').Path; $link=Join-Path ([Environment]::GetFolderPath('Startup')) 'Shiny Fortnight Phone Relay.lnk'; if (Test-Path -LiteralPath $link) {Remove-Item -LiteralPath $link}; Get-Process -Name 'Phone Relay' -ErrorAction SilentlyContinue | Where-Object {$_.Path -eq $exe} | Stop-Process"
if errorlevel 1 (echo Review the error above.) else (echo Phone Relay stopped and startup disabled.)
pause
