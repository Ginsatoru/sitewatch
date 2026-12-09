import { useEffect, useState } from 'react';
import { Plus, Blocks, RefreshCw, Pencil, Trash2, Download, Play, History, X } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import { Card, Button, IconButton, Empty, Tabs, Toggle, Select, SkeletonRows } from '../components/ui';
import { SitePill, SiteProgress, SiteDot } from '../components/wp/Pills';
import SiteForm from '../components/wp/SiteForm';
import SiteDetail from '../components/wp/SiteDetail';
import ActivityTable from '../components/wp/ActivityTable';
import ViewToggle, { useView, CardGrid, ItemCard, SiteLogo, CardSkeletons } from '../components/ViewToggle';
import Confirm from '../components/Confirm';
import { api } from '../lib/api';
import { cache } from '../lib/cache';
import { timeAgo, host, dateTime } from '../lib/format';

// Inactive plugins and themes don't count: they are never updated
const updates = (list) => (list || []).filter((i) => i.update && !i.agent && i.active).length;
const HOURS = Array.from({ length: 24 }, (_, h) => [String(h).padStart(2, '0'), `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`]);

// Hour and minute dropdowns (styled like the rest of the app, unlike the native time picker)
function TimePicker({ value, onChange }) {
  const [h, m] = value.split(':');
  const mins = ['00', '15', '30', '45'];
  return (
    <div className="flex gap-2">
      <Select className="w-28" value={h} onChange={(v) => onChange(`${v}:${m}`)} options={HOURS} />
      <Select className="w-24" value={m} onChange={(v) => onChange(`${h}:${v}`)} options={(mins.includes(m) ? mins : [m, ...mins]).map((x) => [x, `:${x}`])} />
    </div>
  );
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d, i) => [i, d]);

function SiteCards({ sites, checking, progress = {}, admin, onOpen, onEdit, onRemove, notify }) {
  return (
    <CardGrid>
      {sites.map((s) => {
        const busy = checking.includes(s.id);
        const n = updates(s.info?.plugins, 'plugin') + updates(s.info?.themes, 'theme');
        return (
          <ItemCard key={s.id} onClick={() => onOpen(s.id)} media={<SiteLogo url={s.url} name={s.name} />}>
            <p className="truncate text-[15px] font-semibold">{s.name}</p>
            <p className="truncate text-muted">{host(s.url)}</p>
            <div className="mt-2 flex items-center gap-2 text-xs">
              <SiteDot status={busy ? 'checking' : s.status} error={s.error} />
              {progress[s.id] ? <SiteProgress p={progress[s.id]} />
                : <span className={`font-semibold ${n ? 'text-brand' : ''}`}>{!s.info ? (s.status === 'error' ? "Can't connect" : 'Not checked yet') : n ? `${n} update${n === 1 ? '' : 's'}` : 'Up to date'}</span>}
              {s.info?.wp && <span className="ml-auto text-muted">WordPress {s.info.wp}</span>}
            </div>
            <div className="mt-4 flex gap-2" onClick={(e) => e.stopPropagation()}>
              <Button icon={RefreshCw} busy={busy} className="flex-1" onClick={() => api.wp.test(s.id).catch((e) => notify(e.message))}>Test</Button>
              {admin && <Button icon={Pencil} aria-label="Edit" onClick={() => onEdit(s)} />}
              {admin && <Button icon={Trash2} aria-label="Remove" className="hover:text-down" onClick={() => onRemove(s)} />}
            </div>
          </ItemCard>
        );
      })}
    </CardGrid>
  );
}

