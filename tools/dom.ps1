# Dump the DOM of a page after scripts run (headless Edge) into a file. Usage: tools/dom.ps1 -Url <url> -Out <file> [-Budget 30000]
param([string]$Url, [string]$Out, [int]$Budget = 30000)
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
$tmp = Join-Path $env:TEMP ('smile-edge-' + [guid]::NewGuid())
$dom = & $edge --headless=new --disable-gpu --user-data-dir="$tmp" --virtual-time-budget=$Budget --dump-dom $Url 2>$null | Out-String
[IO.File]::WriteAllText($Out, $dom, (New-Object Text.UTF8Encoding($false)))
