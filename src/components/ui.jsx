import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronsUpDown } from 'lucide-react';

const VARIANTS = {
  primary: 'bg-brand text-white hover:bg-brand/90',
  secondary: 'bg-raised text-fg hover:bg-raised/70',
  inverse: 'bg-fg text-inverse hover:bg-fg/90',
  ghost: 'text-muted hover:text-fg hover:bg-raised',
  danger: 'bg-down text-white hover:bg-down/90',
};

export function Button({ variant = 'secondary', icon: Icon, busy, className = '', children, ...props }) {
  return (
    <button
      className={`relative inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 text-[13px] font-medium press ${busy ? 'cursor-default' : 'disabled:opacity-50'} ${VARIANTS[variant]} ${className}`}
      {...props}
      disabled={busy || props.disabled}
    >
      {/* While busy the label keeps its space (no jump) and the typing dots sit on top, full colour */}
      <span className={`inline-flex items-center gap-2 ${busy ? 'invisible' : ''}`}>
        {Icon && <Icon size={15} strokeWidth={2} />}
        {children}
      </span>
      {busy && <Dots className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" />}
    </button>
  );
}

// Typing dots loader (same as the AAAPOS theme): three dots rising one after another
export const Dots = ({ className = '' }) => <span className={`dots ${className}`} aria-label="Loading"><i /><i /><i /></span>;

export function IconButton({ icon: Icon, label, spin, className = '', ...props }) {
  return (
    <button
      title={label}
      aria-label={label}
      className={`grid h-8 w-8 place-items-center rounded-full text-muted press hover:bg-raised hover:text-fg disabled:opacity-40 ${className}`}
      {...props}
    >
      {spin ? <Dots /> : <Icon size={15} strokeWidth={2} />}
    </button>
  );
}

export const Card = ({ className = '', children }) => (
  <section className={`rounded-xl2 bg-card ${className}`}>{children}</section>
);

// Flips instantly on click, then follows the saved value. If saving fails (onChange rejects) it flips back.
export function Toggle({ checked, onChange, label }) {
  const [on, setOn] = useState(checked);
  useEffect(() => setOn(checked), [checked]);
  const click = () => {
    const next = !on;
    setOn(next);
    Promise.resolve(onChange(next)).catch(() => setOn(checked));
  };
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={click}
      className={`press relative h-5 w-9 shrink-0 rounded-full transition-colors duration-300 ${on ? 'bg-brand' : 'bg-line'}`}
    >
      <span className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform duration-500 ease-[var(--spring)] ${on ? 'translate-x-4' : ''}`} />
    </button>
  );
}

// iOS style dropdown. onChange receives the value as a string, like a native select.
export function Select({ value, onChange, options, className = '', onOpen }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const [hi, setHi] = useState(0);
  const btn = useRef(null);
  const list = useRef(null);
  const idx = options.findIndex(([v]) => String(v) === String(value));

  const show = () => {
    const r = btn.current.getBoundingClientRect();
    const height = Math.min(options.length * 36 + 12, 300);
    const below = window.innerHeight - r.bottom > height + 12 || r.top < height + 12;
    // Anchor to the right edge when a 360px menu would run off the window
    const side = r.left + 360 > window.innerWidth - 8 ? { right: window.innerWidth - r.right } : { left: r.left };
    setPos({ ...side, minWidth: r.width, ...(below ? { top: r.bottom + 6 } : { bottom: window.innerHeight - r.top + 6 }) });
    setHi(Math.max(0, idx));
    setOpen(true);
    if (onOpen) onOpen();
  };
  const pick = (v) => {
    setOpen(false);
    if (String(v) !== String(value)) onChange(String(v));
    btn.current?.focus();
  };

  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => { if (!list.current?.contains(e.target) && !btn.current?.contains(e.target)) setOpen(false); };
    const close = (e) => { if (!list.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', outside);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    list.current?.querySelector('[data-hi]')?.scrollIntoView({ block: 'nearest' });
    return () => {
      document.removeEventListener('mousedown', outside);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [open]);

  const onKey = (e) => {
    if (!open) {
      if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); show(); }
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(options.length - 1, h + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (options[hi]) pick(options[hi][0]); }
    else if (e.key === 'Tab') setOpen(false);
  };

  return (
    <>
      <button ref={btn} type="button" onClick={() => (open ? setOpen(false) : show())} onKeyDown={onKey} aria-haspopup="listbox" aria-expanded={open}
        className={`input flex cursor-pointer items-center justify-between gap-2 text-left ${open ? 'border-brand' : ''} ${className}`}>
        <span className="truncate">{idx >= 0 ? options[idx][1] : ''}</span>
        <ChevronsUpDown size={14} className="shrink-0 text-muted" />
      </button>
      {open && pos && createPortal(
        <ul ref={list} role="listbox" style={{ position: 'fixed', ...pos }}
          className="menu-in z-[60] max-h-[300px] max-w-[360px] overflow-y-auto rounded-2xl bg-panel/95 p-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.35)] ring-1 ring-black/10 backdrop-blur-xl">
          {options.map(([v, label], i) => {
            const selected = i === idx;
            return (
              <li key={String(v)} role="option" aria-selected={selected} data-hi={i === hi ? '' : undefined}
                onMouseEnter={() => setHi(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(v)}
                className={`flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl px-2.5 py-2 text-[13px] transition-colors ${i === hi ? 'bg-raised' : ''} ${selected ? 'font-semibold' : ''}`}>
                <Check size={14} strokeWidth={2.5} className={`shrink-0 text-brand ${selected ? '' : 'invisible'}`} />
                <span className="truncate" title={label}>{label}</span>
              </li>
            );
          })}
        </ul>,
        document.body,
      )}
    </>
  );
}

export function Empty({ icon: Icon, title, text, action }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-3 grid h-11 w-11 place-items-center rounded-full bg-raised text-muted"><Icon size={18} /></div>
      <p className="font-medium">{title}</p>
      <p className="mt-1 max-w-sm text-muted">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// iOS segmented control: the white pill slides to the selected tab
export function Tabs({ value, onChange, tabs }) {
  const box = useRef(null);
  const [pill, setPill] = useState(null);
  useEffect(() => {
    const el = box.current?.querySelector(`[data-tab="${value}"]`);
    if (el) setPill({ left: el.offsetLeft, width: el.offsetWidth });
  }, [value, tabs.length]);
  return (
    <div ref={box} className="relative inline-flex rounded-full bg-raised p-1">
      {pill && <span className="absolute bottom-1 top-1 rounded-full bg-panel shadow-sm transition-all duration-[600ms] ease-[var(--spring)]" style={pill} />}
      {tabs.map(([id, label]) => (
        <button key={id} data-tab={id} onClick={() => onChange(id)}
          className={`relative h-7 rounded-full px-3.5 text-[13px] font-medium transition-colors duration-300 ${value === id ? 'text-fg' : 'text-muted hover:text-fg'}`}>
          {label}
        </button>
      ))}
    </div>
  );
}
// Loading placeholders shown until the first data arrives from the team server
export const Skeleton = ({ className = '' }) => <span className={`inline-block animate-pulse rounded-md bg-raised ${className}`} />;

export function SkeletonRows({ rows = 5 }) {
  return (
    <div className="divide-y divide-divider">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-6 px-4 py-4">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-3.5 w-44" />
          <Skeleton className="h-5 w-16 rounded-full" />
          <Skeleton className="ml-auto h-3.5 w-20" />
        </div>
      ))}
    </div>
  );
}