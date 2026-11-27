// Asset paths. Files PowerShell must read (sounds) live outside the asar archive.
const path = require('node:path');

const asset = (f) => path.join(__dirname, '..', 'assets', f);
const unpacked = (f) => asset(f).replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`);

module.exports = { asset, unpacked };
