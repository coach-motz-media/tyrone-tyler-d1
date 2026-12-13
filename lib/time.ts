export const TZ = 'America/Chicago';
export const dayKey = (d: Date | string) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(d));
export const fmtDay = (d: Date | string) => new Date(d).toLocaleDateString('en-US', { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric' });
export const fmtTime = (d: Date | string) => new Date(d).toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
const asDate = (d: Date | string) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(d + 'T12:00:00Z') : new Date(d);
export const fmtDate = (d: Date | string) => asDate(d).toLocaleDateString('en-US', { timeZone: TZ, month: 'short', day: 'numeric', year: 'numeric' });
export const money = (c: number) => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0 });

// "2026-12-14" + "06:00" in Central time -> ISO string
export function centralToISO(date: string, time: string) {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(new Date(guess)).map(p => [p.type, p.value])
  );
  const asCentral = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
  return new Date(guess + (guess - asCentral)).toISOString();
}

export function nextDays(n: number) {
  const out: { key: string; dow: string; num: string }[] = [];
  const now = Date.now();
  for (let i = 0; i < n; i++) {
    const d = new Date(now + i * 86400000);
    out.push({
      key: dayKey(d),
      dow: d.toLocaleDateString('en-US', { timeZone: TZ, weekday: 'short' }),
      num: d.toLocaleDateString('en-US', { timeZone: TZ, day: 'numeric' })
    });
  }
  return out;
}
