'use client';
import { useCallback, useEffect, useState } from 'react';
import { sb } from '../lib/supabase';
import { ToastHost } from '../components/ui';
import Athlete from '../components/Athlete';
import Coach from '../components/Coach';

// Demo logins for the pitch. Remove before real athletes use the app.
const DEMO = {
  athlete: { email: 'demo.athlete@ttd1.app', password: 'TTD1-demo-athlete' },
  coach: { email: 'demo.coach@ttd1.app', password: 'TTD1-demo-coach' }
};

export default function Page() {
  const [session, setSession] = useState<any>(undefined);
  const [profile, setProfile] = useState<any>(null);

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const loadProfile = useCallback(async () => {
    if (!session) { setProfile(null); return; }
    const { data } = await sb.from('profiles').select('*').eq('id', session.user.id).single();
    setProfile(data);
  }, [session]);
  useEffect(() => { loadProfile(); }, [loadProfile]);

  if (session === undefined) return <div className="auth"><h1>TT D1</h1></div>;
  if (!session) return <Auth />;
  if (!profile) return <div className="app"><div className="empty">Loading…</div></div>;
  return (
    <div className="app">
      <ToastHost>
        {profile.role === 'coach' ? <Coach profile={profile} /> : <Athlete profile={profile} reloadProfile={loadProfile} />}
      </ToastHost>
    </div>
  );
}

function Auth() {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: any) => {
    e.preventDefault(); setBusy(true); setMsg('');
    if (mode === 'in') {
      const { error } = await sb.auth.signInWithPassword({ email: f.email, password: f.password });
      if (error) setMsg(error.message);
    } else {
      const { data, error } = await sb.auth.signUp({ email: f.email, password: f.password, options: { data: { full_name: f.name } } });
      if (error) setMsg(error.message);
      else if (!data.session) setMsg('Check your email to confirm your account, then sign in.');
    }
    setBusy(false);
  };
  const demo = async (k: 'athlete' | 'coach') => {
    setBusy(true); setMsg('');
    const { error } = await sb.auth.signInWithPassword(DEMO[k]);
    if (error) setMsg(error.message);
    setBusy(false);
  };

  return (
    <div className="auth">
      <div style={{ maxWidth: 440, width: '100%', margin: '0 auto' }}>
        <h1>Tyrone Tyler<br />D1 Athletic Training</h1>
        <p>Book sessions, follow your program and watch your numbers move.</p>
        <form className="card stack" onSubmit={submit}>
          {mode === 'up' && <label>Athlete name<input id="au-name" required value={f.name} onChange={set('name')} autoComplete="name" /></label>}
          <label>Email<input id="au-email" type="email" required value={f.email} onChange={set('email')} autoComplete="email" /></label>
          <label>Password<input id="au-pw" type="password" required minLength={6} value={f.password} onChange={set('password')} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} /></label>
          {msg && <div className="sm" role="alert" style={{ color: 'var(--red2)' }}>{msg}</div>}
          <button className="btn" disabled={busy}>{mode === 'in' ? 'Sign in' : 'Create account'}</button>
          <button type="button" className="link" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setMsg(''); }}>
            {mode === 'in' ? 'New athlete? Create an account' : 'Have an account? Sign in'}</button>
        </form>
        <div className="card">
          <b>Demo</b>
          <p className="sm" style={{ margin: '4px 0 10px' }}>Try it with sample data.</p>
          <div className="grid2">
            <button className="btn alt" disabled={busy} onClick={() => demo('athlete')}>Athlete view</button>
            <button className="btn alt" disabled={busy} onClick={() => demo('coach')}>Coach view</button>
          </div>
        </div>
      </div>
    </div>
  );
}
