@echo off
cd /d "%~dp0.."

echo [1/4] Building frontend...
call pnpm --dir frontend build
if errorlevel 1 (echo Frontend build failed & exit /b 1)

echo [2/4] Gathering Python, LiveKit and Chromium...
.venv\Scripts\python scripts\prepare_electron.py
if errorlevel 1 (echo Preparation failed & exit /b 1)

echo [3/4] Installing Electron dependencies...
pushd electron
call npm install
if errorlevel 1 (echo npm install failed & exit /b 1)

echo [4/4] Building Jarvis.exe and the installer...
call npm run build
if errorlevel 1 (echo Electron build failed & exit /b 1)

popd
echo Done. Installer in dist\
