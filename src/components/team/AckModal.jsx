import { useEffect, useState } from 'react';
import Modal from '../Modal';
import { Button, Tabs } from '../ui';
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
  const live = !i.resolved_at;

  useEffect(() => { api.team.events(i.id).then(setEvents).catch(() => setEvents([])); }, [i.id]);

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
    <Modal title={i.name} subtitle={`${i.resolved_at ? 'Was down' : 'Down'} for ${duration((i.resolved_at || Date.now()) - i.started_at)}, since ${dateTime(i.started_at)}`} onClose={onClose}>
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
        <span className="label">Timeline</span>
        <ol className="max-h-48 space-y-2 overflow-y-auto rounded-xl bg-card p-3">
          {events.map((e, n) => (
            <li key={n} className="flex gap-3 text-[13px]">
              <span className="w-32 shrink-0 whitespace-nowrap text-muted">{dateTime(e.ts)}</span>
              <span>{e.member ? <><span className="font-semibold">{e.member}</span> {e.text}</> : <>{EVENT[e.type] || e.type}{e.text ? `: ${e.text}` : ''}</>}</span>
            </li>
          ))}
          {!events.length && <li className="text-muted">Nothing yet</li>}
        </ol>
      </div>
    </Modal>
  );
}