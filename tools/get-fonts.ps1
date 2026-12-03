# Downloads Orbitron + Exo 2 (latin subset, woff2) into vendor/fonts and writes css/fonts.css. No install needed.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot
$dir = Join-Path $root 'vendor/fonts'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$ua = @{ 'User-Agent' = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36' }
$families = @('Orbitron:wght@400;500;700;900', 'Exo+2:wght@300;400;500;600;700')
$out = @()
foreach ($f in $families) {
  $css = (Invoke-WebRequest -UseBasicParsing -Headers $ua -Uri "https://fonts.googleapis.com/css2?family=$f&display=swap").Content
  $blocks = [regex]::Matches($css, '/\*\s*([\w-]+)\s*\*/\s*(@font-face\s*\{[^}]*\})')
  foreach ($b in $blocks) {
    if ($b.Groups[1].Value -ne 'latin') { continue }
    $block = $b.Groups[2].Value
    $url = [regex]::Match($block, 'url\((https://[^)]+)\)').Groups[1].Value
    $fam = [regex]::Match($block, "font-family:\s*'([^']+)'").Groups[1].Value
    $wt = [regex]::Match($block, 'font-weight:\s*(\d+)').Groups[1].Value
    $name = ($fam -replace ' ', '') + '-' + $wt + '.woff2'
    Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile (Join-Path $dir $name)
    $out += "@font-face{font-family:'$fam';font-style:normal;font-weight:$wt;font-display:swap;src:local('$fam'),url('../vendor/fonts/$name') format('woff2');}"
  }
}
Set-Content -Path (Join-Path $root 'css/fonts.css') -Value ($out -join "`n") -Encoding UTF8
"Wrote $($out.Count) font faces"
