import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { cache } from '../../lib/cache';

// Profile photo, saved on this PC until the person uploads a new one (avatar_at changes).
// Initials when there is no photo. The parent sets size, shape and position: relative.
const photos = new Map();
const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';

export default function UserPhoto({ user }) {
  const key = user?.avatar_at ? `avatar:${user.id}:${user.avatar_at}` : null;
  const saved = () => (key ? photos.get(key) || cache.read(key) : null);
  const [src, setSrc] = useState(saved);

  useEffect(() => {
    const hit = saved();
    setSrc(hit);
    if (!key || hit) return;
    let live = true;
    api.team.avatar(user.id).then((d) => {
      if (!d) return;
      photos.set(key, d);
      cache.write(key, d);
      if (live) setSrc(d);
    }).catch(() => {});
    return () => { live = false; };
  }, [key]);

  return src
    ? <img src={src} alt="" draggable={false} className="absolute inset-0 h-full w-full rounded-full object-cover" />
    : initials(user?.name);
}
