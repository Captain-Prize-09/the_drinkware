<#
.SYNOPSIS
  Stores the backup encryption password for backup.ps1, protected with Windows DPAPI.

.DESCRIPTION
  Run this once, as the SAME Windows user that the scheduled backup task runs as.
  DPAPI means only that user, on this machine, can read the stored password back.

  ALSO keep the password in your password manager. Without it, the encrypted
  database backups on GitHub cannot be opened, for example after a server failure.
#>
param([string]$KeyFile = 'C:\ProgramData\drinkware\backup-key.xml')
$ErrorActionPreference = 'Stop'

$first  = Read-Host 'Backup encryption password (16+ characters)' -AsSecureString
$second = Read-Host 'Type it again' -AsSecureString
$plain1 = [System.Net.NetworkCredential]::new('', $first).Password
$plain2 = [System.Net.NetworkCredential]::new('', $second).Password
if ($plain1 -ne $plain2) { throw 'The passwords do not match.' }
if ($plain1.Length -lt 16) { throw 'Use at least 16 characters.' }

New-Item -ItemType Directory -Force -Path (Split-Path $KeyFile) | Out-Null
$first | Export-Clixml -Path $KeyFile
# Only this user and Administrators may read the file
icacls $KeyFile /inheritance:r /grant:r "$($env:USERNAME):(R,W)" "Administrators:(F)" | Out-Null
Write-Host "Saved to $KeyFile. Keep a copy of the password in your password manager."
