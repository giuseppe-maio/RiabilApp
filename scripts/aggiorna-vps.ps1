#requires -Version 7.3
<#
.SYNOPSIS
Controlla o aggiorna le copie esistenti della demo tramite OpenSSH.
.EXAMPLE
./scripts/aggiorna-vps.ps1 -Vps riabilapp
.EXAMPLE
./scripts/aggiorna-vps.ps1 -Vps riabilapp -Azione Aggiorna -IncludiModifiche
#>
[CmdletBinding()]
param(
    [ValidateSet('Stato','Prepara','Aggiorna','Ripristina')][string]$Azione = 'Stato',
    [ValidateSet('studio','centro','entrambi')][string]$Pilota = 'entrambi',
    [string]$Vps = $env:RIABIL_VPS,
    [ValidateRange(1,65535)][int]$PortaSSH,
    [switch]$IncludiModifiche,
    [switch]$SenzaSudo
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$root = (Resolve-Path "$PSScriptRoot/..").Path
$config = Join-Path $root 'piloti-locali/vps.json'
if (!$Vps -and (Test-Path -LiteralPath $config)) {
    $settings = Get-Content -LiteralPath $config -Raw | ConvertFrom-Json
    $Vps = $settings.Vps
    if (!$PortaSSH -and $settings.PortaSSH) { $PortaSSH = $settings.PortaSSH }
}
if ($Azione -ne 'Prepara' -and $Vps -cnotmatch '^(?:[a-zA-Z0-9_][a-zA-Z0-9_.-]*@)?[a-zA-Z0-9][a-zA-Z0-9_.-]*$') {
    throw 'Specifica -Vps utente@host o un alias SSH, oppure imposta RIABIL_VPS.'
}

$id = [guid]::NewGuid().ToString('N')
$temp = [IO.Directory]::CreateTempSubdirectory('riabilapp-')
$archive = Join-Path $temp.FullName "riabilapp-$id.tar.gz"
Push-Location $root
try {
    $files = @('infra/vps/aggiorna.ps1','infra/compose/compose.yaml','infra/vps/compose.yaml',
               'scripts/backup-demo.ps1','scripts/verifica-demo.ps1')
    $revision = git rev-parse --short=12 HEAD
    if ($Azione -in 'Aggiorna','Prepara') {
        # Gli input del Dockerfile sono espliciti. Niente schede, dump, .env, cache o .git.
        $inputs = @('.dockerignore','infra/compose/Dockerfile','backend/mvnw','backend/pom.xml',
                    'backend/.mvn/wrapper/maven-wrapper.jar','backend/.mvn/wrapper/maven-wrapper.properties',
                    'frontend/package.json','frontend/package-lock.json','frontend/tsconfig.json',
                    'frontend/vite.config.ts','frontend/index.html')
        $trees = @('backend/src','frontend/src')
        $changes = git status --porcelain --untracked-files=all -- @inputs @trees
        if ($changes) {
            if (!$IncludiModifiche) {
                throw 'Sorgenti locali diversi da HEAD. Verifica git status e usa -IncludiModifiche per distribuire anche i file nuovi della UI.'
            }
            $revision += '-locale'
        }
        $files += $inputs
        foreach ($file in (git -c core.quotepath=false ls-files --cached --others --exclude-standard -- @trees)) {
            if (!(Test-Path -LiteralPath $file)) { continue }
            if ($file -notmatch '^backend/src/.*\.(java|properties|sql)$|^frontend/src/.*\.(tsx?|css|txt|svg|png|woff2?)$') {
                throw "Verifica il nuovo tipo di file prima di includerlo nel pacchetto: $file"
            }
            $files += $file
        }
    }
    foreach ($file in $files) {
        $item = Get-Item -LiteralPath $file -Force
        if ($item.PSIsContainer -or $item.LinkType) { throw "Atteso un file ordinario: $file" }
    }
    $list = Join-Path $temp.FullName 'files.txt'
    [IO.File]::WriteAllText($list, ($files -join "`n") + "`n")
    tar -czf $archive -T $list
    $hash = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant()
    Write-Host "Base Git $revision · pacchetto SHA-256 $hash"
    if ($Azione -eq 'Prepara') {
        $dir = [IO.Directory]::CreateDirectory((Join-Path $root 'piloti-locali'))
        $dest = Join-Path $dir.FullName "riabilapp-$revision-$($hash.Substring(0,12)).tar.gz"
        Copy-Item -LiteralPath $archive -Destination $dest
        return [pscustomobject]@{ Archivio=$dest; SHA256=$hash; Revisione=$revision }
    }

    $remote = ".riabilapp-$id.tar.gz"
    $sshOptions = @('-o','StrictHostKeyChecking=yes','-o','ConnectTimeout=12')
    if ($PortaSSH) { $sshOptions += @('-o',"Port=$PortaSSH") }
    Write-Host "$Azione · $Pilota · $Vps"
    scp @sshOptions $archive "${Vps}:$remote"
    # Il terminale consente il prompt sudo. Nessun segreto passa come parametro.
    $sudo = if ($SenzaSudo -or $Vps -cmatch '^root@') { '' } else { 'sudo -H ' }
    $command = @'
set -eu
umask 077
file="$HOME/{0}"
work=$(mktemp -d)
trap 'rm -f -- "$file"; rm -rf -- "$work"' EXIT
echo "{1}  $file" | sha256sum --check --status
tar -xzf "$file" -C "$work"
{2}pwsh -NoLogo -NoProfile -File "$work/infra/vps/aggiorna.ps1" -Azione {3} -Pilota {4} -Versione {5}-{6}
'@ -f $remote,$hash,$sudo,$Azione,$Pilota,$revision,$hash.Substring(0,12)
    ssh @sshOptions -t $Vps ($command -replace "`r","")
} finally {
    Pop-Location
    foreach ($name in 'files.txt',"riabilapp-$id.tar.gz") {
        $path = Join-Path $temp.FullName $name
        if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path }
    }
    $temp.Delete()
}
