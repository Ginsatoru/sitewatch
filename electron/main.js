const { app, BrowserWindow, shell, nativeTheme, safeStorage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const db = require('./db');
const team = require('./team');
const updater = require('./updater');
const tray = require('./tray');
const ipc = require('./ipc');
const notify = require('./notify');
const { asset } = require('./paths');
const wpStore = require('./wp/store');
const wpIpc = require('./wp/ipc');

const isDev = process.argv.includes('--dev');
const DEV_URL = 'http://localhost:5173';
let win = null;
let quitting = false;

// Agent keys are encrypted with Windows DPAPI (tied to this Windows user)
const cipher = {
  encrypt(text) {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Secure storage is not available on this computer');
    return safeStorage.encryptString(text).toString('base64');
  },
  decrypt: (b64) => safeStorage.decryptString(Buffer.from(b64, 'base64')),
};

// Everything the app writes (database, settings, sounds, encryption key, cache) lives in C:\SiteWatch
const DATA_DIR = path.join(`${process.env.SystemDrive || 'C:'}\\`, 'SiteWatch');

// One-time move from the old %APPDATA%\SiteWatch folder. The old folder is left in place as a backup.
function migrateData(from, to) {
  if (fs.existsSync(path.join(to, 'sitewatch.db')) || !fs.existsSync(path.join(from, 'sitewatch.db'))) return;
  fs.mkdirSync(to, { recursive: true });
  // "Local State" holds the key that decrypts saved WordPress agent keys
  for (const f of ['sitewatch.db', 'sitewatch.db-wal', 'sitewatch.db-shm', 'Local State']) {
    if (fs.existsSync(path.join(from, f))) fs.copyFileSync(path.join(from, f), path.join(to, f));
  }
  if (fs.existsSync(path.join(from, 'sounds'))) fs.cpSync(path.join(from, 'sounds'), path.join(to, 'sounds'), { recursive: true });
}

if (process.platform === 'win32') {
  try { migrateData(app.getPath('userData'), DATA_DIR); } catch (err) { console.error('Data move failed', err); }
  app.setPath('userData', DATA_DIR);
  app.setPath('crashDumps', path.join(DATA_DIR, 'crashes'));
  app.setAppLogsPath(path.join(DATA_DIR, 'logs'));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // Required for Windows notifications and taskbar icon. Dev mode uses its own id so Windows
  // never links the installed app's id to electron.exe (which shows the Electron icon).
  app.setAppUserModelId(app.isPackaged ? 'com.aaapos.sitewatch' : 'com.aaapos.sitewatch.dev');
  app.on('second-instance', () => showWindow());
  app.whenReady().then(boot);
}

function boot() {
  db.init(path.join(app.getPath('userData'), 'sitewatch.db'));
  // Custom sounds saved under the old data folder now live in the new one
  for (const k of ['soundDown', 'soundUp']) {
    const file = db.settings.get()[k];
    const moved = file && path.join(app.getPath('userData'), 'sounds', path.basename(file));
    if (file && !fs.existsSync(file) && fs.existsSync(moved)) db.settings.set({ [k]: moved });
  }
  const s = db.settings.get();
  nativeTheme.themeSource = s.theme;
  ipc.register({ onSettings: (next) => { nativeTheme.themeSource = next.theme; }, quitForUpdate: () => { quitting = true; } });
  ipc.applyStartup(s.startup);

  tray.create(trayActions);
  // Websites are checked by the team server; this app shows the shared state and raises alerts
  team.on('change', broadcast);
  team.on('alert', (a) => notify.alert(a, () => showWindow('overview')));
  team.on('ack', (a) => {
    if (a.by === team.me()?.name) return; // your own change needs no popup
    const text = { investigating: 'is looking into', contacted: 'contacted the customer about', open: 'stopped working on' }[a.status];
    notify.quiet({ title: `${a.by} ${text} ${a.monitor.name}`, body: a.note || a.monitor.url }, () => showWindow('overview'));
  });
  team.start();
  broadcast();

  updater.on('change', (u) => { if (win && !win.isDestroyed()) win.webContents.send('update:status', u); });
  updater.start();

  // WordPress runs on the team server; the local store is only kept to import this PC's old sites once
  wpStore.init(db.raw(), cipher);
  wpIpc.register();
  team.on('change', broadcastWp);
  team.on('wp', (e) => {
    if (e.level === 'error') notify.message(e, () => showWindow('wordpress')); // successes stay silent: shown in the app only
    if (win && !win.isDestroyed()) win.webContents.send('wp:event', e);
  });

  // Launched by Windows at login: stay in the tray
  if (!process.argv.includes('--hidden')) showWindow();
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 980, minHeight: 640,
    show: false, title: 'SiteWatch', icon: asset(process.platform === 'win32' ? 'icon.ico' : 'icon.png'), autoHideMenuBar: true,
    backgroundColor: db.settings.get().theme === 'light' ? '#e9e9eb' : '#000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true, devTools: false,
    },
  });
  win.removeMenu();
  if (isDev) win.webContents.session.clearCache().then(() => win.loadURL(DEV_URL)); // dev only: fresh cache
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));

  // External links open in the browser; the app window never navigates away
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(DEV_URL)) e.preventDefault(); });

  win.once('ready-to-show', () => win.show());
  win.on('show', () => updater.check()); // opening the window checks for a new version straight away
  win.on('close', (e) => {
    // Closing the dashboard keeps monitoring running in the tray
    if (!quitting && db.settings.get().tray) { e.preventDefault(); win.hide(); }
  });
  win.on('closed', () => { win = null; });
}

function showWindow(page) {
  if (!win) createWindow();
  else { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
  if (page) {
    const send = () => win.webContents.send('navigate', page);
    win.webContents.isLoading() ? win.webContents.once('did-finish-load', send) : send();
  }
}

let pending;
function broadcast() {
  clearTimeout(pending);
  pending = setTimeout(() => {
    const summary = team.summary();
    tray.update(summary, trayActions);
    if (win && !win.isDestroyed()) win.webContents.send('state:changed', summary);
  }, 150);
}

let pendingWp;
function broadcastWp() {
  clearTimeout(pendingWp);
  pendingWp = setTimeout(() => {
    if (win && !win.isDestroyed()) win.webContents.send('wp:changed', team.state?.wp || null);
  }, 200);
}

function quit() {
  quitting = true;
  app.quit();
}

const trayActions = {
  open: () => showWindow(),
  status: () => showWindow('overview'),
  pauseAll: () => team.api('POST', '/pause-all').then(() => team.refresh()).catch(() => {}),
  resumeAll: () => team.api('POST', '/resume-all').then(() => team.refresh()).catch(() => {}),
  quit,
};

app.on('before-quit', () => { quitting = true; });
app.on('will-quit', () => {
  team.stop();
  db.close();
});
// With "keep running in tray" off, closing the window ends the app
app.on('window-all-closed', () => { if (!db.settings.get().tray) quit(); });