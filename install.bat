@echo off
setlocal EnableDelayedExpansion

echo.
echo  Jarvis - Installazione dipendenze (Windows nativo)
echo  ====================================================
echo.

REM --- Verifica Python 3.11+ ---
python --version >nul 2>&1
if errorlevel 1 (
    echo [ERRORE] Python non trovato. Installa Python 3.11+ da https://python.org
    pause
    exit /b 1
)
for /f "tokens=2 delims= " %%v in ('python --version 2^>^&1') do set PYVER=%%v
echo [OK] Python %PYVER% trovato.

REM --- Installa uv se non presente ---
where uv >nul 2>&1
if errorlevel 1 (
    echo [INFO] uv non trovato. Installazione in corso...
    pip install uv --quiet
    if errorlevel 1 (
        echo [ERRORE] Impossibile installare uv tramite pip.
        pause
        exit /b 1
    )
    echo [OK] uv installato.
) else (
    echo [OK] uv gia' presente.
)

REM --- Sincronizza dipendenze (senza ML pesante - non necessarie con Gemini Live) ---
echo.
echo [INFO] Installazione dipendenze Python (senza ML, usando Gemini Live)...
uv sync --extra dev
if errorlevel 1 (
    echo [ERRORE] uv sync fallito.
    pause
    exit /b 1
)
echo [OK] Dipendenze Python installate.

REM --- Installa browser Playwright ---
echo.
echo [INFO] Installazione Chromium per Playwright...
.venv\Scripts\python -m playwright install chromium
if errorlevel 1 (
    echo [AVVISO] Installazione Chromium fallita. Prova manualmente:
    echo   .venv\Scripts\python -m playwright install chromium
) else (
    echo [OK] Chromium installato.
)

REM --- Verifica livekit-server ---
echo.
where livekit-server >nul 2>&1
if errorlevel 1 (
    if exist "livekit-server.exe" (
        echo [OK] livekit-server.exe trovato nella directory corrente.
    ) else (
        echo [AVVISO] livekit-server non trovato nel PATH.
        echo.
        echo   Scarica livekit-server per Windows da:
        echo   https://github.com/livekit/livekit/releases
        echo.
        echo   Poi scegli UNA delle seguenti opzioni:
        echo   1) Copia livekit-server.exe in questa cartella
        echo   2) Aggiungi la sua cartella al PATH di sistema
        echo   3) Usa LiveKit Cloud (imposta LIVEKIT_URL in .env.local e aggiungi MANAGE_LIVEKIT=0)
    )
) else (
    echo [OK] livekit-server trovato nel PATH.
)

REM --- Verifica .env.local ---
echo.
if not exist ".env.local" (
    echo [AVVISO] .env.local non trovato.
    echo   Crea il file .env.local con almeno:
    echo     GOOGLE_API_KEY=la_tua_chiave_api_gemini
    echo.
    echo   Ottieni la chiave su: https://aistudio.google.com/app/apikey
) else (
    findstr /i "GOOGLE_API_KEY" .env.local >nul 2>&1
    if errorlevel 1 (
        echo [AVVISO] GOOGLE_API_KEY non trovato in .env.local
        echo   Aggiungi: GOOGLE_API_KEY=la_tua_chiave_api_gemini
    ) else (
        echo [OK] GOOGLE_API_KEY trovato in .env.local.
    )
)

echo.
echo  ====================================================
echo  Installazione completata.
echo  Avvia Jarvis con:  start_jarvis.bat
echo  ====================================================
echo.
pause
