'use strict';

const { app, BrowserWindow, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const dgram = require('dgram');
const net = require('net');
const os = require('os');

let splashWindow = null;
let mainWindow = null;
let pythonProcess = null;
let webPort = 0;
let logFile = '';
let quitTimer;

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
// 4. PORTS
// ---------------------------------------------------------------------------
// The usual port when it is free, otherwise any free one: another program may hold it.
function freePort(preferred, host = '127.0.0.1') {
  const tryPort = (port) =>
    new Promise((resolve) => {
      const server = net.createServer();
      server.once('error', () => resolve(null));
      server.listen(port, host, () => {
        const found = server.address().port;
        server.close(() => resolve(found));
      });
    });
  return tryPort(preferred).then((port) => port || tryPort(0));
}

// LiveKit takes its audio port on each network address of the PC, so each must be free:
// Windows lets the wildcard address be taken even when a single one is busy.
async function freeUdpPort(preferred) {
  const hosts = Object.values(os.networkInterfaces())
    .flat()
    .filter((address) => address.family === 'IPv4')
    .map((address) => address.address);
  const isFree = (port, host) =>
    new Promise((resolve) => {
      const socket = dgram.createSocket('udp4');
      socket.once('error', () => resolve(false));
      socket.bind({ port, address: host, exclusive: true }, () => socket.close(() => resolve(true)));
    });
  for (let port = preferred; port < preferred + 200; port++) {
    const free = await Promise.all(hosts.map((host) => isFree(port, host)));
    if (free.every(Boolean)) return port;
  }
  return preferred;
}

// ---------------------------------------------------------------------------
// 5. SPAWN PYTHON
// ---------------------------------------------------------------------------
async function spawnPython() {
  const pythonPath = getPythonPath();
  const cwd = app.isPackaged ? process.resourcesPath : path.join(__dirname, '..');

  webPort = await freePort(8080);
  const livekitPort = await freePort(7880);

  const env = {
    ...process.env,
    // Loopback only: nothing here is meant for the rest of the network.
    WEB_HOST: '127.0.0.1',
    WEB_PORT: String(webPort),
    LIVEKIT_BIND_HOST: '127.0.0.1',
    LIVEKIT_BIND_PORT: String(livekitPort),
    LIVEKIT_URL: `ws://127.0.0.1:${livekitPort}`,
    LIVEKIT_RTC_PORT: String(await freePort(7881, '0.0.0.0')),
    LIVEKIT_UDP_PORT: String(await freeUdpPort(7882)),
    JARVIS_AGENT_PORT: String(await freePort(8081)),
    JARVIS_BROWSER_HEADLESS: 'false',
    LIVEKIT_BIN: path.join(cwd, 'livekit-server.exe'),
    FRONTEND_DIR: path.join(cwd, 'frontend', 'out'),
    MANAGE_LLAMA: '0',
    MANAGE_STT: '0',
    MANAGE_TTS: '0',
    PYTHONIOENCODING: 'utf-8',
    PYTHONNOUSERSITE: '1',
  };
  // A Python installed on this PC must not reach into the bundled one.
  delete env.PYTHONHOME;
  delete env.PYTHONPATH;
  if (app.isPackaged) env.PLAYWRIGHT_BROWSERS_PATH = path.join(cwd, 'browsers');

  const logDir = path.join(app.getPath('userData'), 'logs');
  fs.mkdirSync(logDir, { recursive: true });
  logFile = path.join(logDir, 'jarvis.log');
  try {
    fs.renameSync(logFile, logFile + '.old');
  } catch {
    // first start
  }
  const log = fs.createWriteStream(logFile);

  pythonProcess = spawn(pythonPath, ['-m', 'local_voice_ai', 'serve'], {
    cwd,
    env,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  pythonProcess.stdout.pipe(log, { end: false });
  pythonProcess.stderr.pipe(log, { end: false });
  pythonProcess.on('error', (err) => {
    log.write(`could not start: ${err.message}\n`);
    pythonProcess = null;
  });
  pythonProcess.on('exit', (code, signal) => {
    log.write(`Python exited with code=${code} signal=${signal}\n`);
    pythonProcess = null;
  });
}

// ---------------------------------------------------------------------------
// 6. HEALTH CHECK
// ---------------------------------------------------------------------------
async function waitForReady(timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (pythonProcess && Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${webPort}/api/status`, {
        signal: AbortSignal.timeout(2000),
      });
      if (res.ok) return true;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  return false;
}

// ---------------------------------------------------------------------------
// 7. MAIN WINDOW
// ---------------------------------------------------------------------------
function createMainWindow() {
  clearTimeout(quitTimer);
  const origin = `http://localhost:${webPort}`;
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 380,
    minHeight: 560,
    backgroundColor: '#0a0a0f',
    title: 'Jarvis',
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });
  // The menu stays for its shortcuts (F11, zoom, reload) but is never drawn.
  mainWindow.setMenuBarVisibility(false);

  mainWindow.loadURL(origin);

  mainWindow.once('ready-to-show', () => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close();
      splashWindow = null;
    }
    mainWindow.maximize();
    mainWindow.show();
  });

  // Links to other sites open in the default browser
  const openOutside = (url) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
  };
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    openOutside(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (new URL(url).origin === origin) return;
    event.preventDefault();
    openOutside(url);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ---------------------------------------------------------------------------
// APP LIFECYCLE
// ---------------------------------------------------------------------------
app.setAppUserModelId('com.jarvis.annalisa');

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    } else if (!splashWindow) {
      createMainWindow();
    }
  });

  app.whenReady().then(async () => {
    createSplashWindow();
    runFirstRunSeedCopy();
    await spawnPython();

    // Generous: on the very first start the antivirus reads every file.
    if (await waitForReady(180000)) {
      createMainWindow();
      return;
    }
    dialog.showErrorBox(
      'Jarvis non è riuscito ad avviarsi',
      `Riavvia il computer e riprova. Se succede ancora, manda a Domenico questo file:\n\n${logFile}`
    );
    app.quit();
  });
}

// ---------------------------------------------------------------------------
// 8. CLEANUP
// ---------------------------------------------------------------------------
// Its LiveKit server and agent end with it (tie_to_this_process in supervisor.py), also if
// this app crashes. Not taskkill /T: that would close the programs Jarvis opened for her too.
function killPython() {
  if (pythonProcess) pythonProcess.kill();
}

// Closing the window ends the call, and Jarvis then saves what he learned from it:
// give him the time, as when only the browser tab was closed. Reopening meanwhile is instant.
app.on('window-all-closed', () => {
  if (!pythonProcess || !webPort) return app.quit();
  quitTimer = setTimeout(() => app.quit(), 20000);
});

app.on('before-quit', killPython);
