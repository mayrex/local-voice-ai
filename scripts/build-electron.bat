@echo off
echo [1/4] Building frontend...
call pnpm --dir frontend build
if errorlevel 1 (echo Frontend build failed & exit /b 1)

echo [2/4] Installing Electron dependencies...
cd electron
call npm install
cd ..

echo [3/4] Checking for Python embeddable bundle...
if not exist "electron\python\python.exe" (
  echo WARNING: electron\python\python.exe not found.
  echo Download CPython 3.11 embeddable from https://www.python.org/downloads/windows/
  echo Extract to electron\python\, then run: electron\python\python.exe get-pip.py
  echo Then: electron\python\python.exe -m pip install -r requirements.txt --target electron\python\Lib\site-packages
  echo Skipping actual build since Python bundle is not ready.
  exit /b 0
)

echo [4/4] Building Electron app...
cd electron && npm run build -- --win && cd ..

echo Done. Installer in dist\
