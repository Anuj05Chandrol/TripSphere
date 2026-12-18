$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
npm.cmd run test -w backend -- -t 'PostgreSQL reservation capstone'
if($LASTEXITCODE){throw 'Capstone failed'}
Get-Content evidence/capstone/booking-race.json
