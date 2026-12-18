param([switch]$RecordBrowser)
$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$python=Join-Path $PWD '.venv/Scripts/python.exe'
if($RecordBrowser){
  $env:TRIPSPHERE_RECORD='1'
  & "$PSScriptRoot/test-all.ps1"
}
& $python scripts/collect-api.py
if($LASTEXITCODE){throw 'API evidence collection failed'}
& $python scripts/database-evidence.py
if($LASTEXITCODE){throw 'Database evidence collection failed'}
& "$PSScriptRoot/stage-evidence.ps1"
& $python scripts/index-evidence.py
if($LASTEXITCODE){throw 'Evidence indexing failed'}
