import { useState } from 'react';
import { Search } from 'lucide-react';
import Modal from '../Modal';
import { Button } from '../ui';
import { api } from '../../lib/api';

export default function SiteForm({ site, onSave, onClose }) {
  const editing = !!site?.id;
  const [f, setF] = useState({ name: site?.name || '', url: site?.url || '', key: '' });
  const [check, setCheck] = useState(null); // { ok, text }
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const set = (k) => (e) => {
    setF((p) => ({ ...p, [k]: e.target.value }));
    if (k !== 'name') setCheck(null);
  };

  // Finds the agent, verifies the key and fills in the site name and address
  async function probe() {
    setBusy('check');
    setError('');
    try {
      const r = await api.wp.probe({ url: f.url, key: f.key, siteId: site?.id });
      if (r.connected) {
        setF((p) => ({ ...p, url: r.home || p.url, name: p.name || r.name }));
        setCheck({ ok: true, text: 'Successfully connected' });
      } else {
        setCheck({ ok: true, text: 'Agent found, enter the key' });
      }
    } catch (err) {
      setCheck({ ok: false, text: err.message });
    }
    setBusy('');
  }

  async function submit(e) {
    e.preventDefault();
    setBusy('save');
    setError('');
    try { await onSave(f); } catch (err) { setError(err.message); setBusy(''); }
  }

  return (
    <Modal title={editing ? 'Edit website' : 'Add website'} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        <label>
          <span className="label">Website URL</span>
          <input className="input" autoFocus={!editing} placeholder="https://example.com" value={f.url} onChange={set('url')} />
        </label>
        <label>
          <span className="label">Agent key</span>
          <div className="flex gap-2">
            <input className="input font-mono" type="password" autoComplete="off" placeholder={editing ? 'Saved key' : 'Enter your agent key'} value={f.key} onChange={set('key')} />
            <Button type="button" icon={Search} busy={busy === 'check'} disabled={!f.url.trim()} onClick={probe}>Check</Button>
          </div>
          {check && <span className={`mt-1.5 block text-xs ${check.ok ? 'text-up' : 'text-down'}`}>{check.text}</span>}
        </label>
        <label>
          <span className="label">Name</span>
          <input className="input" placeholder="Filled in by Check" value={f.name} onChange={set('name')} />
        </label>
        {error && <p className="rounded-lg bg-down/10 px-3 py-2 text-down">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={busy === 'save'}>{editing ? 'Save changes' : 'Add website'}</Button>
        </div>
      </form>
    </Modal>
  );
}