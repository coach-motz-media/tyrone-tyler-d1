'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { sb } from '../lib/supabase';
import { dayKey, fmtDate, fmtDay, fmtTime, money, nextDays } from '../lib/time';
import { Sheet, SessionCard, Tabs, useToast, initials } from './ui';

const CATS = ['All', 'Speed', 'Strength', 'Position', 'Mind', 'Recovery', '1-on-1'];

export default function Athlete({ profile, reloadProfile }: { profile: any; reloadProfile: () => void }) {
  const [tab, setTab] = useState('home');
  const [sessions, setSessions] = useState<any[]>([]);
  const [open, setOpen] = useState<any>(null);
  const toast = useToast();

  const loadSessions = useCallback(async () => {
    const from = new Date(Date.now() - 7 * 86400000).toISOString();
    const to = new Date(Date.now() + 21 * 86400000).toISOString();
    const { data, error } = await sb.rpc('session_list', { p_from: from, p_to: to });
    if (error) toast(error.message, true); else setSessions(data || []);
  }, [toast]);
  useEffect(() => { loadSessions(); }, [loadSessions]);

  const refresh = async () => { await Promise.all([loadSessions(), reloadProfile()]); };

  const act = async (fn: string, args: any, done: (r: any) => string) => {
    const { data, error } = await sb.rpc(fn, args);
    if (error) { toast(error.message, true); return; }
    toast(done(data)); setOpen(null); await refresh();
  };

  return (
    <>
      <header className="bar-top">
        <div className="brand"><i>TT</i>D1 Training</div>
        <span className="tag red">{profile.credits} credit{profile.credits === 1 ? '' : 's'}</span>
      </header>
      <main className="view">
        {tab === 'home' && <Home profile={profile} sessions={sessions} open={setOpen} go={setTab} reload={refresh} />}
        {tab === 'book' && <Book sessions={sessions} open={setOpen} profile={profile} reload={refresh} />}
        {tab === 'prog' && <Programs profile={profile} />}
        {tab === 'stats' && <Progress profile={profile} />}
        {tab === 'me' && <Profile profile={profile} reload={reloadProfile} />}
      </main>
      <Tabs cur={tab} set={setTab} tabs={[['home', 'Home', 'home'], ['book', 'Book', 'book'], ['prog', 'Programs', 'prog'], ['stats', 'Progress', 'stats'], ['me', 'Profile', 'me']]} />
      {open && (
        <Sheet title={open.title} onClose={() => setOpen(null)}>
          <p className="sm">{fmtDay(open.starts_at)} · {fmtTime(open.starts_at)} · {open.duration_min} min · {open.coach_name}{open.location ? ' · ' + open.location : ''}</p>
          <p>{open.description}</p>
          {open.my_status === 'booked' ? (
            <>
              <p className="sm">You are booked. Cancel 12+ hours before to get your credit back.</p>
              <div className="row"><button className="btn alt" onClick={() => setOpen(null)}>Close</button>
                <button className="btn" onClick={() => act('cancel_booking', { p_session: open.id }, r => r === 'refunded' ? 'Cancelled, credit returned' : 'Cancelled (inside 12 hours, no refund)')}>Cancel booking</button></div>
            </>
          ) : open.my_status === 'waitlist' ? (
            <>
              <p className="sm">You're on the waitlist. If a spot opens and you have a credit, you're booked automatically.</p>
              <div className="row"><button className="btn alt" onClick={() => setOpen(null)}>Close</button>
                <button className="btn" onClick={() => act('cancel_booking', { p_session: open.id }, () => 'Left the waitlist')}>Leave waitlist</button></div>
            </>
          ) : (
            <>
              <p className="sm">{open.capacity - open.booked_count > 0 ? `Uses ${open.credit_cost} credit · ${open.capacity - open.booked_count} spots left` : `Full · ${open.waitlist_count} on the waitlist`}</p>
              {profile.credits < open.credit_cost && open.capacity - open.booked_count > 0 && <p className="sm">You need a credit first. Buy a pass on the Book tab.</p>}
              <div className="row"><button className="btn alt" onClick={() => setOpen(null)}>Close</button>
                <button className="btn" disabled={open.capacity - open.booked_count > 0 && profile.credits < open.credit_cost}
                  onClick={() => act('book_session', { p_session: open.id }, r => r === 'booked' ? 'Booked. See you there.' : "On the waitlist. You'll be booked if a spot opens.")}>
                  {open.capacity - open.booked_count > 0 ? 'Confirm booking' : 'Join waitlist'}</button></div>
            </>
          )}
        </Sheet>
      )}
    </>
  );
}

