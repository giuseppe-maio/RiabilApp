#requires -Version 7.3
# Runs on the VPS from the package built by scripts/update-vps.ps1.
[CmdletBinding()]
param(
    [ValidateSet('Status','Update','Rollback')][string]$Action = 'Status',
    [ValidateSet('practice','center','both')][string]$Pilot = 'both',
    [ValidatePattern('^[a-z0-9][a-z0-9-]{0,80}$')][string]$Version = ('local-' + [guid]::NewGuid().ToString('N')),
    [string]$StateDirectory = (Join-Path ($env:XDG_CONFIG_HOME ?? "$HOME/.config") 'riabilapp-vps')
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$root = (Resolve-Path "$PSScriptRoot/../..").Path
$ports = @{ studio=18101; centro=18102 }
# Keep the original on-disk keys for existing environment files, locks and volumes.
$pilotKeys = @{ practice='studio'; center='centro' }
$names = if ($Pilot -eq 'both') { 'studio','centro' } else { $pilotKeys[$Pilot] }

function Get-Pilot($Name) {
    $envFile = Join-Path $StateDirectory "$Name.env"
    if (!(Test-Path -LiteralPath $envFile -PathType Leaf) -or
        !(Test-Path -LiteralPath "$StateDirectory/$Name.pronto" -PathType Leaf)) {
        throw "$Name is not initialized in $StateDirectory. Check the account and installation. No instance was created."
    }
    $project = (Select-String -LiteralPath $envFile '^COMPOSE_PROJECT_NAME=').Line -creplace '^COMPOSE_PROJECT_NAME=', ''
    $port = $ports[$Name]
    if (@($project).Count -ne 1 -or $project -cnotmatch '^riabilapp-prova-[a-f0-9]{32}$' -or
        !(Select-String -LiteralPath $envFile "^RIABIL_PORT=$port$" -Quiet)) {
        throw "Unexpected configuration for $Name."
    }
    $dc = @('compose','--env-file',$envFile,'-p',$project,'-f',"$root/infra/compose/compose.yaml",'-f',"$PSScriptRoot/compose.yaml")
    $app = docker @dc ps -q app
    $db = docker @dc ps -q db
    if (@($app).Count -ne 1 -or @($db).Count -ne 1) { throw "Both app and db must be running for $Name." }
    $volume = docker inspect --format '{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql"}}{{.Name}}{{end}}{{end}}' $db
    $addr = docker @dc port app 8080
    # Compare the effective Compose configuration in memory without logging secrets.
    $expected = (docker @dc config --format json | ConvertFrom-Json).services.app
    $actual = docker inspect --format '{{json .Config.Env}}' $app | ConvertFrom-Json
    if ($volume -cne "${project}_database" -or $addr -cne "127.0.0.1:$port" -or
        $expected.ports.Count -ne 1 -or $expected.ports[0].host_ip -ne '127.0.0.1' -or
        $expected.ports[0].published -ne "$port" -or $actual -cnotcontains 'SPRING_PROFILES_ACTIVE=demo') {
        throw "Unexpected volume, port or profile for $Name."
    }
    foreach ($variable in $expected.environment.PSObject.Properties) {
        if ($actual -cnotcontains "$($variable.Name)=$($variable.Value)") {
            throw "Compose configuration differs from the running service for $Name. Check $($variable.Name)."
        }
    }
    $url = "http://$addr/"
    if ((Invoke-RestMethod "${url}actuator/health" -TimeoutSec 10).status -ne 'UP') { throw "$Name is not ready." }
    $image = docker inspect --format '{{.Image}}' $app
    $ref = docker inspect --format '{{.Config.Image}}' $app
    Write-Host "$Name · $url · $ref · $image"
    [pscustomobject]@{
        Name=$Name; Project=$project; Compose=$dc; URL=$url; Current=$image; Target=$null
        Previous="$StateDirectory/$Name.precedente"; Override="$StateDirectory/$Name.app.yaml"
    }
}

function Read-Package($Image) {
    # Inspect the JAR without starting Java or joining a pilot network.
    $jar = Join-Path $work.FullName 'app.jar'
    $container = docker create --network none $Image
    try { docker cp "${container}:/app/app.jar" $jar }
    finally { docker rm $container | Out-Null }
    $zip = [IO.Compression.ZipFile]::OpenRead($jar)
    try {
        $sql = foreach ($entry in $zip.Entries | Sort-Object FullName) {
            if ($entry.FullName -notlike 'BOOT-INF/classes/db/*.sql') { continue }
            # Normalize line endings across Windows and Linux checkouts.
            $reader = [IO.StreamReader]::new($entry.Open())
            try {
                $bytes = [Text.Encoding]::UTF8.GetBytes($reader.ReadToEnd().Replace("`r`n","`n"))
                $entry.FullName + '=' + [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($bytes))
            } finally { $reader.Dispose() }
        }
        if (!$sql) { throw "No migrations found in $Image." }
        $reader = [IO.StreamReader]::new($zip.GetEntry('BOOT-INF/classes/static/index.html').Open())
        try { $html = $reader.ReadToEnd() } finally { $reader.Dispose() }
        $scripts = $zip.Entries | Where-Object FullName -like 'BOOT-INF/classes/db/*.sql' | ForEach-Object Name
        [pscustomobject]@{ Schema=($sql -join "`n"); Scripts=$scripts; Html=$html }
    } finally { $zip.Dispose() }
}

function Set-AppImage($Copy, $Image) {
    $dc = $Copy.Compose
    $tag = 'riabilapp-vps:' + $Image.Substring(7)
    docker image tag $Image $tag
    "services:`n  app:`n    image: $tag" | Set-Content -LiteralPath $Copy.Override
    docker @dc -f $Copy.Override up -d --no-deps --no-build --pull never --wait --wait-timeout 180 app
    $live = Get-Pilot $Copy.Name
    if ($live.Current -cne $Image) { throw "Unexpected image for $($Copy.Name)." }
    $page = Invoke-WebRequest $live.URL -TimeoutSec 15
    if ($page.Content -cne $packages[$Image].Html) { throw "Unexpected HTML for $($Copy.Name)." }
    $assets = [regex]::Matches($page.Content,'(?:src|href)="(/assets/[^"]+\.(?:js|css))"')
    if (!$assets.Count) { throw 'No Vite assets found.' }
    foreach ($asset in $assets) {
        $uri = [uri]::new([uri]$live.URL, $asset.Groups[1].Value)
        $response = Invoke-WebRequest $uri -TimeoutSec 15
        if (!$response.RawContentLength -or $response.Headers.'Content-Type' -match 'text/html') {
            throw "Asset unavailable: $uri"
        }
    }
}

function Invoke-Update {
    $copies = @($names | ForEach-Object { Get-Pilot $_ })
    if ($Action -eq 'Status') { return }
    if ($Action -eq 'Update') {
        $tag = "riabilapp-vps:$Version"
        docker build --tag $tag -f "$root/infra/compose/Dockerfile" $root | Out-Host
        $candidate = docker image inspect --format '{{.Id}}' $tag
    }
    $packages = @{}
    foreach ($copy in $copies) {
        $copy.Target = if ($Action -eq 'Rollback') { Get-Content -LiteralPath $copy.Previous } else { $candidate }
        foreach ($image in $copy.Current,$copy.Target) {
            if ($image -cnotmatch '^sha256:[a-f0-9]{64}$') { throw 'Invalid image ID.' }
            if (!$packages.ContainsKey($image)) { $packages[$image] = Read-Package $image }
        }
        $dc = $copy.Compose
        $applied = docker @dc exec -T db psql -U postgres -d riabil_demo -Atc 'SELECT script FROM riabil.flyway_schema_history WHERE success'
        if ($packages[$copy.Current].Schema -cne $packages[$copy.Target].Schema -or
            (Compare-Object $packages[$copy.Target].Scripts @($applied) -CaseSensitive)) {
            throw "SQL migrations differ for $($copy.Name). Plan a database migration before deploying this release."
        }
    }
    $changes = @($copies | Where-Object { $_.Current -cne $_.Target })
    if (!$changes) { Write-Host 'The selected instances already run this image.'; return }
    $backup = [IO.Directory]::CreateDirectory((Join-Path $StateDirectory ('backup/' + (Get-Date -Format 'yyyyMMdd-HHmmss-ffff'))))
    foreach ($copy in $changes) {
        $dest = Join-Path $backup.FullName "$($copy.Name).dump"
        $result = & "$root/scripts/backup-demo.ps1" -Project $copy.Project -Archive $dest
        $result.SHA256 | Set-Content -LiteralPath "$dest.sha256"
        Write-Host "Backup $dest · SHA-256 $($result.SHA256)"
        docker image tag $copy.Current ('riabilapp-vps:' + $copy.Current.Substring(7))
        $copy.Current | Set-Content -LiteralPath "$dest.image"
    }
    $started = [Collections.Generic.Stack[object]]::new()
    try {
        foreach ($copy in $changes) {
            $started.Push($copy)
            Set-AppImage $copy $copy.Target
            if ($Action -eq 'Update') { & "$root/scripts/verify-demo.ps1" -BaseUrl $copy.URL }
        }
        foreach ($copy in $changes) { $copy.Current | Set-Content -LiteralPath $copy.Previous }
    } catch {
        $failure = $_
        foreach ($copy in $started) {
            Write-Warning "Restoring the original image for $($copy.Name)."
            try { Set-AppImage $copy $copy.Current }
            catch { Write-Warning "Rollback failed for $($copy.Name). Check $($copy.Current). $_" }
        }
        throw $failure
    }
    Write-Host "Operation complete · $Action · $Pilot"
}

$work = [IO.Directory]::CreateTempSubdirectory('riabilapp-jar-')
$locks = @()
$saved = @{}
try {
    foreach ($key in 'COMPOSE_PROJECT_NAME','RIABIL_PORT','VPS_DB_ADMIN','VPS_DB_MIGRATOR','VPS_DB_RUNTIME') {
        if (Test-Path "Env:$key") {
            $saved[$key] = [Environment]::GetEnvironmentVariable($key)
            Remove-Item -LiteralPath "Env:$key"
        }
    }
    docker compose version
    if ($Action -ne 'Status') {
        foreach ($name in $names) {
            $locks += [IO.File]::Open("$StateDirectory/$name.lock",'OpenOrCreate','Write','None')
        }
    }
    Invoke-Update
} finally {
    foreach ($lock in $locks) { $lock.Dispose() }
    foreach ($key in $saved.Keys) { [Environment]::SetEnvironmentVariable($key,$saved[$key]) }
    $jar = Join-Path $work.FullName 'app.jar'
    if (Test-Path -LiteralPath $jar) { Remove-Item -LiteralPath $jar }
    $work.Delete()
}
