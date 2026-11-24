#requires -Version 7.0
param([uri]$BaseUrl = 'http://127.0.0.1:18080')
$ErrorActionPreference = 'Stop'

function Assert-Equal($Actual, $Expected, [string]$Check) {
    if ($Actual -ne $Expected) { throw "$Check (atteso $Expected, ottenuto $Actual)" }
}

$health = Invoke-RestMethod ([uri]::new($BaseUrl, '/actuator/health'))
Assert-Equal $health.status 'UP' 'Stato app e database'
$catalog = [uri]::new($BaseUrl, '/api/v1/catalog')
$session = [uri]::new($BaseUrl, '/api/v1/session')
$profiles = @(
    @{ subject = 'domicilio.demo'; profile = 'SOLE_PRACTITIONER'; modes = 'INDIVIDUAL'; therapists = 1; admins = 0 },
    @{ subject = 'centro.demo'; profile = 'CENTER'; modes = 'INDIVIDUAL,GROUP'; therapists = 4; admins = 1 }
)
foreach ($p in $profiles) {
    $client = [Microsoft.PowerShell.Commands.WebRequestSession]::new()
    $before = Invoke-WebRequest $catalog -WebSession $client -SkipHttpErrorCheck
    Assert-Equal $before.StatusCode 401 'Catalogo anonimo'
    $form = @{ username = $p.subject; password = 'demo' }
    $login = [uri]::new($BaseUrl, '/login')
    $rejected = Invoke-WebRequest $login -WebSession $client -Method Post -Body $form -SkipHttpErrorCheck
    Assert-Equal $rejected.StatusCode 403 'Login senza CSRF'
    $form._csrf = (Invoke-RestMethod $session -WebSession $client).csrf
    Invoke-WebRequest $login -WebSession $client -Method Post -Body $form | Out-Null
    $current = Invoke-RestMethod $session -WebSession $client
    Assert-Equal $current.subject $p.subject 'Identità di sessione'
    $result = Invoke-RestMethod $catalog -WebSession $client
    Assert-Equal $result.organization.profile $p.profile 'Profilo'
    Assert-Equal $result.organization.therapists $p.therapists 'Terapisti'
    Assert-Equal $result.organization.administrators $p.admins 'Amministratori'
    Assert-Equal ($result.services.mode -join ',') $p.modes 'Catalogo'
    $logout = [uri]::new($BaseUrl, '/logout')
    Invoke-WebRequest $logout -WebSession $client -Method Post -Body @{ _csrf = $current.csrf } | Out-Null
    Assert-Equal (Invoke-WebRequest $catalog -WebSession $client -SkipHttpErrorCheck).StatusCode 401 'Sessione chiusa'
    Write-Output "OK $($p.subject) · $($result.organization.name) · voci nel catalogo: $($result.services.Count)"
}
