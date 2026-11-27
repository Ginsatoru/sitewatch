import { useState } from 'react';
import Modal from '../Modal';
import { Button, Select } from '../ui';
import { api } from '../../lib/api';

// Admins add or edit an account. When editing, a new password is only set if one is typed.
export default function UserForm({ user, onClose, notify }) {
  const editing = !!user?.id;
  const [f, setF] = useState({ name: user?.name || '', email: user?.email || '', role: user?.role || 'member', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e?.target ? e.target.value : e }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = { name: f.name, email: f.email, role: f.role, ...(f.password ? { password: f.password } : {}) };
      if (editing) await api.team.updateUser(user.id, body);
      else await api.team.addUser(body);
      notify(editing ? 'Account updated' : `Account created for ${f.email}`);
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal title={editing ? 'Edit member' : 'Add member'} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        <label>
          <span className="label">Name</span>
          <input className="input" autoFocus maxLength={40} value={f.name} onChange={set('name')} />
        </label>
        <label>
          <span className="label">Email</span>
          <input className="input" type="email" value={f.email} onChange={set('email')} />
        </label>
        <div className="grid grid-cols-2 gap-4">
          <label>
            <span className="label">{editing ? 'New password' : 'Password'}</span>
            <input className="input" type="password" autoComplete="new-password" value={f.password} onChange={set('password')} />
          </label>
          <div>
            <span className="label">Role</span>
            <Select value={f.role} onChange={set('role')} options={[['member', 'Member'], ['admin', 'Admin']]} />
          </div>
        </div>
        {error && <p className="rounded-lg bg-down/10 px-3 py-2 text-down">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={busy}>{editing ? 'Save changes' : 'Add member'}</Button>
        </div>
      </form>
    </Modal>
  );
}
