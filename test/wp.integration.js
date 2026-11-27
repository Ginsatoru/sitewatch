// WordPress manager end-to-end test. Needs a local WordPress with the agent and test fixtures
// (see test notes). Run: node test/wp.integration.js <siteUrl> <agentKey>
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execSync } = require('node:child_process');
const db = require('../electron/db');
const store = require('../electron/wp/store');
const client = require('../electron/wp/client');
const WpManager = require('../electron/wp/manager');

const [url, key] = process.argv.slice(2);
const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'swwp-')), 'test.db');
const fakeCipher = { encrypt: (s) => Buffer.from(s).toString('base64'), decrypt: (b) => Buffer.from(b, 'base64').toString() };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const events = [];

function manager(c = client) {
  const m = new WpManager({ store, client: c, settings: db.settings });
  m.pollMs = 1000;
  m.on('event', (e) => events.push(e));
  return m;
}
async function idle(m) {
  for (let i = 0; i < 120 && (m.running.size || store.jobs.byStatus('pending').length); i++) await sleep(500);
}
const job = (item) => store.jobs.list().find((j) => j.item === item);
const step = (name) => console.log(`ok - ${name}`);

(async () => {
  db.init(file);
  store.init(db.raw(), fakeCipher);
  let m = manager();

  const site = store.sites.add({ name: 'Local test', url, key });
  assert.equal(site.has_key, true);
  assert.equal(site.key_enc, undefined, 'key never leaves the store');
  await m.checkSite(site.id, true);
  let s = store.sites.get(site.id);
  assert.equal(s.status, 'connected', s.error);
  assert.ok(s.info.plugins.some((p) => p.update), 'updates detected');
  step('connect and read status');

  m.queue(site.id, 'plugin', ['good-plugin/good-plugin.php', 'bad-plugin/bad-plugin.php', 'missing-plugin/missing-plugin.php', 'sitewatch-agent/sitewatch-agent.php']);
  m.queue(site.id, 'theme', ['test-theme']);
  assert.equal(m.queue(site.id, 'plugin', ['good-plugin/good-plugin.php']), 0, 'no duplicate queue');
  await idle(m);
  assert.equal(job('good-plugin/good-plugin.php').status, 'successful');
  assert.equal(job('good-plugin/good-plugin.php').to_version, '1.1');
  assert.equal(job('bad-plugin/bad-plugin.php').status, 'restored');
  assert.equal(job('missing-plugin/missing-plugin.php').status, 'failed');
  assert.equal(job('test-theme').status, 'successful');
  assert.equal(job('sitewatch-agent/sitewatch-agent.php'), undefined, 'agent never queued');
  assert.ok(events.some((e) => e.title.includes('restored')));
  step('successful, broken (restored), failed and theme updates');

  // Connection drops mid-update: the agent finishes, SiteWatch collects the result
  const shortClient = { ...client, update: (st, body) => client.update(st, body, 3000) };
  m.stop();
  m = manager(shortClient);
  m.queue(site.id, 'plugin', ['slow-plugin/slow-plugin.php']);
  await idle(m);
  const slow = job('slow-plugin/slow-plugin.php');
  assert.equal(slow.status, 'successful', slow.message);
  assert.match(slow.steps[0], /Connection lost/);
  step('interrupted connection recovered');

  // SiteWatch restarted while the server process died mid-update
  m.stop();
  const crashId = 'crash-' + Date.now();
  store.jobs.create({ id: crashId, site_id: site.id, kind: 'plugin', item: 'good-plugin/good-plugin.php', name: 'Good Plugin', from_version: '1.1', status: 'running' });
  execSync(`php /srv/crash.php ${crashId}`);
  await sleep(3000); // let the web server's opcache notice the changed file
  m = manager();
  m.start();
  await sleep(1500);
  await idle(m);
  for (let i = 0; i < 20 && store.jobs.get(crashId).status === 'running'; i++) await sleep(500);
  assert.equal(store.jobs.get(crashId).status, 'restored', JSON.stringify(store.jobs.list().find((j) => j.id === crashId).steps));
  step('restart during update recovered');

  // Stale maintenance created by the crash is cleared automatically on the next check
  execSync(`php -r "file_put_contents('/srv/wp/.maintenance', '<?php \\$upgrading = ' . (time() - 1200) . ';');"`);
  await m.checkSite(site.id);
  assert.ok(!fs.existsSync('/srv/wp/.maintenance'));
  assert.equal(store.jobs.list().find((j) => j.kind === 'maintenance').status, 'successful');
  step('stale maintenance mode cleared');

  // Schedule: due run queues only allowed, non-excluded items; a busy run is skipped
  execSync('php /srv/fixtures.php');
  db.settings.set({ wpAuto: true, wpAutoThemes: false, wpTime: '00:00', wpFrequency: 'daily', wpLastRun: Date.now() - 2 * 864e5 });
  store.sites.setExcluded(site.id, ['plugin:bad-plugin/bad-plugin.php']);
  assert.ok(m.nextRun() < Date.now(), 'missed run is due');
  const before = store.jobs.list().length;
  await m.tick();
  const queued = store.jobs.list().slice(0, store.jobs.list().length - before).filter((j) => j.source === 'schedule').map((j) => j.item);
  assert.ok(queued.includes('good-plugin/good-plugin.php'));
  assert.ok(!queued.includes('bad-plugin/bad-plugin.php'), 'excluded plugin skipped');
  assert.ok(!queued.includes('test-theme'), 'themes disabled');
  assert.ok(m.nextRun() > Date.now(), 'next run moved forward');
  await m.runSchedule('manual');
  assert.match(store.jobs.list().find((j) => j.kind === 'run').message, /Skipped/);
  await idle(m);
  step('scheduled run, exclusions and overlap protection');

  m.stop();
  db.close();
  console.log('all passed');
})().catch((err) => { console.error('FAILED', err); process.exit(1); });
