import { useEffect, useState } from 'react';
import { RefreshCw, ExternalLink, Wrench, Trash2, X } from 'lucide-react';
import Modal from '../Modal';
import Confirm from '../Confirm';
import { Button, Tabs, Toggle, SkeletonRows } from '../ui';
import { SitePill } from './Pills';
import ItemTable from './ItemTable';
import ActivityTable from './ActivityTable';
import { api } from '../../lib/api';
import { timeAgo } from '../../lib/format';

const count = (list) => (list || []).filter((i) => i.update && !i.agent && i.active).length;
const Tab = ({ label, n }) => (
  <span className="flex items-center gap-1.5">{label}{n > 0 && <span className="grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-[10px] font-semibold text-white">{n}</span>}</span>
);

const Row = ({ title, text, children }) => (
  <div className="flex items-center justify-between gap-6 border-b border-divider py-3.5 last:border-0">
    <div><p className="font-medium">{title}</p>{text && <p className="mt-0.5 text-xs text-muted">{text}</p>}</div>
    <div className="flex shrink-0 items-center gap-2">{children}</div>
  </div>
);

export default function SiteDetail({ site, checking, progress, queued = 0, admin, notify, onClose }) {
  const [tab, setTab] = useState('plugins');
  const [jobs, setJobs] = useState(null); // null until loaded
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const info = site.info || {};

  useEffect(() => {
    if (tab === 'history') api.wp.jobs({ siteId: site.id }).then(setJobs).catch(() => setJobs([]));
  }, [tab, site]);

  const run = (fn) => async () => {
    setBusy(true);
    try { await fn(); } catch (err) { notify(err.message); }
    setBusy(false);
  };
  const clearMaintenance = run(async () => notify((await api.wp.clearMaintenance(site.id)).message));
  const setAuto = (patch) => api.wp.setAuto({ siteId: site.id, plugins: !!site.auto_plugins, themes: !!site.auto_themes, ...patch }).catch((e) => notify(e.message));

  return (
    <Modal title={site.name} subtitle={site.url} onClose={onClose} width="max-w-6xl">
      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        <SitePill status={checking ? 'checking' : site.status} error={site.error} />
        {info.wp && <span className="text-muted">WordPress {info.wp}</span>}
        {info.php && <span className="text-muted">PHP {info.php}</span>}
        <span className="text-muted">Checked {timeAgo(site.last_check)}</span>
        <div className="ml-auto flex gap-2">
          {admin && queued > 0 && <Button variant="ghost" icon={X} onClick={() => api.wp.cancelAll({ siteId: site.id }).then((n) => notify(`${n} queued update${n === 1 ? '' : 's'} cancelled`)).catch((e) => notify(e.message))}>Cancel queued</Button>}
          <Button variant="ghost" icon={ExternalLink} onClick={() => window.open(site.url)}>Open site</Button>
          <Button icon={RefreshCw} busy={checking} onClick={() => api.wp.test(site.id).catch((e) => notify(e.message))}>Refresh</Button>
        </div>
      </div>
      {site.status === 'error' && <p className="mb-4 rounded-xl bg-down/10 px-4 py-3 text-down">{site.error}</p>}
      {info.direct === false && <p className="mb-4 rounded-xl bg-amber-400/10 px-4 py-3 text-amber-400">WordPress on this server cannot write files directly, so updates will fail. Ask the host to allow direct file access.</p>}

      <div className="mb-4">
        <Tabs value={tab} onChange={setTab} tabs={[
          ['plugins', <Tab label="Plugins" n={count(info.plugins, 'plugin')} />],
          ['themes', <Tab label="Themes" n={count(info.themes, 'theme')} />],
          ['history', 'History'],
          ['settings', 'Settings'],
        ]} />
      </div>

      {(tab === 'plugins' || tab === 'themes') && (info.plugins
        ? <ItemTable key={tab} site={site} type={tab === 'themes' ? 'theme' : 'plugin'} progress={progress} admin={admin} notify={notify} />
        : <p className="py-10 text-center text-muted">Connect the site to see its {tab}.</p>)}

      {tab === 'history' && (
        <>
        <div className="flex justify-end pb-3">
          {admin && <Button variant="ghost" icon={Trash2} disabled={!jobs?.length} onClick={() => setConfirm(true)}>Clear history</Button>}
        </div>
        <div className="overflow-hidden rounded-xl bg-card">
          {!jobs ? <SkeletonRows rows={4} /> : jobs.length ? <ActivityTable jobs={jobs} progress={progress} admin={admin} showSite={false} height="max-h-[52vh]" headBg="bg-card" /> : <p className="py-10 text-center text-muted">No activity yet.</p>}
        </div>
        </>
      )}

      {tab === 'settings' && (
        <div className={`rounded-xl bg-card px-4 ${admin ? '' : 'pointer-events-none opacity-60'}`}>
          <Row title="Automatic plugin updates" text="Include this site's plugins in scheduled updates">
            <Toggle label="Automatic plugin updates" checked={!!site.auto_plugins} onChange={(v) => setAuto({ plugins: v })} />
          </Row>
          <Row title="Automatic theme updates" text="Include this site's themes in scheduled updates">
            <Toggle label="Automatic theme updates" checked={!!site.auto_themes} onChange={(v) => setAuto({ themes: v })} />
          </Row>
          <Row title="Maintenance mode" text={info.maintenance?.exists ? `Active for ${Math.round(info.maintenance.age / 60)} minutes` : 'Not in maintenance mode'}>
            <Button icon={Wrench} busy={busy} onClick={clearMaintenance}>Clear stuck maintenance</Button>
          </Row>
          <Row title="Backups kept on the server" text="Only kept when an update could not be finished or restored automatically">
            <span className={info.backups?.length ? 'font-medium text-down' : 'text-muted'}>
              {info.backups?.length ? info.backups.map((b) => `${b.slug} (${b.state})`).join(', ') : 'None'}
            </span>
          </Row>
        </div>
      )}
      {confirm && (
        <Confirm title="Clear history?" text="Finished entries for this website will be removed. Running and queued updates are kept." action="Clear"
          onConfirm={() => api.wp.clearJobs({ siteId: site.id }).then(() => setJobs([])).catch((e) => notify(e.message))} onClose={() => setConfirm(false)} />
      )}
    </Modal>
  );
}