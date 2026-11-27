import { RefreshCw, Pause, Play, Pencil, Trash2, Hand } from 'lucide-react';
import AckChip from './team/AckChip';
import { StatusDot } from './StatusPill';
import { Button } from './ui';
import { CardGrid, ItemCard, SiteLogo } from './ViewToggle';
import { duration, uptime, host } from '../lib/format';

// Card view of monitors. full = admin management actions.
export default function MonitorCards({ monitors, checking = [], actions, full }) {
  return (
    <CardGrid>
      {monitors.map((m) => {
        const busy = checking.includes(m.id);
        const live = m.status_since && (m.status === 'up' || m.status === 'down');
        return (
          <ItemCard key={m.id} onClick={() => actions.details(m.id)} media={<SiteLogo url={m.url} name={m.name} />}>
            <p className="truncate text-[15px] font-semibold">{m.name}</p>
            <p className="truncate text-muted" title={m.url}>{host(m.url)}</p>
            <div className="mt-2 flex items-center gap-2 text-xs">
              <StatusDot status={m.status} title={m.last_error || undefined} />
              <span className={`font-semibold ${!live ? 'text-muted' : m.status === 'up' ? 'text-up' : 'text-down'}`}>
                {live ? `${m.status === 'up' ? 'Up' : 'Down'} ${duration(Date.now() - m.status_since)}` : m.status === 'paused' ? 'Paused' : 'Pending'}
              </span>
              <span className="ml-auto text-muted">{uptime(m.uptime)} uptime</span>
            </div>
            {m.incident && <div className="mt-2"><AckChip incident={m.incident} /></div>}
            <div className="mt-4 flex gap-2" onClick={(e) => e.stopPropagation()}>
              {/* With admin buttons there is only room for icons, so the main action keeps its label */}
              {m.incident && <Button icon={Hand} className="flex-1 px-3" aria-label="I'm on it" onClick={() => actions.ack(m)}>On it</Button>}
              {!(m.incident && full) && <Button icon={RefreshCw} busy={busy} className={m.incident || full ? 'px-3' : 'flex-1'} aria-label="Check now" onClick={() => actions.check(m.id)}>{m.incident || full ? '' : 'Check now'}</Button>}
              {full && <Button icon={m.active ? Pause : Play} className="px-3" aria-label={m.active ? 'Pause' : 'Resume'} onClick={() => (m.active ? actions.pause(m.id) : actions.resume(m.id))} />}
              {full && <Button icon={Pencil} className="px-3" aria-label="Edit" onClick={() => actions.edit(m)} />}
              {full && <Button icon={Trash2} aria-label="Delete" className="px-3 hover:text-down" onClick={() => actions.remove(m)} />}
            </div>
          </ItemCard>
        );
      })}
    </CardGrid>
  );
}
