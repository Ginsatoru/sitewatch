import { useCallback, useEffect, useRef, useState } from 'react';
import { WifiOff, X } from 'lucide-react';
import Sidebar from './components/Sidebar';
import MonitorForm from './components/MonitorForm';
import MonitorDetails from './components/MonitorDetails';
import Confirm from './components/Confirm';
import Overview from './pages/Overview';
import Monitors from './pages/Monitors';
import Incidents from './pages/Incidents';
import Settings from './pages/Settings';
import WordPress from './pages/WordPress';
import Team from './pages/Team';
import LoginModal from './components/team/LoginModal';
import ConnectionBanner from './components/ConnectionBanner';
import AckModal from './components/team/AckModal';
import { api } from './lib/api';
import { cache } from './lib/cache';

const PAGES = { overview: Overview, monitors: Monitors, incidents: Incidents, wordpress: WordPress, team: Team, settings: Settings };

export default function App() {
  const [page, setPageRaw] = useState('overview');
  // Pages slide up when moving down the sidebar and down when moving up, like iOS navigation
  const ORDER = ['overview', 'monitors', 'incidents', 'wordpress', 'team', 'settings'];
  const dir = useRef(1);
  const setPage = useCallback((p) => setPageRaw((cur) => { dir.current = ORDER.indexOf(p) >= ORDER.indexOf(cur) ? 1 : -1; return p; }), []);
  const [monitors, setMonitors] = useState([]);
  const [status, setStatus] = useState(null);
  const [settings, setSettings] = useState(null);
  const [form, setForm] = useState(null);       // monitor being added ({}) or edited
  const [detailsId, setDetailsId] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [toast, setToast] = useState('');
  const [wp, setWp] = useState(null);
  const [team, setTeam] = useState(null); // joined, connected, me, members
  const [ack, setAck] = useState(null);   // incident being handled
  const [sharing, setSharing] = useState(false);
  const [update, setUpdate] = useState(null);
  const [leaving, setLeaving] = useState(false); // sign-out animation // app update from GitHub: downloading or ready // admin's one-time 'share this PC's data' step after signing in
  const [, tick] = useState(0);

  const refresh = useCallback(async () => {
    const [m, s, t, st] = await Promise.all([api.monitors.list(), api.status(), api.team.status(), api.settings.get()]);
    setMonitors(m);
    setStatus(s);
    setTeam(t);
    setSettings(st); // shared settings can be changed by teammates
  }, []);

  useEffect(() => {
    refresh();
    api.settings.get().then(setSettings);
    const offChange = api.onChange(refresh);
    const offNav = api.onNavigate(setPage);
    api.wp.summary().then(setWp).catch(() => {});
    api.update.status().then(setUpdate).catch(() => {});
    const offUpdate = api.update.onChange(setUpdate);
    const offWp = api.wp.onChange(setWp);
    const offWpEvent = api.wp.onEvent((e) => setToast(`${e.title}: ${e.body}`));
    // No live timers: "x ago" labels refresh when the window is opened again
    const onShow = () => { if (!document.hidden) { refresh(); tick((n) => n + 1); } };
    document.addEventListener('visibilitychange', onShow);
    return () => { offChange(); offNav(); offWp(); offWpEvent(); offUpdate(); document.removeEventListener('visibilitychange', onShow); };
  }, [refresh]);

  useEffect(() => {
    document.documentElement.classList.toggle('light', settings?.theme === 'light');
  }, [settings?.theme]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  // Wrap an API call so failures surface as a toast instead of being swallowed
  const run = (fn) => async (...args) => {
    try { return await fn(...args); } catch (err) { setToast(err.message); throw err; }
  };
  const quiet = (fn) => (...args) => run(fn)(...args).catch(() => {});

  const actions = {
    add: () => setForm({}),
    edit: (m) => setForm(m),
    details: setDetailsId,
    ack: (m) => setAck({ ...m.incident, name: m.name, url: m.url }),
    ackIncident: setAck,
    check: quiet(api.monitors.check),
    pause: quiet(api.monitors.pause),
    resume: quiet(api.monitors.resume),
    remove: (m) => setConfirm({
      title: `Delete ${m.name}?`,
      text: 'The monitor and its check and incident history will be removed. This cannot be undone.',
      onConfirm: quiet(async () => { await api.monitors.remove(m.id); if (detailsId === m.id) setDetailsId(null); }),
    }),
  };

  async function saveMonitor(data) {
    if (form.id) await api.monitors.update(form.id, data);
    else await api.monitors.add(data);
    setForm(null);
    refresh();
  }

  const saveSettings = run(async (patch) => setSettings(await api.settings.set(patch)));
  const toggleAll = quiet(() => (status?.pausedAll ? api.resumeAll() : api.pauseAll()));

  // The faded-out app stays hidden until the sign-in screen takes over (no flash back)
  useEffect(() => { if (team && !team.joined) setLeaving(false); }, [team]);

  // Nothing of the app is shown until signed in
  if (!team) return <div className="h-full bg-black" />;
  if (!team.joined || sharing) return <LoginModal status={team} onShare={() => setSharing(true)} onDone={() => { setSharing(false); refresh(); api.settings.get().then(setSettings); }} />;

  const Page = PAGES[page];
  const details = monitors.find((m) => m.id === detailsId);

  return (
    <div className={`flex h-full gap-3 p-3 ${leaving ? 'app-out' : 'app-in'}`}>
      <Sidebar page={page} onNavigate={setPage} status={status} wp={wp} team={team} admin={!!team?.admin} update={update} onToggleAll={toggleAll}
        onSignOut={() => { setLeaving(true); setTimeout(() => api.team.logout().then(() => { cache.clear(); refresh(); }).catch(() => setLeaving(false)), 400); }} />

      <main className="min-w-0 flex-1 overflow-y-auto rounded-xl2 bg-panel px-6 py-5">
        <ConnectionBanner joined={!!team?.joined} connected={!!team?.connected} />
        {team?.connected && status?.offline && (
          <div className="drop-in mb-4 flex items-center gap-3 rounded-xl bg-down/10 px-4 py-3 text-down">
            <WifiOff size={16} />
            <p><span className="font-semibold">The team server has lost its internet connection.</span> No sites are marked down until it returns.</p>
          </div>
        )}
        <div key={page} className="page-in" style={{ '--dy': `${dir.current * 16}px` }}>
          <Page monitors={monitors} status={status} settings={settings} actions={actions} onNavigate={setPage} onSave={saveSettings} wp={wp} team={team} loading={!!team?.joined && !team.loaded} admin={!!team?.admin} update={update} notify={setToast} />
        </div>
      </main>

      {form && settings && <MonitorForm monitor={form} defaults={settings} onSave={saveMonitor} onClose={() => setForm(null)} />}
      {details && <MonitorDetails monitor={details} checking={status?.checking?.includes(details.id)} onCheck={actions.check} onClose={() => setDetailsId(null)} />}
      {confirm && <Confirm {...confirm} onClose={() => setConfirm(null)} />}
      {ack && <AckModal incident={ack} notify={setToast} onClose={() => setAck(null)} />}

      {toast && (
        <div className="toast-in fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full bg-fg py-2 pl-4 pr-2 text-inverse">
          <span>{toast}</span>
          <button onClick={() => setToast('')} aria-label="Dismiss" className="grid h-6 w-6 place-items-center rounded-full hover:bg-inverse/10"><X size={14} /></button>
        </div>
      )}
    </div>
  );
}
