# Stops the tunnel and the server started by start.ps1. PostgreSQL is a Windows service and keeps running.
$logs = Join-Path (Split-Path -Parent $PSScriptRoot) "logs"
foreach ($name in "tunnel", "app") {
  $pidFile = Join-Path $logs "$name.pid"
  if (Test-Path $pidFile) {
    $procId = [int](Get-Content $pidFile)
    try { Stop-Process -Id $procId -Force -ErrorAction Stop; "Stopped $name ($procId)" } catch {}
    Remove-Item $pidFile
  }
}
