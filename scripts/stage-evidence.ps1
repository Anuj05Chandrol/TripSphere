$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$artifacts=@{
  '01/test-results'=@('reports/frontend.xml','reports/browser.xml')
  '02/test-results'=@('reports/backend.xml')
  '03/test-results'=@('reports/backend.xml')
  '03/reports'=@('evidence/database/backup-restore.json')
  '04/test-results'=@('reports/backend.xml')
  '05/test-results'=@('reports/python.xml')
  '05/reports'=@('evidence/performance/pricing.json')
  '06/test-results'=@('reports/python.xml')
  '06/reports'=@('evidence/performance/search.json')
  '07/reports'=@('evidence/capstone/booking-race.json')
  '08/test-results'=@('reports/backend.xml')
  '09/logs'=@('reports/docker-build.log')
  '10/reports'=@('evidence/local-git/conflict.txt','evidence/local-git/history.txt','evidence/local-git/tags.txt')
  '11/logs'=@('reports/ci.log')
  '12/test-results'=@('reports/backend.xml','reports/browser.xml')
  '13/test-results'=@('reports/backend.xml')
  '14/reports'=@('evidence/database/backup-restore.json','evidence/assessment-09/proxy-smoke.json')
  '15/reports'=@('evidence/capstone/booking-race.json')
}
foreach($destination in $artifacts.Keys){
  $directory="evidence/assessment-$destination"
  New-Item -ItemType Directory -Force $directory | Out-Null
  foreach($artifact in $artifacts[$destination]){
    if(Test-Path -LiteralPath $artifact){Copy-Item -LiteralPath $artifact -Destination $directory}
  }
}
