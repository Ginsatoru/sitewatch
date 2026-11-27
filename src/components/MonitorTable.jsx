import { RefreshCw, Pause, Play, Pencil, Trash2, Hand } from 'lucide-react';
import AckChip from './team/AckChip';
import StatusPill from './StatusPill';
import { IconButton } from './ui';
import { timeAgo, duration, uptime, host } from '../lib/format';

// full = Monitors page (all management actions); otherwise compact Overview actions
export default function MonitorTable({ monitors, checking = [], actions, full }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px]">
        <thead className="border-b border-divider">
          <tr>
            <th className="th">Website</th>
            <th className="th">URL</th>
            <th className="th">Status</th>
            <th className="th">Up / down time</th>
            <th className="th">Last checked</th>
            <th className="th text-right">Uptime (30d)</th>
            <th className="th text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {monitors.map((m) => {
            const busy = checking.includes(m.id);
            return (
              <tr key={m.id} onClick={() => actions.details(m.id)} className="cursor-pointer border-b border-divider last:border-0 transition-colors hover:bg-raised/50">
                <td className="td max-w-[220px] truncate font-medium">{m.name}</td>
                <td className="td max-w-[240px] truncate text-muted" title={m.url}>{host(m.url)}</td>
                <td className="td"><span className="flex items-center gap-2"><StatusPill status={m.status} fails={m.fails} /><AckChip incident={m.incident} /></span></td>
                <td className="td">
                  {m.status_since && (m.status === 'up' || m.status === 'down')
                    ? <span className={m.status === 'up' ? 'text-up' : 'text-down'}>{m.status === 'up' ? 'Up' : 'Down'} {duration(Date.now() - m.status_since)}</span>
                    : <span className="text-muted">-</span>}
                </td>
                <td className="td text-muted" title={m.last_error || ''}>{timeAgo(m.last_checked)}</td>
                <td className="td text-right">{uptime(m.uptime)}</td>
                <td className="td" onClick={(e) => e.stopPropagation()}>
                  <div className="flex justify-end gap-0.5">
                    {m.incident && <IconButton icon={Hand} label="I'm on it" className="text-brand" onClick={() => actions.ack(m)} />}
                    <IconButton icon={RefreshCw} label="Check now" spin={busy} disabled={busy} onClick={() => actions.check(m.id)} />
                    {full && (m.active
                      ? <IconButton icon={Pause} label="Pause" onClick={() => actions.pause(m.id)} />
                      : <IconButton icon={Play} label="Resume" onClick={() => actions.resume(m.id)} />)}
                    {full && <IconButton icon={Pencil} label="Edit" onClick={() => actions.edit(m)} />}
                    {full && <IconButton icon={Trash2} label="Delete" className="hover:text-down" onClick={() => actions.remove(m)} />}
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
