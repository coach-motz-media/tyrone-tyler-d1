'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { sb } from '../lib/supabase';
import { centralToISO, dayKey, fmtDate, fmtDay, fmtTime, money, nextDays } from '../lib/time';
import { Sheet, SessionCard, Tabs, useToast, initials } from './ui';

const CATS = ['Speed', 'Strength', 'Position', 'Mind', 'Recovery', '1-on-1'];
const TESTS = [
  { n: '40-yard dash', u: 's', low: true },
  { n: 'Vertical jump', u: 'in', low: false },
  { n: 'Pro agility (5-10-5)', u: 's', low: true },
  { n: 'Broad jump', u: 'in', low: false },
  { n: 'Bench 225 reps', u: 'reps', low: false },
  { n: 'Squat 1RM', u: 'lb', low: false }
];

export default function Coach({ profile }: { profile: any }) {
  const [tab, setTab] = useState('today');
  return (
    <>
      <header className="bar-top">
        <div className="brand"><i>TT</i>D1 Coach</div>
        <button className="link" style={{ minHeight: 36, padding: 0 }} onClick={() => sb.auth.signOut()}>Sign out</button>
      </header>
      <main className="view">
        {tab === 'today' && <Today />}
        {tab === 'people' && <Athletes />}
        {tab === 'log' && <LogTest />}
        {tab === 'biz' && <Business />}
        {tab === 'msg' && <Messages profile={profile} />}
      </main>
      <Tabs cur={tab} set={setTab} tabs={[['today', 'Schedule', 'book'], ['people', 'Athletes', 'people'], ['log', 'Log test', 'plus'], ['biz', 'Business', 'stats'], ['msg', 'Messages', 'msg']]} />
    </>
  );
}

