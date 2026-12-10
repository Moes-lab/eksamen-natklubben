#!/usr/bin/env sh
# Backup of the database (quickstart.md V13, research R-17).
# pg_dump writes the file inside the db container, and it is copied out with docker compose cp,
# so no shell redirection can damage the binary data. The archive is checked with
# pg_restore --list before the copy inside the container is removed.
#
# Usage (from anywhere, with the stack running):  sh scripts/backup.sh
# The backup lands in backups/natklub-YYYY-MM-DD_HHMMSS.dump. backups/ is git-ignored,
# because the file holds the club's figures.
#
# A path inside the container is only passed inside sh -c '...' or after "db:". Git Bash and
# MSYS2 on Windows turn an argument that starts with / into a Windows path before docker
# sees it, so "rm -f /tmp/natklub.dump" as separate arguments would miss the file.
set -eu

cd "$(dirname "$0")/.."
mkdir -p backups
file="backups/natklub-$(date +%Y-%m-%d_%H%M%S).dump"

docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -Fc -f /tmp/natklub.dump "$POSTGRES_DB"'
docker compose exec -T db sh -c 'pg_restore --list /tmp/natklub.dump > /dev/null'
docker compose cp db:/tmp/natklub.dump "$file"
docker compose exec -T db sh -c 'rm -f /tmp/natklub.dump'

echo "Backup gemt: $file"
