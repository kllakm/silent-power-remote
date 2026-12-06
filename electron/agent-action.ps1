param(
  [Parameter(Mandatory = $true)][string]$Exe,
  [Parameter(Mandatory = $true)][string]$Action,
  [Parameter(Mandatory = $true)][string]$Output,
  [string]$Relay = "on"
)

$agentArgs = switch ($Action) {
  "status" { @("--status") }
  "pair" { @("--pair") }
  "reset" { @("--reset-pairing") }
  "relay" { @("--set-relay", $Relay) }
  default { throw "Unknown service action." }
}
$agentArgs += @("--management-output", $Output)
$quoted = $agentArgs | ForEach-Object { '"' + ($_ -replace '"', '\"') + '"' }
try {
  $process = Start-Process -FilePath $Exe -ArgumentList $quoted -Verb RunAs -Wait -PassThru -WindowStyle Hidden
  exit $process.ExitCode
} catch {
  Write-Error $_
  exit 1
}