function Today() {
  const toast = useToast();
  const days = useMemo(() => nextDays(14), []);
  const [day, setDay] = useState(days[0].key);
  const [list, setList] = useState<any[]>([]);
  const [roster, setRoster] = useState<{ s: any; rows: any[] } | null>(null);
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ title: 'Speed & Agility', category: 'Speed', date: days[0].key, time: '16:00', duration: '60', capacity: '10', location: '', description: '' });

  const load = useCallback(async () => {
    const { data, error } = await sb.rpc('session_list', { p_from: new Date(Date.now() - 86400000).toISOString(), p_to: new Date(Date.now() + 15 * 86400000).toISOString() });
    if (error) toast(error.message, true); else setList(data || []);
  }, [toast]);
  useEffect(() => { load(); }, [load]);

  const openRoster = async (s: any) => {
    const { data, error } = await sb.rpc('coach_roster', { p_session: s.id });
    if (error) toast(error.message, true); else setRoster({ s, rows: data || [] });
  };
  const checkin = async (r: any) => {
    const { error } = await sb.rpc('set_checkin', { p_booking: r.booking_id, p_in: !r.checked_in });
    if (error) return toast(error.message, true);
    setRoster(ro => ro && { ...ro, rows: ro.rows.map(x => x.booking_id === r.booking_id ? { ...x, checked_in: !x.checked_in } : x) });
  };
  const cancelSession = async (s: any) => {
    const { error } = await sb.from('sessions').update({ cancelled: !s.cancelled }).eq('id', s.id);
    if (error) toast(error.message, true); else { toast(s.cancelled ? 'Session restored' : 'Session cancelled'); setRoster(null); load(); }
  };
  const add = async (e: any) => {
    e.preventDefault();
    const { error } = await sb.from('sessions').insert({
      title: f.title, category: f.category, starts_at: centralToISO(f.date, f.time), duration_min: +f.duration, capacity: +f.capacity,
      location: f.location, description: f.description
    });
    if (error) toast(error.message, true); else { toast('Session added'); setAdding(false); setDay(f.date); load(); }
  };
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const shown = list.filter(s => dayKey(s.starts_at) === day);

  return (
    <>
      <div className="vh"><h2>Schedule</h2><button className="btn" onClick={() => { setF({ ...f, date: day }); setAdding(true); }}>+ Session</button></div>
      <div className="days" role="group" aria-label="Day">
        {days.map(d => <button key={d.key} aria-pressed={d.key === day} onClick={() => setDay(d.key)}>{d.dow}<b>{d.num}</b></button>)}
      </div>
      {shown.length ? shown.map(s => (
        <div key={s.id} onClick={() => openRoster(s)} style={{ cursor: 'pointer' }}><SessionCard s={s} action={false} /></div>
      )) : <div className="card empty">No sessions this day.</div>}
      <p className="note">Tap a session for its roster and check-in.</p>

      {roster && (
        <Sheet title={roster.s.title} onClose={() => setRoster(null)}>
          <p className="sm">{fmtDay(roster.s.starts_at)} · {fmtTime(roster.s.starts_at)} · {roster.s.booked_count}/{roster.s.capacity} booked · {roster.s.waitlist_count} waitlist</p>
          <ul className="list">
            {roster.rows.length ? roster.rows.map(r => (
              <li key={r.booking_id}>
                <div><b>{r.full_name}</b><div className="sm">{r.athlete_position || 'Athlete'} · {r.status === 'waitlist' ? 'Waitlist' : `${r.credits} credits left`}</div></div>
                {r.status === 'booked' && <button className={'btn' + (r.checked_in ? ' alt' : '')} onClick={() => checkin(r)}>{r.checked_in ? 'Checked in' : 'Check in'}</button>}
              </li>
            )) : <li className="sm">No one booked yet.</li>}
          </ul>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn alt" onClick={() => setRoster(null)}>Close</button>
            <button className="link" onClick={() => cancelSession(roster.s)}>{roster.s.cancelled ? 'Restore session' : 'Cancel session'}</button>
          </div>
        </Sheet>
      )}
      {adding && (
        <Sheet title="New session" onClose={() => setAdding(false)}>
          <form className="stack" onSubmit={add}>
            <label>Title<input id="s-title" required value={f.title} onChange={set('title')} /></label>
            <div className="grid2">
              <label>Type<select id="s-cat" value={f.category} onChange={set('category')}>{CATS.map(c => <option key={c}>{c}</option>)}</select></label>
              <label>Spots<input id="s-cap" type="number" min="1" value={f.capacity} onChange={set('capacity')} /></label>
              <label>Date<input id="s-date" type="date" required value={f.date} onChange={set('date')} /></label>
              <label>Start<input id="s-time" type="time" required value={f.time} onChange={set('time')} /></label>
              <label>Minutes<input id="s-dur" type="number" min="15" step="15" value={f.duration} onChange={set('duration')} /></label>
              <label>Location<input id="s-loc" value={f.location} onChange={set('location')} /></label>
            </div>
            <label>Description<textarea id="s-desc" rows={3} value={f.description} onChange={set('description')} /></label>
            <button className="btn">Add to schedule</button>
          </form>
        </Sheet>
      )}
    </>
  );
}

