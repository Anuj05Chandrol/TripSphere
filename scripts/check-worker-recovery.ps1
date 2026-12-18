$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$api='http://127.0.0.1:4100/api/v1'
$auth=Invoke-RestMethod "$api/auth/login" -Method Post -ContentType application/json -Body (@{
  email='admin@tripsphere.test';password= $(if($env:DEMO_PASSWORD){$env:DEMO_PASSWORD}else{'TripSphere-Demo-2026!'})
} | ConvertTo-Json)
$headers=@{Authorization="Bearer $($auth.accessToken)"}
function LatestJob {
  $rows=Invoke-RestMethod "$api/admin/jobs" -Headers $headers
  return $rows[0]
}
$initial=LatestJob
if(!$initial.id){throw 'Worker has not recorded a job yet'}
docker compose -p tripsphere-local -f compose.data.yml stop redis
if($LASTEXITCODE){throw 'Could not stop local Redis'}
try {
  $catalog=Invoke-WebRequest "$api/properties?limit=1" -UseBasicParsing
  if($catalog.StatusCode -ne 200){throw 'Catalog is unavailable without Redis'}
} finally {
  docker compose -p tripsphere-local -f compose.data.yml up -d --wait --pull never redis
  if($LASTEXITCODE){throw 'Local Redis did not recover'}
}
for($attempt=0;$attempt -lt 24;$attempt++){
  Start-Sleep -Seconds 2
  $restored=LatestJob
  if([long]$restored.id -gt [long]$initial.id){
    $result=@{catalogDuringOutage=$catalog.StatusCode;before=$initial;after=$restored;verified=$true}
    New-Item -ItemType Directory -Force evidence/assessment-12/reports | Out-Null
    $result | ConvertTo-Json -Depth 5 | Set-Content evidence/assessment-12/reports/redis-recovery.json
    $result | ConvertTo-Json -Depth 5
    exit 0
  }
}
throw 'Worker did not resume after Redis restarted'
