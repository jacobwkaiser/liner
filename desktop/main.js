// orbit desktop app. Starts the local orbit server, then shows it in a window.
const { app, BrowserWindow, Menu, dialog, session, shell } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');

let serverProcess = null;
let mainWindow = null;
let quitting = false;

function findFreePort() {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', () => resolve(findFreePort()));
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

// Keep the library in the user's app data folder. Seed files are copied on first run only.
function prepareDataDir() {
  const dataDir = path.join(app.getPath('userData'), 'data');
  const dbFile = path.join(dataDir, 'db.json');
  if (!fs.existsSync(dbFile)) {
    const seedDir = path.join(__dirname, 'seed-data');
    fs.mkdirSync(dataDir, { recursive: true });
    for (const name of ['seed.json', 'audio_manifest.json']) {
      const src = path.join(seedDir, name);
      if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dataDir, name));
    }
    const uploads = path.join(seedDir, 'uploads');
    if (fs.existsSync(uploads)) fs.cpSync(uploads, path.join(dataDir, 'uploads'), { recursive: true });
  }
  return dataDir;
}

function startServer(dataDir, port) {
  const serverDir = path.join(__dirname, 'server');
  serverProcess = spawn(process.execPath, [path.join(serverDir, 'server.js')], {
    cwd: serverDir,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      NODE_ENV: 'production',
      PORT: String(port),
      HOSTNAME: '127.0.0.1',
      ORBIT_DATA_DIR: dataDir,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  serverProcess.stdout.on('data', (chunk) => process.stdout.write(chunk));
  serverProcess.stderr.on('data', (chunk) => process.stderr.write(chunk));
  serverProcess.on('exit', (code) => {
    serverProcess = null;
    if (!quitting) {
      dialog.showErrorBox('orbit', 'The orbit server stopped. Please open orbit again.');
      app.quit();
    }
  });
}

function waitForServer(port, tries = 80) {
  return new Promise((resolve, reject) => {
    const attempt = (left) => {
      const req = http.get(`http://127.0.0.1:${port}/api/library`, (res) => {
        res.resume();
        if (res.statusCode === 200) resolve();
        else if (left > 0) setTimeout(() => attempt(left - 1), 250);
        else reject(new Error(`status ${res.statusCode}`));
      });
      req.on('error', () => {
        if (left > 0) setTimeout(() => attempt(left - 1), 250);
        else reject(new Error('no response'));
      });
      req.setTimeout(1000, () => req.destroy());
    };
    attempt(tries);
  });
}

function allowMediaPermissions() {
  const allowed = ['media', 'clipboard-read', 'clipboard-sanitized-write', 'notifications', 'fullscreen'];
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(allowed.includes(permission));
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => allowed.includes(permission));
}

function createWindow(port) {
  const base = `http://127.0.0.1:${port}`;
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 980,
    minHeight: 640,
    show: false,
    backgroundColor: '#0B0B0D',
    title: 'orbit',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, spellcheck: false },
  });
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(base)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(base)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });
  mainWindow.loadURL(`${base}/`);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    allowMediaPermissions();
    const port = await findFreePort();
    const dataDir = prepareDataDir();
    startServer(dataDir, port);
    try {
      await waitForServer(port);
    } catch {
      dialog.showErrorBox('orbit', 'orbit could not start its local server.');
      app.quit();
      return;
    }
    createWindow(port);
  });

  app.on('window-all-closed', () => app.quit());

  app.on('before-quit', () => {
    quitting = true;
    if (serverProcess) {
      try {
        serverProcess.kill();
      } catch {
        // The server already stopped.
      }
      serverProcess = null;
    }
  });
}
