import { useEffect, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import { Card, Empty, Select, SkeletonRows } from '../components/ui';
import { api } from '../lib/api';
import { cache } from '../lib/cache';
import { dateTime, duration } from '../lib/format';
import AckChip from '../components/team/AckChip';
import ViewToggle, { useView, CardGrid, ItemCard, CardSkeletons, SiteLogo } from '../components/ViewToggle';


export default function Incidents({ monitors, status, actions }) {
  const [rows, setRows] = useState(() => cache.read('incidents') || []);
  const [loaded, setLoaded] = useState(() => !!cache.read('incidents'));
  const [monitorId, setMonitorId] = useState('');
  const [state, setState] = useState('all');
  const [view, setView] = useView('incidents');

  // Reload whenever filters change or the engine reports new results
  useEffect(() => {
    api.incidents.list({ monitorId: monitorId || null, status: state }).then((r) => {
      setRows(r); setLoaded(true);
      if (!monitorId && state === 'all') cache.write('incidents', r); // the view the page opens with
    }).catch(() => { if (!loaded) setRows([]); });
  }, [monitorId, state, status]);

  return (
    <>
      <PageHeader title="Incidents" subtitle="Downtime history for your websites">
        <ViewToggle value={view} onChange={setView} />
      </PageHeader>

      <Card>
        <div className={`flex items-center gap-2 p-3 ${view === 'grid' && loaded && rows.length ? '' : 'border-b border-divider'}`}>
          <Select className="w-64" value={monitorId} onChange={setMonitorId} options={[['', 'All websites'], ...monitors.map((m) => [m.id, m.name])]} />
          <Select className="w-40" value={state} onChange={setState} options={[['all', 'All incidents'], ['ongoing', 'Ongoing'], ['resolved', 'Resolved']]} />
          <span className="ml-auto pr-1 text-xs text-muted">{rows.length} {rows.length === 1 ? 'incident' : 'incidents'}</span>
        </div>
        {!loaded ? (view === 'grid' ? null : <SkeletonRows />) : rows.length ? view === 'grid' ? null : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead className="border-b border-divider">
                <tr>
                  <th className="th">Website</th>
                  <th className="th">Started</th>
                  <th className="th">Recovered</th>
                  <th className="th">Duration</th>
                  <th className="th">Reason</th>
                  <th className="th">Status</th>
                  <th className="th">Handled by</th>
                  <th className="th">Note</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} onClick={() => actions.ackIncident(r)} className="cursor-pointer border-b border-divider transition-colors last:border-0 hover:bg-raised/50">
                    <td className="td font-medium">{r.name}</td>
                    <td className="td text-muted">{dateTime(r.started_at)}</td>
                    <td className="td text-muted">{r.resolved_at ? dateTime(r.resolved_at) : '-'}</td>
                    <td className="td">{duration((r.resolved_at || Date.now()) - r.started_at)}</td>
                    <td className="td max-w-[280px] truncate text-muted" title={r.reason}>{r.reason}</td>
                    <td className="td">
                      {r.resolved_at
                        ? <span className="rounded-full bg-raised px-2.5 py-1 text-xs font-medium text-muted">Resolved</span>
                        : <span className="rounded-full bg-down/15 px-2.5 py-1 text-xs font-medium text-down">Ongoing</span>}
                    </td>
                    <td className="td">{r.resolved_at ? <span className="text-muted">{r.ack_by || '-'}</span> : <AckChip incident={r} />}</td>
                    <td className="td max-w-[260px] truncate text-muted" title={r.note || ''}>{r.note || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty icon={TriangleAlert} title="No incidents" text="When a website goes down it is logged here with its cause and how long it was offline." />}
      </Card>
      {view === 'grid' && !loaded && <div className="mt-3"><CardSkeletons /></div>}
      {view === 'grid' && loaded && rows.length > 0 && (
        <div className="mt-3">
          <CardGrid>
            {rows.map((r) => (
              <ItemCard key={r.id} onClick={() => actions.ackIncident(r)} media={<SiteLogo url={r.url} name={r.name} />}>
                <p className="truncate text-[15px] font-semibold">{r.name}</p>
                <div className="mt-1 flex items-center gap-2 text-xs">
                  <span title={r.resolved_at ? 'Resolved' : 'Ongoing'} className={`h-2.5 w-2.5 shrink-0 rounded-full ${r.resolved_at ? 'bg-up' : 'bg-down'}`} />
                  <span className={`font-semibold ${r.resolved_at ? '' : 'text-down'}`}>{r.resolved_at ? 'Down for' : 'Down'} {duration((r.resolved_at || Date.now()) - r.started_at)}</span>
                  <span className="ml-auto text-muted">{dateTime(r.started_at)}</span>
                </div>
                <p className="truncate text-muted" title={r.reason}>{r.reason}</p>
                <div className="mt-3">{r.resolved_at ? <span className="text-xs text-muted">{r.ack_by ? `Handled by ${r.ack_by}` : 'Nobody handled it'}</span> : <AckChip incident={r} />}</div>
              </ItemCard>
            ))}
          </CardGrid>
        </div>
      )}
    </>
  );
}
