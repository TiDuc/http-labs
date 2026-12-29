# Opens psql on the app database with DATABASE_URL from .env. Extra arguments go to psql (e.g. -c "SELECT 1;").
$dir = Split-Path -Parent $PSScriptRoot
$url = (Get-Content (Join-Path $dir ".env") | Where-Object { $_ -match '^DATABASE_URL=' }) -replace '^DATABASE_URL=', ''
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" $url @args
