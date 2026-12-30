// IPC handlers. All renderer input is validated here before it reaches the engine or database.
const { ipcMain, dialog, BrowserWindow, app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const db = require('./db');
const team = require('./team');
const logos = require('./logos');
const wpStore = require('./wp/store');
const { playSound, soundFor, listOutputs } = require('./notify');

const METHODS = ['GET', 'HEAD', 'POST'];
const STATUS_RE = /^\s*\d{3}(\s*-\s*\d{3})?(\s*,\s*\d{3}(\s*-\s*\d{3})?)*\s*$/;

const int = (v, min, max, label) => {
  const x = Number(v);
  if (!Number.isInteger(x) || x < min || x > max) throw new Error(`${label} must be between ${min} and ${max}`);
  return x;
};

function cleanMonitor(m = {}) {
  let url = String(m.url || '').trim();
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  let parsed;
  try { parsed = new URL(url); } catch { throw new Error('Enter a valid website URL'); }
  if (!['http:', 'https:'].includes(parsed.protocol) || (!parsed.hostname.includes('.') && parsed.hostname !== 'localhost')) {
    throw new Error('Enter a valid http or https URL');
  }
  const name = String(m.name || '').trim() || parsed.hostname.replace(/^www\./, '');
  if (name.length > 100) throw new Error('Name must be 100 characters or fewer');
  const method = String(m.method || 'GET').toUpperCase();
  if (!METHODS.includes(method)) throw new Error('Unsupported request method');
  const expected = String(m.expected || '200-299').replace(/\s+/g, '');
  if (!STATUS_RE.test(expected)) throw new Error('Expected status codes look like 200-299 or 200,301');
  return {
    name, url: parsed.href, method, expected,
    interval: int(m.interval, 10, 86400, 'Check interval'),
    timeout: int(m.timeout, 1, 120, 'Timeout'),
  };
}

function cleanSettings(p = {}) {
  const out = {};
  if ('interval' in p) out.interval = int(p.interval, 10, 86400, 'Default interval');
  if ('timeout' in p) out.timeout = int(p.timeout, 1, 120, 'Timeout');
  if ('threshold' in p) out.threshold = int(p.threshold, 1, 20, 'Failure threshold');
  if ('retention' in p) out.retention = int(p.retention, 1, 365, 'History retention');
  for (const k of ['notifications', 'sounds', 'startup', 'tray']) if (k in p) out[k] = !!p[k];
  if ('theme' in p) out.theme = p.theme === 'light' ? 'light' : 'dark';
  if ('soundOutput' in p) out.soundOutput = typeof p.soundOutput === 'string' ? p.soundOutput.slice(0, 200) : '';
  for (const k of ['soundDown', 'soundUp']) if (k in p) out[k] = typeof p[k] === 'string' ? p[k] : '';
  return out;
}

function applyStartup(enabled) {
  if (!app.isPackaged) return; // in development this would register electron.exe itself
  app.setLoginItemSettings({ openAtLogin: enabled, args: ['--hidden'] });
}

function handle(channel, fn) {
  ipcMain.handle(channel, async (_e, ...args) => {
    try { return { data: await fn(...args) }; } catch (err) { return { error: err.message }; }
  });
}

// Settings shared by the whole team live on the server; everything else is personal to this PC
const TEAM_KEYS = ['interval', 'timeout', 'threshold', 'retention', 'remindAfter'];

function register({ onSettings, quitForUpdate = () => {} }) {
  const id = (v) => int(v, 1, Number.MAX_SAFE_INTEGER, 'Monitor id');
  // Changes go to the team server; the refreshed state then reaches every app
  const send = async (method, p, body) => {
    const data = await team.api(method, p, body);
    await team.refresh();
    return data;
  };

  handle('monitors:list', () => team.state?.monitors || []);
  handle('monitors:add', (m) => send('POST', '/monitors', cleanMonitor(m)));
  handle('monitors:update', (mid, m) => send('PUT', `/monitors/${id(mid)}`, cleanMonitor(m)));
  handle('monitors:remove', (mid) => send('DELETE', `/monitors/${id(mid)}`));
  handle('monitors:pause', (mid) => send('POST', `/monitors/${id(mid)}/pause`));
  handle('monitors:resume', (mid) => send('POST', `/monitors/${id(mid)}/resume`));
  handle('monitors:check', (mid) => send('POST', `/monitors/${id(mid)}/check`));
  handle('monitors:history', (mid) => team.api('GET', `/monitors/${id(mid)}/history`));

  handle('incidents:list', (f = {}) => {
    const q = new URLSearchParams();
    if (f.monitorId) q.set('monitorId', id(f.monitorId));
    if (['ongoing', 'resolved'].includes(f.status)) q.set('status', f.status);
    return team.api('GET', `/incidents?${q}`);
  });

  handle('settings:get', () => ({ ...db.settings.get(), ...(team.state?.settings || {}) }));
  handle('settings:set', async (patch = {}) => {
    const shared = Object.fromEntries(Object.entries(patch).filter(([k]) => TEAM_KEYS.includes(k)));
    if (Object.keys(shared).length) await send('PUT', '/settings', shared);
    const clean = cleanSettings(patch);
    const s = db.settings.set(clean);
    if ('startup' in clean) applyStartup(s.startup);
    onSettings(s);
    return { ...s, ...(team.state?.settings || {}) };
  });
  // The chosen file is copied into app data so moving or deleting the original doesn't break the alert
  handle('settings:pickSound', async (type) => {
    if (!['down', 'up'].includes(type)) throw new Error('Invalid sound type');
    const r = await dialog.showOpenDialog(BrowserWindow.getFocusedWindow(), {
      title: 'Choose a notification sound',
      filters: [{ name: 'WAV audio', extensions: ['wav'] }],
      properties: ['openFile'],
    });
    if (r.canceled) return null;
    const dir = path.join(app.getPath('userData'), 'sounds');
    fs.mkdirSync(dir, { recursive: true });
    for (const f of fs.readdirSync(dir)) if (f.startsWith(`${type}-`)) fs.rmSync(path.join(dir, f), { force: true });
    const dest = path.join(dir, `${type}-${path.basename(r.filePaths[0])}`);
    fs.copyFileSync(r.filePaths[0], dest);
    return dest;
  });
  handle('settings:outputs', () => listOutputs());
  handle('settings:testSound', (type) => playSound(soundFor(type === 'up' ? 'up' : 'down')));

  handle('status:get', () => team.summary());
  handle('update:status', () => require('./updater').status);
  handle('update:check', () => require('./updater').check());
  handle('update:install', () => { quitForUpdate(); require('./updater').install(); });
  handle('engine:pauseAll', () => send('POST', '/pause-all'));
  handle('engine:resumeAll', () => send('POST', '/resume-all'));

  // ---- Team
  handle('team:status', () => ({
    joined: team.joined,
    connected: team.connected,
    loaded: !!team.state, // first data from the server has arrived
    me: team.me(),
    admin: team.isAdmin(),
    members: team.state?.members || [],
    localMonitors: db.monitors.list().length,
    localSites: wpStore.sites.list().length,
    imported: db.settings.get().teamImported,
  }));
  handle('team:login', ({ email, password } = {}) => {
    if (!String(email || '').trim() || !password) throw new Error('Enter your email and password');
    return team.login(String(email).trim(), String(password));
  });
  handle('team:logout', () => team.logout());
  handle('team:rename', async (name) => {
    const r = await send('PUT', '/me', { name: String(name || '').trim() });
    db.settings.set({ teamName: r.name });
    return r;
  });
  handle('team:password', ({ current, password } = {}) => team.api('PUT', '/me', { current, password }));
  handle('team:avatar', (uid) => team.api('GET', `/users/${id(uid)}/avatar`));
  handle('team:setAvatar', (image) => send('PUT', '/me/avatar', { image: image || null }));
  // Accounts (the server only allows admins)
  handle('team:users', () => team.api('GET', '/users'));
  handle('team:addUser', (u) => send('POST', '/users', u));
  handle('team:updateUser', (uid, u) => send('PUT', `/users/${id(uid)}`, u));
  handle('team:removeUser', (uid) => send('DELETE', `/users/${id(uid)}`));
  handle('team:ack', ({ incidentId, status, note } = {}) => send('POST', `/incidents/${id(incidentId)}/ack`, { status, note }));
  handle('team:note', ({ incidentId, note } = {}) => send('POST', `/incidents/${id(incidentId)}/note`, { note }));
  handle('team:logo', (url) => logos.get(String(url || ''), (u) => team.api('GET', `/logo?url=${encodeURIComponent(u)}`)));
  handle('team:events', (incidentId) => team.api('GET', `/incidents/${id(incidentId)}/events`));
  handle('team:log', (incidentId) => team.api('GET', `/incidents/${id(incidentId)}/log`));
  handle('team:readLog', (incidentId) => team.api('POST', `/incidents/${id(incidentId)}/log`));
  // One-time copy of this PC's old local monitors to the team (URLs already shared are skipped)
  handle('team:import', async () => {
    const monitors = db.monitors.list().map(({ name, url, method, interval, timeout, expected }) => ({ name, url, method, interval, timeout, expected }));
    const r = await send('POST', '/monitors/import', { monitors });
    db.settings.set({ teamImported: true });
    return r;
  });
  handle('team:skipImport', () => { db.settings.set({ teamImported: true }); });
}

module.exports = { register, applyStartup, cleanMonitor };