$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
New-Item -ItemType Directory -Force .tmp,.tools | Out-Null
$env:TEMP="$PWD/.tmp"
$env:TMP=$env:TEMP
$env:SCARF_ANALYTICS='false'
python -m venv .venv
if($LASTEXITCODE){throw 'Python virtual environment setup failed'}
& .venv/Scripts/python.exe -m pip install --cache-dir .tools/pip-cache -r python-services/requirements.txt
if($LASTEXITCODE){throw 'Python dependency installation failed'}
npm.cmd ci --cache .tools/npm-cache --no-audit --no-fund
if($LASTEXITCODE){throw 'JavaScript dependency installation failed'}
if($env:TRIPSPHERE_RECORD -eq '1'){
  $env:PLAYWRIGHT_BROWSERS_PATH="$PWD/.tools/playwright"
  & node_modules/.bin/playwright.cmd install ffmpeg
  if($LASTEXITCODE){throw 'Playwright encoder installation failed'}
}
