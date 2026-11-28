#!/usr/bin/env bash
set -euo pipefail
umask 077

case "${1:-}" in
    studio) port=18101 ;;
    centro) port=18102 ;;
    *) echo "Uso: bash infra/vps/avvia.sh studio|centro" >&2; exit 2 ;;
esac
pilot=$1
root=$(cd "$(dirname "$0")/../.." && pwd)
state=${XDG_CONFIG_HOME:-$HOME/.config}/riabilapp-vps
mkdir -p "$state"
exec 9>"$state/$pilot.lock"
flock -n 9 || { echo "Configurazione di $pilot già in corso." >&2; exit 1; }
envfile="$state/$pilot.env"
completed="$state/$pilot.pronto"
unset RIABIL_PORT VPS_DB_ADMIN VPS_DB_MIGRATOR VPS_DB_RUNTIME COMPOSE_PROJECT_NAME
command -v pwsh >/dev/null || { echo 'Serve PowerShell 7.3+ sul VPS per gli scenari.' >&2; exit 1; }
if [[ ! -f "$envfile" ]]; then
    [[ ! -e "$completed" ]] || { echo 'Ripristinare il file privato di configurazione del pilota.' >&2; exit 1; }
    temp=$(mktemp "$state/$pilot.XXXXXXXX")
    trap 'rm -f -- "$temp"' EXIT
    project_id=$(openssl rand -hex 16)
    {
        echo "COMPOSE_PROJECT_NAME=riabilapp-prova-$project_id"
        echo "RIABIL_PORT=$port"
        echo "SCENARIO_DATE=$(TZ=Europe/Rome date +%F)"
        for name in VPS_DB_ADMIN VPS_DB_MIGRATOR VPS_DB_RUNTIME; do
            secret=$(openssl rand -hex 32)
            printf '%s=%s\n' "$name" "$secret"
        done
    } >"$temp"
    mv -- "$temp" "$envfile"
fi
project=$(sed -n 's/^COMPOSE_PROJECT_NAME=//p' "$envfile")
day=$(sed -n 's/^SCENARIO_DATE=//p' "$envfile")
[[ "$project" =~ ^riabilapp-prova-[a-f0-9]{32}$ && "$day" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || {
    echo 'Il file di configurazione del pilota è incompleto.' >&2; exit 1;
}
if [[ -f "$completed" ]] && ! docker volume inspect "${project}_database" >/dev/null; then
    echo 'Volume di un pilota già avviato assente. Verificare il motore Docker e il backup.' >&2
    exit 1
fi
dc=(docker compose --env-file "$envfile" -p "$project" -f "$root/infra/compose/compose.yaml" -f "$root/infra/vps/compose.yaml")
"${dc[@]}" build app
"${dc[@]}" up -d --wait --wait-timeout 180
addr=$("${dc[@]}" port app 8080)
[[ "$addr" == "127.0.0.1:$port" ]] || { echo "Bind inatteso: $addr" >&2; exit 1; }
pwsh -NoProfile -File "$root/scripts/verifica-demo.ps1" -BaseUrl "http://$addr/"
if [[ ! -f "$completed" ]]; then
    pwsh -NoProfile -File "$root/scripts/scenari-prova.ps1" -Progetto "$project" -DataRiferimento "$day"
    touch "$completed"
fi
printf '%s · progetto %s · origine http://%s · data di riferimento %s\n' "$pilot" "$project" "$addr" "$day"