function Athletes() {
  const toast = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<any>(null);
  const [det, setDet] = useState<any>(null);
  const [add, setAdd] = useState('1');
  const load = useCallback(async () => {
    const { data } = await sb.from('profiles').select('*').eq('role', 'athlete').order('full_name');
    setRows(data || []);
  }, []);
  useEffect(() => { load(); }, [load]);
  const open = async (a: any) => {
    setSel(a); setDet(null);
    const [v, p, t] = await Promise.all([
      sb.from('bookings').select('status, checked_in, sessions(title, starts_at)').eq('athlete_id', a.id).neq('status', 'cancelled'),
      sb.from('purchases').select('*').eq('athlete_id', a.id).order('created_at', { ascending: false }),
      sb.from('test_results').select('*').eq('athlete_id', a.id).order('tested_at', { ascending: false })
    ]);
    const visits = (v.data || []).sort((x: any, y: any) => +new Date(y.sessions.starts_at) - +new Date(x.sessions.starts_at));
    setDet({ visits, buys: p.data || [], tests: t.data || [] });
  };
  const credit = async () => {
    const n = parseInt(add, 10); if (!n) return;
    const { error } = await sb.rpc('coach_add_credits', { p_athlete: sel.id, p_credits: n, p_note: 'Coach adjustment' });
    if (error) return toast(error.message, true);
    toast(`${n > 0 ? 'Added' : 'Removed'} ${Math.abs(n)} credit${Math.abs(n) === 1 ? '' : 's'}`);
    const upd = { ...sel, credits: Math.max(0, sel.credits + n) }; setSel(upd); load(); open(upd);
  };
  const shown = rows.filter(r => (r.full_name + ' ' + r.position + ' ' + r.school).toLowerCase().includes(q.toLowerCase()));
  const latest = (tests: any[]) => { const seen = new Set(); return tests.filter(t => !seen.has(t.test) && seen.add(t.test)); };
  return (
    <>
      <div className="vh"><h2>Athletes</h2><span className="tag">{rows.length}</span></div>
      <input id="a-search" type="search" placeholder="Search name, position or school" value={q} onChange={e => setQ(e.target.value)} style={{ marginBottom: 10 }} />
      <ul className="list">
        {shown.map(a => (
          <li key={a.id}>
            <div className="row" style={{ justifyContent: 'flex-start' }}>
              <div className="avatar" style={{ width: 42, height: 42, fontSize: 17 }}>{initials(a.full_name)}</div>
              <div><b>{a.full_name}</b><div className="sm">{[a.position, a.grad_year && "'" + String(a.grad_year).slice(2), a.school].filter(Boolean).join(' · ')} · {a.credits} credits</div></div>
            </div>
            <button className="btn alt" onClick={() => open(a)}>Open</button>
          </li>
        ))}
      </ul>
      {sel && (
        <Sheet title={sel.full_name} onClose={() => setSel(null)}>
          <p className="sm">{[sel.position, sel.grad_year && 'Class of ' + sel.grad_year, sel.school].filter(Boolean).join(' · ')}<br />
            {sel.phone || 'No phone'}{sel.guardian_name ? ` · Guardian: ${sel.guardian_name} ${sel.guardian_phone || ''}` : ''} · Waiver {sel.waiver_signed_at ? 'signed' : 'not signed'}</p>
          <div className="card row"><div><div className="sm">Credits</div><div className="big">{sel.credits}</div></div>
            <div className="row" style={{ gap: 6 }}><input id="a-add" type="number" value={add} onChange={e => setAdd(e.target.value)} style={{ width: 70 }} aria-label="Credits to add" /><button className="btn" onClick={credit}>Adjust</button></div></div>
          {!det ? <p className="sm">Loading…</p> : <>
            <b>Latest tests</b>
            <ul className="list">{latest(det.tests).map((t: any) => <li key={t.id}><span>{t.test}</span><span className="sm">{Number(t.value)} {t.unit} · {fmtDate(t.tested_at)}</span></li>)}{!det.tests.length && <li className="sm">None yet</li>}</ul>
            <b style={{ display: 'block', marginTop: 12 }}>Visits</b>
            <ul className="list">{det.visits.slice(0, 8).map((v: any, i: number) => <li key={i}><span>{v.sessions.title}<div className="sm">{fmtDay(v.sessions.starts_at)} · {fmtTime(v.sessions.starts_at)}</div></span><span className="sm">{v.status === 'waitlist' ? 'Waitlist' : v.checked_in ? 'Checked in' : new Date(v.sessions.starts_at) > new Date() ? 'Booked' : 'No-show'}</span></li>)}{!det.visits.length && <li className="sm">None yet</li>}</ul>
            <b style={{ display: 'block', marginTop: 12 }}>Purchases</b>
            <ul className="list">{det.buys.map((b: any) => <li key={b.id}><span>{b.item}<div className="sm">{fmtDate(b.created_at)}</div></span><span className="sm">{b.price_cents ? money(b.price_cents) : `${b.credits > 0 ? '+' : ''}${b.credits} credits`}</span></li>)}{!det.buys.length && <li className="sm">None yet</li>}</ul>
          </>}
          <button className="btn alt full" style={{ marginTop: 12 }} onClick={() => setSel(null)}>Close</button>
        </Sheet>
      )}
    </>
  );
}

