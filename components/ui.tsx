'use client';
import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { fmtDay, fmtTime } from '../lib/time';

type Toast = { msg: string; err?: boolean } | null;
const ToastCtx = createContext<(msg: string, err?: boolean) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastHost({ children }: { children: ReactNode }) {
  const [t, setT] = useState<Toast>(null);
  useEffect(() => { if (!t) return; const h = setTimeout(() => setT(null), 2800); return () => clearTimeout(h); }, [t]);
  return (
    <ToastCtx.Provider value={(msg, err) => setT({ msg, err })}>
      {children}
      {t && <div className={'toast' + (t.err ? ' err' : '')} role="status">{t.msg}</div>}
    </ToastCtx.Provider>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <h3>{title}</h3>
        {children}
      </div>
    </>
  );
}

export const icons: Record<string, string> = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  book: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
  prog: 'M4 18l5-6 4 3 7-9',
  stats: 'M5 20V10M12 20V4M19 20v-7',
  me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6',
  people: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c1-4 3-6 7-6s6 2 7 6M17 4a4 4 0 0 1 0 7M20 15c1.5 1 2 3 2 6',
  plus: 'M12 5v14M5 12h14',
  msg: 'M4 5h16v11H8l-4 4z'
};

export function Tabs({ tabs, cur, set }: { tabs: [string, string, string][]; cur: string; set: (k: string) => void }) {
  return (
    <nav className="tabs" style={{ gridTemplateColumns: `repeat(${tabs.length},1fr)` }} aria-label="App tabs">
      {tabs.map(([k, label, ic]) => (
        <button key={k} aria-current={cur === k ? 'page' : undefined} onClick={() => set(k)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icons[ic]} /></svg>{label}
        </button>
      ))}
    </nav>
  );
}

export function SessionCard({ s, onOpen, action = true }: { s: any; onOpen?: () => void; action?: boolean }) {
  const left = s.capacity - s.booked_count;
  const status = s.cancelled ? 'Cancelled' : s.my_status === 'booked' ? 'You are booked' : s.my_status === 'waitlist' ? 'On waitlist · auto-booked if a spot opens'
    : left > 0 ? `${left} of ${s.capacity} spots left` : `Full · ${s.waitlist_count} on waitlist`;
  return (
    <div className={'card sess' + (s.cancelled ? ' off' : '')}>
      <div className="row">
        <div><h3>{s.title}</h3><div className="sm">{fmtDay(s.starts_at)} · {fmtTime(s.starts_at)} · {s.duration_min} min</div></div>
        <span className="tag">{s.category}</span>
      </div>
      <div className="meter" aria-hidden="true"><i style={{ width: `${Math.min(100, (s.booked_count / s.capacity) * 100)}%` }} /></div>
      <div className="row">
        <span className="sm">{status}</span>
        {action && onOpen && !s.cancelled && (
          <button className={'btn' + (s.my_status ? ' alt' : '')} onClick={onOpen}>
            {s.my_status ? 'Details' : left > 0 ? 'Book' : 'Waitlist'}
          </button>
        )}
      </div>
    </div>
  );
}

export const initials = (n: string) => (n || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
