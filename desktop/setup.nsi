Unicode true
RequestExecutionLevel user
!include "MUI2.nsh"
!include "x64.nsh"
Name "Nova"
OutFile "../build/Nova-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\Nova"
SetCompressor /SOLID lzma
SetCompressorDictSize 16
!define MUI_ICON "../build/Nova.ico"
!define MUI_UNICON "../build/Nova.ico"
!define MUI_WELCOMEPAGE_TITLE "Install Nova Desktop"
!define MUI_WELCOMEPAGE_TEXT "Plan your day, save notes and set reminders on this PC.$\r$\n$\r$\nNova installs for your Windows account. The database stays separate from the program files.$\r$\n$\r$\nBefore updating, choose Quit Nova from the system tray."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\Nova.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!define UnKey "Software\Microsoft\Windows\CurrentVersion\Uninstall\XionNova"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_OK "Nova needs 64-bit Windows."
    Abort
  ${EndIf}
FunctionEnd

Section "Nova"
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File /r "..\build\Nova\*.*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortCut "$DESKTOP\Nova.lnk" "$INSTDIR\Nova.exe"
  CreateShortCut "$SMPROGRAMS\Nova.lnk" "$INSTDIR\Nova.exe"
  WriteRegStr HKCU "${UnKey}" "DisplayName" "Nova Desktop"
  WriteRegStr HKCU "${UnKey}" "DisplayVersion" "1.0.0"
  WriteRegStr HKCU "${UnKey}" "Publisher" "xiondevelopment"
  WriteRegStr HKCU "${UnKey}" "DisplayIcon" "$INSTDIR\Nova.exe"
  WriteRegStr HKCU "${UnKey}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${UnKey}" "NoModify" 1
  WriteRegDWORD HKCU "${UnKey}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  IfFileExists "$INSTDIR\Nova.exe" 0 remove
  ClearErrors
  Delete "$INSTDIR\Nova.exe"
  IfErrors 0 remove
  MessageBox MB_OK "Quit Nova from the system tray, then uninstall again."
  Abort
  remove:
  !include "../build/remove.nsh"
  Delete "$DESKTOP\Nova.lnk"
  Delete "$SMPROGRAMS\Nova.lnk"
  DeleteRegKey HKCU "${UnKey}"
  ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "com.xiondevelopment.nova"
  StrCmp $0 '"$INSTDIR\Nova.exe"' 0 +2
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "com.xiondevelopment.nova"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
