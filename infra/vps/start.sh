#!/usr/bin/env bash
set -euo pipefail
umask 077

case "${1:-}" in
    practice|studio) pilot=studio; port=18101 ;;
    center|centro) pilot=centro; port=18102 ;;
    *) echo "Usage: bash infra/vps/start.sh practice|center" >&2; exit 2 ;;
esac
root=$(cd "$(dirname "$0")/../.." && pwd)
state=${XDG_CONFIG_HOME:-$HOME/.config}/riabilapp-vps
mkdir -p "$state"
exec 9>"$state/$pilot.lock"
flock -n 9 || { echo "Setup already in progress for $pilot." >&2; exit 1; }
envfile="$state/$pilot.env"
completed="$state/$pilot.pronto"
unset RIABIL_PORT VPS_DB_ADMIN VPS_DB_MIGRATOR VPS_DB_RUNTIME COMPOSE_PROJECT_NAME
command -v pwsh >/dev/null || { echo 'PowerShell 7.3+ is required on the VPS to seed demo scenarios.' >&2; exit 1; }
if [[ ! -f "$envfile" ]]; then
    [[ ! -e "$completed" ]] || { echo 'Restore the private configuration file for this pilot.' >&2; exit 1; }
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
    echo 'Incomplete pilot configuration.' >&2; exit 1;
}
if [[ -f "$completed" ]] && ! docker volume inspect "${project}_database" >/dev/null; then
    echo 'The existing pilot volume is missing. Check the Docker engine and backup.' >&2
    exit 1
fi
dc=(docker compose --env-file "$envfile" -p "$project" -f "$root/infra/compose/compose.yaml" -f "$root/infra/vps/compose.yaml")
"${dc[@]}" build app
"${dc[@]}" up -d --wait --wait-timeout 180
addr=$("${dc[@]}" port app 8080)
[[ "$addr" == "127.0.0.1:$port" ]] || { echo "Unexpected bind address: $addr" >&2; exit 1; }
pwsh -NoProfile -File "$root/scripts/verify-demo.ps1" -BaseUrl "http://$addr/"
if [[ ! -f "$completed" ]]; then
    pwsh -NoProfile -File "$root/scripts/seed-demo.ps1" -Project "$project" -ReferenceDate "$day"
    touch "$completed"
fi
printf '%s · project %s · origin http://%s · reference date %s\n' "$pilot" "$project" "$addr" "$day"
