// Engine tests against a real local HTTP server. Run: npm test
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const db = require('../electron/db');
const engine = require('../electron/engine');
const { matchStatus } = require('../electron/http');

const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sw-')), 'test.db');
let mode = 200;
const server = http.createServer((req, res) => {
  if (mode === 'hang') return; // never respond -> timeout
  res.writeHead(mode).end('ok');
});
let base;
const alerts = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const count = (id) => db.checks.recent(id, 1000).length;

test.before(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  db.init(file);
  db.settings.set({ threshold: 3 });
  engine.isOnline = async () => true;
  engine.on('alert', (a) => alerts.push(a.type));
});
test.after(() => { engine.shutdown(); db.close(); server.close(); });

const add = (extra = {}) => db.monitors.add({ name: 'Local', url: base, method: 'GET', interval: 1, timeout: 2, expected: '200-299', ...extra });

test('status code matching', () => {
  assert.ok(matchStatus(204, '200-299'));
  assert.ok(matchStatus(301, '200,301'));
  assert.ok(!matchStatus(500, '200-299,301'));
});

test('consecutive failures, duplicate prevention, recovery', async () => {
  const m = add();
  mode = 200;
  await engine.checkNow(m.id);
  assert.equal(db.monitors.get(m.id).status, 'up');

  mode = 500;
  await engine.checkNow(m.id);
  await engine.checkNow(m.id);
  assert.equal(db.monitors.get(m.id).status, 'up', 'still up after 2 failures');
  assert.equal(alerts.length, 0);
  await engine.checkNow(m.id);
  assert.equal(db.monitors.get(m.id).status, 'down');
  assert.deepEqual(alerts, ['down']);
  assert.equal(db.monitors.get(m.id).status_since, db.incidents.open(m.id).started_at, 'down-since matches incident start');
  await engine.checkNow(m.id);
  await engine.checkNow(m.id);
  assert.deepEqual(alerts, ['down'], 'no repeat alert for same incident');
  assert.equal(db.incidents.list({ status: 'ongoing' }).length, 1);
  assert.match(db.incidents.open(m.id).reason, /HTTP 500/);

  mode = 200;
  await engine.checkNow(m.id);
  assert.equal(db.monitors.get(m.id).status, 'up');
  assert.deepEqual(alerts, ['down', 'up']);
  assert.ok(db.monitors.get(m.id).status_since >= db.incidents.list({ monitorId: m.id })[0].resolved_at - 1, 'up-since reset on recovery');
  const [inc] = db.incidents.list({ monitorId: m.id });
  assert.ok(inc.resolved_at >= inc.started_at);
  engine.remove(m.id);
});

test('local internet outage does not count as site failure', async () => {
  const m = add();
  mode = 500;
  engine.isOnline = async () => false;
  for (let i = 0; i < 4; i++) await engine.checkNow(m.id);
  assert.equal(count(m.id), 0);
  assert.equal(db.monitors.get(m.id).fails, 0);
  assert.equal(engine.offline, true);
  engine.isOnline = async () => true;
  mode = 200;
  await engine.checkNow(m.id);
  assert.equal(engine.offline, false);
  engine.remove(m.id);
});

test('error classification', async () => {
  mode = 'hang';
  const t = add({ timeout: 1 });
  await engine.checkNow(t.id);
  assert.match(db.monitors.get(t.id).last_error, /Timed out/);
  const dns = add({ url: 'http://nonexistent-sitewatch-test.invalid' });
  await engine.checkNow(dns.id);
  assert.match(db.monitors.get(dns.id).last_error, /DNS|fetch failed|ENOTFOUND|EAI/i);
  const tmp = http.createServer();
  await new Promise((r) => tmp.listen(0, '127.0.0.1', r));
  const port = tmp.address().port;
  await new Promise((r) => tmp.close(r)); // port is now free -> connection refused
  const refused = add({ url: `http://127.0.0.1:${port}` });
  await engine.checkNow(refused.id);
  assert.match(db.monitors.get(refused.id).last_error, /refused/i);
  [t, dns, refused].forEach((m) => engine.remove(m.id));
  mode = 200;
});

test('no overlapping checks for one monitor', async () => {
  const m = add();
  await Promise.all([engine.checkNow(m.id), engine.checkNow(m.id), engine.checkNow(m.id)]);
  assert.equal(count(m.id), 1);
  engine.remove(m.id);
});

test('paused monitors are not scheduled; scheduler runs many monitors', async () => {
  const ms = [add(), add(), add(), add(), add()];
  engine.pause(ms[4].id);
  engine.start();
  await sleep(3500);
  for (const m of ms.slice(0, 4)) assert.ok(count(m.id) >= 2, `monitor ${m.id} checked repeatedly`);
  assert.equal(count(ms[4].id), 0);
  engine.pauseAll();
  const before = ms.map((m) => count(m.id));
  await sleep(2000);
  assert.deepEqual(ms.map((m) => count(m.id)), before, 'pause all stops checks');
  engine.resumeAll();
  await sleep(1500);
  assert.ok(count(ms[0].id) > before[0], 'resume all restarts checks');
  engine.halt();
});

test('state survives restart', async () => {
  const m = add();
  mode = 500;
  for (let i = 0; i < 3; i++) await engine.checkNow(m.id);
  db.close();
  db.init(file);
  assert.equal(db.monitors.get(m.id).status, 'down');
  assert.ok(db.incidents.open(m.id));
  assert.equal(db.settings.get().threshold, 3);
  mode = 200;
});