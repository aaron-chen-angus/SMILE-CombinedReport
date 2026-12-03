# Runs tests.html in headless Edge (or Chrome) against the local server and prints the RESULT line + failures.
# Needs tools/serve.ps1 running (or pass -Url). No install required: Edge ships with Windows.
param([string]$Url = 'http://localhost:8090/tests.html')
$edge = @("$env:ProgramFiles (x86)\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Google\Chrome\Application\chrome.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { Write-Host 'No Edge/Chrome found'; exit 2 }
$dom = & $edge --headless=new --disable-gpu --no-sandbox --virtual-time-budget=60000 --timeout=60000 --dump-dom $Url 2>$null | Out-String
$m = [regex]::Match($dom, 'RESULT[^<]*')
$lines = @($m.Value)
foreach ($f in [regex]::Matches($dom, '<div class="fail">([^<]*)</div>')) { $lines += ('FAIL ' + [System.Net.WebUtility]::HtmlDecode($f.Groups[1].Value)) }
$lines | ForEach-Object { Write-Host $_ }
New-Item -ItemType Directory -Force -Path (Join-Path $PSScriptRoot '../_scratch') | Out-Null
$lines | Set-Content -Path (Join-Path $PSScriptRoot '../_scratch/test-out.txt') -Encoding UTF8
