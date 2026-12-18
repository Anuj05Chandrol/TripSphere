$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
New-Item -ItemType Directory -Force reports,.tmp | Out-Null
$env:TEMP="$PWD/.tmp"
$env:TMP=$env:TEMP
$env:PLAYWRIGHT_BROWSERS_PATH="$PWD/.tools/playwright"
$env:FORCE_COLOR='0'
& .venv/Scripts/python.exe -m pytest python-services/tests -o pythonpath=python-services --junitxml=reports/python.xml
if($LASTEXITCODE){throw 'Python tests failed'}
& node_modules/.bin/vitest.cmd run frontend/tests --reporter=default --reporter=junit --outputFile.junit=reports/frontend.xml --coverage.enabled --coverage.include='frontend/app/**/*.{ts,tsx}' --coverage.reporter=json-summary --coverage.reportsDirectory=reports/frontend-coverage
if($LASTEXITCODE){throw 'Frontend tests failed'}
npm.cmd run test -w backend -- --reporter=default --reporter=junit --outputFile.junit=../reports/backend.xml --coverage.enabled --coverage.include='src/**/*.ts' --coverage.reporter=json-summary --coverage.reportsDirectory=../reports/backend-coverage
if($LASTEXITCODE){throw 'Backend tests failed'}
$env:PLAYWRIGHT_JUNIT_OUTPUT_FILE="$PWD/reports/browser.xml"
& node_modules/.bin/playwright.cmd test --workers=1 --reporter=line,junit
if($LASTEXITCODE){throw 'Browser tests failed'}
if($env:TRIPSPHERE_RECORD -eq '1'){& "$PSScriptRoot/copy-recordings.ps1"}
