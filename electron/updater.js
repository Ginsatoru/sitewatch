// Auto update from GitHub Releases (installed app only). New versions download in the background;
// the sidebar then offers "Restart to update".
const { app } = require('electron');
const { EventEmitter } = require('node:events');

const CHECK_EVERY = 5 * 60 * 1000; // a new release is picked up within about 5 minutes

class Updater extends EventEmitter {
  constructor() {
    super();
    this.status = { state: 'idle', version: app.getVersion() }; // idle | checking | latest | downloading | ready | error
  }

  start() {
    if (!app.isPackaged) return; // dev runs have nothing to update
    const { autoUpdater } = require('electron-updater');
    this.au = autoUpdater;
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('update-available', (i) => this.set({ state: 'downloading', version: i.version, percent: 0 }));
    autoUpdater.on('download-progress', (p) => this.set({ ...this.status, percent: Math.round(p.percent) }));
    autoUpdater.on('update-downloaded', (i) => this.set({ state: 'ready', version: i.version }));
    autoUpdater.on('update-not-available', () => { if (this.status.state === 'checking') this.set({ state: 'latest', version: app.getVersion() }); });
    autoUpdater.on('error', (err) => {
      console.error('Update check failed', err.message);
      if (['checking', 'downloading'].includes(this.status.state)) this.set({ state: 'error', version: app.getVersion(), error: err.message });
    });
    setTimeout(() => this.check(), 10000);
    this.timer = setInterval(() => this.check(), CHECK_EVERY);
  }

  // Also used by the "Check for updates" button and when the window is opened
  check() {
    if (!this.au || ['downloading', 'ready'].includes(this.status.state)) return this.status;
    if (this.lastCheck && Date.now() - this.lastCheck < 15000) return this.status; // avoid hammering GitHub
    this.lastCheck = Date.now();
    this.set({ state: 'checking', version: app.getVersion() });
    this.au.checkForUpdates().catch(() => {});
    return this.status;
  }

  set(status) {
    this.status = { ...status, current: app.getVersion() }; // version = the new release where relevant
    this.emit('change', status);
  }

  install() {
    if (this.au && this.status.state === 'ready') this.au.quitAndInstall(true, true); // silent install, reopen
  }
}

module.exports = new Updater();
