#requires -Version 7.3
[CmdletBinding(DefaultParameterSetName='Vuota')]
param(
    [Parameter(Mandatory,ParameterSetName='Ripristino')][string]$Archivio,
    [Parameter(Mandatory,ParameterSetName='Ripristino')][ValidatePattern('^[0-9a-fA-F]{64}$')][string]$SHA256,
    [ValidateRange(0,65535)][int]$Porta = 0
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$compose = (Resolve-Path (Join-Path $PSScriptRoot '../infra/compose/compose.yaml')).Path
$project = 'riabilapp-prova-' + [guid]::NewGuid().ToString('N')
$dc = @('compose','-p',$project,'-f',$compose)
$oldPort = $env:RIABIL_PORT
$timer = [Diagnostics.Stopwatch]::StartNew()
$restoring = $PSCmdlet.ParameterSetName -eq 'Ripristino'
if ($restoring) {
    $source = (Get-Item -LiteralPath $Archivio -ErrorAction Stop).FullName
    if ((Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash -ne $SHA256) { throw 'SHA-256 diverso da quello fornito per la copia.' }
}
try {
    $env:RIABIL_PORT = $Porta.ToString()
    docker @dc up -d --wait --wait-timeout 120 db | Out-Host
    if ($restoring) {
        # Il progetto ha un identificativo nuovo ad ogni esecuzione. L'init crea ruoli ed estensione.
        $tables = docker @dc exec -T db psql -U postgres -d riabil_demo -Atc "SELECT count(*) FROM pg_tables WHERE schemaname='riabil'"
        if ($tables.Trim() -ne '0') { throw 'Il database di destinazione contiene già tabelle RiabilApp.' }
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
    if ($addr -notmatch '^127\.0\.0\.1:\d+$') { throw "Porta loopback inattesa: $addr" }
    $url = "http://$addr/"
    $scenari = if (!$restoring) { & (Join-Path $PSScriptRoot 'scenari-prova.ps1') -Progetto $project }
    $smoke = @{BaseUrl=$url}
    if ($scenari) { $smoke.SettimanaAgenda = $scenari.SettimanaAgenda }
    & (Join-Path $PSScriptRoot 'verifica-demo.ps1') @smoke | Out-Host
    $timer.Stop()
    [pscustomobject]@{ Progetto=$project; URL=$url; Ripristinato=$restoring; Scenari=$scenari; Secondi=[math]::Round($timer.Elapsed.TotalSeconds,1) }
} catch {
    Write-Warning "Prova incompleta nel progetto $project. I log sono disponibili con docker compose -p $project -f infra/compose/compose.yaml logs."
    throw
} finally {
    $env:RIABIL_PORT = $oldPort
}
