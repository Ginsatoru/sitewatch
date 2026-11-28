import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { IconButton } from './ui';

export default function Modal({ title, subtitle, onClose, children, width = 'max-w-lg' }) {
  const [closing, setClosing] = useState(false);
  // The body's height follows its content with a spring, so switching to a shorter or taller tab
  // resizes the sheet smoothly instead of snapping
  const inner = useRef(null);
  const [height, setHeight] = useState(null);
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setHeight(e.target.offsetHeight));
    ro.observe(inner.current);
    return () => ro.disconnect();
  }, []);
  // Plays the exit animation, then tells the parent to remove the modal
  const close = onClose && (() => { if (!closing) { setClosing(true); setTimeout(onClose, 190); } });
  useEffect(() => {
    if (!onClose) return undefined; // a required step, like joining the team, can't be dismissed
    const onKey = (e) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, closing]);

  // Rendered on <body> so page animations (transforms) can't shrink or offset the overlay
  return createPortal(
    <div className={`${closing ? 'fade-out' : 'overlay-in'} fixed inset-0 z-40 grid place-items-center bg-black/50 p-6 backdrop-blur-[3px]`} onMouseDown={close || undefined}>
      <div className={`${closing ? 'pop-out' : 'pop-in'} w-full ${width} rounded-xl2 bg-panel`} onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <header className="flex items-start justify-between gap-4 px-5 pb-1 pt-5">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold">{title}</h2>
            {subtitle && <p className="mt-0.5 truncate text-muted">{subtitle}</p>}
          </div>
          {onClose && <IconButton icon={X} label="Close" onClick={close} className="-mr-1 -mt-1" />}
        </header>
        <div className="overflow-hidden transition-[height] duration-[600ms] ease-[var(--ios)]" style={{ height: height ?? 'auto' }}>
          <div ref={inner} className="p-5 pt-4">{children}</div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
