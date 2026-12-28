import { useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import Modal from '../Modal';
import { Button } from '../ui';
import UserPhoto from './UserPhoto';
import { api } from '../../lib/api';

// Crops the picked image to a centred square and shrinks it to 256 px JPEG
function toPhoto(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read that image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not read that image'));
      img.onload = () => {
        const s = Math.min(img.width, img.height);
        const c = document.createElement('canvas');
        c.width = c.height = 256;
        c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 256, 256);
        resolve(c.toDataURL('image/jpeg', 0.85));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

// Your own account: name, and a new password only when one is typed
export default function AccountForm({ me, onClose, notify }) {
  const [f, setF] = useState({ name: me?.name || '', current: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const fileRef = useRef(null);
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

  // Photos save straight away, separate from the Save button
  async function savePhoto(image) {
    setPhotoBusy(true);
    setError('');
    try {
      await api.team.setAvatar(image);
    } catch (err) {
      setError(err.message);
    }
    setPhotoBusy(false);
  }

  async function pick(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      await savePhoto(await toPhoto(file));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <Modal title="Your account" subtitle={me?.email} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        <div className="flex items-center gap-4">
          <div className="relative grid h-16 w-16 shrink-0 place-items-center rounded-full bg-raised text-xl font-semibold">
            <UserPhoto user={me} />
          </div>
          <Button type="button" icon={Camera} busy={photoBusy} onClick={() => fileRef.current?.click()}>Change photo</Button>
          {me?.avatar_at && !photoBusy && <Button type="button" variant="ghost" onClick={() => savePhoto(null)}>Remove</Button>}
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={pick} />
        </div>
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
