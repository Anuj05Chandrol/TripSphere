$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
& .venv/Scripts/python.exe -m pip check
if($LASTEXITCODE){throw 'Python dependency check failed'}
npm.cmd ls --depth=0 --workspaces --include-workspace-root
if($LASTEXITCODE){throw 'JavaScript dependency check failed'}
& .venv/Scripts/python.exe -m ruff check python-services
if($LASTEXITCODE){throw 'Python lint failed'}
& node_modules/.bin/eslint.cmd backend frontend/app frontend/tests tests playwright.config.ts
if($LASTEXITCODE){throw 'TypeScript lint failed'}
npm.cmd run test -w backend -- -t 'Application contracts'
if($LASTEXITCODE){throw 'Authorization regression failed'}
