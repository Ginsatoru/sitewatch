import { useEffect, useState } from 'react';
import { RefreshCw, ExternalLink } from 'lucide-react';
import Modal from './Modal';
import StatusPill from './StatusPill';
import { Button, Skeleton, SkeletonRows } from './ui';
import { api } from '../lib/api';
import { timeAgo, responseTime, uptime, dateTime } from '../lib/format';

const Stat = ({ label, children }) => (
  <div className="rounded-xl bg-card px-3.5 py-3">
    <p className="text-xs text-muted">{label}</p>
    <p className="mt-1 truncate font-medium">{children}</p>
  </div>
);

export default function MonitorDetails({ monitor: m, checking, onCheck, onClose }) {
  const [history, setHistory] = useState(null); // null until loaded

  useEffect(() => {
    api.monitors.history(m.id).then(setHistory).catch(() => setHistory([]));
  }, [m.id, m.last_checked]);

  const bars = [...(history || [])].reverse();

  return (
    <Modal title={m.name} subtitle={m.url} onClose={onClose} width="max-w-2xl">
      <div className="mb-4 flex items-center justify-between">
        <StatusPill status={m.status} fails={m.fails} />
        <div className="flex gap-2">
          <Button variant="ghost" icon={ExternalLink} onClick={() => window.open(m.url)}>Open site</Button>
          <Button icon={RefreshCw} busy={checking} onClick={() => onCheck(m.id)}>Check now</Button>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2">
        <Stat label="HTTP status">{m.last_code ?? '-'}</Stat>
        <Stat label="Response time">{responseTime(m.last_ms)}</Stat>
        <Stat label="Last checked">{timeAgo(m.last_checked)}</Stat>
        <Stat label="Uptime (30d)">{uptime(m.uptime)}</Stat>
      </div>

      {m.last_error && (
        <div className="mt-3 rounded-xl bg-down/10 px-3.5 py-3 text-down">
          <p className="text-xs opacity-80">Last error</p>
          <p className="mt-0.5 font-medium">{m.last_error}</p>
        </div>
      )}

      <div className="mt-5">
        <div className="mb-2 flex items-center justify-between text-xs text-muted">
          <span>{history ? `Last ${history.length} checks` : 'Loading checks'}</span>
          <span>Every {m.interval}s, {m.timeout}s timeout, expects {m.expected}, {m.method}</span>
        </div>
        <div className="flex h-9 items-end gap-[3px]">
          {!history && <Skeleton className="block h-9 w-full" />}
          {history && bars.length === 0 && <p className="text-muted">No checks recorded yet.</p>}
          {bars.map((c) => (
            <span
              key={c.ts}
              title={`${dateTime(c.ts)}: ${c.ok ? responseTime(c.ms) : c.error}`}
              className={`flex-1 rounded-sm ${c.ok ? 'bg-up/80' : 'bg-down'}`}
              style={{ height: c.ok ? `${Math.max(30, Math.min(100, (c.ms / 1500) * 100))}%` : '100%', maxWidth: 14 }}
            />
          ))}
        </div>
        <div className="mt-4 max-h-48 overflow-y-auto rounded-xl bg-card">
          {!history && <SkeletonRows rows={3} />}
          <table className="w-full">
            <tbody>
              {(history || []).map((c) => (
                <tr key={c.ts} className="border-b border-divider last:border-0">
                  <td className="td py-2 text-muted">{dateTime(c.ts)}</td>
                  <td className="td py-2">{c.code ?? '-'}</td>
                  <td className="td py-2 text-right">{responseTime(c.ms)}</td>
                  <td className={`td py-2 ${c.ok ? 'text-up' : 'text-down'}`}>{c.ok ? 'OK' : c.error}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  );
}
