$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
New-Item -ItemType Directory -Force .tmp,reports | Out-Null
$env:TEMP="$PWD/.tmp"
$env:TMP=$env:TEMP
$env:NEXT_TELEMETRY_DISABLED='1'
npm.cmd run typecheck -w backend
if($LASTEXITCODE){throw 'API type check failed'}
npm.cmd run typecheck -w frontend
if($LASTEXITCODE){throw 'Web type check failed'}
npm.cmd run build -w frontend
if($LASTEXITCODE){throw 'Web build failed'}
