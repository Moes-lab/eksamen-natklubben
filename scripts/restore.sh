#!/usr/bin/env sh
# Restore of the database from a backup made with scripts/backup.sh (quickstart.md V13,
# research R-17). The app is stopped while pg_restore runs and started again afterwards, also
# if the restore fails. --single-transaction makes the restore all or nothing: if it fails,
# the database is left as it was.
#
# Usage:  sh scripts/restore.sh backups/natklub-YYYY-MM-DD_HHMMSS.dump [--yes]
# Without --yes the script asks before it replaces the figures in the database.
#
# A path inside the container is only passed inside sh -c '...' or after "db:". Git Bash and
# MSYS2 on Windows turn an argument that starts with / into a Windows path before docker
# sees it, so "rm -f /tmp/natklub-restore.dump" as separate arguments would miss the file.
set -eu

usage="Brug: sh scripts/restore.sh <backupfil> [--yes]"
file="${1:-}"
answer="${2:-}"
[ -n "$file" ] || { echo "$usage" >&2; exit 2; }

cd "$(dirname "$0")/.."
[ -f "$file" ] || { echo "Backupfilen findes ikke: $file" >&2; exit 2; }

if [ "$answer" != "--yes" ]; then
  printf 'Alle tal i databasen erstattes med indholdet af %s. Skriv ja for at fortsætte: ' "$file"
  read -r reply
  [ "$reply" = "ja" ] || { echo "Afbrudt. Intet er ændret."; exit 1; }
fi

docker compose cp "$file" db:/tmp/natklub-restore.dump
docker compose stop app
trap 'docker compose start app' EXIT
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --single-transaction /tmp/natklub-restore.dump'
docker compose exec -T db sh -c 'rm -f /tmp/natklub-restore.dump'

echo "Gendannet fra $file. Appen startes igen."
