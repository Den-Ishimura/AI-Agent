const { execFile } = require('child_process');

const AUDIT_SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
$errors = [System.Collections.Generic.List[string]]::new()

function Read-Section($name, [scriptblock]$action) {
  try { return @(& $action) }
  catch {
    $errors.Add($name + ': ' + $_.Exception.Message)
    return @()
  }
}

$defender = $null
try {
  $status = Get-MpComputerStatus
  $detections = @(Get-MpThreatDetection | Sort-Object InitialDetectionTime -Descending)
  $defender = [ordered]@{
    available = $true
    antivirusEnabled = $status.AntivirusEnabled
    realTimeProtectionEnabled = $status.RealTimeProtectionEnabled
    behaviorMonitorEnabled = $status.BehaviorMonitorEnabled
    signaturesUpdated = $status.AntivirusSignatureLastUpdated
    quickScanStart = $status.QuickScanStartTime
    fullScanStart = $status.FullScanStartTime
    detectionCount = $detections.Count
    recentDetections = @($detections | Select-Object -First 10 | ForEach-Object {
      [ordered]@{
        threatId = $_.ThreatID
        detectedAt = $_.InitialDetectionTime
        actionSuccess = $_.ActionSuccess
      }
    })
  }
} catch {
  $errors.Add("Microsoft Defender: $($_.Exception.Message)")
  $defender = [ordered]@{ available = $false }
}

$processes = Read-Section 'Processes' {
  Get-Process | Sort-Object ProcessName | ForEach-Object {
    [ordered]@{ name = $_.ProcessName; pid = $_.Id }
  }
}
$startup = Read-Section 'Startup entries' {
  Get-CimInstance Win32_StartupCommand | ForEach-Object {
    [ordered]@{ name = $_.Name; location = $_.Location; user = $_.User }
  }
}
$tasks = Read-Section 'Scheduled tasks' {
  Get-ScheduledTask | Where-Object State -ne 'Disabled' | ForEach-Object {
    [ordered]@{ name = $_.TaskName; path = $_.TaskPath; state = [string]$_.State }
  }
}
$services = Read-Section 'Automatic services' {
  Get-CimInstance Win32_Service | Where-Object StartMode -eq 'Auto' | ForEach-Object {
    [ordered]@{ name = $_.Name; displayName = $_.DisplayName; state = $_.State }
  }
}
$connections = Read-Section 'Network connections' {
  Get-NetTCPConnection | Sort-Object State,LocalPort | ForEach-Object {
    [ordered]@{
      state = [string]$_.State
      local = "$($_.LocalAddress):$($_.LocalPort)"
      remote = "$($_.RemoteAddress):$($_.RemotePort)"
      processId = $_.OwningProcess
    }
  }
}
$devices = Read-Section 'Devices' {
  Get-PnpDevice -PresentOnly | Where-Object Status -ne 'OK' | ForEach-Object {
    [ordered]@{ name = $_.FriendlyName; class = $_.Class; status = $_.Status; problemCode = $_.Problem }
  }
}

$tpm = $null
try {
  $tpmStatus = Get-Tpm
  if ($null -eq $tpmStatus -or $null -eq $tpmStatus.TpmPresent) {
    $errors.Add('TPM: Windows did not report TPM state.')
  } else {
    $tpm = [ordered]@{
      present = $tpmStatus.TpmPresent
      ready = $tpmStatus.TpmReady
      manufacturer = $tpmStatus.ManufacturerIdTxt
      specVersion = $tpmStatus.SpecVersion
    }
  }
} catch { $errors.Add("TPM: $($_.Exception.Message)") }

$secureBoot = $null
try { $secureBoot = [bool](Confirm-SecureBootUEFI) }
catch { $errors.Add("Secure Boot: $($_.Exception.Message)") }

$report = [ordered]@{
  generatedAt = (Get-Date).ToString('o')
  defender = $defender
  processCount = $processes.Count
  processes = @($processes | Select-Object -First 50)
  startupCount = $startup.Count
  startupEntries = @($startup | Select-Object -First 50)
  scheduledTaskCount = $tasks.Count
  scheduledTasks = @($tasks | Select-Object -First 50)
  automaticServiceCount = $services.Count
  automaticServices = @($services | Select-Object -First 50)
  networkConnectionCount = $connections.Count
  networkConnections = @($connections | Select-Object -First 50)
  deviceIssueCount = $devices.Count
  devicesWithIssues = @($devices | Select-Object -First 50)
  tpm = $tpm
  secureBoot = $secureBoot
  errors = @($errors)
  itemLimit = 50
}
ConvertTo-Json -InputObject $report -Depth 8 -Compress
`;

function createPowerShellRunner(execFileImpl = execFile) {
  return script => new Promise((resolve, reject) => {
    execFileImpl('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy', 'Bypass',
      '-Command', script
    ], {
      timeout: 90000,
      maxBuffer: 5 * 1024 * 1024,
      windowsHide: true
    }, (error, stdout, stderr) => {
      if (error) {
        reject(new Error(`PowerShell security check failed: ${(stderr || error.message).trim()}`));
        return;
      }
      try {
        resolve(JSON.parse(stdout.trim()));
      } catch (parseError) {
        reject(new Error(`Could not parse the PowerShell security report: ${parseError.message}`));
      }
    });
  });
}

const runPowerShell = createPowerShellRunner();

function getSecurityAudit() {
  return runPowerShell(AUDIT_SCRIPT);
}

function startQuickScan() {
  return runPowerShell(String.raw`
$ErrorActionPreference = 'Stop'
if (-not (Get-Command Start-MpScan -ErrorAction SilentlyContinue)) {
  throw 'Microsoft Defender scan command is unavailable.'
}
[void](Start-MpScan -ScanType QuickScan)
ConvertTo-Json -InputObject ([ordered]@{ started = $true; scanType = 'QuickScan' }) -Compress
`);
}

module.exports = { createPowerShellRunner, getSecurityAudit, startQuickScan };
