; Per-user install: no administrator needed, no "for whom?" page.
!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend

; Without a rule, Windows shows its firewall question on top of Jarvis at the first call.
; Jarvis only talks to itself on this PC, so incoming connections are blocked.
; This asks for administrator rights once; refusing only brings the question back.
!macro customInstall
  ${IfNot} ${Silent}
    InitPluginsDir
    FileOpen $0 "$PLUGINSDIR\firewall.txt" w
    FileWrite $0 'advfirewall firewall add rule name="Jarvis" dir=in action=block program="$INSTDIR\Jarvis.exe"$\r$\n'
    FileWrite $0 'advfirewall firewall add rule name="Jarvis" dir=in action=block program="$INSTDIR\resources\livekit-server.exe"$\r$\n'
    FileWrite $0 'advfirewall firewall add rule name="Jarvis" dir=in action=block program="$INSTDIR\resources\python\python.exe"$\r$\n'
    FileClose $0
    ExecShellWait "runas" "$SYSDIR\netsh.exe" '-f "$PLUGINSDIR\firewall.txt"' SW_HIDE
    ClearErrors
  ${EndIf}
!macroend
