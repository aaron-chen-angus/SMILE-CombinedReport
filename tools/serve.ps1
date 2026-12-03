# Minimal static web server using .NET HttpListener (built into Windows PowerShell). No install, no admin needed for localhost.
# Usage:  powershell -ExecutionPolicy Bypass -File tools/serve.ps1 [-Port 8080]
param([int]$Port = 8080)
$root = Split-Path -Parent $PSScriptRoot
$mime = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.mjs'='text/javascript; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.json'='application/json; charset=utf-8'; '.csv'='text/csv; charset=utf-8'; '.woff2'='font/woff2'; '.png'='image/png'; '.svg'='image/svg+xml'; '.md'='text/plain; charset=utf-8'; '.gs'='text/plain; charset=utf-8'; '.ttf'='font/ttf' }
$l = New-Object System.Net.HttpListener
$l.Prefixes.Add("http://localhost:$Port/")
try { $l.Start() } catch { Write-Host "Could not start on port $Port ($($_.Exception.Message)). Try: -Port 8090"; exit 1 }
Write-Host "Serving $root at http://localhost:$Port/  (close this window to stop)"
try {
  while ($l.IsListening) {
    $ctx = $l.GetContext()
    try {
    $path = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath)
    if ($path.EndsWith('/')) { $path += 'index.html' }
    $file = Join-Path $root ($path.TrimStart('/') -replace '/', '\')
    $full = [System.IO.Path]::GetFullPath($file)
    if ($full.StartsWith($root) -and (Test-Path $full -PathType Leaf)) {
      $bytes = [System.IO.File]::ReadAllBytes($full)
      $ext = [System.IO.Path]::GetExtension($full).ToLower()
      $ctx.Response.ContentType = $(if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' })
      $ctx.Response.Headers.Add('Cache-Control', 'no-store')
      $ctx.Response.ContentLength64 = $bytes.Length
      $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    } else { $ctx.Response.StatusCode = 404 }
    $ctx.Response.Close()
    } catch { try { $ctx.Response.Abort() } catch {} }
  }
} finally { $l.Stop() }
