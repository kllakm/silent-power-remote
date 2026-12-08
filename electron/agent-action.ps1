param(
  [Parameter(Mandatory = $true)][string]$Exe,
  [Parameter(Mandatory = $true)][string]$Action,
  [Parameter(Mandatory = $true)][string]$Output,
  [string]$Relay = "on"
)

# A switch that yields one item returns a plain string, and string += array
# concatenates instead of appending; force a string array.
[string[]]$agentArgs = @(switch ($Action) {
  "history" { @("--history") }
  "clear-history" { @("--clear-history") }
  "status" { @("--status") }
  "pair" { @("--pair") }
  "reset" { @("--reset-pairing") }
  "relay" { @("--set-relay", $Relay) }
  default { throw "Unknown service action." }
})
$agentArgs += @("--management-output", $Output)
# Start-Process accepts one command line, not an argv array. Passing an array
# can merge adjacent switches and strip the quoting around paths with spaces.
$quoted = $agentArgs | ForEach-Object { '"' + ($_ -replace '"', '\"') + '"' }
$argumentLine = $quoted -join " "
try {
  $process = Start-Process -FilePath $Exe -ArgumentList $argumentLine -Verb RunAs -Wait -PassThru -WindowStyle Hidden
  if ($process.ExitCode -ne 0) {
    [Console]::Error.WriteLine("SilentPower Agent exited with code $($process.ExitCode).")
    exit 1
  }
  exit 0
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  exit 1
}
