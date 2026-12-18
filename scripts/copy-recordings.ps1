$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$mapping=@(
  @{Pattern='searches-the-catalog';Assessment='01';Name='catalog-search'},
  @{Pattern='signs-in-as-property';Assessment='01';Name='property-workspace'},
  @{Pattern='traveler-holds';Assessment='12';Name='traveler-booking-and-refund'},
  @{Pattern='opens-support';Assessment='15';Name='support-and-administration'}
)
foreach($entry in $mapping){
  Get-ChildItem -LiteralPath test-results -Directory | Where-Object Name -Like "*$($entry.Pattern)*" | ForEach-Object {
    $recording=Join-Path $_.FullName 'video.webm'
    if((Test-Path -LiteralPath $recording) -and !(Test-Path -LiteralPath (Join-Path $_.FullName 'error-context.md'))){
      $device=($_.Name -split '-')[-1]
      $directory="evidence/assessment-$($entry.Assessment)/recordings"
      New-Item -ItemType Directory -Force $directory | Out-Null
      Copy-Item -LiteralPath $recording -Destination "$directory/$($entry.Name)-$device.webm"
    }
  }
}
