#requires -Version 7.3
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Archivio,
    [ValidatePattern('^[a-z0-9][a-z0-9_-]*$')][string]$Progetto = 'riabilapp-demo'
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$compose = Join-Path $PSScriptRoot '../infra/compose/compose.yaml'
$argsCompose = @('compose','-p',$Progetto,'-f',$compose)
$dest = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Archivio)
if (Test-Path -LiteralPath $dest) { throw "Il file di destinazione esiste già: $dest" }
$parent = Split-Path -Parent $dest
if (!(Test-Path -LiteralPath $parent -PathType Container)) { throw 'La cartella di destinazione deve esistere.' }
$part = Join-Path $parent ('.riabilapp-' + [guid]::NewGuid().ToString('N') + '.partial')
$tmp = '/tmp/riabil-' + [guid]::NewGuid().ToString('N') + '.dump'
$app = docker @argsCompose ps -q app
if (!$app -or (docker inspect --format '{{range .Config.Env}}{{if eq . "SPRING_PROFILES_ACTIVE=demo"}}demo{{end}}{{end}}' $app) -cne 'demo') {
    throw 'Selezionare un progetto Compose RiabilApp con la demo avviata.'
}
try {
    docker @argsCompose exec -T db pg_dump -U postgres -d riabil_demo --schema=riabil --format=custom --file=$tmp
    docker @argsCompose exec -T db pg_restore --list $tmp | Out-Null
    docker @argsCompose cp "db:$tmp" $part
    [IO.File]::Move($part,$dest)
    $hash = (Get-FileHash -LiteralPath $dest -Algorithm SHA256).Hash
    [pscustomobject]@{ Archivio=$dest; SHA256=$hash; Byte=(Get-Item -LiteralPath $dest).Length }
} finally {
    docker @argsCompose exec -T db rm -f -- $tmp
    if (Test-Path -LiteralPath $part) { Remove-Item -LiteralPath $part }
}
