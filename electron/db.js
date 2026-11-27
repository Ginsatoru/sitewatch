// SQLite persistence via Node's built-in node:sqlite (no native build step needed)
const { DatabaseSync } = require('node:sqlite');

const DEFAULTS = {
  interval: 60, timeout: 10, threshold: 3, retention: 30,
  notifications: true, sounds: true, soundDown: '', soundUp: '', soundOutput: '',
  startup: false, tray: true, theme: 'dark', pausedAll: false,
  // WordPress manager
  wpAuto: false, wpAutoPlugins: true, wpAutoThemes: false, wpFrequency: 'daily', wpDay: 1, wpTime: '03:00',
  wpCheckEvery: 30, wpMaintTimeout: 10, wpAutoMaint: true, wpLastRun: 0,
  // Team server membership (this PC)
  teamToken: '', teamName: '', deviceId: '', teamImported: false,
};
const MONITOR_STATE = ['status', 'fails', 'fail_since', 'last_code', 'last_ms', 'last_error', 'last_checked', 'active', 'status_since'];

let db;
const q = (sql) => db.prepare(sql);
const n = (v) => (v === undefined ? null : v);

function init(file) {
  db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS monitors (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, url TEXT NOT NULL,
      method TEXT NOT NULL DEFAULT 'GET', interval INTEGER NOT NULL DEFAULT 60,
      timeout INTEGER NOT NULL DEFAULT 10, expected TEXT NOT NULL DEFAULT '200-299',
      active INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'pending',
      fails INTEGER NOT NULL DEFAULT 0, fail_since INTEGER, last_code INTEGER,
      last_ms INTEGER, last_error TEXT, last_checked INTEGER, created_at INTEGER NOT NULL,
      status_since INTEGER
    );
    CREATE TABLE IF NOT EXISTS checks (
      id INTEGER PRIMARY KEY,
      monitor_id INTEGER NOT NULL REFERENCES monitors(id) ON DELETE CASCADE,
      ts INTEGER NOT NULL, ok INTEGER NOT NULL, code INTEGER, ms INTEGER, error TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_checks_monitor_ts ON checks(monitor_id, ts);
    CREATE INDEX IF NOT EXISTS idx_checks_ts ON checks(ts);
    CREATE TABLE IF NOT EXISTS incidents (
      id INTEGER PRIMARY KEY,
      monitor_id INTEGER NOT NULL REFERENCES monitors(id) ON DELETE CASCADE,
      started_at INTEGER NOT NULL, resolved_at INTEGER, reason TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_incidents_monitor ON incidents(monitor_id, resolved_at);
    CREATE INDEX IF NOT EXISTS idx_incidents_started ON incidents(started_at);
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `);
  // Upgrade databases created before status_since existed
  if (!q('PRAGMA table_info(monitors)').all().some((c) => c.name === 'status_since')) {
    db.exec('ALTER TABLE monitors ADD COLUMN status_since INTEGER');
  }
}

const close = () => db && db.close();

const settings = {
  get() {
    const out = { ...DEFAULTS };
    for (const { key, value } of q('SELECT key, value FROM settings').all()) {
      if (key in DEFAULTS) out[key] = JSON.parse(value);
    }
    return out;
  },
  set(patch) {
    const stmt = q('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
    for (const [k, v] of Object.entries(patch)) if (k in DEFAULTS) stmt.run(k, JSON.stringify(v));
    return settings.get();
  },
};

const UPTIME_WINDOW = 30 * 864e5;

const monitors = {
  list() {
    return q(`SELECT m.*, (SELECT ROUND(100.0 * SUM(ok) / COUNT(*), 2) FROM checks c
              WHERE c.monitor_id = m.id AND c.ts > ?) AS uptime
              FROM monitors m ORDER BY m.name COLLATE NOCASE`).all(Date.now() - UPTIME_WINDOW);
  },
  get: (id) => q('SELECT * FROM monitors WHERE id = ?').get(id),
  add(m) {
    const r = q(`INSERT INTO monitors (name, url, method, interval, timeout, expected, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`).run(m.name, m.url, m.method, m.interval, m.timeout, m.expected, Date.now());
    return monitors.get(Number(r.lastInsertRowid));
  },
  update(id, m) {
    q('UPDATE monitors SET name = ?, url = ?, method = ?, interval = ?, timeout = ?, expected = ? WHERE id = ?')
      .run(m.name, m.url, m.method, m.interval, m.timeout, m.expected, id);
    return monitors.get(id);
  },
  remove: (id) => q('DELETE FROM monitors WHERE id = ?').run(id),
  setState(id, fields) {
    const keys = Object.keys(fields).filter((k) => MONITOR_STATE.includes(k));
    if (!keys.length) return;
    q(`UPDATE monitors SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`)
      .run(...keys.map((k) => n(fields[k])), id);
  },
};

const checks = {
  add: (id, r, ts) => q('INSERT INTO checks (monitor_id, ts, ok, code, ms, error) VALUES (?, ?, ?, ?, ?, ?)')
    .run(id, ts, r.ok ? 1 : 0, n(r.code), n(r.ms), n(r.error)),
  recent: (id, limit = 30) => q('SELECT ts, ok, code, ms, error FROM checks WHERE monitor_id = ? ORDER BY ts DESC LIMIT ?').all(id, limit),
};

const incidents = {
  open: (id) => q('SELECT * FROM incidents WHERE monitor_id = ? AND resolved_at IS NULL').get(id),
  start: (id, ts, reason) => q('INSERT INTO incidents (monitor_id, started_at, reason) VALUES (?, ?, ?)').run(id, ts, n(reason)),
  resolve: (incidentId, ts) => q('UPDATE incidents SET resolved_at = ? WHERE id = ?').run(ts, incidentId),
  list({ monitorId, status } = {}) {
    const where = [];
    const args = [];
    if (monitorId) { where.push('i.monitor_id = ?'); args.push(Number(monitorId)); }
    if (status === 'ongoing') where.push('i.resolved_at IS NULL');
    if (status === 'resolved') where.push('i.resolved_at IS NOT NULL');
    return q(`SELECT i.*, m.name, m.url FROM incidents i JOIN monitors m ON m.id = i.monitor_id
              ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY i.started_at DESC LIMIT 500`).all(...args);
  },
};

// Remove history older than the retention period (ongoing incidents are always kept)
function prune(days) {
  const cutoff = Date.now() - days * 864e5;
  q('DELETE FROM checks WHERE ts < ?').run(cutoff);
  q('DELETE FROM incidents WHERE resolved_at IS NOT NULL AND resolved_at < ?').run(cutoff);
}

module.exports = { raw: () => db, init, close, settings, monitors, checks, incidents, prune, DEFAULTS };
