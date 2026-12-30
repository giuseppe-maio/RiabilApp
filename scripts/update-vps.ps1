#requires -Version 7.3
<#
.SYNOPSIS
Check or update the Aruba demo. Specify -Pilot only for a separate pilot installation.
.EXAMPLE
./scripts/update-vps.ps1 -Action Check
.EXAMPLE
./scripts/update-vps.ps1 -Action Update
#>
[CmdletBinding()]
param(
    [ValidateSet('Status','Package','Check','Backup','Update','Rollback')][string]$Action = 'Status',
    [ValidateSet('practice','center','both')][string]$Pilot,
    [string]$Vps = $env:RIABIL_VPS,
    [ValidateRange(1,65535)][int]$SshPort,
    [ValidatePattern('^sha256:[0-9a-f]{64}$')][string]$ExpectedImage,
    [switch]$IncludeChanges,
    [switch]$NoSudo
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$Action = [cultureinfo]::InvariantCulture.TextInfo.ToTitleCase($Action.ToLowerInvariant())
if ($Pilot -and $Action -in 'Check','Backup') { throw 'Check and Backup require the single Aruba project.' }
if ($ExpectedImage -and ($Pilot -or $Action -notin 'Check','Update')) { throw 'Use -ExpectedImage with Aruba Check or Update.' }
$root = (Resolve-Path "$PSScriptRoot/..").Path
$config = Join-Path $root 'piloti-locali/vps.json'
if (!$Vps -and (Test-Path -LiteralPath $config)) {
    $settings = Get-Content -LiteralPath $config -Raw | ConvertFrom-Json
    $Vps = $settings.Vps
    if (!$SshPort) {
        $configuredPort = $settings.SshPort ?? $settings.PortaSSH
        if ($configuredPort) { $SshPort = $configuredPort }
    }
}
if (!$Vps -and !$Pilot) { $Vps = 'riabilapp-aruba' }
if ($Action -ne 'Package' -and $Vps -cnotmatch '^(?:[a-zA-Z0-9_][a-zA-Z0-9_.-]*@)?[a-zA-Z0-9][a-zA-Z0-9_.-]*$') {
    throw 'Specify -Vps user@host or an SSH alias, or set RIABIL_VPS.'
}

$id = [guid]::NewGuid().ToString('N')
$temp = [IO.Directory]::CreateTempSubdirectory('riabilapp-')
$archive = Join-Path $temp.FullName "riabilapp-$id.tar.gz"
Push-Location $root
try {
    $files = @()
    if ($Pilot) {
        $files = @('infra/vps/update.ps1','infra/compose/compose.yaml','infra/vps/compose.yaml',
                   'scripts/backup-demo.ps1','scripts/verify-demo.ps1')
    }
    $revision = git rev-parse --short=12 HEAD
    if ($Action -in 'Check','Update','Package') {
        # Package only Dockerfile inputs. Exclude worksheets, dumps, .env, caches and .git.
        $inputs = @('.dockerignore','infra/compose/Dockerfile','backend/mvnw','backend/pom.xml',
                    'backend/.mvn/wrapper/maven-wrapper.jar','backend/.mvn/wrapper/maven-wrapper.properties',
                    'frontend/package.json','frontend/package-lock.json','frontend/tsconfig.json',
                    'frontend/vite.config.ts','frontend/index.html')
        $trees = @('backend/src','frontend/src')
        $changes = git status --porcelain --untracked-files=all -- @inputs @trees
        if ($changes) {
            if (!$IncludeChanges) {
                throw 'Local sources differ from HEAD. Review git status and use -IncludeChanges to deploy local changes and new UI files.'
            }
            $revision += '-local'
        }
        $files += $inputs
        foreach ($file in (git -c core.quotepath=false ls-files --cached --others --exclude-standard -- @trees)) {
            if (!(Test-Path -LiteralPath $file)) { continue }
            if ($file -notmatch '^backend/src/.*\.(java|properties|sql)$|^frontend/src/.*\.(tsx?|css|txt|svg|png|woff2?)$') {
                throw "Review this file type before including it in the package: $file"
            }
            $files += $file
        }
    }
    foreach ($file in $files) {
        $item = Get-Item -LiteralPath $file -Force
        if ($item.PSIsContainer -or $item.LinkType) { throw "Expected a regular file: $file" }
    }
    if ($files.Count) {
        $list = Join-Path $temp.FullName 'files.txt'
        [IO.File]::WriteAllText($list, ($files -join "`n") + "`n")
        # Git for Windows also provides tar, which treats drive letters as remote hosts.
        $tar = if ($IsWindows) { Join-Path $env:SystemRoot 'System32/tar.exe' } else { 'tar' }
        & $tar -czf $archive -T $list
        $hash = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant()
        Write-Host "Git revision $revision · package SHA-256 $hash"
    }
    if ($Action -eq 'Package') {
        $dir = [IO.Directory]::CreateDirectory((Join-Path $root 'piloti-locali'))
        $dest = Join-Path $dir.FullName "riabilapp-$revision-$($hash.Substring(0,12)).tar.gz"
        Copy-Item -LiteralPath $archive -Destination $dest
        return [pscustomobject]@{ Archive=$dest; SHA256=$hash; Revision=$revision }
    }

    if (!$Pilot) {
        # A single SSH connection carries the driver and, for Update, the tested image.
        $arguments = @($Action, $Vps, $SshPort, $revision, $archive)
        if ($ExpectedImage) { $arguments += $ExpectedImage }
        python -B infra/vps/send.py @arguments
        return
    }

    $remote = ".riabilapp-$id.tar.gz"
    $sshOptions = @('-o','StrictHostKeyChecking=yes','-o','ConnectTimeout=12')
    if ($SshPort) { $sshOptions += @('-o',"Port=$SshPort") }
    Write-Host "$Action · $Pilot · $Vps"
    scp @sshOptions $archive "${Vps}:$remote"
    # Use a terminal for the sudo prompt. Never pass secrets as arguments.
    $sudo = if ($NoSudo -or $Vps -cmatch '^root@') { '' } else { 'sudo -H ' }
    $command = @'
set -eu
umask 077
file="$HOME/{0}"
work=$(mktemp -d)
trap 'rm -f -- "$file"; rm -rf -- "$work"' EXIT
echo "{1}  $file" | sha256sum --check --status
tar -xzf "$file" -C "$work"
{2}pwsh -NoLogo -NoProfile -File "$work/infra/vps/update.ps1" -Action {3} -Pilot {4} -Version {5}-{6}
'@ -f $remote,$hash,$sudo,$Action,$Pilot,$revision,$hash.Substring(0,12)
    ssh @sshOptions -t $Vps ($command -replace "`r","")
} finally {
    Pop-Location
    foreach ($name in 'files.txt',"riabilapp-$id.tar.gz") {
        $path = Join-Path $temp.FullName $name
        if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path }
    }
    $temp.Delete()
}
