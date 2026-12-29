# Dumps the app database to backups\http_labs-<date-time>.sql.
$dir = Split-Path -Parent $PSScriptRoot
$url = (Get-Content (Join-Path $dir ".env") | Where-Object { $_ -match '^DATABASE_URL=' }) -replace '^DATABASE_URL=', ''
$out = Join-Path $dir "backups"
New-Item -ItemType Directory -Force $out | Out-Null
$file = Join-Path $out ("http_labs-" + (Get-Date -Format "yyyyMMdd-HHmmss") + ".sql")
& "C:\Program Files\PostgreSQL\17\bin\pg_dump.exe" --no-owner --no-privileges --file $file $url
if ($LASTEXITCODE -eq 0) { "Saved $file" } else { "Backup failed" }
