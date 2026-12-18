param([switch]$Production,[switch]$SkipData)
$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$root=(Get-Location).Path
New-Item -ItemType Directory -Force logs,.tmp | Out-Null
$env:TEMP=Join-Path $root '.tmp'
$env:TMP=$env:TEMP
$env:NEXT_TELEMETRY_DISABLED='1'
$env:SCARF_ANALYTICS='false'
function Start-Local($name,$exe,$arguments,$directory) {
  $process=Start-Process -FilePath $exe -ArgumentList $arguments -WorkingDirectory $directory -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput "$root/logs/$name.log" -RedirectStandardError "$root/logs/$name.error.log"
  $process.Id | Set-Content "$root/logs/$name.pid"
}
foreach($port in 3000,4100,8100){
  if(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue){
    throw "Port $port is already in use. Stop the existing TripSphere instance before starting again."
  }
}
function Wait-Local($name,$uri) {
  for($attempt=0;$attempt -lt 30;$attempt++){
    try { if((Invoke-WebRequest -Uri $uri -TimeoutSec 2 -UseBasicParsing).StatusCode -eq 200){return} } catch {}
    Start-Sleep -Seconds 1
  }
  throw "$name did not start. Inspect $root/logs."
}
if(!$SkipData){
  docker compose -p tripsphere-local -f compose.data.yml up -d --wait --pull never
  if($LASTEXITCODE){throw 'PostgreSQL or Redis failed readiness'}
}
& node.exe node_modules/tsx/dist/cli.mjs backend/src/setup.ts
if($LASTEXITCODE){throw 'Database setup failed'}
Start-Local 'search' "$root/.venv/Scripts/python.exe" '-m uvicorn main:app --host 127.0.0.1 --port 8100' "$root/python-services"
Wait-Local 'Search' 'http://127.0.0.1:8100/ready'
Start-Local 'api' (Get-Command node.exe).Source 'node_modules/tsx/dist/cli.mjs backend/src/server.ts' $root
Wait-Local 'Booking API' 'http://127.0.0.1:4100/ready'
Start-Local 'worker' (Get-Command node.exe).Source 'node_modules/tsx/dist/cli.mjs backend/src/worker.ts' $root
$mode=if($Production){'start'}else{'dev'}
Start-Local 'web' (Get-Command node.exe).Source "../node_modules/next/dist/bin/next $mode --hostname 127.0.0.1" "$root/frontend"
Wait-Local 'Web' 'http://127.0.0.1:3000'
Write-Output 'TripSphere is running at http://127.0.0.1:3000'
