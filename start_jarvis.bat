@echo off
setlocal EnableDelayedExpansion

echo.
echo  Jarvis - Avvio nativo Windows
echo  ================================
echo.

REM --- Verifica ambiente virtuale ---
if not exist ".venv\Scripts\activate.bat" (
    echo [ERRORE] Ambiente virtuale non trovato.
    echo   Esegui prima: install.bat
    pause
    exit /b 1
)

REM --- Verifica .env.local con GOOGLE_API_KEY ---
if not exist ".env.local" (
    echo [ERRORE] .env.local non trovato.
    echo   Crea il file .env.local con:
    echo     GOOGLE_API_KEY=la_tua_chiave_api_gemini
    echo.
    echo   Ottieni la chiave su: https://aistudio.google.com/app/apikey
    pause
    exit /b 1
)
findstr /i "GOOGLE_API_KEY" .env.local >nul 2>&1
if errorlevel 1 (
    echo [ERRORE] GOOGLE_API_KEY non trovato in .env.local
    echo   Aggiungi: GOOGLE_API_KEY=la_tua_chiave_api_gemini
    pause
    exit /b 1
)

REM --- Verifica livekit-server ---
set LIVEKIT_BIN=
if exist "%~dp0livekit-server.exe" (
    set LIVEKIT_BIN=%~dp0livekit-server.exe
    echo [OK] livekit-server.exe trovato nella cartella del progetto.
    goto livekit_found
)
where livekit-server >nul 2>&1
if not errorlevel 1 (
    echo [OK] livekit-server trovato nel PATH.
    goto livekit_found
)
echo [AVVISO] livekit-server non trovato.
echo   Il supervisor non potra' avviare LiveKit.
echo.
echo   Opzioni:
echo   1) Scarica livekit-server.exe da https://github.com/livekit/livekit/releases
echo      e mettilo in questa cartella.
echo   2) Usa LiveKit Cloud: aggiungi in .env.local
echo        LIVEKIT_URL=wss://tuo-progetto.livekit.cloud
echo        MANAGE_LIVEKIT=0
echo.
echo   Premi un tasto per continuare comunque oppure Ctrl+C per uscire.
pause
:livekit_found

REM --- Libera le porte se gia' occupate da un'istanza precedente ---
echo [INFO] Verifica e pulizia porte 8080, 7880, 8081...
.venv\Scripts\python "%~dp0_cleanup_ports.py"

REM --- Attiva il virtual environment ---
call .venv\Scripts\activate.bat

REM ==========================================================================
REM  Configurazione servizi: skip llama/STT/TTS perche' usiamo Gemini Live
REM  (Gemini gestisce LLM + STT + TTS — i servizi locali non servono)
REM ==========================================================================
set MANAGE_LLAMA=0
set MANAGE_STT=0
set MANAGE_TTS=0

REM --- Frontend statico (gia' buildato in frontend\out) ---
set FRONTEND_DIR=%~dp0frontend\out

REM --- Browser: visibile sul desktop ---
set JARVIS_BROWSER_HEADLESS=false

REM --- Canale browser (decommenta per usare Chrome o Edge di sistema) ---
REM set JARVIS_BROWSER_CHANNEL=chrome
REM set JARVIS_BROWSER_CHANNEL=msedge

echo [INFO] Avvio Jarvis (modalita' nativa Windows)...
echo [INFO] Il browser si aprira' automaticamente alla prima richiesta vocale.
echo.
echo  Premi Ctrl+C per fermare Jarvis.
echo.

python -m local_voice_ai serve

echo.
echo [INFO] Jarvis si e' fermato.
pause
