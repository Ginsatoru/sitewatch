import { useState } from 'react';
import Modal from '../Modal';
import { Button } from '../ui';
import { api } from '../../lib/api';

export default function PasswordForm({ onClose, notify }) {
  const [f, setF] = useState({ current: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    if (f.password !== f.confirm) return setError('The new passwords do not match');
    setBusy(true);
    setError('');
    try {
      await api.team.password({ current: f.current, password: f.password });
      notify('Password changed');
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal title="Change password" onClose={onClose} width="max-w-sm">
      <form onSubmit={submit} className="grid gap-4">
        <label><span className="label">Current password</span><input className="input" type="password" autoFocus value={f.current} onChange={set('current')} /></label>
        <label><span className="label">New password</span><input className="input" type="password" autoComplete="new-password" value={f.password} onChange={set('password')} /></label>
        <label><span className="label">Confirm new password</span><input className="input" type="password" autoComplete="new-password" value={f.confirm} onChange={set('confirm')} /></label>
        {error && <p className="rounded-lg bg-down/10 px-3 py-2 text-down">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={busy} disabled={!f.current || !f.password}>Change password</Button>
        </div>
      </form>
    </Modal>
  );
}
