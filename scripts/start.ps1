# Starts the production server and an ngrok tunnel, then prints the public URL.
# Usage: powershell -ExecutionPolicy Bypass -File scripts\start.ps1 [-Build]
param([switch]$Build)
$ErrorActionPreference = "Stop"
$dir = Split-Path -Parent $PSScriptRoot
$logs = Join-Path $dir "logs"
New-Item -ItemType Directory -Force $logs | Out-Null

# Uncommon port: 3000, 3001 and 3100 are taken by the sqli-labs and sec-rag projects on this machine.
$port = 4310

& (Join-Path $PSScriptRoot "stop.ps1")

# PostgreSQL runs as a Windows service that starts with the machine.
$db = Get-Service postgresql-x64-17 -ErrorAction SilentlyContinue
if (-not $db -or $db.Status -ne "Running") {
  "PostgreSQL service is not running. Start it (admin PowerShell): Start-Service postgresql-x64-17"
  exit 1
}

# Another app on the same port would silently get the public URL (and the SSRF labs' fetches).
$busy = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if ($busy) {
  $owner = ($busy | ForEach-Object { (Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue).ProcessName }) -join ", "
  "Port $port is already used by: $owner. Stop it first."
  exit 1
}

if ($Build) { Push-Location $dir; node node_modules/next/dist/bin/next build; Pop-Location }

$env:PORT = "$port"
$app = Start-Process node -ArgumentList "node_modules/next/dist/bin/next", "start", "-p", "$port" -WorkingDirectory $dir `
  -WindowStyle Hidden -RedirectStandardOutput "$logs\app.log" -RedirectStandardError "$logs\app.err.log" -PassThru
$app.Id | Out-File "$logs\app.pid"

# ngrok free plan: the account's static dev domain is reused on every start.
# Target 127.0.0.1 explicitly: "localhost" may resolve to a different app on ::1 or 127.0.0.1.
$tunnel = Start-Process ngrok -ArgumentList "http", "http://127.0.0.1:$port", "--log", "stdout" `
  -WindowStyle Hidden -RedirectStandardOutput "$logs\tunnel.log" -RedirectStandardError "$logs\tunnel.err.log" -PassThru
$tunnel.Id | Out-File "$logs\tunnel.pid"

for ($i = 0; $i -lt 40; $i++) {
  try {
    $t = Invoke-RestMethod "http://127.0.0.1:4040/api/tunnels" -TimeoutSec 2
    if ($t.tunnels.Count -gt 0) { "Public URL: $($t.tunnels[0].public_url) -> 127.0.0.1:$port"; exit 0 }
  } catch {}
  Start-Sleep -Milliseconds 800
}
"Tunnel started but no URL yet. Check $logs\tunnel.log"
