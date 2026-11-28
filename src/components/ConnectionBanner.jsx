import { useEffect, useRef, useState } from 'react';
import { CloudOff, Check } from 'lucide-react';
import { Dots } from './ui';

// Slides open when the team server connection drops (after a short grace period so a quick blip
// shows nothing), says "Reconnected" briefly when it returns, then slides closed.
export default function ConnectionBanner({ joined, connected }) {
  const [mode, setMode] = useState(null); // null | 'lost' | 'back'
  const timer = useRef(null);
  const modeRef = useRef(null);
  modeRef.current = mode;

  useEffect(() => {
    clearTimeout(timer.current);
    if (!joined) { setMode(null); return undefined; }
    if (!connected) timer.current = setTimeout(() => setMode('lost'), 2500);
    else if (modeRef.current === 'lost') {
      setMode('back');
      timer.current = setTimeout(() => setMode(null), 1800);
    } else setMode(null);
    return () => clearTimeout(timer.current);
  }, [joined, connected]);

  const back = mode === 'back';
  return (
    <div className={`grid transition-[grid-template-rows,opacity,margin] duration-[600ms] ease-[var(--ios)] ${mode ? 'mb-4 grid-rows-[1fr] opacity-100' : 'mb-0 grid-rows-[0fr] opacity-0'}`}>
      <div className="overflow-hidden">
        <div className={`flex items-center gap-3 rounded-xl px-4 py-3 transition-colors duration-500 ${back ? 'bg-up/10 text-up' : 'bg-down/10 text-down'}`}>
          {back ? <Check size={16} /> : <CloudOff size={16} />}
          <p className="font-medium">{back ? 'Reconnected' : 'Connection lost. Reconnecting'}</p>
          {!back && <Dots className="ml-0.5" />}
        </div>
      </div>
    </div>
  );
}