function LogTest() {
  const toast = useToast();
  const [ath, setAth] = useState<any[]>([]);
  const [f, setF] = useState({ athlete: '', test: TESTS[0].n, value: '', date: dayKey(new Date()) });
  const [recent, setRecent] = useState<any[]>([]);
  const loadRecent = useCallback(async () => {
    const { data } = await sb.from('test_results').select('*, profiles!test_results_athlete_id_fkey(full_name)').order('created_at', { ascending: false }).limit(6);
    setRecent(data || []);
  }, []);
  useEffect(() => {
    sb.from('profiles').select('id, full_name').eq('role', 'athlete').order('full_name').then(({ data }) => { setAth(data || []); if (data?.[0]) setF(x => ({ ...x, athlete: x.athlete || data[0].id })); });
    loadRecent();
  }, [loadRecent]);
  const t = TESTS.find(x => x.n === f.test)!;
  const save = async (e: any) => {
    e.preventDefault();
    const v = parseFloat(f.value); if (isNaN(v)) return toast('Enter a number', true);
    const { data: u } = await sb.auth.getUser();
    const { error } = await sb.from('test_results').insert({ athlete_id: f.athlete, test: t.n, value: v, unit: t.u, lower_is_better: t.low, tested_at: f.date, logged_by: u.user?.id });
    if (error) return toast(error.message, true);
    toast(`Saved ${v} ${t.u} for ${ath.find(a => a.id === f.athlete)?.full_name}`); setF({ ...f, value: '' }); loadRecent();
  };
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  return (
    <>
      <div className="vh"><h2>Log a test</h2></div>
      <form className="card stack" onSubmit={save}>
        <label>Athlete<select id="t-ath" value={f.athlete} onChange={set('athlete')}>{ath.map(a => <option key={a.id} value={a.id}>{a.full_name}</option>)}</select></label>
        <label>Test<select id="t-test" value={f.test} onChange={set('test')}>{TESTS.map(x => <option key={x.n}>{x.n}</option>)}</select></label>
        <div className="grid2">
          <label>Result ({t.u})<input id="t-val" inputMode="decimal" required placeholder={t.u === 's' ? '4.68' : '30'} value={f.value} onChange={set('value')} /></label>
          <label>Date<input id="t-date" type="date" value={f.date} onChange={set('date')} /></label>
        </div>
        <button className="btn">Save result</button>
      </form>
      <h3 className="sub">Recently logged</h3>
      <div className="card"><ul className="list">{recent.map(r => <li key={r.id}><span>{r.profiles?.full_name}<div className="sm">{r.test}</div></span><span className="sm">{Number(r.value)} {r.unit} · {fmtDate(r.tested_at)}</span></li>)}</ul></div>
    </>
  );
}

