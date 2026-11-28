import { useState } from 'react';
import { Button } from '../ui';
import Logo from '../Logo';
import bg from '../../../assets/vid-bg.mp4';
import { api } from '../../lib/api';

// iOS style buttons that read well on frosted glass
const GLASS_MAIN = '!border-0 !bg-white !text-black hover:!bg-white/90 disabled:!bg-white/20 disabled:!text-white/70 disabled:!opacity-100';
const GLASS_GHOST = '!bg-white/15 !text-white hover:!bg-white/25';

// Full-screen sign in over a looping video; the app itself stays hidden until signed in
function Screen({ title, leaving, children }) {
  return (
    <div className={`fixed inset-0 z-50 grid place-items-center overflow-hidden bg-black ${leaving ? 'login-out' : ''}`}>
      <video className="login-bg-in absolute inset-0 h-full w-full object-cover" src={bg} autoPlay muted loop playsInline />
      <div className="absolute inset-0 bg-black/45" />
      <div className="glass login-card-in relative w-full max-w-sm rounded-[28px] border border-white/25 bg-gradient-to-br from-white/[0.08] to-white/[0.01] p-7 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_24px_70px_rgba(0,0,0,0.3)] backdrop-blur-[2px] backdrop-saturate-150">
        <div className="mb-6 flex items-center gap-2.5">
          <Logo />
          <span className="text-[17px] font-bold tracking-tight">SiteWatch</span>
        </div>
        <h1 className="mb-5 text-[20px] font-semibold">{title}</h1>
        {children}
      </div>
    </div>
  );
}

// Sign in with the account an admin created. Admins can then share this PC's old local data once.
export default function LoginModal({ status, onShare, onDone: done }) {
  const [leaving, setLeaving] = useState(false);
  // Plays the sign-in exit (screen zooms and blurs away) before the app appears
  const onDone = () => { setLeaving(true); setTimeout(done, 430); };
  const [step, setStep] = useState('login');
  const [f, setF] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const hasLocal = status.localMonitors > 0 || status.localSites > 0;

  async function login(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      onShare(); // keep this screen up until its exit animation (and any share step) is done
      const user = await api.team.login(f);
      if (user.role === 'admin' && hasLocal && !status.imported) { setStep('import'); setBusy(false); } else onDone();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  async function share(yes) {
    setBusy(true);
    try {
      if (yes && status.localMonitors) await api.team.import();
      if (yes && status.localSites) await api.wp.importLocal();
      await api.team.skipImport(); // remembers the choice either way
    } catch (err) {
      setError(err.message);
      setBusy(false);
      return;
    }
    onDone();
  }

  if (step === 'import') {
    const what = [status.localMonitors && `${status.localMonitors} websites`, status.localSites && `${status.localSites} WordPress sites`].filter(Boolean).join(' and ');
    return (
      <Screen title="Share this PC's data?" leaving={leaving}>
        <p className="text-muted">This PC has {what} from before. Add them to the team so everyone sees them? Anything the team already has is skipped.</p>
        {error && <p className="mt-3 rounded-xl bg-white/15 px-3 py-2 text-white">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" className={GLASS_GHOST} disabled={busy} onClick={() => share(false)}>Skip</Button>
          <Button className={GLASS_MAIN} busy={busy} onClick={() => share(true)}>Add to team</Button>
        </div>
      </Screen>
    );
  }

  return (
    <Screen title="Sign in" leaving={leaving}>
      <form onSubmit={login} className="grid gap-4">
        <label>
          <span className="label">Email</span>
          <input className="input" type="email" autoFocus value={f.email} onChange={set('email')} />
        </label>
        <label>
          <span className="label">Password</span>
          <input className="input" type="password" value={f.password} onChange={set('password')} />
        </label>
        {error && <p className="rounded-xl bg-white/15 px-3 py-2 text-white">{error}</p>}
        <Button type="submit" className={`mt-1 w-full ${GLASS_MAIN}`} busy={busy} disabled={!f.email.trim() || !f.password}>Sign in</Button>
      </form>
    </Screen>
  );
}
