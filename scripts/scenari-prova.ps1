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
$localToday = [TimeZoneInfo]::ConvertTimeBySystemTimeZoneId([DateTimeOffset]::UtcNow,'Europe/Rome').Date
$today = $localToday
if ($PSBoundParameters.ContainsKey('DataRiferimento')) { $today = $DataRiferimento.Date }
$visitDay = $today.AddDays(-1).ToString('yyyy-MM-dd')
$month = $today.AddMonths(1).ToString('yyyy-MM')
$weekday = ([int]$today.DayOfWeek + 6) % 7
$monday = $today.AddDays(-$weekday)
if ($weekday -ge 5) { $monday = $monday.AddDays(7) }
function Connect-Demo([string]$Actor) {
    $csrf = (Invoke-RestMethod "$base/api/v1/session" -SessionVariable actorSession).csrf
    $script:client = $actorSession
    Invoke-WebRequest "$base/login" -WebSession $client -Method Post -Body @{username=$Actor;password='demo';_csrf=$csrf} | Out-Null
    $current = Invoke-RestMethod "$base/api/v1/session" -WebSession $client
    if ($current.subject -ne $Actor) { throw "Accesso non riuscito per $Actor" }
    $script:token = $current.csrf
}
function Scenario-Id([string]$Value) {
    $digest = [Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($Value))
    [guid]::new([byte[]]$digest[0..15])
}
function Send-Scenario([string]$Route,[System.Collections.Specialized.OrderedDictionary]$Data,[int]$Version = 0) {
    $body = $Data | ConvertTo-Json -Compress -Depth 6
    # Uno stesso comando per lo stesso dataset conserva la chiave durante una ripresa.
    $key = Scenario-Id "$Route`n$body"
    $headers = @{
        'X-CSRF-TOKEN'=$token; 'Idempotency-Key'=$key.ToString()
    }
    if ($Version) { $headers['If-Match'] = '"' + $Version + '"' }
    Invoke-RestMethod "$base/api/v1/$Route" -WebSession $client -Method Post -ContentType 'application/json; charset=utf-8' -Body $body -Headers $headers
}

function Add-WeekAppointments($Agenda, [string[]]$ExistingPatients, [string[]]$Names, [switch]$HomeVisits) {
    $patients = @($ExistingPatients)
    foreach ($name in $Names) {
        $id = Scenario-Id "agenda-demo/$HomeVisits/$name"
        if ($id.ToString() -notin $Agenda.patients.id) {
            $number = $patients.Count + 1
            $street = if ($HomeVisits) { 'Via dei Tigli' } else { 'Via delle Betulle' }
            $patient = [ordered]@{version=0; name="$name demo"; active=$true
                phone=('000 000 {0:0000}' -f $number); homeLocation="$street $number · demo"}
            Send-Scenario "daily/patients/$id" $patient | Out-Null
        }
        $patients += $id.ToString()
    }
    $staff = @($Agenda.resources | Where-Object kind -eq 'THERAPIST' | Sort-Object name)
    $rooms = @($Agenda.resources | Where-Object kind -eq 'ROOM' | Sort-Object name)
    $machines = @($Agenda.resources | Where-Object kind -eq 'MACHINE' | Sort-Object name)
    $times = @('08:00','08:00','08:00','08:00','08:00','13:30','14:45','13:00','14:00','14:30','16:30','16:30')
    for ($i = 0; $i -lt $patients.Count; $i++) {
        $day = $monday.AddDays($i % 5).ToString('yyyy-MM-dd')
        $booking = [ordered]@{patientId=$patients[$i]; serviceId=$Agenda.services[0].id;
            therapistId=$staff[$i % $staff.Count].id; start="$($day)T$($times[$i])"}
        if (!$HomeVisits) {
            $booking.roomId = $rooms[$i % $rooms.Count].id
            $booking.machineId = $machines[$i % $machines.Count].id
        }
        Send-Scenario 'appointments' $booking | Out-Null
    }
    if ($today -le $localToday) {
        # Una visita distinta lascia disponibili Alba e Celeste per i casi di incasso guidati.
        $booking.start = $today.AddDays(-7).ToString('yyyy-MM-dd') + 'T16:00'
        $historical = Send-Scenario 'appointments' $booking
        $amount = if ($HomeVisits) { '65.00' } else { '80.00' }
        $performed = Send-Scenario "appointments/$($historical.id)/performance" ([ordered]@{
            performedAt=$booking.start; actualMinutes=$Agenda.services[0].durationMinutes; therapistId=$booking.therapistId; amountDue=$amount
        }) $historical.version
        Send-Scenario 'payments' ([ordered]@{chargeId=$historical.id; amount=$amount; currency='EUR';
            paidOn=$today.ToString('yyyy-MM-dd'); method='Bonifico demo'}) $performed.version | Out-Null
    }
    return $patients.Count
}

Connect-Demo 'domicilio.demo'
$homeAgenda = Invoke-RestMethod "$base/api/v1/agenda" -WebSession $client
$visit = Send-Scenario 'appointments' ([ordered]@{
    patientId='30000000-0000-4000-8000-000000000001'; serviceId=$homeAgenda.services[0].id
    therapistId=($homeAgenda.resources | Where-Object kind -eq 'THERAPIST')[0].id; start="${visitDay}T09:15"
})
$studioCount = Add-WeekAppointments $homeAgenda @('30000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002') @(
    'Ada Olmi','Bruna Selci','Carlo Noci','Dina Faggi','Elio Rami',
    'Flora Valli','Gino Rive','Irene Prati','Lidia Gelsi','Milo Fronde'
) -HomeVisits
Connect-Demo 'centro.demo'
$agenda = Invoke-RestMethod "$base/api/v1/agenda" -WebSession $client
$therapist=($agenda.resources | Where-Object name -eq 'Terapista 1').id
$room=($agenda.resources | Where-Object name -eq 'Stanza A').id
$machine=($agenda.resources | Where-Object name -eq 'Macchinario A').id
$people=@('30000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000004')
$centerVisit=Send-Scenario 'appointments' ([ordered]@{
    patientId=$people[0];serviceId=$agenda.services[0].id;therapistId=$therapist;roomId=$room;machineId=$machine;start="${visitDay}T09:00"
})
$centerCount = Add-WeekAppointments $agenda $people @(
    'Anna Fonti','Berto Rosi','Cora Sassi','Dario Salici','Eva Pini',
    'Fabio Neri','Gaia Viti','Luca Aceri','Marta Cerri','Nora Lini'
)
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
[pscustomobject]@{SettimanaAgenda=$monday.ToString('yyyy-MM-dd');PazientiInAgendaStudio=$studioCount;PazientiInAgendaCentro=$centerCount;
    GiornoVisite=$visitDay;MesePosturale=$month;VisitaStudio=$visit.id;VisitaCentro=$centerVisit.id}
