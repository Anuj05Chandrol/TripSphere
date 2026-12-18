$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
& "$PSScriptRoot/security-check.ps1"
& "$PSScriptRoot/test-all.ps1"
& "$PSScriptRoot/build-all.ps1"
Write-Output 'Local CI gates passed. Review reports before applying a local release tag.'