function Business() {
  const [s, setS] = useState<any>(null);
  const [buys, setBuys] = useState<any[]>([]);
  const [pkgs, setPkgs] = useState<any[]>([]);
  useEffect(() => {
    sb.rpc('coach_stats').then(({ data }) => setS(data));
    sb.from('purchases').select('*, profiles(full_name)').order('created_at', { ascending: false }).limit(8).then(({ data }) => setBuys(data || []));
    sb.from('packages').select('*').order('sort').then(({ data }) => setPkgs(data || []));
  }, []);
  if (!s) return null;
  const tiles = [['Revenue this month', money(s.revenue_month)], ['Passes sold this month', s.passes_month], ['Bookings this week', s.bookings_week], ['Sessions this week', s.sessions_week], ['Check-ins, 30 days', s.checkins_30], ['Athletes', s.athletes], ['Average rating', s.avg_rating ? `${s.avg_rating} ★` : '—'], ['Reviews', s.reviews]];
  return (
    <>
      <div className="vh"><h2>Business</h2></div>
      <div className="grid2">{tiles.map(([a, b]) => <div className="card" key={a as string} style={{ margin: 0 }}><div className="sm">{a}</div><div className="big">{b}</div></div>)}</div>
      <h3 className="sub">Recent sales</h3>
      <div className="card"><ul className="list">{buys.map(b => <li key={b.id}><span>{b.profiles?.full_name}<div className="sm">{b.item} · {fmtDate(b.created_at)}</div></span><span className="sm">{b.price_cents ? money(b.price_cents) : b.method}</span></li>)}</ul></div>
      <h3 className="sub">Passes</h3>
      <div className="card"><ul className="list">{pkgs.map(p => <li key={p.id}><span>{p.name}<div className="sm">{p.credits} credits{p.intro_only ? ' · first-timers only' : ''}</div></span><span className="sm">{money(p.price_cents)}{p.recurring ? '/mo' : ''}</span></li>)}</ul></div>
      <p className="note">Payouts and card processing come online when Stripe or Square is connected. Sales here are demo checkouts.</p>
    </>
  );
}

function Messages({ profile }: any) {
  const toast = useToast();
  const [body, setBody] = useState('');
  const [anns, setAnns] = useState<any[]>([]);
  const [autos, setAutos] = useState<any[]>([]);
  const load = useCallback(async () => {
    const [a, b] = await Promise.all([sb.from('announcements').select('*').order('created_at', { ascending: false }).limit(10), sb.from('automations').select('*').order('sort')]);
    setAnns(a.data || []); setAutos(b.data || []);
  }, []);
  useEffect(() => { load(); }, [load]);
  const post = async (e: any) => {
    e.preventDefault(); if (!body.trim()) return;
    const { error } = await sb.from('announcements').insert({ body: body.trim(), author_id: profile.id });
    if (error) toast(error.message, true); else { toast('Posted to every athlete\'s home screen'); setBody(''); load(); }
  };
  const flip = async (a: any) => {
    setAutos(autos.map(x => x.key === a.key ? { ...x, enabled: !x.enabled } : x));
    const { error } = await sb.from('automations').update({ enabled: !a.enabled }).eq('key', a.key);
    if (error) { toast(error.message, true); load(); }
  };
  return (
    <>
      <div className="vh"><h2>Messages</h2></div>
      <form className="card stack" onSubmit={post}>
        <label>Announcement to all athletes<textarea id="m-body" rows={3} value={body} onChange={e => setBody(e.target.value)} placeholder="Weather change, new session, testing day…" /></label>
        <button className="btn">Post announcement</button>
      </form>
      <h3 className="sub">Automatic texts</h3>
      <div className="card"><ul className="list">{autos.map(a => (
        <li key={a.key}><div>{a.label}<div className="sm">{a.detail}</div></div>
          <button className={'btn' + (a.enabled ? '' : ' alt')} aria-pressed={a.enabled} onClick={() => flip(a)}>{a.enabled ? 'On' : 'Off'}</button></li>
      ))}</ul></div>
      <p className="note">These settings are saved. Texts start sending once a texting service like Twilio is connected.</p>
      <h3 className="sub">Posted</h3>
      {anns.map(a => <div className="card" key={a.id}><div>{a.body}</div><div className="sm">{fmtDate(a.created_at)} · {fmtTime(a.created_at)}</div></div>)}
    </>
  );
}
