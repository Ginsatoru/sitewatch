import { Copy, RefreshCw } from 'lucide-react';
import { Button, Dots } from '../ui';
import { dateTime } from '../../lib/format';

const COLOR = { fatal: 'text-down', error: 'text-down' };

// Errors the website itself logged during the incident, read by the SiteWatch Agent
export default function SiteLog({ log, reading, onRead, notify }) {
  const entries = log?.entries || [];
  const copy = () => navigator.clipboard
    .writeText(entries.map((e) => `[${new Date(e.first).toLocaleString()}]${e.count > 1 ? ` x${e.count}` : ''} ${e.text}`).join('\n\n'))
    .then(() => notify('Log copied')).catch(() => notify('Could not copy the log'));

  let empty = 'No errors logged during this incident';
  if (!log?.linked) empty = 'Add this website on the WordPress page to see its log here';
  else if (log.error) empty = log.error;
  else if (!log.files) empty = 'No log file found on this website. Turn on WP_DEBUG_LOG in wp-config.php';

  return (
    <>
      <div className="max-h-64 space-y-3 overflow-y-auto rounded-xl bg-card p-3">
        {entries.map((e, n) => (
          <div key={n}>
            <p className="flex items-center gap-2 text-xs text-muted">
              <span>{dateTime(e.first)}</span>
              {e.count > 1 && <span className="rounded-full bg-raised px-2 py-0.5 font-medium text-fg">{e.count} times</span>}
              <span className="ml-auto">{e.file}</span>
            </p>
            <pre className={`mt-1 select-text whitespace-pre-wrap break-words font-mono text-xs leading-relaxed ${COLOR[e.level] || ''}`}>{e.text}</pre>
          </div>
        ))}
        {!entries.length && (reading || !log ? <div className="py-2"><Dots /></div> : <p className="text-muted">{empty}</p>)}
      </div>
      {log?.linked && (
        <div className="mt-3 flex items-center justify-end gap-2">
          {entries.length > 0 && log.error && <p className="mr-auto truncate text-xs text-muted" title={log.error}>{log.error}</p>}
          {entries.length > 0 && <Button variant="ghost" icon={Copy} onClick={copy}>Copy</Button>}
          <Button icon={RefreshCw} busy={reading} onClick={onRead}>Refresh</Button>
        </div>
      )}
    </>
  );
}
