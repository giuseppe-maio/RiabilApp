#requires -Version 7.0
param([uri]$BaseUrl = 'http://127.0.0.1:18080', [ValidatePattern('^\d{4}-\d{2}-\d{2}$')][string]$CalendarWeek)
$ErrorActionPreference = 'Stop'

function Assert-Equal($Actual, $Expected, [string]$Check) {
    if ($Actual -ne $Expected) { throw "$Check (expected $Expected, got $Actual)" }
}

$health = Invoke-RestMethod ([uri]::new($BaseUrl, '/actuator/health'))
Assert-Equal $health.status 'UP' 'Application and database health'
$catalog = [uri]::new($BaseUrl, '/api/v1/catalog')
$session = [uri]::new($BaseUrl, '/api/v1/session')
$profiles = @(
    @{ subject = 'domicilio.demo'; profile = 'SOLE_PRACTITIONER'; modes = 'INDIVIDUAL'; therapists = 1; admins = 0 },
    @{ subject = 'centro.demo'; profile = 'CENTER'; modes = 'INDIVIDUAL,GROUP'; therapists = 4; admins = 1 }
)
foreach ($p in $profiles) {
    $before = Invoke-WebRequest $catalog -SessionVariable client -SkipHttpErrorCheck
    Assert-Equal $before.StatusCode 401 'Anonymous catalog access'
    $form = @{ username = $p.subject; password = 'demo' }
    $login = [uri]::new($BaseUrl, '/login')
    $rejected = Invoke-WebRequest $login -WebSession $client -Method Post -Body $form -SkipHttpErrorCheck
    Assert-Equal $rejected.StatusCode 403 'Login without CSRF'
    $form._csrf = (Invoke-RestMethod $session -WebSession $client).csrf
    Invoke-WebRequest $login -WebSession $client -Method Post -Body $form | Out-Null
    $current = Invoke-RestMethod $session -WebSession $client
    Assert-Equal $current.subject $p.subject 'Session identity'
    $result = Invoke-RestMethod $catalog -WebSession $client
    Assert-Equal $result.organization.profile $p.profile 'Profile'
    Assert-Equal $result.organization.therapists $p.therapists 'Therapists'
    Assert-Equal $result.organization.administrators $p.admins 'Administrators'
    Assert-Equal ($result.services.mode -join ',') $p.modes 'Catalog'
    $groups = [uri]::new($BaseUrl, '/api/v1/groups')
    $recoveries = [uri]::new($BaseUrl, '/api/v1/recoveries')
    $desk = [uri]::new($BaseUrl, '/api/v1/communications')
    if ($p.profile -eq 'CENTER') {
        Assert-Equal (Invoke-RestMethod $desk -WebSession $client).timezone 'Europe/Rome' 'Rules and communications'
        $board = Invoke-RestMethod $recoveries -WebSession $client
        Assert-Equal ($null -ne $board.now) $true 'Make-up session clock'
        $calendar = Invoke-RestMethod $groups -WebSession $client
        Assert-Equal (@($calendar.resources | Where-Object kind -eq 'ROOM').Count -ge 2) $true 'Center rooms available'
    } else {
        Assert-Equal (Invoke-WebRequest $desk -WebSession $client -SkipHttpErrorCheck).StatusCode 403 'Communications restricted to the center'
        Assert-Equal (Invoke-WebRequest $recoveries -WebSession $client -SkipHttpErrorCheck).StatusCode 403 'Make-up sessions restricted to the center'
        Assert-Equal (Invoke-WebRequest $groups -WebSession $client -SkipHttpErrorCheck).StatusCode 403 'Groups restricted to the center'
    }
    $directory = Invoke-RestMethod ([uri]::new($BaseUrl, '/api/v1/daily')) -WebSession $client
    Assert-Equal ($directory.timezone -eq 'Europe/Rome') $true 'Daily operations'
    $patients = Invoke-RestMethod ([uri]::new($BaseUrl, '/api/v1/reports/patients')) -WebSession $client
    Assert-Equal $patients.Count $directory.patients.Count 'Patients available for sample forms'
    $week = Invoke-RestMethod ([uri]::new($BaseUrl, '/api/v1/agenda?period=week&preferPopulatedWeek=true')) -WebSession $client
    if ($CalendarWeek) {
        Assert-Equal $week.date $CalendarWeek 'Week shown at first login'
        $booked = @($week.appointments | Where-Object status -eq 'BOOKED')
        $distinct = @($booked.patientId | Sort-Object -Unique)
        Assert-Equal ($distinct.Count -ge 12) $true 'At least twelve patients booked'
        Assert-Equal (@($distinct | Where-Object { $_ -notin $patients.id }).Count) 0 'Booked patients included in profile reports'
        $days = @($booked | ForEach-Object {
            [TimeZoneInfo]::ConvertTimeBySystemTimeZoneId([DateTimeOffset]$_.startsAt,$week.timezone).DayOfWeek
        } | Sort-Object -Unique)
        Assert-Equal $days.Count 5 'Visits across all five days'
        Write-Output "OK $($p.subject) · week $CalendarWeek · $($distinct.Count) patients booked"
    }
    $report = Invoke-RestMethod ([uri]::new($BaseUrl, '/api/v1/admin/report?from=2026-11-01&to=2026-11-30')) -WebSession $client
    Assert-Equal $report.organizationId $result.organization.id 'Summary organization'
    Assert-Equal ($null -ne $report.totals.collected) $true 'Payments during the period'
    $logout = [uri]::new($BaseUrl, '/logout')
    Invoke-WebRequest $logout -WebSession $client -Method Post -Body @{ _csrf = $current.csrf } | Out-Null
    Assert-Equal (Invoke-WebRequest $catalog -WebSession $client -SkipHttpErrorCheck).StatusCode 401 'Session closed'
    Write-Output "OK $($p.subject) · $($result.organization.name) · catalog entries: $($result.services.Count)"
}
