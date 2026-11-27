import { useState } from 'react';
import Modal from './Modal';
import { Button, Select } from './ui';

const INTERVALS = [[30, '30 seconds'], [60, '1 minute'], [120, '2 minutes'], [300, '5 minutes'], [600, '10 minutes'], [900, '15 minutes'], [1800, '30 minutes'], [3600, '1 hour']];

export default function MonitorForm({ monitor, defaults, onSave, onClose }) {
  const editing = !!monitor?.id;
  const [f, setF] = useState({
    name: monitor?.name || '',
    url: monitor?.url || '',
    interval: monitor?.interval || defaults.interval,
    timeout: monitor?.timeout || defaults.timeout,
    expected: monitor?.expected || '200-299',
    method: monitor?.method || 'GET',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v?.target ? v.target.value : v }));

  // Keep a custom interval selectable when it isn't one of the presets
  const intervals = INTERVALS.some(([v]) => v === Number(f.interval)) ? INTERVALS : [[Number(f.interval), `${f.interval} seconds`], ...INTERVALS];

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onSave({ ...f, interval: Number(f.interval), timeout: Number(f.timeout) });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal title={editing ? 'Edit monitor' : 'Add monitor'} subtitle={editing ? monitor.url : 'Checks start as soon as you save.'} onClose={onClose}>
      <form onSubmit={submit} className="grid grid-cols-2 gap-4">
        <label className="col-span-2">
          <span className="label">Website URL</span>
          <input className="input" autoFocus={!editing} placeholder="https://example.com.au" value={f.url} onChange={set('url')} />
        </label>
        <label className="col-span-2">
          <span className="label">Name</span>
          <input className="input" value={f.name} onChange={set('name')} />
        </label>
        <label>
          <span className="label">Check every</span>
          <Select value={f.interval} onChange={set('interval')} options={intervals} />
        </label>
        <label>
          <span className="label">Timeout (seconds)</span>
          <input className="input" type="number" min="1" max="120" value={f.timeout} onChange={set('timeout')} />
        </label>
        <label>
          <span className="label">Expected status codes</span>
          <input className="input" placeholder="200-299" value={f.expected} onChange={set('expected')} />
        </label>
        <label>
          <span className="label">Request method</span>
          <Select value={f.method} onChange={set('method')} options={[['GET', 'GET'], ['HEAD', 'HEAD'], ['POST', 'POST']]} />
        </label>

        {error && <p className="col-span-2 rounded-lg bg-down/10 px-3 py-2 text-down">{error}</p>}

        <div className="col-span-2 mt-1 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={busy}>{editing ? 'Save changes' : 'Add monitor'}</Button>
        </div>
      </form>
    </Modal>
  );
}