function Sites({ sites, checking, progress = {}, admin, onOpen, onEdit, onRemove, onAdd, notify }) {
  if (!sites.length) {
    return <Empty icon={Blocks} title="No WordPress sites yet" text="Install the SiteWatch Agent plugin on a site, then add it here with its key." action={<Button variant="primary" icon={Plus} onClick={onAdd}>Add website</Button>} />;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[900px]">
        <thead className="border-b border-divider">
          <tr>
            <th className="th">Website</th>
            <th className="th">Connection</th>
            <th className="th">WordPress</th>
            <th className="th">Plugin updates</th>
            <th className="th">Theme updates</th>
            <th className="th">Last check</th>
            <th className="th">Last update</th>
            <th className="th text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {sites.map((s) => {
            const busy = checking.includes(s.id);
            const p = updates(s.info?.plugins, 'plugin');
            const t = updates(s.info?.themes, 'theme');
            return (
              <tr key={s.id} onClick={() => onOpen(s.id)} className="cursor-pointer border-b border-divider transition-colors last:border-0 hover:bg-raised/50">
                <td className="td"><p className="font-medium">{s.name}</p><p className="text-xs text-muted">{host(s.url)}</p></td>
                <td className="td">{progress[s.id] ? <SiteProgress p={progress[s.id]} /> : <SitePill status={busy ? 'checking' : s.status} error={s.error} />}</td>
                <td className="td">{s.info?.wp || '-'}</td>
                <td className={`td ${p ? 'font-medium text-brand' : 'text-muted'}`}>{s.info ? p : '-'}</td>
                <td className={`td ${t ? 'font-medium text-brand' : 'text-muted'}`}>{s.info ? t : '-'}</td>
                <td className="td text-muted">{timeAgo(s.last_check)}</td>
                <td className="td text-muted">{s.last_update ? timeAgo(s.last_update) : 'Never'}</td>
                <td className="td" onClick={(e) => e.stopPropagation()}>
                  <div className="flex justify-end gap-0.5">
                    <IconButton icon={RefreshCw} label="Test connection" spin={busy} disabled={busy} onClick={() => api.wp.test(s.id).catch((e) => notify(e.message))} />
                    {admin && <IconButton icon={Pencil} label="Edit" onClick={() => onEdit(s)} />}
                    {admin && <IconButton icon={Trash2} label="Remove" className="hover:text-down" onClick={() => onRemove(s)} />}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Activity({ sites, wp, admin, onClear }) {
  const [jobs, setJobs] = useState(() => cache.read('wp:jobs')); // null until the first load
  const [siteId, setSiteId] = useState('');
  const [status, setStatus] = useState('');
  useEffect(() => {
    api.wp.jobs({ siteId: siteId || null, status: status || null }).then((r) => {
      setJobs(r);
      if (!siteId && !status) cache.write('wp:jobs', r); // the view the tab opens with
    }).catch(() => setJobs((j) => j || []));
  }, [siteId, status, wp]);
  return (
    <>
      <div className="flex items-center gap-2 border-b border-divider p-3">
        <Select className="w-64" value={siteId} onChange={setSiteId} options={[['', 'All websites'], ...sites.map((s) => [s.id, s.name])]} />
        <Select className="w-48" value={status} onChange={setStatus} options={[['', 'All statuses'], ['pending', 'Pending'], ['running', 'Running'], ['successful', 'Successful'], ['failed', 'Failed'], ['restored', 'Restored'], ['recovery_required', 'Recovery required'], ['cancelled', 'Cancelled']]} />
        <span className="ml-auto pr-1 text-xs text-muted">{jobs ? `${jobs.length} entries` : ''}</span>
        {admin && jobs?.some((j) => j.status === 'pending') && <Button variant="ghost" icon={X} onClick={() => api.wp.cancelAll({ siteId: siteId || null }).catch(() => {})}>Cancel all queued</Button>}
        {admin && <Button variant="ghost" icon={Trash2} disabled={!jobs?.length} onClick={() => onClear(siteId)}>Clear history</Button>}
      </div>
      {!jobs ? <SkeletonRows /> : jobs.length ? <ActivityTable jobs={jobs} progress={wp?.progress} admin={admin} /> : <Empty icon={History} title="No activity yet" text="Updates, restores and maintenance recoveries are recorded here." />}
    </>
  );
}

const Row = ({ title, text, children }) => (
  <div className="flex items-center justify-between gap-6 border-b border-divider px-4 py-3.5 last:border-0">
    <div className="min-w-0"><p className="font-medium">{title}</p>{text && <p className="mt-0.5 text-xs text-muted">{text}</p>}</div>
    <div className="flex shrink-0 items-center gap-2">{children}</div>
  </div>
);

function Schedule({ wp, admin, notify }) {
  const [s, setS] = useState(null);
  useEffect(() => { api.wp.schedule().then(setS).catch(() => {}); }, [wp]);
  if (!s) return <div className="p-3"><SkeletonRows rows={6} /></div>;
  const save = (patch) => api.wp.setSchedule(patch).then(setS).catch((e) => { notify(e.message); throw e; });
  const quiet = (patch) => save(patch).catch(() => {}); // fields that don't need to roll back
  const num = (key, min, max) => (
    <input className="input w-24 text-right" type="number" min={min} max={max} defaultValue={s[key]} key={s[key]}
      onBlur={(e) => Number(e.target.value) !== s[key] && quiet({ [key]: Number(e.target.value) })}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
  );
  return (
    <div className={`grid grid-cols-2 items-start gap-3 p-3 ${admin ? '' : 'pointer-events-none opacity-60'}`} title={admin ? '' : 'Only admins can change the schedule'}>
      <div className="rounded-xl bg-panel">
        <Row title="Scheduled updates" text={s.next ? `Next run ${dateTime(s.next)}` : 'Off. Updates only run when you start them.'}>
          <Toggle label="Scheduled updates" checked={s.wpAuto} onChange={(v) => save({ wpAuto: v })} />
        </Row>
        <Row title="Update plugins" text="Per site and per plugin choices still apply"><Toggle label="Update plugins" checked={s.wpAutoPlugins} onChange={(v) => save({ wpAutoPlugins: v })} /></Row>
        <Row title="Update themes" text="Runs separately from plugins, per site"><Toggle label="Update themes" checked={s.wpAutoThemes} onChange={(v) => save({ wpAutoThemes: v })} /></Row>
        <Row title="Frequency"><Select className="w-32" value={s.wpFrequency} onChange={(v) => quiet({ wpFrequency: v })} options={[['daily', 'Daily'], ['weekly', 'Weekly']]} /></Row>
        {s.wpFrequency === 'weekly' && <Row title="Day"><Select className="w-36" value={s.wpDay} onChange={(v) => quiet({ wpDay: Number(v) })} options={DAYS} /></Row>}
        <Row title="Time" text="Uses this computer's clock. A missed run starts when SiteWatch next opens.">
          <TimePicker value={s.wpTime} onChange={(v) => quiet({ wpTime: v })} />
        </Row>
      </div>
      <div className="rounded-xl bg-panel">
        <Row title="Connection check" text="How often each site is checked for updates and problems">{num('wpCheckEvery', 5, 1440)}<span className="w-14 text-xs text-muted">minutes</span></Row>
        <Row title="Recover stuck maintenance mode" text="Remove a stale .maintenance file when no update is running"><Toggle label="Recover stuck maintenance mode" checked={s.wpAutoMaint} onChange={(v) => save({ wpAutoMaint: v })} /></Row>
        <Row title="Maintenance timeout" text="How long maintenance mode can last before it counts as stuck">{num('wpMaintTimeout', 5, 240)}<span className="w-14 text-xs text-muted">minutes</span></Row>
      </div>
    </div>
  );
}

export default function WordPress({ wp, admin, notify }) {
  const [tab, setTab] = useState('sites');
  const [view, setView] = useView('wordpress');
  const [sites, setSites] = useState(() => cache.read('wp:sites')); // null until the first load
  const [form, setForm] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [confirm, setConfirm] = useState(null);

  useEffect(() => { api.wp.sites().then((r) => { setSites(r); cache.write('wp:sites', r); }).catch(() => {}); }, [wp]);

  async function save(data) {
    if (form.id) await api.wp.update(form.id, data);
    else await api.wp.add(data);
    setForm(null);
    setSites(await api.wp.sites());
  }
  const saveAgent = async () => { const f = await api.wp.saveAgent().catch((e) => notify(e.message)); if (f) notify(`Agent plugin saved to ${f}`); };
  const runNow = () => api.wp.runNow().then(() => notify('Checking all sites and queueing updates')).catch((e) => notify(e.message));
  const remove = (s) => setConfirm({
    title: `Remove ${s.name}?`,
    text: 'The site and its update history are removed from SiteWatch. Nothing changes on the website.',
    action: 'Remove',
    onConfirm: () => api.wp.remove(s.id).then(() => api.wp.sites().then(setSites)).catch((e) => notify(e.message)),
  });
  const clearHistory = (siteId) => setConfirm({
    title: 'Clear history?',
    text: `Finished entries for ${siteId ? sites?.find((s) => s.id === Number(siteId))?.name : 'all websites'} will be removed. Running and queued updates are kept.`,
    action: 'Clear',
    onConfirm: () => api.wp.clearJobs({ siteId: siteId || null }).catch((e) => notify(e.message)),
  });
  const queuedTotal = Object.values(wp?.queued || {}).reduce((a, b) => a + b, 0);
  const cancelQueued = () => api.wp.cancelAll({}).then((n) => notify(`${n} queued update${n === 1 ? '' : 's'} cancelled, running ones will finish`)).catch((e) => notify(e.message));
  const open = sites?.find((s) => s.id === openId);
  const checking = wp?.checking || [];

  return (
    <>
      <PageHeader title="WordPress" subtitle="Plugin and theme updates with automatic restore">
        {tab === 'sites' && <ViewToggle value={view} onChange={setView} />}
        <Button variant="ghost" icon={Download} onClick={saveAgent}>Agent plugin</Button>
        {admin && (queuedTotal > 0
          ? <Button icon={X} onClick={cancelQueued}>Cancel updates</Button>
          : <Button icon={Play} onClick={runNow} disabled={!sites?.length}>Run updates now</Button>)}
        {admin && <Button variant="primary" icon={Plus} onClick={() => setForm({})}>Add website</Button>}
      </PageHeader>

      <div className="mb-3"><Tabs value={tab} onChange={setTab} tabs={[['sites', 'Websites'], ['activity', 'Activity'], ['schedule', 'Schedule']]} /></div>

      {tab === 'sites' && !sites ? (view === 'grid' ? <CardSkeletons /> : <Card><SkeletonRows /></Card>)
        : tab === 'sites' && view === 'grid' && sites.length > 0
        ? <SiteCards sites={sites} checking={checking} progress={wp?.sites} admin={admin} onOpen={setOpenId} onEdit={setForm} onRemove={remove} notify={notify} />
        : (
      <Card key={tab} className="tab-in">
          {tab === 'sites' && <Sites sites={sites} checking={checking} progress={wp?.sites} admin={admin} onOpen={setOpenId} onEdit={setForm} onRemove={remove} onAdd={() => setForm({})} notify={notify} />}
          {tab === 'activity' && <Activity sites={sites || []} wp={wp} admin={admin} onClear={clearHistory} />}
          {tab === 'schedule' && <Schedule wp={wp} admin={admin} notify={notify} />}
        </Card>
        )}

      {form && <SiteForm site={form} onSave={save} onClose={() => setForm(null)} />}
      {open && <SiteDetail site={open} admin={admin} checking={checking.includes(open.id)} progress={wp?.progress} queued={wp?.queued?.[open.id] || 0} notify={notify} onClose={() => setOpenId(null)} />}
      {confirm && <Confirm {...confirm} onClose={() => setConfirm(null)} />}
    </>
  );
}