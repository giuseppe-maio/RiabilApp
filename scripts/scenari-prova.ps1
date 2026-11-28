#requires -Version 7.3
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidatePattern('^riabilapp-prova-[a-f0-9]{32}$')][string]$Progetto,
    [datetime]$DataRiferimento
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$compose = Join-Path $PSScriptRoot '../infra/compose/compose.yaml'
$addr = (docker compose -p $Progetto -f $compose port app 8080).Trim()
if ($addr -notmatch '^127\.0\.0\.1:\d+$') { throw 'Serve una prova locale avviata da avvia-prova.ps1.' }
$base = "http://$addr"
$today = [TimeZoneInfo]::ConvertTimeBySystemTimeZoneId([DateTimeOffset]::UtcNow,'Europe/Rome').Date
if ($PSBoundParameters.ContainsKey('DataRiferimento')) { $today = $DataRiferimento.Date }
$visitDay = $today.AddDays(-1).ToString('yyyy-MM-dd')
$month = $today.AddMonths(1).ToString('yyyy-MM')
function Connect-Demo([string]$Actor) {
    $script:client = [Microsoft.PowerShell.Commands.WebRequestSession]::new()
    $csrf = (Invoke-RestMethod "$base/api/v1/session" -WebSession $client).csrf
    Invoke-WebRequest "$base/login" -WebSession $client -Method Post -Body @{username=$Actor;password='demo';_csrf=$csrf} | Out-Null
    $current = Invoke-RestMethod "$base/api/v1/session" -WebSession $client
    if ($current.subject -ne $Actor) { throw "Accesso non riuscito per $Actor" }
    $script:token = $current.csrf
}
function Send-Scenario([string]$Route,[System.Collections.Specialized.OrderedDictionary]$Data) {
    $body = $Data | ConvertTo-Json -Compress -Depth 6
    # Uno stesso comando per lo stesso dataset conserva la chiave durante una ripresa.
    $digest = [Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes("$Route`n$body"))
    $key = [guid]::new([byte[]]$digest[0..15])
    Invoke-RestMethod "$base/api/v1/$Route" -WebSession $client -Method Post -ContentType 'application/json; charset=utf-8' -Body $body -Headers @{
        'X-CSRF-TOKEN'=$token; 'Idempotency-Key'=$key.ToString()
    }
}

Connect-Demo 'domicilio.demo'
$homeAgenda = Invoke-RestMethod "$base/api/v1/agenda" -WebSession $client
$visit = Send-Scenario 'appointments' ([ordered]@{
    patientId='30000000-0000-4000-8000-000000000001'; serviceId=$homeAgenda.services[0].id
    therapistId=($homeAgenda.resources | Where-Object kind -eq 'THERAPIST')[0].id; start="${visitDay}T09:15"
})
Connect-Demo 'centro.demo'
$agenda = Invoke-RestMethod "$base/api/v1/agenda" -WebSession $client
$therapist=($agenda.resources | Where-Object name -eq 'Terapista 1').id
$room=($agenda.resources | Where-Object name -eq 'Stanza A').id
$machine=($agenda.resources | Where-Object name -eq 'Macchinario A').id
$people=@('30000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000004')
$centerVisit=Send-Scenario 'appointments' ([ordered]@{
    patientId=$people[0];serviceId=$agenda.services[0].id;therapistId=$therapist;roomId=$room;machineId=$machine;start="${visitDay}T09:00"
})
$groups = @{}
foreach ($slot in @(@{name='Prova ordinaria';at='09:00';seats=2},@{name='Prova recuperi';at='11:00';seats=1})) {
    $group=Send-Scenario 'group-schedules' ([ordered]@{name=$slot.name;capacity=$slot.seats;durationMinutes=45
        roomId=$room;therapistId=$therapist;slots=@([ordered]@{weekday=1;starts=$slot.at},[ordered]@{weekday=4;starts=$slot.at})})
    $groups[$slot.name]=$group.id
    Send-Scenario "group-schedules/$($group.id)/materializations" ([ordered]@{month=$month}) | Out-Null
}
$third=($agenda.patients | Where-Object name -eq 'Paziente Posturale 01').id
foreach ($patient in ($people + $third)) {
    $sub=Send-Scenario 'subscriptions' ([ordered]@{patientId=$patient;scheduleId=$groups['Prova ordinaria'];registeredOn=$today.ToString('yyyy-MM-01')})
    if ($patient -ne $third) { Send-Scenario 'enrollments' ([ordered]@{subscriptionId=$sub.id}) | Out-Null }
}
[pscustomobject]@{GiornoVisite=$visitDay;MesePosturale=$month;VisitaStudio=$visit.id;VisitaCentro=$centerVisit.id}
