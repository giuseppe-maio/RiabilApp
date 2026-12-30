#requires -Version 7.3
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Archive,
    [ValidatePattern('^[a-z0-9][a-z0-9_-]*$')][string]$Project = 'riabilapp-demo'
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$compose = Join-Path $PSScriptRoot '../infra/compose/compose.yaml'
$argsCompose = @('compose','-p',$Project,'-f',$compose)
$dest = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Archive)
if (Test-Path -LiteralPath $dest) { throw "The destination file already exists: $dest" }
$parent = Split-Path -Parent $dest
if (!(Test-Path -LiteralPath $parent -PathType Container)) { throw 'The destination directory must exist.' }
$part = Join-Path $parent ('.riabilapp-' + [guid]::NewGuid().ToString('N') + '.partial')
$tmp = '/tmp/riabil-' + [guid]::NewGuid().ToString('N') + '.dump'
$app = docker @argsCompose ps -q app
if (!$app -or (docker inspect --format '{{range .Config.Env}}{{if eq . "SPRING_PROFILES_ACTIVE=demo"}}demo{{end}}{{end}}' $app) -cne 'demo') {
    throw 'Select a Compose project with the RiabilApp demo running.'
}
try {
    docker @argsCompose exec -T db pg_dump -U postgres -d riabil_demo --schema=riabil --format=custom --file=$tmp
    docker @argsCompose exec -T db pg_restore --list $tmp | Out-Null
    docker @argsCompose cp "db:$tmp" $part
    [IO.File]::Move($part,$dest)
    $hash = (Get-FileHash -LiteralPath $dest -Algorithm SHA256).Hash
    [pscustomobject]@{ Archive=$dest; SHA256=$hash; Bytes=(Get-Item -LiteralPath $dest).Length }
} finally {
    docker @argsCompose exec -T db rm -f -- $tmp
    if (Test-Path -LiteralPath $part) { Remove-Item -LiteralPath $part }
}
