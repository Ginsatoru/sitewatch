import { useState } from 'react';
import Modal from '../Modal';
import { Button } from '../ui';
import { api } from '../../lib/api';

// Your own account: name, and a new password only when one is typed
export default function AccountForm({ me, onClose, notify }) {
  const [f, setF] = useState({ name: me?.name || '', current: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    if (f.password && f.password !== f.confirm) return setError('The new passwords do not match');
    setBusy(true);
    setError('');
    try {
      if (f.name.trim() !== me?.name) await api.team.rename(f.name);
      if (f.password) await api.team.password({ current: f.current, password: f.password });
      notify('Account saved');
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal title="Your account" subtitle={me?.email} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        <label><span className="label">Name</span><input className="input" autoFocus maxLength={40} value={f.name} onChange={set('name')} /></label>
        <label><span className="label">Current password</span><input className="input" type="password" value={f.current} onChange={set('current')} /></label>
        <div className="grid grid-cols-2 gap-4">
          <label><span className="label">New password</span><input className="input" type="password" autoComplete="new-password" value={f.password} onChange={set('password')} /></label>
          <label><span className="label">Confirm new password</span><input className="input" type="password" autoComplete="new-password" value={f.confirm} onChange={set('confirm')} /></label>
        </div>
        {error && <p className="rounded-lg bg-down/10 px-3 py-2 text-down">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={busy} disabled={!f.name.trim()}>Save</Button>
        </div>
      </form>
    </Modal>
  );
}