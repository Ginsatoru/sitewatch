import { useEffect, useState } from 'react';
import Modal from '../Modal';
import { Button, Tabs } from '../ui';
import SiteLog from './SiteLog';
import { api } from '../../lib/api';
import { dateTime, duration } from '../../lib/format';

const STATUSES = [['open', 'Nobody yet'], ['investigating', 'Looking into it'], ['contacted', 'Contacted customer']];
const EVENT = { down: 'Went down', recovered: 'Back online', reminder: 'Reminder sent' };

// Set who is handling a down website, with an optional note, and see its timeline
export default function AckModal({ incident: i, onClose, notify }) {
  const [status, setStatus] = useState(i.ack_status === 'open' ? 'investigating' : i.ack_status);
  const [note, setNote] = useState(i.resolved_at ? '' : i.note || '');
  const [events, setEvents] = useState([]);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('timeline');
  const [log, setLog] = useState(null);
  const [reading, setReading] = useState(false);
  const live = !i.resolved_at;

  useEffect(() => { api.team.events(i.id).then(setEvents).catch(() => setEvents([])); }, [i.id]);

  // Shows the saved site log, or reads it from the website the first time
  async function readLog() {
    setReading(true);
    try { setLog(await api.team.readLog(i.id)); } catch (err) { notify(err.message); }
    setReading(false);
  }
  useEffect(() => {
    api.team.log(i.id).then((l) => {
      setLog(l);
      if (!l?.linked) return;
      setTab('log');
      if (!l.fetched_at) readLog();
    }).catch(() => {});
  }, [i.id]);

  async function save() {
    setBusy(true);
    try {
      // After recovery only a note can be added (e.g. what fixed it)
      if (live) await api.team.ack({ incidentId: i.id, status, note });
      else await api.team.note({ incidentId: i.id, note });
      onClose();
    } catch (err) {
      notify(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal title={i.name} subtitle={`${i.resolved_at ? 'Was down' : 'Down'} for ${duration((i.resolved_at || Date.now()) - i.started_at)}, since ${dateTime(i.started_at)}`} onClose={onClose} width="max-w-2xl">
      <div className="grid gap-4">
          {live && (
            <div>
              <span className="label">Status</span>
              <Tabs value={status} onChange={setStatus} tabs={STATUSES} />
            </div>
          )}
          <label>
            <span className="label">Note</span>
            <textarea className="input h-20 resize-none py-2" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button variant="primary" busy={busy} disabled={!live && !note.trim()} onClick={save}>{live ? 'Save' : 'Add note'}</Button>
          </div>
      </div>
      <div className="mt-5">
        {log?.cause && (
          <div className="mb-4 rounded-xl bg-down/10 px-3.5 py-3">
            <p className="text-xs font-semibold text-down">Likely cause</p>
            <p className="mt-0.5 break-words text-[13px]">{log.cause}</p>
          </div>
        )}
        <div className="mb-2"><Tabs value={tab} onChange={setTab} tabs={[['log', 'Site log'], ['timeline', 'Timeline']]} /></div>
        {tab === 'log' ? <SiteLog log={log} reading={reading} onRead={readLog} notify={notify} /> : <ol className="max-h-48 space-y-2 overflow-y-auto rounded-xl bg-card p-3">
          {events.map((e, n) => (
            <li key={n} className="flex gap-3 text-[13px]">
              <span className="w-32 shrink-0 whitespace-nowrap text-muted">{dateTime(e.ts)}</span>
              <span>{e.member ? <><span className="font-semibold">{e.member}</span> {e.text}</> : <>{EVENT[e.type] || e.type}{e.text ? `: ${e.text}` : ''}</>}</span>
            </li>
          ))}
          {!events.length && <li className="text-muted">Nothing yet</li>}
        </ol>}
      </div>
    </Modal>
  );
}