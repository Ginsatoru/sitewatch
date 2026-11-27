// Who is handling an ongoing incident, shown next to the status
const LABEL = { investigating: 'Looking into it', contacted: 'Contacted customer' };

export default function AckChip({ incident }) {
  if (!incident || incident.resolved_at) return null;
  if (incident.ack_status === 'open') return <span className="text-xs font-medium text-down">Nobody on it</span>;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-brand/80 px-2.5 py-1 text-xs font-medium text-white" title={incident.note || ''}>
      <span className="font-semibold">{incident.ack_by}</span> {LABEL[incident.ack_status]}
    </span>
  );
}