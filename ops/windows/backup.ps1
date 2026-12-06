<#
.SYNOPSIS
  Backs up The Drinkware database and uploaded images to a private GitHub repository.

.DESCRIPTION
  1. pg_dump of the database, encrypted with 7-Zip (AES-256, file names hidden).
     The database holds customer names, phone numbers, addresses and emails,
     so it is never pushed unencrypted.
  2. Mirrors the uploads folder (product, banner and review photos; these are
     already public on the website) into the repository.
  3. Commits and pushes.

  Schedule it daily with Task Scheduler (see docs/DEPLOYMENT.md).
  Exit code 0 = success; anything else = failure (details in the log file).
#>
param([string]$ConfigPath = (Join-Path $PSScriptRoot 'backup.config.psd1'))
$ErrorActionPreference = 'Stop'

$cfg = Import-PowerShellDataFile -Path $ConfigPath
New-Item -ItemType Directory -Force -Path (Split-Path $cfg.LogFile) | Out-Null
function Log([string]$msg) {
    $line = '{0:yyyy-MM-dd HH:mm:ss}  {1}' -f (Get-Date), $msg
    Add-Content -Path $cfg.LogFile -Value $line
    Write-Host $line
}

$stamp = Get-Date -Format 'yyyy-MM-dd_HHmm'
$tempDump = Join-Path $env:TEMP "drinkware-$stamp.dump"
try {
    if (-not (Test-Path (Join-Path $cfg.BackupRepo '.git'))) { throw "BackupRepo is not a git clone: $($cfg.BackupRepo)" }
    if (-not (Test-Path $cfg.KeyFile)) { throw "Run save-backup-password.ps1 first (missing $($cfg.KeyFile))." }
    $password = [System.Net.NetworkCredential]::new('', (Import-Clixml -Path $cfg.KeyFile)).Password

    # 1. Database dump (password comes from pgpass.conf)
    Log "Dumping database $($cfg.PgDatabase)"
    & (Join-Path $cfg.PgBin 'pg_dump.exe') -h $cfg.PgHost -p $cfg.PgPort -U $cfg.PgUser -d $cfg.PgDatabase -Fc --no-password -f $tempDump
    if ($LASTEXITCODE -ne 0) { throw "pg_dump failed with exit code $LASTEXITCODE" }

    $dbDir = Join-Path $cfg.BackupRepo 'db'
    New-Item -ItemType Directory -Force -Path $dbDir | Out-Null
    $archive = Join-Path $dbDir "drinkware-$stamp.7z"
    & $cfg.SevenZip a -t7z -mhe=on -mx=9 "-p$password" $archive $tempDump | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "7-Zip failed with exit code $LASTEXITCODE" }
    $sizeMb = [math]::Round((Get-Item $archive).Length / 1MB, 1)
    Log "Encrypted dump: $archive ($sizeMb MB)"
    if ($sizeMb -gt 95) { throw "Archive is $sizeMb MB; GitHub rejects files over 100 MB. Move backups to other storage." }

    # Keep only the newest N archives in the working tree
    Get-ChildItem $dbDir -Filter 'drinkware-*.7z' | Sort-Object Name -Descending | Select-Object -Skip $cfg.KeepDumps |
        ForEach-Object { Remove-Item $_.FullName; Log "Removed old archive $($_.Name) (still in git history)" }

    # 2. Uploaded images
    $uploadsCopy = Join-Path $cfg.BackupRepo 'uploads'
    robocopy $cfg.UploadsDir $uploadsCopy /MIR /R:2 /W:5 /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "robocopy failed with exit code $LASTEXITCODE" }
    $global:LASTEXITCODE = 0

    # 3. Commit and push
    Push-Location $cfg.BackupRepo
    try {
        git add -A
        git diff --cached --quiet
        if ($LASTEXITCODE -eq 0) { Log 'Nothing changed since the last backup.' }
        else {
            git commit -q -m "Backup $stamp"
            if ($LASTEXITCODE -ne 0) { throw 'git commit failed' }
            git push -q origin HEAD
            if ($LASTEXITCODE -ne 0) { throw 'git push failed (check the deploy key / network)' }
            Log 'Pushed to GitHub.'
        }
    } finally { Pop-Location }

    $repoMb = [math]::Round(((Get-ChildItem (Join-Path $cfg.BackupRepo '.git') -Recurse -File | Measure-Object Length -Sum).Sum) / 1MB)
    Log "Backup complete. Local repository history is $repoMb MB."
    if ($repoMb -gt 900) { Log 'WARNING: backup repository is approaching 1 GB. Start a new backup repository (see DEPLOYMENT.md).' }
    exit 0
}
catch {
    Log "BACKUP FAILED: $($_.Exception.Message)"
    exit 1
}
finally {
    if (Test-Path $tempDump) { Remove-Item $tempDump -Force }
}
