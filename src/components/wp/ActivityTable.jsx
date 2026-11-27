import { Fragment, useState } from 'react';
import { X } from 'lucide-react';
import { JobPill } from './Pills';
import { api } from '../../lib/api';
import { dateTime, duration } from '../../lib/format';

const KIND = { plugin: 'Plugin', theme: 'Theme', maintenance: 'Maintenance', run: 'Run' };

// Click a row to see each step the agent took
// Only the rows scroll; the header stays in place
export default function ActivityTable({ jobs, progress = {}, admin = false, showSite = true, height = 'max-h-[calc(100vh-270px)]', headBg = 'bg-card' }) {
  const [open, setOpen] = useState(null);
  return (
    <div className={`overflow-auto ${height}`}>
      <table className="w-full min-w-[820px]">
        <thead className={`sticky top-0 z-10 border-b border-divider ${headBg}`}>
          <tr>
            {showSite && <th className="th">Website</th>}
            <th className="th">Item</th>
            <th className="th">Version</th>
            <th className="th">Started</th>
            <th className="th">Duration</th>
            <th className="th">Status</th>
            <th className="th">Details</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((j) => (
            <Fragment key={j.id}>
              <tr onClick={() => setOpen(open === j.id ? null : j.id)} className="cursor-pointer border-b border-divider transition-colors last:border-0 hover:bg-raised/50">
                {showSite && <td className="td font-medium">{j.site_name || 'All sites'}</td>}
                <td className="td"><span className="mr-2 text-xs text-muted">{KIND[j.kind]}</span>{j.name || j.item}</td>
                <td className="td whitespace-nowrap">{j.from_version ? `${j.from_version} → ${j.status === 'successful' ? j.to_version : j.to_version || '?'}` : '-'}</td>
                <td className="td whitespace-nowrap text-muted">{dateTime(j.started_at || j.created_at)}</td>
                <td className="td">{j.started_at ? duration((j.finished_at || Date.now()) - j.started_at) : '-'}</td>
                <td className="td"><JobPill status={j.status} pct={progress[j.id]} /></td>
                <td className="td max-w-[320px] truncate text-muted" title={j.message || ''}>
                  {admin && j.status === 'pending'
                    ? <button onClick={(e) => { e.stopPropagation(); api.wp.cancel(j.id).catch(() => {}); }} className="inline-flex items-center gap-1 rounded-full bg-raised px-2.5 py-1 text-xs font-medium text-fg hover:bg-raised/70"><X size={12} />Cancel</button>
                    : j.message || '-'}
                </td>
              </tr>
              {open === j.id && j.steps.length > 0 && (
                <tr className="border-b border-divider bg-raised/40">
                  <td colSpan={showSite ? 7 : 6} className="px-4 py-3">
                    <ol className="list-decimal space-y-1 pl-5 text-xs">{j.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}