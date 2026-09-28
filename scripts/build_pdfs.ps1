# Renders tenants/<tenant>/pdf-src/*.html to tenants/<tenant>/docs/*.pdf with headless Edge.
# Usage: powershell -File scripts/build_pdfs.ps1 [-Tenant demo-bank]
param([string]$Tenant = 'demo-bank')

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$src = Join-Path $root "tenants/$Tenant/pdf-src"
$out = Join-Path $root "tenants/$Tenant/docs"
$edge = @(
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { throw 'Microsoft Edge not found.' }

$profileDir = Join-Path $env:TEMP 'assistant-core-pdf-profile'
foreach ($html in Get-ChildItem $src -Filter *.html) {
    $pdf = Join-Path $out ($html.BaseName + '.pdf')
    $uri = ([System.Uri]$html.FullName).AbsoluteUri
    & $edge --headless=new --disable-gpu --no-pdf-header-footer --user-data-dir="$profileDir" `
        --print-to-pdf="$pdf" $uri | Out-Null
    if (-not (Test-Path $pdf)) { throw "Failed to render $($html.Name)" }
    Write-Host ("rendered {0,-26} {1,8:N0} bytes" -f ($html.BaseName + '.pdf'), (Get-Item $pdf).Length)
}
