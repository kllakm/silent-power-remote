; Inno Setup script for SilentPower Agent
#define AppName "SilentPower Agent"
#ifndef AppVersion
  #define AppVersion "1.0.0"
#endif

[Setup]
AppId={{6C1C7E0B-2F3B-4E5A-9B2C-5A1F0D7E8A21}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher=SilentPower
DefaultDirName={autopf}\SilentPowerAgent
DisableProgramGroupPage=yes
DisableDirPage=yes
OutputDir=Output
OutputBaseFilename=SilentPowerSetup
Compression=lzma2
SolidCompression=yes
PrivilegesRequired=admin
ArchitecturesInstallIn64BitMode=x64compatible
UninstallDisplayName={#AppName}
SetupIconFile=assets\SilentPower.ico
UninstallDisplayIcon={app}\SilentPowerAgent.exe

[Files]
Source: "SilentPowerAgent.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "assets\SilentPower.ico"; DestDir: "{app}"; Flags: ignoreversion
Source: "assets\PairPhone.ico"; DestDir: "{app}"; Flags: ignoreversion
Source: "assets\ResetPairing.ico"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\SilentPower - Pair a Phone"; Filename: "{app}\SilentPowerAgent.exe"; Parameters: "--pair"; IconFilename: "{app}\PairPhone.ico"; Comment: "Show the QR code to pair a phone"
Name: "{autoprograms}\SilentPower - Reset Pairing"; Filename: "{app}\SilentPowerAgent.exe"; Parameters: "--reset-pairing"; IconFilename: "{app}\ResetPairing.ico"; Comment: "Unpair every phone and browser, then show a new QR code"

[Run]
; Allow TCP 8765 only from local subnets on private/domain networks, and only to this executable
Filename: "{sys}\netsh.exe"; Parameters: "advfirewall firewall delete rule name=""SilentPower Agent"""; Flags: runhidden waituntilterminated
Filename: "{sys}\netsh.exe"; Parameters: "advfirewall firewall add rule name=""SilentPower Agent"" dir=in action=allow protocol=TCP localport=8765 remoteip=localsubnet profile=private,domain program=""{app}\SilentPowerAgent.exe"" enable=yes edge=no"; Flags: runhidden waituntilterminated
; Enable Wake on Magic Packet on every physical adapter that supports it
Filename: "{sys}\WindowsPowerShell\v1.0\powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -Command ""Get-NetAdapter -Physical | ForEach-Object {{ Set-NetAdapterAdvancedProperty -Name $_.Name -DisplayName 'Wake on Magic Packet' -DisplayValue 'Enabled' -ErrorAction SilentlyContinue; Enable-NetAdapterPowerManagement -Name $_.Name -WakeOnMagicPacket -ErrorAction SilentlyContinue; powercfg /deviceenablewake $_.InterfaceDescription 2>$null }"""; Flags: runhidden waituntilterminated
; Install and start the service
Filename: "{app}\SilentPowerAgent.exe"; Parameters: "--install"; Flags: runhidden waituntilterminated
; Show the pairing QR code
Filename: "{app}\SilentPowerAgent.exe"; Parameters: "--pair"; Flags: runhidden nowait postinstall; Description: "Show the pairing QR code"

[UninstallRun]
Filename: "{app}\SilentPowerAgent.exe"; Parameters: "--uninstall"; Flags: runhidden waituntilterminated; RunOnceId: "RemoveService"
Filename: "{sys}\netsh.exe"; Parameters: "advfirewall firewall delete rule name=""SilentPower Agent"""; Flags: runhidden waituntilterminated; RunOnceId: "RemoveFirewall"

[UninstallDelete]
Type: filesandordirs; Name: "{commonappdata}\SilentPowerAgent"
