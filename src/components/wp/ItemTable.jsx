import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { Button, Toggle, IconButton } from '../ui';
import { JobPill } from './Pills';
import { api } from '../../lib/api';
import { timeAgo } from '../../lib/format';

// Plugins or themes of one site: select, update and choose what updates automatically
export default function ItemTable({ site, type, progress = {}, admin, notify }) {
  const [sel, setSel] = useState([]);
  const items = [...((type === 'theme' ? site.info?.themes : site.info?.plugins) || [])]
    .sort((a, b) => b.active - a.active || !!b.update - !!a.update || a.name.localeCompare(b.name));
  const latest = Object.fromEntries((site.latest || []).filter((l) => l.kind === type).map((l) => [l.item, l]));
  // Inactive plugins and themes are left alone (no update, not counted)
  const canUpdate = (i) => admin && i.update && !i.agent && i.active; // only admins run updates
  const updatable = items.filter(canUpdate).map((i) => i.file);
  const chosen = sel.filter((f) => updatable.includes(f));
  const word = type === 'theme' ? 'theme' : 'plugin';

  const update = async (files) => {
    try {
      const n = await api.wp.updateItems({ siteId: site.id, type, items: files });
      notify(`${n} ${word} update${n > 1 ? 's' : ''} queued`);
      setSel([]);
    } catch (err) { notify(err.message); }
  };
  const setAuto = (file, on) => api.wp.setExcluded({ siteId: site.id, key: `${type}:${file}`, excluded: !on }).catch((e) => notify(e.message));
  const flip = (file) => setSel((s) => (s.includes(file) ? s.filter((f) => f !== file) : [...s, file]));

  return (
    <>
      <div className="flex h-12 items-center gap-2 pb-3">
        {!admin ? <span className="text-muted">Only admins can run updates</span> : updatable.length ? (
          <>
            <Button icon={Download} disabled={!chosen.length} onClick={() => update(chosen)}>Update selected</Button>
            <Button variant="primary" icon={Download} onClick={() => update(updatable)}>Update all</Button>
          </>
        ) : <span className="text-muted">All active {word}s are up to date</span>}
      </div>
      <div className="max-h-[52vh] overflow-auto rounded-xl bg-card">
        <table className="w-full min-w-[760px]">
          <thead className="sticky top-0 z-10 border-b border-divider bg-card">
            <tr>
              <th className="th w-10">
                {updatable.length > 0 && <input type="checkbox" aria-label="Select all" checked={chosen.length === updatable.length}
                  onChange={(e) => setSel(e.target.checked ? updatable : [])} />}
              </th>
              <th className="th">Name</th>
              <th className="th">Installed</th>
              <th className="th">Latest</th>
              <th className="th">Status</th>
              <th className="th">Last update</th>
              <th className="th" title="Included in scheduled updates">Auto</th>
              <th className="th" />
            </tr>
          </thead>
          <tbody>
            {items.map((i) => {
              const last = latest[i.file];
              const can = canUpdate(i);
              return (
                <tr key={i.file} className="border-b border-divider last:border-0">
                  <td className="td">{can && <input type="checkbox" aria-label={`Select ${i.name}`} checked={sel.includes(i.file)} onChange={() => flip(i.file)} />}</td>
                  <td className="td max-w-[260px] truncate font-medium" title={i.file}>{i.name}</td>
                  <td className="td">{i.version}</td>
                  <td className={`td ${can ? 'font-medium text-brand' : 'text-muted'}`}>{i.update || 'Up to date'}</td>
                  <td className="td text-muted">{i.active ? 'Active' : 'Inactive'}</td>
                  <td className="td">
                    {last ? <span className="flex items-center gap-2"><JobPill status={last.status} pct={progress[last.id]} />{admin && last.status === 'pending' && <IconButton icon={X} label="Cancel" className="h-6 w-6" onClick={() => api.wp.cancel(last.id).catch((e) => notify(e.message))} />}{last.finished_at && <span className="text-xs text-muted">{timeAgo(last.finished_at)}</span>}</span> : <span className="text-muted">-</span>}
                  </td>
                  <td className={`td ${admin ? '' : 'pointer-events-none opacity-60'}`}>{!i.agent && i.active && <Toggle label={`Auto update ${i.name}`} checked={!site.excluded.includes(`${type}:${i.file}`)} onChange={(on) => setAuto(i.file, on)} />}</td>
                  <td className="td text-right">{can && <Button className="h-8 px-3" onClick={() => update([i.file])}>Update</Button>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}