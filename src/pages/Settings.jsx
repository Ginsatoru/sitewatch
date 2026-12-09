import { useEffect, useState } from 'react';
import { FolderOpen, Play, RotateCcw, RefreshCw } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import { Card, Toggle, Select, IconButton, Button } from '../components/ui';
import { api } from '../lib/api';

const Row = ({ title, text, children }) => (
  <div className="flex items-center justify-between gap-6 border-b border-divider px-4 py-3.5 last:border-0">
    <div className="min-w-0">
      <p className="font-medium">{title}</p>
      {text && <p className="mt-0.5 text-xs text-muted">{text}</p>}
    </div>
    <div className="flex shrink-0 items-center gap-2">{children}</div>
  </div>
);

const Group = ({ title, note, children }) => (
  <Card>
    <div className="flex items-center justify-between gap-3 border-b border-divider px-4 py-3">
      <h2 className="text-[15px] font-semibold">{title}</h2>
      {note && <span className="text-xs text-muted">{note}</span>}
    </div>
    {children}
  </Card>
);

// Number input that saves on blur or Enter, and reverts if the value is rejected
function NumberField({ value, onSave, unit, min, max, disabled }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const commit = () => Number(v) !== value && onSave(Number(v)).catch(() => setV(value));
  return (
    <div className="flex items-center gap-2">
      <input className="input w-24 text-right disabled:opacity-60" type="number" min={min} max={max} value={v} disabled={disabled}
        onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      <span className="w-14 text-xs text-muted">{unit}</span>
    </div>
  );
}

// Saves immediately on change. Devices are matched by name, so an unplugged one falls back to the system default.
function OutputSelect({ value, onSave }) {
  const [devices, setDevices] = useState([]);
  const load = () => api.settings.outputs().then(setDevices).catch(() => {});
  useEffect(() => { load(); }, []);
  const missing = value && !devices.some((d) => d.label === value);
  return (
    <Select className="w-64" value={value} onOpen={load} onChange={onSave}
      options={[['', 'System default'], ...(missing ? [[value, `${value} (not found)`]] : []), ...devices.map((d) => [d.label, d.label])]} />
  );
}

function SoundField({ type, value, onSave }) {
  const name = value ? value.split(/[\\/]/).pop().replace(/^(down|up)-/, '') : 'Default sound';
  const pick = async () => { const file = await api.settings.pickSound(type); if (file) onSave(file); };
  return (
    <>
      <span className="max-w-[180px] truncate text-xs text-muted" title={value}>{name}</span>
      <IconButton icon={Play} label="Play sound" onClick={() => api.settings.testSound(type)} />
      <IconButton icon={FolderOpen} label="Choose WAV file" onClick={pick} />
      {value && <IconButton icon={RotateCcw} label="Use default sound" onClick={() => onSave('')} />}
    </>
  );
}

const UPDATE_TEXT = {
  checking: 'Checking for updates',
  latest: 'You have the latest version',
  downloading: 'Downloading the new version',
  ready: 'New version ready, restart from the sidebar',
  error: 'Could not check for updates, try again shortly',
  dev: 'Updates only work in the installed app',
};

export default function Settings({ settings: s, onSave, admin, update }) {
  // The button always shows a short "Checking" spin, then the result (latest, downloading or error)
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState(null);
  const checkNow = async () => {
    setChecking(true);
    const [r] = await Promise.all([api.update.check().catch(() => ({ state: 'error' })), new Promise((ok) => setTimeout(ok, 900))]);
    setResult(r);
    setChecking(false);
  };
  const shown = checking || update?.state === 'checking' ? 'checking' : result?.state === 'dev' ? 'dev' : update?.state;
  if (!s) return null;
  const set = (key) => (value) => onSave({ [key]: value });

  return (
    <>
      <PageHeader title="Settings" subtitle="Monitoring settings are shared with the team, the rest are for this PC only" />
      <div className="grid grid-cols-2 items-start gap-3">
        <div className="flex flex-col gap-3">
          <Group title="Monitoring" note={admin ? null : 'Managed by admins'}>
            <Row title="Default check interval" text="Used for new monitors">
              <NumberField value={s.interval} onSave={set('interval')} unit="seconds" min={10} disabled={!admin} max={86400} />
            </Row>
            <Row title="Request timeout" text="Default for new monitors">
              <NumberField value={s.timeout} onSave={set('timeout')} unit="seconds" min={1} disabled={!admin} max={120} />
            </Row>
            <Row title="Failed-check threshold" text="Consecutive failures before a site is marked down">
              <NumberField value={s.threshold} onSave={set('threshold')} unit="checks" min={1} disabled={!admin} max={20} />
            </Row>
            <Row title="History retention" text="Older checks and resolved incidents are removed">
              <NumberField value={s.retention} onSave={set('retention')} unit="days" min={1} disabled={!admin} max={365} />
            </Row>
            <Row title="Reminder" text="Remind everyone when nobody has picked up a down site">
              <NumberField value={s.remindAfter ?? 10} onSave={set('remindAfter')} unit="minutes" min={1} disabled={!admin} max={240} />
            </Row>
          </Group>

          <Group title="Appearance">
            <Row title="Theme">
              <Select className="w-32" value={s.theme} onChange={set('theme')} options={[['dark', 'Dark'], ['light', 'Light']]} />
            </Row>
          </Group>

          <Group title="App">
            <Row title={`SiteWatch ${update?.current || update?.version || ''}`} text={UPDATE_TEXT[shown] || 'Updates install automatically'}>
              <Button icon={RefreshCw} busy={shown === 'checking'} disabled={shown === 'checking' || ['downloading', 'ready'].includes(update?.state)} onClick={checkNow}>Check for updates</Button>
            </Row>
          </Group>
        </div>

        <div className="flex flex-col gap-3">
          <Group title="Notifications">
            <Row title="Desktop notifications" text="Show a popup when a site goes down or recovers">
              <Toggle label="Desktop notifications" checked={s.notifications} onChange={set('notifications')} />
            </Row>
            <Row title="Sound alerts" text="Play a sound with each alert">
              <Toggle label="Sound alerts" checked={s.sounds} onChange={set('sounds')} />
            </Row>
            <Row title="Sound output" text="Alerts play on this one device only">
              <OutputSelect value={s.soundOutput} onSave={set('soundOutput')} />
            </Row>
            <Row title="Down sound"><SoundField type="down" value={s.soundDown} onSave={set('soundDown')} /></Row>
            <Row title="Recovery sound"><SoundField type="up" value={s.soundUp} onSave={set('soundUp')} /></Row>
          </Group>

          <Group title="Windows">
            <Row title="Launch on Windows startup" text="Starts quietly in the system tray">
              <Toggle label="Launch on startup" checked={s.startup} onChange={set('startup')} />
            </Row>
            <Row title="Keep running in the tray" text="Closing the window keeps monitoring active. When off, closing quits SiteWatch.">
              <Toggle label="Minimize to tray" checked={s.tray} onChange={set('tray')} />
            </Row>
          </Group>
        </div>
      </div>
    </>
  );
}