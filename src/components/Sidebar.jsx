import { LayoutGrid, Globe, TriangleAlert, Blocks, Users, Settings, Pause, Play, LogOut, RefreshCw } from 'lucide-react';
import { api } from '../lib/api';
import Logo from './Logo';
import { Button } from './ui';

const NAV = [
  ['overview', 'Overview', LayoutGrid],
  ['monitors', 'Monitors', Globe],
  ['incidents', 'Incidents', TriangleAlert],
  ['wordpress', 'WordPress', Blocks],
  ['team', 'Team', Users],
  ['settings', 'Settings', Settings],
];

export default function Sidebar({ page, onNavigate, status, wp, team, admin, update, onToggleAll }) {
  // Badges only when something needs attention: sites down, updates waiting
  const badges = { incidents: status?.down, wordpress: wp?.updates };
  const paused = status?.pausedAll;

  return (
    <aside className="flex w-[232px] shrink-0 flex-col rounded-xl2 bg-panel p-4">
      <div className="flex items-center gap-2.5 px-2 pb-7 pt-1">
        <Logo />
        <span className="text-[15px] font-bold tracking-tight">SiteWatch</span>
      </div>

      <nav className="relative flex flex-col gap-1">
        {/* Sliding active indicator: each row is 40px + 4px gap */}
        <span
          className="absolute left-0 top-0 h-10 w-full rounded-full bg-raised transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: `translateY(${NAV.findIndex(([id]) => id === page) * 44}px)` }}
        />
        {NAV.map(([id, label, Icon]) => {
          const active = page === id;
          const badge = badges[id];
          return (
            <button
              key={id}
              onClick={() => onNavigate(id)}
              className={`relative flex h-10 items-center gap-3 rounded-full px-3.5 text-left transition-colors duration-200 ${active ? 'font-medium text-fg' : 'text-muted hover:text-fg'}`}
            >
              <Icon size={16} strokeWidth={active ? 2.2 : 1.8} />
              <span className="flex-1">{label}</span>
              {badge > 0 && (
                <span className={`grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-semibold text-white ${id === 'incidents' ? 'bg-down' : 'bg-brand'}`}>
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="mt-auto rounded-xl2 bg-card p-4">
        <p className="text-[15px] font-semibold">{paused ? 'Monitoring paused' : 'Monitoring active'}</p>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          {paused ? 'Paused for the whole team until someone resumes.' : 'The team server checks every site, even when this PC is off.'}
        </p>
        {admin && (
          <Button variant="inverse" icon={paused ? Play : Pause} className="mt-4 w-full" onClick={onToggleAll}>
            {paused ? 'Resume all' : 'Pause all'}
          </Button>
        )}
      </div>

      {update?.state === 'ready' && (
        <Button variant="primary" icon={RefreshCw} className="mt-3 w-full" onClick={() => api.update.install()}>
          Restart to update
        </Button>
      )}
      {update?.state === 'downloading' && (
        <p className="mt-3 px-2 text-xs text-muted">Downloading update {update.version} ({update.percent || 0}%)</p>
      )}

      {team?.joined && (
        <div className="mt-3 flex items-center gap-2 px-2">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-raised text-[13px] font-semibold" title={team.me?.name}>
            {(team.me?.name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('')}
          </div>
          <span className="flex-1" />
          <button onClick={() => api.team.logout()} title="Sign out" aria-label="Sign out"
            className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-muted transition-colors hover:bg-raised hover:text-fg">
            <LogOut size={14} />Sign out
          </button>
        </div>
      )}
    </aside>
  );
}