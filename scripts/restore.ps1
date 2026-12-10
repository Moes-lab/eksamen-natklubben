# Restore of the database from a backup made with scripts/backup.ps1 (quickstart.md V13,
# research R-17) for PowerShell. The app is stopped while pg_restore runs and started again
# afterwards, also if the restore fails. --single-transaction makes the restore all or
# nothing: if it fails, the database is left as it was.
#
# Usage:  powershell -ExecutionPolicy Bypass -File scripts/restore.ps1 backups/natklub-YYYY-MM-DD_HHMMSS.dump [-Yes]
# Without -Yes the script asks before it replaces the figures in the database.
param(
  [Parameter(Mandatory = $true)][string]$Backup,
  [switch]$Yes
)
$ErrorActionPreference = "Stop"

function Invoke-Docker {
  # Runs docker with the arguments and stops the script if docker fails.
  & docker @args
  if ($LASTEXITCODE -ne 0) { throw "docker $($args -join ' ') fejlede (exit $LASTEXITCODE)" }
}

Set-Location (Join-Path $PSScriptRoot "..")
if (-not (Test-Path -PathType Leaf $Backup)) { throw "Backupfilen findes ikke: $Backup" }

if (-not $Yes) {
  $reply = Read-Host "Alle tal i databasen erstattes med indholdet af $Backup. Skriv ja for at fortsætte"
  if ($reply -ne "ja") { Write-Output "Afbrudt. Intet er ændret."; exit 1 }
}

Invoke-Docker compose cp $Backup db:/tmp/natklub-restore.dump
Invoke-Docker compose stop app
try {
  # No double quotes inside the sh command: Windows PowerShell 5.1 strips them on the way to
  # docker. The values (letters and digits, quickstart section 2) need no quoting.
  Invoke-Docker compose exec -T db sh -c 'pg_restore -U $POSTGRES_USER -d $POSTGRES_DB --clean --if-exists --single-transaction /tmp/natklub-restore.dump'
  Invoke-Docker compose exec -T db rm -f /tmp/natklub-restore.dump
}
finally {
  Invoke-Docker compose start app
}

Write-Output "Gendannet fra $Backup. Appen er startet igen."
