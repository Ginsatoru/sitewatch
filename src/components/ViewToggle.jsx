import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Skeleton } from './ui';
import { LayoutGrid, List } from 'lucide-react';

// Remembers list or card view per page on this PC
export function useView(key, fallback = 'list') {
  const [view, setView] = useState(() => localStorage.getItem(`view:${key}`) || fallback);
  return [view, (v) => { localStorage.setItem(`view:${key}`, v); setView(v); }];
}

export default function ViewToggle({ value, onChange }) {
  return (
    <div className="relative inline-flex rounded-full bg-raised p-1">
      <span className="absolute bottom-1 left-1 top-1 w-8 rounded-full bg-panel shadow-sm transition-transform duration-[600ms] ease-[var(--spring)]"
        style={{ transform: `translateX(${value === 'grid' ? 32 : 0}px)` }} />
      {[['list', List, 'List view'], ['grid', LayoutGrid, 'Card view']].map(([id, Icon, label]) => (
        <button key={id} title={label} aria-label={label} onClick={() => onChange(id)}
          className={`relative grid h-7 w-8 place-items-center rounded-full transition-colors duration-300 ${value === id ? 'text-fg' : 'text-muted hover:text-fg'}`}>
          <Icon size={15} />
        </button>
      ))}
    </div>
  );
}

// Shared card grid and card shell (picture-style block on top, details and pill actions below)
export const CardGrid = ({ children }) => <div className="stagger grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3">{children}</div>;

// Card-shaped placeholders while data loads
export const CardSkeletons = ({ count = 4 }) => (
  <CardGrid>
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className="rounded-xl2 bg-card p-3">
        <Skeleton className="block h-28 w-full rounded-xl" />
        <Skeleton className="mt-4 block h-4 w-32" />
        <Skeleton className="mt-2 block h-3.5 w-44" />
        <Skeleton className="mt-4 block h-9 w-full rounded-full" />
      </div>
    ))}
  </CardGrid>
);

export function ItemCard({ top, media, children, onClick }) {
  return (
    <div onClick={onClick} className={`flex flex-col rounded-xl2 bg-card p-3 ${onClick ? 'press-card cursor-pointer hover:bg-raised/40' : ''}`}>
      {media || <div className="rounded-xl bg-raised px-4 py-4">{top}</div>}
      <div className="flex flex-1 flex-col px-1 pb-1 pt-3">{children}</div>
    </div>
  );
}

// Customer site logo, found and cached by the team server (initials until it arrives or if none)
const logos = new Map();
export function SiteLogo({ url, name }) {
  // undefined = still loading (pulsing box), null = no logo (initials)
  const [src, setSrc] = useState(() => (logos.get(url) instanceof Promise ? undefined : logos.get(url)));
  useEffect(() => {
    if (!logos.has(url)) logos.set(url, api.team.logo(url).catch(() => null).then((d) => { logos.set(url, d); return d; }));
    Promise.resolve(logos.get(url)).then((d) => setSrc(d || null));
  }, [url]);
  if (src === undefined) return <Skeleton className="block h-28 w-full rounded-xl" />;
  const initials = (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  return (
    <div className="grid h-28 place-items-center overflow-hidden rounded-xl bg-white px-6">
      {src ? <img src={src} alt="" className="max-h-16 max-w-full object-contain" />
        : <span className="text-2xl font-semibold text-black/40">{initials}</span>}
    </div>
  );
}
