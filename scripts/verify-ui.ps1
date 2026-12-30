#requires -Version 7.3
[CmdletBinding()]
param([switch]$Phone)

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
$demo = $null
Push-Location $frontend
try {
    & $npm run check:tests
    & $npm run build
    & $npm run test:ui
    $demo = & (Join-Path $PSScriptRoot 'start-demo.ps1')
    $demo | ConvertTo-Json
    $env:RIABIL_BASE_URL = $demo.URL
    $env:RIABIL_DAY = $demo.Scenarios.VisitDay
    $env:RIABIL_MONTH = $demo.Scenarios.GroupMonth
    $env:RIABIL_FRESH = '1'
    if ($Phone) { $env:RIABIL_PHONE = '1' }
    & $npm run test:e2e -- --grep-invert Restart
    $dc = @('compose','-p',$demo.Project,'-f',$compose)
    $env:RIABIL_PORT = '0'
    docker @dc down
    docker @dc up -d --no-build --wait --wait-timeout 180
    $endpoint = (docker @dc port app 8080).Trim()
    if ($endpoint -notmatch '^127\.0\.0\.1:\d+$') { throw "Unexpected port $endpoint" }
    $env:RIABIL_BASE_URL = "http://$endpoint/"
    $env:RIABIL_RESTART = '1'
    & $npm run test:e2e -- --grep Restart
} finally {
    try {
        if ($demo) { docker compose -p $demo.Project -f $compose down }
    } finally {
        Pop-Location
        foreach ($key in $vars) { [Environment]::SetEnvironmentVariable($key,$original[$key]) }
    }
}
