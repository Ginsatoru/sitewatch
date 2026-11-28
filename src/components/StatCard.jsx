import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';

// Numbers count to their new value with an ease-out, like iOS widgets
function useCount(target) {
  const [shown, setShown] = useState(0); // counts up from 0 when the card first appears
  const from = useRef(shown);
  useEffect(() => {
    if (typeof target !== 'number') return undefined;
    const start = performance.now();
    const a = from.current;
    let raf;
    const step = (now) => {
      const t = Math.min(1, (now - start) / 700);
      const v = a + (target - a) * (1 - Math.pow(1 - t, 4));
      setShown(Math.round(v));
      if (t < 1) raf = requestAnimationFrame(step); else from.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return typeof target === 'number' ? shown : target;
}

export default function StatCard({ icon: Icon, value: raw, label, note, highlight, tone, onOpen }) {
  const value = useCount(raw);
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
