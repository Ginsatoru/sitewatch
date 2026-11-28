export function timeAgo(ts) {
  if (!ts) return 'Never';
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 5) return 'Just now';
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function duration(ms) {
  const s = Math.round(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m`; // seconds only matter under a minute
  return `${s}s`;
}

// Short and human: "4:44 PM" today, "Yesterday 4:44 PM", otherwise "28 Nov 4:44 PM"
export function dateTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const day = (x) => new Date(x).toDateString();
  if (day(ts) === day(Date.now())) return time;
  if (day(ts) === day(Date.now() - 864e5)) return `Yesterday ${time}`;
  return `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} ${time}`;
}

export const responseTime = (ms) => (ms == null ? '-' : ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${ms}ms`);
export const uptime = (u) => (u == null ? '-' : `${Number(u).toFixed(u === 100 || u === 0 ? 0 : 2)}%`);
export const host = (url) => { try { return new URL(url).host; } catch { return url; } };