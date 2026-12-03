# Headless Edge screenshot / DOM dump for visual checks. Usage: tools/shot.ps1 -Url <url> -Out <png> [-Size 1366,2400] [-Dom <html>]
param([string]$Url, [string]$Out, [string]$Size = '1366,2400', [string]$Dom = '')
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
$tmp = Join-Path $env:TEMP ('smile-edge-' + [guid]::NewGuid())
& $edge --headless=new --disable-gpu --hide-scrollbars --user-data-dir="$tmp" --window-size=$Size --virtual-time-budget=15000 --screenshot="$Out" $Url 2>$null | Out-Null
if ($Dom) { & $edge --headless=new --disable-gpu --user-data-dir="$tmp" --virtual-time-budget=15000 --dump-dom $Url 2>$null | Set-Content -Path $Dom -Encoding UTF8 }
"done $Out"
