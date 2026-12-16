; PotLuck for Windows: the installer (PotLuck-Setup-<version>.exe).
; Made with Inno Setup, a free open-source installer maker, by GitHub Actions.
; It installs for the current Windows user only, so it never asks for an
; administrator password. It adds PotLuck to the Start menu (and, if ticked,
; the desktop) and to Settings > Apps, where it can be uninstalled.
; The version comes from the build:  iscc /DAppVersion=2.0.0 installer.iss

#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif
#ifndef SourceExe
  #define SourceExe "..\..\out\PotLuck.exe"
#endif

[Setup]
; A fixed id, so a newer installer updates the same PotLuck instead of adding a second one.
AppId={{6F1B2C2E-4A0B-4F7C-9D59-2B8E1D7C5A10}
AppName=PotLuck
AppVersion={#AppVersion}
AppVerName=PotLuck {#AppVersion}
AppPublisher=PotLuck
AppPublisherURL=https://github.com/Lakshmi-Raghavan/potluck
AppSupportURL=https://github.com/Lakshmi-Raghavan/potluck/blob/main/docs/SETUP-GUIDE.md
VersionInfoVersion={#AppVersion}
DefaultDirName={localappdata}\Programs\PotLuck
DefaultGroupName=PotLuck
DisableProgramGroupPage=yes
DisableDirPage=yes
PrivilegesRequired=lowest
OutputDir=..\..\out
OutputBaseFilename=PotLuck-Setup-{#AppVersion}
SetupIconFile=potluck.ico
UninstallDisplayIcon={app}\PotLuck.exe
UninstallDisplayName=PotLuck
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
; Close a running PotLuck before updating it.
CloseApplications=yes

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Put a PotLuck icon on the desktop"; Flags: checkedonce

[Files]
Source: "{#SourceExe}"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\PotLuck"; Filename: "{app}\PotLuck.exe"
Name: "{autodesktop}\PotLuck"; Filename: "{app}\PotLuck.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\PotLuck.exe"; Description: "Open PotLuck now"; Flags: nowait postinstall skipifsilent

; Uninstalling removes the program. Your business data was never on this
; computer (it is in the owner's Google Sheet); the app's settings in
; %LOCALAPPDATA%\PotLuck are kept so a reinstall remembers your business.
