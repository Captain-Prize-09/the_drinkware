# Copy to backup.config.psd1 (same folder) and edit. That file is git-ignored.
@{
    # Folder of the PostgreSQL client tools (pg_dump.exe, pg_restore.exe)
    PgBin        = 'C:\Program Files\PostgreSQL\17\bin'
    PgHost       = '127.0.0.1'
    PgPort       = 5432
    PgUser       = 'drinkware'
    PgDatabase   = 'drinkware'
    # The database password is NOT stored here: put it in %APPDATA%\postgresql\pgpass.conf (see DEPLOYMENT.md)

    # Local clone of your PRIVATE GitHub backup repository
    BackupRepo   = 'C:\drinkware-backups'
    # The app's upload folder (UPLOAD_DIR in backend\.env)
    UploadsDir   = 'C:\drinkware\app\backend\uploads'
    # 7-Zip command-line program
    SevenZip     = 'C:\Program Files\7-Zip\7z.exe'
    # Encrypted copy of the backup password, created by save-backup-password.ps1
    KeyFile      = 'C:\ProgramData\drinkware\backup-key.xml'
    # How many database archives to keep in the repository's latest version (older ones stay in git history)
    KeepDumps    = 14
    LogFile      = 'C:\ProgramData\drinkware\backup.log'
}
