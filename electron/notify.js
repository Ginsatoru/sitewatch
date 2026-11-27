// Desktop notifications and alert sounds
const { Notification, BrowserWindow } = require('electron');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs');
const db = require('./db');
const { asset, unpacked } = require('./paths');

const DEFAULT_SOUNDS = { down: unpacked('sounds/down.wav'), up: unpacked('sounds/up.wav') };

// Keep notifications referenced (also after they move to the Action Center) so a click reaches
// this running app. If one is garbage collected, Windows relaunches the program instead.
const live = [];
function show(options, onClick) {
  const n = new Notification(options);
  live.push(n);
  if (live.length > 50) live.shift();
  n.on('click', () => { if (onClick) onClick(); });
  n.show();
}

function formatDuration(ms) {
  const s = Math.round(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${s % 60}s`;
  return `${s}s`;
}

// Audio runs in a short-lived hidden window (works even while the dashboard is closed)
async function inAudioWindow(script) {
  const win = new BrowserWindow({
    show: false, width: 1, height: 1,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false },
  });
  try {
    await win.loadFile(path.join(__dirname, 'audio.html'));
    return await win.webContents.executeJavaScript(script);
  } catch (err) {
    console.error('Audio failed', err);
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
}

async function playSound(file) {
  if (!file || !fs.existsSync(file)) return;
  await inAudioWindow(`play(${JSON.stringify(pathToFileURL(file).href)}, ${JSON.stringify(db.settings.get().soundOutput)})`);
}

const listOutputs = async () => (await inAudioWindow('outputs()')) || [];

function soundFor(type, s = db.settings.get()) {
  const custom = type === 'down' ? s.soundDown : s.soundUp;
  return custom && fs.existsSync(custom) ? custom : DEFAULT_SOUNDS[type];
}

function alert({ type, monitor, reason, duration }, onClick) {
  const s = db.settings.get();
  const reminder = type === 'reminder'; // nobody on the team has picked the incident up yet
  if (reminder) type = 'down';
  if (s.notifications && Notification.isSupported()) {
    const down = type === 'down';
    show({
      title: reminder ? `Nobody is on ${monitor.name} yet` : down ? `${monitor.name} is down` : `${monitor.name} is back online`,
      body: down ? `${monitor.url}\n${reason || 'Unknown error'}` : `${monitor.url}\nDown for ${formatDuration(duration)}`,
      icon: asset(down ? 'tray-alert.png' : 'icon.png'),
      silent: s.sounds, // our own sound replaces the default chime
    }, onClick);
  }
  if (s.sounds) playSound(soundFor(type, s));
}

// General notification (WordPress manager events). Errors use the down sound, successes the recovery sound.
function message({ level, title, body }, onClick) {
  const s = db.settings.get();
  const error = level === 'error';
  if (s.notifications && Notification.isSupported()) {
    show({ title, body, icon: asset(error ? 'tray-alert.png' : 'icon.png'), silent: s.sounds }, onClick);
  }
  if (s.sounds) playSound(soundFor(error ? 'down' : 'up', s));
}

// Silent popup, e.g. "Gin is looking into fishingandshooting.com.au"
function quiet({ title, body }, onClick) {
  if (db.settings.get().notifications && Notification.isSupported()) show({ title, body, icon: asset('icon.png'), silent: true }, onClick);
}

module.exports = { alert, message, quiet, playSound, soundFor, listOutputs };