function Home({ profile, sessions, open, go, reload }: any) {
  const toast = useToast();
  const [ann, setAnn] = useState<any>(null);
  const [best, setBest] = useState<any>(null);
  const [stars, setStars] = useState(0);
  const now = Date.now();
  const mine = sessions.filter((s: any) => s.my_status && new Date(s.starts_at).getTime() > now - 3600000);
  const toRate = sessions.filter((s: any) => s.my_status === 'booked' && s.my_checked_in && !s.my_reviewed && new Date(s.starts_at).getTime() < now).slice(-1)[0];
  useEffect(() => {
    sb.from('announcements').select('*').order('created_at', { ascending: false }).limit(1).then(({ data }) => setAnn(data?.[0]));
    sb.from('test_results').select('*').eq('athlete_id', profile.id).order('tested_at').then(({ data }) => {
      if (!data?.length) return;
      const by: Record<string, any[]> = {};
      data.forEach(r => (by[r.test] ||= []).push(r));
      let pick: any = null;
      Object.values(by).forEach(rs => {
        if (rs.length < 2) return;
        const a = rs[rs.length - 2], b = rs[rs.length - 1];
        const better = b.lower_is_better ? b.value < a.value : b.value > a.value;
        if (better && (!pick || b.tested_at > pick.b.tested_at)) pick = { a, b };
      });
      setBest(pick);
    });
  }, [profile.id]);
  const rate = async (n: number) => {
    setStars(n);
    const { error } = await sb.rpc('review_session', { p_session: toRate.id, p_stars: n, p_comment: '' });
    if (error) toast(error.message, true); else { toast('Thanks, Coach Tyrone sees your rating'); setStars(0); reload(); }
  };
  const first = (profile.full_name || '').split(' ')[0];
  return (
    <>
      <div className="vh"><h2>Hey{first ? ', ' + first : ''}</h2></div>
      <div className="hero">
        <h3>Next up</h3>
        {mine[0] ? <><p>{mine[0].title} · {fmtDay(mine[0].starts_at)} at {fmtTime(mine[0].starts_at)}{mine[0].my_status === 'waitlist' ? ' (waitlist)' : ''}</p>
          <button className="btn w" onClick={() => open(mine[0])}>View session</button></>
          : <><p>Nothing booked yet.</p><button className="btn w" onClick={() => go('book')}>Book a session</button></>}
      </div>
      {toRate && (
        <div className="card">
          <b>How was {toRate.title} on {fmtDay(toRate.starts_at)}?</b>
          <div className="stars" role="group" aria-label="Rating">
            {[1, 2, 3, 4, 5].map(n => <button key={n} className={n <= stars ? 'on' : ''} aria-label={`${n} stars`} onClick={() => rate(n)}>★</button>)}
          </div>
        </div>
      )}
      {best && (
        <div className="card"><div className="row"><div><b>New personal best</b>
          <div className="sm">{best.b.test}: {Number(best.b.value)} {best.b.unit} ({best.b.lower_is_better ? '' : '+'}{+(best.b.value - best.a.value).toFixed(2)} {best.b.unit})</div></div>
          <button className="btn alt" onClick={() => go('stats')}>See</button></div></div>
      )}
      {ann && <div className="card"><b>From Coach Tyrone</b><p className="sm" style={{ margin: '4px 0 0' }}>{ann.body}</p></div>}
      {!profile.waiver_signed_at && <div className="card"><div className="row"><div><b>Sign your waiver</b><div className="sm">Needed before your first session</div></div><button className="btn" onClick={() => go('me')}>Sign</button></div></div>}
      <h3 className="sub">Your schedule</h3>
      {mine.length ? mine.map((s: any) => <SessionCard key={s.id} s={s} onOpen={() => open(s)} />) : <div className="empty">No upcoming sessions.</div>}
    </>
  );
}

