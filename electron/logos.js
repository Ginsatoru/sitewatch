// Customer site logos saved on this PC (logos.json in the data folder) so cards show them instantly.
// A saved logo is used straight away and quietly refreshed from the team server once a day.
const fs = require('node:fs');
const path = require('node:path');
const { app } = require('electron');

const DAY = 864e5;
const file = () => path.join(app.getPath('userData'), 'logos.json');
const pending = new Map();
let saved = null;
let timer = null;

function load() {
  if (!saved) { try { saved = JSON.parse(fs.readFileSync(file(), 'utf8')); } catch { saved = {}; } }
  return saved;
}

function save() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    const f = file();
    fs.writeFile(`${f}.tmp`, JSON.stringify(saved), (err) => { if (!err) fs.rename(`${f}.tmp`, f, () => {}); });
  }, 2000);
}

function fetchLogo(url, fetcher) {
  if (!pending.has(url)) {
    pending.set(url, fetcher(url)
      .then((data) => { load()[url] = { data: data || null, t: Date.now() }; save(); return data || null; })
      .finally(() => pending.delete(url)));
  }
  return pending.get(url);
}

async function get(url, fetcher) {
  const hit = load()[url];
  if (!hit) return fetchLogo(url, fetcher);
  if (Date.now() - hit.t > DAY) fetchLogo(url, fetcher).catch(() => {});
  return hit.data;
}

module.exports = { get };
