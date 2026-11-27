const JOB = {
  pending: ['bg-muted', 'text-muted', 'Pending'],
  running: ['bg-brand', 'text-brand', 'Running'],
  successful: ['bg-up', 'text-up', 'Successful'],
  failed: ['bg-down', 'text-down', 'Failed'],
  restored: ['bg-amber-400', 'text-amber-400', 'Restored'],
  recovery_required: ['bg-down', 'text-down', 'Recovery required'],
  cancelled: ['bg-muted', 'text-muted', 'Cancelled'],
};
const SITE = {
  connected: ['bg-up', 'text-up', 'Online'],
  error: ['bg-down', 'text-down', 'Error'],
  maintenance: ['bg-amber-400', 'text-amber-400', 'Maintenance'],
  unknown: ['bg-muted', 'text-muted', 'Not checked'],
  checking: ['bg-brand', 'text-brand', 'Checking'],
};

const Pill = ([dot, text, label], title) => (
  <span title={title} className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-raised px-2.5 py-1 text-xs font-medium ${text}`}>
    <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />{label}
  </span>
);

const Bar = ({ pct }) => (
  <span className="h-1.5 w-16 overflow-hidden rounded-full bg-line">
    <span className="block h-full rounded-full bg-brand transition-all duration-700" style={{ width: `${Math.max(3, pct)}%` }} />
  </span>
);

// Whole-site progress while its updates run, e.g. "3 of 13" with the overall percent
export const SiteProgress = ({ p }) => (
  <span className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-raised px-2.5 py-1 text-xs font-medium text-brand">
    <Bar pct={p.pct} /><span>{p.pct}%</span><span className="text-muted">{p.done} of {p.total}</span>
  </span>
);

// Running jobs show a progress bar with the percentage reported by the agent
export function JobPill({ status, pct }) {
  if (status !== 'running' || pct == null) return Pill(JOB[status] || JOB.pending);
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-raised px-2.5 py-1 text-xs font-medium text-brand">
      <Bar pct={pct} />
      <span className="w-8 text-right">{pct}%</span>
    </span>
  );
}
export const SitePill = ({ status, error }) => Pill(SITE[status] || SITE.unknown, error || '');

// Just the coloured dot, for cards (hover for the status)
export const SiteDot = ({ status, error }) => {
  const [dot, , label] = SITE[status] || SITE.unknown;
  return <span title={error || label} aria-label={label} className={`h-2.5 w-2.5 shrink-0 rounded-full ${dot === 'bg-muted' ? 'bg-line' : dot}`} />;
};