<#
.SYNOPSIS
  Restores The Drinkware database (and optionally the uploads folder) from a backup made by backup.ps1.

.EXAMPLE
  .\restore.ps1 -Archive C:\drinkware-backups\db\drinkware-2026-12-06_0230.7z
  .\restore.ps1 -Archive ...\drinkware-2026-12-06_0230.7z -RestoreUploads

.NOTES
  Run in an elevated PowerShell. This REPLACES the current database contents.
  The script asks for the backup password, so it also works on a new server.
#>
param(
    [Parameter(Mandatory)][string]$Archive,
    [switch]$RestoreUploads,
    [string]$ConfigPath = (Join-Path $PSScriptRoot 'backup.config.psd1')
)
$ErrorActionPreference = 'Stop'
$cfg = Import-PowerShellDataFile -Path $ConfigPath

$answer = Read-Host "This replaces ALL data in database '$($cfg.PgDatabase)'. Type RESTORE to continue"
if ($answer -ne 'RESTORE') { Write-Host 'Cancelled.'; exit 1 }

$secure = Read-Host 'Backup password' -AsSecureString
$password = [System.Net.NetworkCredential]::new('', $secure).Password
$work = Join-Path $env:TEMP ("drinkware-restore-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $work | Out-Null
try {
    & $cfg.SevenZip e $Archive "-o$work" "-p$password" -y | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Could not open the archive (wrong password or damaged file).' }
    $dump = Get-ChildItem $work -Filter '*.dump' | Select-Object -First 1
    if (-not $dump) { throw 'No .dump file found inside the archive.' }

    Write-Host 'Stopping the API...'
    pm2 stop drinkware-api | Out-Null

    Write-Host 'Restoring database...'
    & (Join-Path $cfg.PgBin 'pg_restore.exe') -h $cfg.PgHost -p $cfg.PgPort -U $cfg.PgUser -d $cfg.PgDatabase --clean --if-exists --no-owner --no-password $dump.FullName
    if ($LASTEXITCODE -ne 0) { throw "pg_restore reported errors (exit code $LASTEXITCODE). Check the output above." }

    if ($RestoreUploads) {
        Write-Host 'Restoring uploads...'
        robocopy (Join-Path $cfg.BackupRepo 'uploads') $cfg.UploadsDir /E /R:2 /W:5 /NFL /NDL /NJH /NJS /NP | Out-Null
        if ($LASTEXITCODE -ge 8) { throw "robocopy failed with exit code $LASTEXITCODE" }
    }
    Write-Host 'Done.'
}
finally {
    pm2 start drinkware-api | Out-Null
    Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
}
