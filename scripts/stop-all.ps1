param([switch]$StopData)
$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
foreach($name in 'web','worker','api','search'){
  $file="logs/$name.pid"
  if(Test-Path $file){
    $serviceId=[int](Get-Content $file)
    $process=Get-CimInstance Win32_Process -Filter "ProcessId=$serviceId"
    $commands=@{web='next/dist/bin/next';worker='backend/src/worker.ts';api='backend/src/server.ts';search='uvicorn main:app'}
    if($process -and $process.CommandLine -like "*$($commands[$name])*"){
      taskkill.exe /PID $serviceId /T /F
      if($LASTEXITCODE){throw "Unable to stop TripSphere $name (PID $serviceId)"}
    }
    Remove-Item -LiteralPath $file
  }
}
if($StopData){docker compose -p tripsphere-local -f compose.data.yml stop}
