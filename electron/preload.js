// Narrow, explicit bridge between the dashboard and the main process
const { contextBridge, ipcRenderer } = require('electron');

const call = (channel) => async (...args) => {
  const res = await ipcRenderer.invoke(channel, ...args);
  if (res && res.error) throw new Error(res.error);
  return res.data;
};

const on = (channel) => (cb) => {
  const handler = (_e, data) => cb(data);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
};

contextBridge.exposeInMainWorld('sitewatch', {
  monitors: {
    list: call('monitors:list'),
    add: call('monitors:add'),
    update: call('monitors:update'),
    remove: call('monitors:remove'),
    pause: call('monitors:pause'),
    resume: call('monitors:resume'),
    check: call('monitors:check'),
    history: call('monitors:history'),
  },
  incidents: { list: call('incidents:list') },
  settings: {
    get: call('settings:get'),
    set: call('settings:set'),
    pickSound: call('settings:pickSound'),
    testSound: call('settings:testSound'),
    outputs: call('settings:outputs'),
  },
  team: {
    status: call('team:status'),
    login: call('team:login'),
    logout: call('team:logout'),
    password: call('team:password'),
    avatar: call('team:avatar'),
    setAvatar: call('team:setAvatar'),
    users: call('team:users'),
    addUser: call('team:addUser'),
    updateUser: call('team:updateUser'),
    removeUser: call('team:removeUser'),
    rename: call('team:rename'),
    ack: call('team:ack'),
    events: call('team:events'),
    log: call('team:log'),
    readLog: call('team:readLog'),
    logo: call('team:logo'),
    note: call('team:note'),
    import: call('team:import'),
    skipImport: call('team:skipImport'),
  },
  update: {
    status: call('update:status'),
    install: call('update:install'),
    check: call('update:check'),
    onChange: on('update:status'),
  },
  status: call('status:get'),
  pauseAll: call('engine:pauseAll'),
  resumeAll: call('engine:resumeAll'),
  wp: {
    sites: call('wp:sites'),
    summary: call('wp:summary'),
    add: call('wp:add'),
    update: call('wp:update'),
    remove: call('wp:remove'),
    probe: call('wp:probe'),
    test: call('wp:test'),
    updateItems: call('wp:updateItems'),
    setAuto: call('wp:setAuto'),
    setExcluded: call('wp:setExcluded'),
    jobs: call('wp:jobs'),
    clearJobs: call('wp:clearJobs'),
    cancel: call('wp:cancel'),
    cancelAll: call('wp:cancelAll'),
    runNow: call('wp:runNow'),
    schedule: call('wp:schedule'),
    setSchedule: call('wp:setSchedule'),
    clearMaintenance: call('wp:clearMaintenance'),
    saveAgent: call('wp:saveAgent'),
    localCount: call('wp:localCount'),
    importLocal: call('wp:importLocal'),
    onChange: on('wp:changed'),
    onEvent: on('wp:event'),
  },
  onChange: on('state:changed'),
  onNavigate: on('navigate'),
});