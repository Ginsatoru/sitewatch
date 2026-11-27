// Auto update from GitHub Releases (installed app only). New versions download in the background;
// the sidebar then offers "Restart to update".
const { app } = require('electron');
const { EventEmitter } = require('node:events');

const CHECK_EVERY = 5 * 60 * 1000; // a new release is picked up within about 5 minutes

class Updater extends EventEmitter {
  constructor() {
    super();
    this.status = { state: 'idle' }; // idle | downloading | ready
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
    autoUpdater.on('error', (err) => { console.error('Update check failed', err.message); if (this.status.state === 'downloading') this.set({ state: 'idle' }); });
    const check = () => autoUpdater.checkForUpdates().catch(() => {});
    setTimeout(check, 10000);
    this.timer = setInterval(check, CHECK_EVERY);
  }

  set(status) {
    this.status = status;
    this.emit('change', status);
  }

  install() {
    if (this.au && this.status.state === 'ready') this.au.quitAndInstall(true, true); // silent install, reopen
  }
}

module.exports = new Updater();