function Book({ sessions, open, profile, reload }: any) {
  const toast = useToast();
  const days = useMemo(() => nextDays(14), []);
  const [day, setDay] = useState(days[0].key);
  const [cat, setCat] = useState('All');
  const [pkgs, setPkgs] = useState<any[]>([]);
  const [buy, setBuy] = useState<any>(null);
  const [hasBought, setHasBought] = useState(true);
  useEffect(() => {
    sb.from('packages').select('*').eq('active', true).order('sort').then(({ data }) => setPkgs(data || []));
    sb.from('purchases').select('id').eq('athlete_id', profile.id).not('package_id', 'is', null).limit(1).then(({ data }) => setHasBought(!!data?.length));
  }, [profile.id]);
  const list = sessions.filter((s: any) => dayKey(s.starts_at) === day && (cat === 'All' || s.category === cat) && new Date(s.starts_at).getTime() > Date.now());
  const checkout = async () => {
    const { error } = await sb.rpc('buy_package', { p_package: buy.id });
    if (error) { toast(error.message, true); return; }
    toast(`${buy.name} added: +${buy.credits} credits`); setBuy(null); setHasBought(true); reload();
  };
  return (
    <>
      <div className="vh"><h2>Book</h2></div>
      <div className="days" role="group" aria-label="Day">
        {days.map(d => <button key={d.key} aria-pressed={d.key === day} onClick={() => setDay(d.key)}>{d.dow}<b>{d.num}</b></button>)}
      </div>
      <div className="chips" role="group" aria-label="Session type">
        {CATS.map(c => <button key={c} aria-pressed={c === cat} onClick={() => setCat(c)}>{c}</button>)}
      </div>
      {list.length ? list.map((s: any) => <SessionCard key={s.id} s={s} onOpen={() => open(s)} />) : <div className="card empty">Nothing left on this day for that filter.</div>}
      <h3 className="sub">Buy a pass</h3>
      {pkgs.filter(p => !p.intro_only || !hasBought).map(p => (
        <div className="card row" key={p.id}>
          <div><b>{p.name}</b><div className="sm">{p.description}</div></div>
          <button className="btn" onClick={() => setBuy(p)}>{money(p.price_cents)}{p.recurring ? '/mo' : ''}</button>
        </div>
      ))}
      {buy && (
        <Sheet title={buy.name} onClose={() => setBuy(null)}>
          <p>{buy.description}. Adds {buy.credits} credits to your account.</p>
          <div className="card row"><span>Total</span><b className="big" style={{ fontSize: 28 }}>{money(buy.price_cents)}{buy.recurring ? '/mo' : ''}</b></div>
          <p className="note">Demo checkout: no card is charged. Real payments get connected through Stripe or Square.</p>
          <div className="row"><button className="btn alt" onClick={() => setBuy(null)}>Close</button><button className="btn" onClick={checkout}>Pay {money(buy.price_cents)}</button></div>
        </Sheet>
      )}
    </>
  );
}

function Programs({ profile }: any) {
  const toast = useToast();
  const [progs, setProgs] = useState<any[]>([]);
  const [enr, setEnr] = useState<Record<string, any>>({});
  const [openP, setOpenP] = useState<any>(null);
  const load = useCallback(async () => {
    const [p, e] = await Promise.all([sb.from('programs').select('*').order('sort'), sb.from('enrollments').select('*').eq('athlete_id', profile.id)]);
    setProgs(p.data || []); setEnr(Object.fromEntries((e.data || []).map(x => [x.program_id, x])));
  }, [profile.id]);
  useEffect(() => { load(); }, [load]);
  const start = async (p: any) => {
    const { error } = await sb.from('enrollments').insert({ athlete_id: profile.id, program_id: p.id });
    if (error) toast(error.message, true); else { toast('Program added'); load(); }
  };
  const toggle = async (p: any, i: number) => {
    const done: number[] = enr[p.id].done || [];
    const next = done.includes(i) ? done.filter(x => x !== i) : [...done, i];
    setEnr({ ...enr, [p.id]: { ...enr[p.id], done: next } });
    const { error } = await sb.from('enrollments').update({ done: next }).eq('athlete_id', profile.id).eq('program_id', p.id);
    if (error) toast(error.message, true);
  };
  return (
    <>
      <div className="vh"><h2>Programs</h2></div>
      {progs.map(p => {
        const e = enr[p.id]; const pct = e ? Math.round(((e.done || []).length / Math.max(1, p.items.length)) * 100) : 0;
        return (
          <div className="card" key={p.id}>
            <div className="row"><div><b>{p.name}</b><div className="sm">{p.summary}</div></div><span className="tag">{p.tag}</span></div>
            {e ? <><div className="meter"><i style={{ width: pct + '%' }} /></div>
              <div className="row"><span className="sm">Today: {pct}% done</span><button className="btn alt" onClick={() => setOpenP(p)}>Open</button></div></>
              : <button className="btn alt" style={{ marginTop: 10 }} onClick={() => start(p)}>Start program</button>}
          </div>
        );
      })}
      {openP && (
        <Sheet title={openP.name} onClose={() => setOpenP(null)}>
          <p className="sm">Today's work. Check each one off as you finish it.</p>
          {openP.items.map((it: string, i: number) => (
            <label className="check" key={i}><input type="checkbox" checked={(enr[openP.id]?.done || []).includes(i)} onChange={() => toggle(openP, i)} />{it}</label>
          ))}
          <button className="btn full" style={{ marginTop: 12 }} onClick={() => setOpenP(null)}>Done</button>
        </Sheet>
      )}
    </>
  );
}

