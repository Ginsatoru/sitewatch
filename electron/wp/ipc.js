// IPC for the WordPress manager. Sites, updates and the schedule run on the team server; this app only
// sends requests (admin actions are checked by the server) and shows the shared state.
const { ipcMain, dialog, BrowserWindow } = require('electron');
const fs = require('node:fs');
const store = require('./store');
const team = require('../team');
const { asset } = require('../paths');

const id = (v) => {
  const x = Number(v);
  if (!Number.isInteger(x) || x < 1) throw new Error('Invalid site');
  return x;
};

function handle(channel, fn) {
  ipcMain.handle(channel, async (_e, ...args) => {
    try { return { data: await fn(...args) }; } catch (err) { return { error: err.message }; }
  });
}

function register() {
  // Changes go to the server, then the refreshed state reaches every app
  const send = async (method, p, body) => {
    const data = await team.api(method, p, body);
    team.refresh();
    return data;
  };
  const q = (f = {}) => new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();

  handle('wp:sites', () => team.api('GET', '/wp/sites'));
  handle('wp:summary', () => team.state?.wp || null);
  handle('wp:add', (s) => send('POST', '/wp/sites', s));
  handle('wp:update', (sid, s) => send('PUT', `/wp/sites/${id(sid)}`, s));
  handle('wp:probe', (b = {}) => team.api('POST', '/wp/probe', b));
  handle('wp:remove', (sid) => send('DELETE', `/wp/sites/${id(sid)}`));
  handle('wp:test', (sid) => send('POST', `/wp/sites/${id(sid)}/test`));
  handle('wp:updateItems', (b = {}) => send('POST', '/wp/update', b));
  handle('wp:setAuto', ({ siteId, plugins, themes } = {}) => send('POST', `/wp/sites/${id(siteId)}/auto`, { plugins, themes }));
  handle('wp:setExcluded', ({ siteId, key, excluded } = {}) => send('POST', `/wp/sites/${id(siteId)}/excluded`, { key, excluded }));
  handle('wp:jobs', (f = {}) => team.api('GET', `/wp/jobs?${q({ siteId: f.siteId, status: f.status })}`));
  handle('wp:cancel', (jobId) => send('POST', `/wp/jobs/${encodeURIComponent(String(jobId))}/cancel`));
  handle('wp:cancelAll', (f = {}) => send('POST', '/wp/cancel-all', { siteId: f.siteId || null }));
  handle('wp:clearJobs', (f = {}) => send('POST', '/wp/jobs/clear', { siteId: f.siteId || null }));
  handle('wp:runNow', () => send('POST', '/wp/run'));
  handle('wp:schedule', () => team.api('GET', '/wp/schedule'));
  handle('wp:setSchedule', (patch) => send('PUT', '/wp/schedule', patch));
  handle('wp:clearMaintenance', (sid) => send('POST', `/wp/sites/${id(sid)}/maintenance`));

  // Sites this PC managed before the team version: sent once to the server, keys included (over HTTPS)
  handle('wp:localCount', () => store.sites.list().length);
  handle('wp:importLocal', async () => {
    const sites = store.sites.list().map((s) => {
      const secret = store.sites.secret(s.id);
      return { name: s.name, url: secret.url, key: secret.key, auto_plugins: s.auto_plugins, auto_themes: s.auto_themes, excluded: s.excluded };
    });
    return send('POST', '/wp/import', { sites });
  });

  handle('wp:saveAgent', async () => {
    const r = await dialog.showSaveDialog(BrowserWindow.getFocusedWindow(), {
      title: 'Save SiteWatch Agent plugin', defaultPath: 'sitewatch-agent.zip', filters: [{ name: 'ZIP', extensions: ['zip'] }],
    });
    if (r.canceled || !r.filePath) return null;
    fs.copyFileSync(asset('sitewatch-agent.zip'), r.filePath);
    return r.filePath;
  });
}

module.exports = { register };
