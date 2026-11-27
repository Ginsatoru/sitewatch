import { useEffect } from 'react';
import { X } from 'lucide-react';
import { IconButton } from './ui';

export default function Modal({ title, subtitle, onClose, children, width = 'max-w-lg' }) {
  useEffect(() => {
    if (!onClose) return undefined; // a required step, like joining the team, can't be dismissed
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fade-in fixed inset-0 z-40 grid place-items-center bg-black/60 p-6" onMouseDown={onClose || undefined}>
      <div className={`pop-in w-full ${width} rounded-xl2 bg-panel`} onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <header className="flex items-start justify-between gap-4 px-5 pb-1 pt-5">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold">{title}</h2>
            {subtitle && <p className="mt-0.5 truncate text-muted">{subtitle}</p>}
          </div>
          {onClose && <IconButton icon={X} label="Close" onClick={onClose} className="-mr-1 -mt-1" />}
        </header>
        <div className="p-5 pt-4">{children}</div>
      </div>
    </div>
  );
}
