'use strict';

const { app, BrowserWindow, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const http = require('http');
const os = require('os');

let splashWindow = null;
let mainWindow = null;
let pythonProcess = null;

// ---------------------------------------------------------------------------
// 1. SPLASH WINDOW
// ---------------------------------------------------------------------------
function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: 400,
    height: 300,
    center: true,
    frame: false,
    backgroundColor: '#0a0a0f',
    resizable: false,
    skipTaskbar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  const splashHtml = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    background: #0a0a0f;
    color: #ffffff;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: 100vh;
    user-select: none;
    -webkit-app-region: drag;
  }
  h1 {
    font-size: 48px;
    font-weight: 300;
    letter-spacing: 12px;
    text-transform: uppercase;
    color: #8b5cf6;
    margin-bottom: 20px;
  }
  .dots {
    font-size: 18px;
    color: rgba(255,255,255,0.5);
    letter-spacing: 4px;
  }
</style>
</head>
<body>
<h1>Jarvis</h1>
<div class="dots" id="dots">...</div>
<script>
  let count = 0;
  setInterval(() => {
    count = (count + 1) % 4;
    document.getElementById('dots').textContent = '.'.repeat(count + 1);
  }, 400);
</script>
</body>
</html>`;

  splashWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(splashHtml));
}

// ---------------------------------------------------------------------------
// 2. PYTHON PATH
// ---------------------------------------------------------------------------
function getPythonPath() {
  const isPackaged = app.isPackaged;
  if (isPackaged) {
    return path.join(process.resourcesPath, 'python', 'python.exe');
  }
  return process.env.PYTHON_PATH || 'python';
}

// ---------------------------------------------------------------------------
// 3. FIRST-RUN SEED COPY
// ---------------------------------------------------------------------------
function runFirstRunSeedCopy() {
  const jarvisDir = path.join(os.homedir(), '.jarvis');

  try {
    fs.mkdirSync(jarvisDir, { recursive: true });
  } catch (e) {
    console.error('Failed to create jarvis dir:', e.message);
    return;
  }

  const seedBase = app.isPackaged
    ? path.join(process.resourcesPath, 'seed')
    : path.join(__dirname, 'seed');

  // Copy brain.db if it doesn't exist yet
  const targetDb = path.join(jarvisDir, 'brain.db');
  const sourceDb = path.join(seedBase, 'brain.db');
  if (!fs.existsSync(targetDb) && fs.existsSync(sourceDb)) {
    try {
      fs.cpSync(sourceDb, targetDb, { recursive: true });
      console.log('Seed brain.db copied to', targetDb);
    } catch (e) {
      console.error('Failed to copy seed brain.db:', e.message);
    }
  }

  // Copy scrapbook/ if it doesn't exist yet
  const targetScrapbook = path.join(jarvisDir, 'scrapbook');
  const sourceScrapbook = path.join(seedBase, 'scrapbook');
  if (!fs.existsSync(targetScrapbook) && fs.existsSync(sourceScrapbook)) {
    try {
      fs.cpSync(sourceScrapbook, targetScrapbook, { recursive: true });
      console.log('Seed scrapbook copied to', targetScrapbook);
    } catch (e) {
      console.error('Failed to copy seed scrapbook:', e.message);
    }
  }
}

// ---------------------------------------------------------------------------
// 4. SPAWN PYTHON
// ---------------------------------------------------------------------------
function spawnPython() {
  const pythonPath = getPythonPath();
  const cwd = app.isPackaged
    ? process.resourcesPath
    : path.join(__dirname, '..');

  const env = {
    ...process.env,
    FRONTEND_DIR: path.join(cwd, 'frontend', 'out'),
    MANAGE_LLAMA: '0',
    MANAGE_STT: '0',
    MANAGE_TTS: '0',
  };

  const cmd = `"${pythonPath}" -m local_voice_ai serve`;
  console.log('Spawning Python:', cmd, 'in', cwd);

  pythonProcess = spawn(cmd, [], { cwd, env, shell: true });

  pythonProcess.stdout.on('data', (data) => {
    process.stdout.write('[python] ' + data.toString());
  });

  pythonProcess.stderr.on('data', (data) => {
    process.stderr.write('[python] ' + data.toString());
  });

  pythonProcess.on('error', (err) => {
    console.error('Python process error:', err.message);
  });

  pythonProcess.on('exit', (code, signal) => {
    console.log(`Python process exited with code=${code} signal=${signal}`);
  });
}

// ---------------------------------------------------------------------------
// 5. HEALTH CHECK
// ---------------------------------------------------------------------------
function waitForReady(timeoutMs, onReady, onTimeout) {
  const startTime = Date.now();
  const interval = 500;

  function check() {
    if (Date.now() - startTime > timeoutMs) {
      onTimeout();
      return;
    }

    const req = http.get('http://localhost:8080/api/status', (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        if (res.statusCode === 200 || body.includes('"ready":true')) {
          onReady();
        } else {
          setTimeout(check, interval);
        }
      });
    });

    req.on('error', () => {
      setTimeout(check, interval);
    });

    req.setTimeout(400, () => {
      req.destroy();
      setTimeout(check, interval);
    });
  }

  check();
}

// ---------------------------------------------------------------------------
// 6. MAIN WINDOW
// ---------------------------------------------------------------------------
function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    backgroundColor: '#0a0a0f',
    title: 'Jarvis',
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  mainWindow.loadURL('http://localhost:8080');

  mainWindow.once('ready-to-show', () => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close();
      splashWindow = null;
    }
    mainWindow.show();
  });

  // Open external links in default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ---------------------------------------------------------------------------
// APP LIFECYCLE
// ---------------------------------------------------------------------------
app.whenReady().then(() => {
  createSplashWindow();
  runFirstRunSeedCopy();
  spawnPython();

  waitForReady(
    60000,
    () => {
      // Ready — open main window
      createMainWindow();
    },
    () => {
      // Timeout
      dialog.showErrorBox(
        'Jarvis startup failed',
        'The backend did not respond within 60 seconds.\n\nCheck that GOOGLE_API_KEY is set in ~/.jarvis/.env.local and try again.'
      );
      app.quit();
    }
  );
});

// ---------------------------------------------------------------------------
// 7. CLEANUP
// ---------------------------------------------------------------------------
function killPython() {
  if (pythonProcess && !pythonProcess.killed) {
    console.log('Killing Python process...');
    try {
      process.platform === 'win32'
        ? spawn('taskkill', ['/F', '/T', '/PID', String(pythonProcess.pid)])
        : pythonProcess.kill('SIGTERM');
    } catch (e) {
      console.error('Failed to kill python process:', e.message);
    }
    pythonProcess = null;
  }
}

app.on('window-all-closed', () => {
  killPython();
  app.quit();
});

app.on('before-quit', () => {
  killPython();
});
