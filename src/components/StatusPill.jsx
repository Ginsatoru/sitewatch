const STYLES = {
  up: ['bg-up', 'text-up', 'Online'],
  down: ['bg-down', 'text-down', 'Down'],
  paused: ['bg-muted', 'text-muted', 'Paused'],
  pending: ['bg-muted', 'text-muted', 'Pending'],
};

export default function StatusPill({ status, fails }) {
  const [dot, text, label] = STYLES[status] || STYLES.pending;
  return (
    <span className="inline-flex items-center gap-2">
      <span className={`inline-flex items-center gap-1.5 rounded-full bg-raised px-2.5 py-1 text-xs font-medium ${text}`}>
        <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
        {label}
      </span>
      {status !== 'down' && fails > 0 && <span className="text-xs text-muted">{fails} failed</span>}
    </span>
  );
}

// Just the coloured dot, for cards (hover for the status or last error)
export function StatusDot({ status, title }) {
  const [dot, , label] = STYLES[status] || STYLES.pending;
  return <span title={title || label} aria-label={label} className={`h-2.5 w-2.5 shrink-0 rounded-full ${dot === 'bg-muted' ? 'bg-line' : dot}`} />;
}
