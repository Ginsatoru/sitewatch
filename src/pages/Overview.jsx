import { Globe, CircleCheck, CircleX, Gauge, Plus, Activity } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import StatCard from '../components/StatCard';
import MonitorTable from '../components/MonitorTable';
import MonitorCards from '../components/MonitorCards';
import ViewToggle, { useView, CardSkeletons } from '../components/ViewToggle';
import { Card, Button, Empty, Skeleton, SkeletonRows } from '../components/ui';
import { responseTime } from '../lib/format';

export default function Overview({ monitors, status, actions, onNavigate, loading, admin }) {
  const val = (v, onBrand) => (loading ? <Skeleton className={`h-7 w-14 ${onBrand ? '!bg-white/25' : ''}`} /> : v);
  const s = status || {};
  const active = monitors.filter((m) => m.active).length;
  const [view, setView] = useView('overview');
  const empty = <Empty icon={Globe} title="No websites yet" text="Add a customer website and SiteWatch will check it in the background and alert you when it goes down." action={admin && <Button variant="primary" icon={Plus} onClick={actions.add}>Add monitor</Button>} />;

  return (
    <>
      <PageHeader title="Overview" subtitle="Live status of every website you monitor">
        <ViewToggle value={view} onChange={setView} />
        {admin && <Button variant="primary" icon={Plus} onClick={actions.add}>Add monitor</Button>}
      </PageHeader>

      <div className="stagger grid grid-cols-4 gap-3">
        <StatCard highlight icon={CircleCheck} value={val(s.up ?? 0, true)} note={loading ? null : `of ${active} active`} label="Online websites" onOpen={() => onNavigate('monitors')} />
        <StatCard icon={CircleX} value={val(s.down ?? 0)} tone={s.down ? 'down' : undefined} label="Down websites" onOpen={() => onNavigate('incidents')} />
        <StatCard icon={Globe} value={val(s.total ?? 0)} label="Total monitors" onOpen={() => onNavigate('monitors')} />
        <StatCard icon={Gauge} value={val(responseTime(s.avgMs))} label="Average response time" />
      </div>

      {view === 'grid' && loading ? <div className="mt-3"><CardSkeletons /></div> : view === 'grid' && monitors.length ? (
        <div className="mt-3"><MonitorCards monitors={monitors} checking={s.checking} actions={actions} /></div>
      ) : (
        <Card className="mt-3">
          <div className="flex items-center gap-3 px-4 py-3.5">
            <div className="grid h-8 w-8 place-items-center rounded-full bg-raised"><Activity size={15} /></div>
            <h2 className="text-[15px] font-semibold">Websites</h2>
          </div>
          {loading ? <SkeletonRows /> : monitors.length
            ? <MonitorTable monitors={monitors} checking={s.checking} actions={actions} admin={admin} />
            : empty}
        </Card>
      )}
    </>
  );
}