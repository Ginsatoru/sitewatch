import { useState } from 'react';
import { Plus, Search, Globe } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import MonitorTable from '../components/MonitorTable';
import MonitorCards from '../components/MonitorCards';
import ViewToggle, { useView, CardSkeletons } from '../components/ViewToggle';
import { Card, Button, Empty, Select, SkeletonRows } from '../components/ui';

const FILTERS = [['all', 'All statuses'], ['up', 'Online'], ['down', 'Down'], ['paused', 'Paused'], ['pending', 'Pending']];

export default function Monitors({ monitors, status, actions, loading, admin }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [view, setView] = useView('monitors');
  const q = query.trim().toLowerCase();
  const shown = monitors.filter((m) => (filter === 'all' || m.status === filter)
    && (!q || m.name.toLowerCase().includes(q) || m.url.toLowerCase().includes(q)));

  return (
    <>
      <PageHeader title="Monitors" subtitle="Add, edit, pause and check your websites">
        <ViewToggle value={view} onChange={setView} />
        {admin && <Button variant="primary" icon={Plus} onClick={actions.add}>Add monitor</Button>}
      </PageHeader>

      <Card>
        <div className={`flex items-center gap-2 p-3 ${view === 'grid' && !loading && shown.length ? '' : 'border-b border-divider'}`}>
          <div className="relative w-72">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input className="input pl-8" placeholder="Search name or URL" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <Select className="w-40" value={filter} onChange={setFilter} options={FILTERS} />
          <span className="ml-auto pr-1 text-xs text-muted">{shown.length} of {monitors.length}</span>
        </div>
        {loading ? (view === 'grid' ? null : <SkeletonRows />) : shown.length
          ? view === 'grid' ? null : <MonitorTable full={admin} monitors={shown} checking={status?.checking} actions={actions} admin={admin} />
          : monitors.length
            ? <Empty icon={Search} title="No matching monitors" text="Try a different search or status filter." />
            : <Empty icon={Globe} title="No websites yet" text="Add your first website to start monitoring." action={admin && <Button variant="primary" icon={Plus} onClick={actions.add}>Add monitor</Button>} />}
      </Card>
      {view === 'grid' && loading && <div className="mt-3"><CardSkeletons /></div>}
      {view === 'grid' && !loading && shown.length > 0 && <div className="mt-3"><MonitorCards full={admin} monitors={shown} checking={status?.checking} actions={actions} /></div>}
    </>
  );
}
