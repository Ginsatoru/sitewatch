import { ArrowUpRight } from 'lucide-react';

export default function StatCard({ icon: Icon, value, label, note, highlight, tone, onOpen }) {
  const base = highlight ? 'bg-brand text-white' : 'bg-card';
  const soft = highlight ? 'text-white' : 'text-muted';
  const ring = highlight ? 'bg-white/15 hover:bg-white/25' : 'bg-raised hover:bg-raised/70';
  return (
    <div className={`flex min-h-[148px] flex-col rounded-xl2 p-4 ${base}`}>
      <div className="flex items-start justify-between">
        <div className={`grid h-9 w-9 place-items-center rounded-full ${highlight ? 'bg-white/15' : 'bg-raised'}`}>
          <Icon size={16} />
        </div>
        {onOpen && (
          <button onClick={onOpen} aria-label={`Open ${label}`} className={`grid h-9 w-9 place-items-center rounded-full transition-colors ${ring}`}>
            <ArrowUpRight size={16} />
          </button>
        )}
      </div>
      <div className="mt-auto">
        <div className="flex items-baseline gap-2">
          <span className={`text-[30px] font-semibold leading-none tracking-tight ${tone === 'down' ? 'text-down' : ''}`}>{value}</span>
          {note && <span className={`text-xs ${soft}`}>{note}</span>}
        </div>
        <p className={`mt-2 text-xs ${soft}`}>{label}</p>
      </div>
    </div>
  );
}
