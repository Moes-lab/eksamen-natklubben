# Backup of the database (quickstart.md V13, research R-17) for PowerShell.
# pg_dump writes the file inside the db container, and it is copied out with docker compose cp,
# because PowerShell's > would damage the binary data. The archive is checked with
# pg_restore --list before the copy inside the container is removed.
#
# Usage (with the stack running):  powershell -ExecutionPolicy Bypass -File scripts/backup.ps1
# The backup lands in backups/natklub-YYYY-MM-DD_HHMMSS.dump. backups/ is git-ignored,
# because the file holds the club's figures.
$ErrorActionPreference = "Stop"

function Invoke-Docker {
  # Runs docker with the arguments and stops the script if docker fails.
  & docker @args
  if ($LASTEXITCODE -ne 0) { throw "docker $($args -join ' ') fejlede (exit $LASTEXITCODE)" }
}

Set-Location (Join-Path $PSScriptRoot "..")
New-Item -ItemType Directory -Force backups | Out-Null
$file = "backups/natklub-$(Get-Date -Format 'yyyy-MM-dd_HHmmss').dump"

# No double quotes inside the sh commands: Windows PowerShell 5.1 strips them on the way to
# docker. The values (letters and digits, quickstart section 2) need no quoting.
Invoke-Docker compose exec -T db sh -c 'pg_dump -U $POSTGRES_USER -Fc -f /tmp/natklub.dump $POSTGRES_DB'
Invoke-Docker compose exec -T db sh -c 'pg_restore --list /tmp/natklub.dump > /dev/null'
Invoke-Docker compose cp db:/tmp/natklub.dump $file
Invoke-Docker compose exec -T db rm -f /tmp/natklub.dump

Write-Output "Backup gemt: $file"
