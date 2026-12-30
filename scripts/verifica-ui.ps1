#requires -Version 7.3
[CmdletBinding()]
param([switch]$Telefono)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$frontend = Join-Path $PSScriptRoot '../frontend'
$compose = Join-Path $PSScriptRoot '../infra/compose/compose.yaml'
$npm = if ($IsWindows) { 'npm.cmd' } else { 'npm' }
$vars = @('RIABIL_BASE_URL','RIABIL_FRESH','RIABIL_DAY','RIABIL_MONTH','RIABIL_RESTART','RIABIL_PHONE','RIABIL_PORT')
$original = @{}
foreach ($key in $vars) {
    $original[$key] = [Environment]::GetEnvironmentVariable($key)
    [Environment]::SetEnvironmentVariable($key,$null)
}
$prova = $null
Push-Location $frontend
try {
    & $npm run check:tests
    & $npm run build
    & $npm run test:ui
    $prova = & (Join-Path $PSScriptRoot 'avvia-prova.ps1')
    $prova | ConvertTo-Json
    $env:RIABIL_BASE_URL = $prova.URL
    $env:RIABIL_DAY = $prova.Scenari.GiornoVisite
    $env:RIABIL_MONTH = $prova.Scenari.MesePosturale
    $env:RIABIL_FRESH = '1'
    if ($Telefono) { $env:RIABIL_PHONE = '1' }
    & $npm run test:e2e -- --grep-invert Riavvio
    $dc = @('compose','-p',$prova.Progetto,'-f',$compose)
    $env:RIABIL_PORT = '0'
    docker @dc down
    docker @dc up -d --no-build --wait --wait-timeout 180
    $endpoint = (docker @dc port app 8080).Trim()
    if ($endpoint -notmatch '^127\.0\.0\.1:\d+$') { throw "Porta inattesa $endpoint" }
    $env:RIABIL_BASE_URL = "http://$endpoint/"
    $env:RIABIL_RESTART = '1'
    & $npm run test:e2e -- --grep Riavvio
} finally {
    try {
        if ($prova) { docker compose -p $prova.Progetto -f $compose down }
    } finally {
        Pop-Location
        foreach ($key in $vars) { [Environment]::SetEnvironmentVariable($key,$original[$key]) }
    }
}
