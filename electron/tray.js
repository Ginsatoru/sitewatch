// System tray icon and menu. The icon switches to an alert variant while any site is down.
const { Tray, Menu, nativeImage } = require('electron');
const { asset } = require('./paths');

let tray;
const icons = {};

function create(actions) {
  icons.ok = nativeImage.createFromPath(asset('tray.png'));
  icons.alert = nativeImage.createFromPath(asset('tray-alert.png'));
  tray = new Tray(icons.ok);
  tray.on('click', actions.open);
  tray.on('double-click', actions.open);
  return tray;
}

function update(summary, actions) {
  if (!tray) return;
  const { total, up, down, offline, pausedAll, joined, connected } = summary;
  const status = !joined ? 'Not joined to a team'
    : !connected ? 'Team server unreachable'
    : pausedAll ? 'Paused'
    : offline ? 'Server offline'
    : total ? `${up} up, ${down} down` : 'No monitors';
  tray.setImage(down > 0 ? icons.alert : icons.ok);
  tray.setToolTip(`SiteWatch: ${status}`);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Dashboard', click: actions.open },
    { label: `Status: ${status}`, click: actions.status },
    { type: 'separator' },
    { label: 'Pause all', enabled: !pausedAll, click: actions.pauseAll },
    { label: 'Resume all', enabled: pausedAll, click: actions.resumeAll },
    { type: 'separator' },
    { label: 'Exit', click: actions.quit },
  ]));
}

module.exports = { create, update };