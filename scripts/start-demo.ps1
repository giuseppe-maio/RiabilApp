#requires -Version 7.3
[CmdletBinding(DefaultParameterSetName='Fresh')]
param(
    [Parameter(Mandatory,ParameterSetName='Restore')][string]$Archive,
    [Parameter(Mandatory,ParameterSetName='Restore')][ValidatePattern('^[0-9a-fA-F]{64}$')][string]$SHA256,
    [ValidateRange(0,65535)][int]$Port = 0
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$compose = (Resolve-Path (Join-Path $PSScriptRoot '../infra/compose/compose.yaml')).Path
$project = 'riabilapp-prova-' + [guid]::NewGuid().ToString('N')
$dc = @('compose','-p',$project,'-f',$compose)
$oldPort = $env:RIABIL_PORT
$timer = [Diagnostics.Stopwatch]::StartNew()
$restoring = $PSCmdlet.ParameterSetName -eq 'Restore'
if ($restoring) {
    $source = (Get-Item -LiteralPath $Archive -ErrorAction Stop).FullName
    if ((Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash -ne $SHA256) { throw 'The SHA-256 digest does not match the backup.' }
}
try {
    $env:RIABIL_PORT = $Port.ToString()
    docker @dc up -d --wait --wait-timeout 120 db | Out-Host
    if ($restoring) {
        # Each run gets a new project ID. Initialization creates the roles and extension.
        $tables = docker @dc exec -T db psql -U postgres -d riabil_demo -Atc "SELECT count(*) FROM pg_tables WHERE schemaname='riabil'"
        if ($tables.Trim() -ne '0') { throw 'The target database already contains RiabilApp tables.' }
        $tempDump = '/tmp/riabil-restore.dump'
        try {
            docker @dc cp $source "db:$tempDump" | Out-Host
            docker @dc exec -T db pg_restore --single-transaction --exit-on-error --clean --if-exists --schema=riabil -U postgres -d riabil_demo $tempDump | Out-Host
        } finally {
            docker @dc exec -T db rm -f -- $tempDump
        }
    }
    docker @dc up -d --build --wait --wait-timeout 180 | Out-Host
    $addr = (docker @dc port app 8080).Trim()
    if ($addr -notmatch '^127\.0\.0\.1:\d+$') { throw "Unexpected loopback port: $addr" }
    $url = "http://$addr/"
    $scenarios = if (!$restoring) { & (Join-Path $PSScriptRoot 'seed-demo.ps1') -Project $project }
    $smoke = @{BaseUrl=$url}
    if ($scenarios) { $smoke.CalendarWeek = $scenarios.CalendarWeek }
    & (Join-Path $PSScriptRoot 'verify-demo.ps1') @smoke | Out-Host
    $timer.Stop()
    [pscustomobject]@{ Project=$project; URL=$url; Restored=$restoring; Scenarios=$scenarios; Seconds=[math]::Round($timer.Elapsed.TotalSeconds,1) }
} catch {
    Write-Warning "Demo setup failed for $project. View the logs with docker compose -p $project -f infra/compose/compose.yaml logs."
    throw
} finally {
    $env:RIABIL_PORT = $oldPort
}
