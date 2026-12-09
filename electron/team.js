// Team server connection: shared monitors and incidents, with live updates over Server-Sent Events.
// The server checks the websites; this app shows the shared state and raises the alerts.
const { EventEmitter } = require('node:events');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const db = require('./db');

const SERVER = 'https://sitewatch.sandboxaaapos.com.au';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Last state from the server, saved on this PC so the app opens with data straight away
const cacheFile = () => path.join(require('electron').app.getPath('userData'), 'state.json');

// reader.read() with a deadline: the server pings every 25s, so silence means the stream is dead
function readWithin(reader, ms) {
  let timer;
  return Promise.race([
    reader.read().finally(() => clearTimeout(timer)),
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Stream timed out')), ms); }),
  ]);
}

class Team extends EventEmitter {
  constructor() {
    super();
    this.server = SERVER;
    this.state = null;
    this.connected = false;
    this.running = false;
  }

  get token() { return db.settings.get().teamToken; }
  get joined() { return !!this.token; }

  async api(method, path, body) {
    let res;
    try {
      res = await fetch(`${this.server}/api${path}`, {
        method,
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(30000),
        headers: { 'Content-Type': 'application/json', ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}) },
      });
    } catch {
      throw new Error("Can't reach the team server");
    }
    const json = await res.json().catch(() => ({}));
    if (res.status === 401 && this.token) this.signOut();
    if (!res.ok || json.error) throw new Error(json.error || `Team server error (${res.status})`);
    return json.data;
  }

  async login(email, password) {
    let device = db.settings.get().deviceId;
    if (!device) {
      device = crypto.randomUUID();
      db.settings.set({ deviceId: device });
    }
    const r = await this.api('POST', '/login', { email, password, device });
    db.settings.set({ teamToken: r.token, teamName: r.user.name });
    this.start();
    await this.refresh();
    return r.user;
  }

  async logout() {
    try { await this.api('POST', '/logout'); } catch { /* signed out locally anyway */ }
    this.signOut();
  }

  isAdmin() { return this.state?.me?.role === 'admin'; }

  // Signed out by the server (account removed, password reset) or by the user
  signOut() {
    db.settings.set({ teamToken: '' });
    this.stop();
    this.state = null;
    clearTimeout(this.saveTimer);
    this.saveTimer = null;
    fs.rm(cacheFile(), { force: true }, () => {});
    this.emit('change');
  }

  start() {
    if (!this.joined || this.running) return;
    this.running = true;
    this.retry = 0;
    if (!this.state) this.loadCache();
    this.connect();
  }

  // Shows the saved state until the server sends fresh data
  loadCache() {
    try {
      const s = JSON.parse(fs.readFileSync(cacheFile(), 'utf8'));
      if (s.summary) s.summary.checking = [];
      this.state = s;
      this.emit('change');
    } catch { /* nothing saved yet */ }
  }

  // Writes at most every few seconds, through a temp file so a crash can't leave half a file
  saveCache() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      if (!this.state || !this.joined) return;
      const f = cacheFile();
      fs.writeFile(`${f}.tmp`, JSON.stringify(this.state), (err) => { if (!err && this.joined) fs.rename(`${f}.tmp`, f, () => {}); });
    }, 3000);
  }

  stop() {
    this.running = false;
    if (this.abort) this.abort.abort();
    clearTimeout(this.reconnectTimer);
    this.setConnected(false);
  }

  setConnected(value) {
    if (this.connected === value) return;
    this.connected = value;
    this.emit('change');
  }

  async connect() {
    if (!this.running) return;
    this.abort = new AbortController();
    try {
      const res = await fetch(`${this.server}/api/events`, { headers: { Authorization: `Bearer ${this.token}` }, signal: this.abort.signal });
      if (res.status === 401) return this.signOut();
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      this.retry = 0;
      this.setConnected(true);
      const reader = res.body.getReader();
      let buf = '';
      for (;;) {
        const { value, done } = await readWithin(reader, 70000);
        if (done) break;
        buf += Buffer.from(value).toString();
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          this.handle(buf.slice(0, i));
          buf = buf.slice(i + 2);
        }
      }
    } catch { /* dropped: reconnect below */ }
    if (this.abort) this.abort.abort();
    this.setConnected(false);
    if (!this.running) return;
    this.reconnectTimer = setTimeout(() => this.connect(), Math.min(10000, 1500 * 2 ** this.retry++));
  }

  handle(block) {
    const event = /^event: (.*)$/m.exec(block)?.[1];
    const raw = /^data: (.*)$/m.exec(block)?.[1];
    if (!event) return; // keep-alive ping
    let data = null;
    try { data = raw ? JSON.parse(raw) : null; } catch { return; }
    if (event === 'changed') this.refresh();
    else if (event === 'alert' || event === 'ack' || event === 'wp') this.emit(event, data);
  }

  // Coalesces bursts of "changed" events into one fetch
  async refresh() {
    if (this.refreshing) { this.again = true; return; }
    this.refreshing = true;
    try {
      do {
        this.again = false;
        this.state = await this.api('GET', '/state');
        this.emit('change');
        this.saveCache();
        if (this.again) await sleep(150);
      } while (this.again);
    } catch { /* offline: keep showing the last known state */ }
    this.refreshing = false;
  }

  me() { return this.state?.me || null; }

  summary() {
    const s = this.state?.summary || { total: 0, up: 0, down: 0, avgMs: null, offline: false, pausedAll: false, checking: [] };
    return { ...s, connected: this.connected, joined: this.joined };
  }
}

module.exports = new Team();