function Progress({ profile }: any) {
  const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => { sb.from('test_results').select('*').eq('athlete_id', profile.id).order('tested_at').then(({ data }) => setRows(data || [])); }, [profile.id]);
  if (!rows) return null;
  const by: Record<string, any[]> = {};
  rows.forEach(r => (by[r.test] ||= []).push(r));
  const tests = Object.entries(by);
  return (
    <>
      <div className="vh"><h2>Progress</h2></div>
      {!tests.length && <div className="card empty">No test results yet. Coach Tyrone logs them after testing days.</div>}
      {tests.map(([name, rs]) => {
        const v = rs.map(r => Number(r.value)); const last = rs[rs.length - 1]; const low = last.lower_is_better;
        const mx = Math.max(...v), mn = Math.min(...v); const ch = +(v[v.length - 1] - v[0]).toFixed(2);
        const better = low ? ch < 0 : ch > 0;
        return (
          <div className="card" key={name}>
            <div className="row"><h3 style={{ fontSize: 20 }}>{name}</h3>{rs.length > 1 && <span className={better ? 'good' : 'sm'}>{ch > 0 ? '+' : ''}{ch} {last.unit} since {fmtDate(rs[0].tested_at).replace(/, \d{4}/, '')}</span>}</div>
            <div className="big">{Number(last.value)} {last.unit}</div>
            <div className="hist" aria-hidden="true">{v.map((x, i) => { const r = mx === mn ? 1 : low ? (mx - x) / (mx - mn) : (x - mn) / (mx - mn); return <i key={i} style={{ height: 25 + r * 75 + '%' }} />; })}</div>
            <div className="sm">Last tested {fmtDate(last.tested_at)}</div>
          </div>
        );
      })}
    </>
  );
}

function Profile({ profile, reload }: any) {
  const toast = useToast();
  const [f, setF] = useState({ ...profile, sign: false });
  const [buys, setBuys] = useState<any[]>([]);
  useEffect(() => { sb.from('purchases').select('*').eq('athlete_id', profile.id).order('created_at', { ascending: false }).then(({ data }) => setBuys(data || [])); }, [profile.id]);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const save = async (e: any) => {
    e.preventDefault();
    const { error } = await sb.rpc('update_my_profile', {
      p_full_name: f.full_name, p_position: f.position, p_grad_year: f.grad_year ? Number(f.grad_year) : null, p_school: f.school,
      p_phone: f.phone, p_guardian_name: f.guardian_name, p_guardian_phone: f.guardian_phone, p_sign_waiver: !!f.sign
    });
    if (error) toast(error.message, true); else { toast('Profile saved'); reload(); }
  };
  return (
    <>
      <div className="row" style={{ justifyContent: 'flex-start', margin: '10px 0 16px' }}>
        <div className="avatar">{initials(profile.full_name)}</div>
        <div><h2 style={{ fontSize: 28 }}>{profile.full_name}</h2><div className="sm">{[profile.position, profile.grad_year && 'Class of ' + profile.grad_year, profile.school].filter(Boolean).join(' · ')}</div></div>
      </div>
      <form className="card stack" onSubmit={save}>
        <label>Name<input id="p-name" value={f.full_name || ''} onChange={set('full_name')} /></label>
        <div className="grid2">
          <label>Position<input id="p-pos" value={f.position || ''} onChange={set('position')} /></label>
          <label>Grad year<input id="p-grad" inputMode="numeric" value={f.grad_year || ''} onChange={set('grad_year')} /></label>
        </div>
        <label>School<input id="p-school" value={f.school || ''} onChange={set('school')} /></label>
        <label>Phone<input id="p-phone" type="tel" value={f.phone || ''} onChange={set('phone')} /></label>
        <div className="grid2">
          <label>Parent / guardian<input id="p-gname" value={f.guardian_name || ''} onChange={set('guardian_name')} /></label>
          <label>Their phone<input id="p-gphone" type="tel" value={f.guardian_phone || ''} onChange={set('guardian_phone')} /></label>
        </div>
        {profile.waiver_signed_at ? <div className="sm">Waiver signed {fmtDate(profile.waiver_signed_at)}</div>
          : <label className="check"><input type="checkbox" checked={!!f.sign} onChange={set('sign')} />I agree to the training waiver and release</label>}
        <button className="btn">Save profile</button>
      </form>
      <h3 className="sub">Purchases</h3>
      <div className="card"><ul className="list">{buys.length ? buys.map(b => <li key={b.id}><span>{b.item}<div className="sm">{fmtDate(b.created_at)} · +{b.credits} credits</div></span><span className="sm">{b.price_cents ? money(b.price_cents) : b.method}</span></li>) : <li className="sm">No purchases yet.</li>}</ul></div>
      <button className="btn alt full" onClick={() => sb.auth.signOut()}>Sign out</button>
    </>
  );
}
