import { useState } from 'react';
import { Users, Plus, Pencil, Trash2 } from 'lucide-react';
import UserForm from '../components/team/UserForm';
import AccountForm from '../components/team/AccountForm';
import Confirm from '../components/Confirm';
import PageHeader from '../components/PageHeader';
import { Card, Empty, Skeleton, Button, IconButton, SkeletonRows } from '../components/ui';
import ViewToggle, { useView } from '../components/ViewToggle';
import { api } from '../lib/api';
import { timeAgo } from '../lib/format';

const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';

function Avatar({ name, online, size = 'h-16 w-16 text-xl', dot = 'h-3.5 w-3.5 ring-4 ring-card', tone = 'bg-panel' }) {
  return (
    <div className={`relative grid shrink-0 place-items-center rounded-full font-semibold ${tone} ${size}`}>
      {initials(name)}
      {online != null && <span className={`absolute bottom-0 right-0 ${dot} rounded-full ${online ? 'bg-up' : 'bg-line'}`} />}
    </div>
  );
}

// One member, laid out like the product cards: picture area on top, details, pill actions at the bottom
function MemberCard({ m, me, admin, onEdit, onAccount, onRemove }) {
  return (
    <div className="flex flex-col rounded-xl2 bg-card p-3">
      <div className="grid place-items-center rounded-xl bg-raised py-7">
        <Avatar name={m.name} online={m.online} />
      </div>
      <div className="flex flex-1 flex-col px-1 pb-1 pt-3">
        <div className="flex items-center gap-2">
          <p className="truncate text-[15px] font-semibold">{m.name}</p>
          {me && <span className="rounded-full bg-raised px-2 py-0.5 text-[11px] font-medium">You</span>}
        </div>
        <p className="truncate text-muted" title={m.email}>{m.email}</p>
        <div className="mt-3 flex items-center gap-2 text-xs">
          {!m.online && <span className="text-muted">{m.last_seen ? `Seen ${timeAgo(m.last_seen)}` : 'Never signed in'}</span>}
        </div>
        {(admin || me) && (
          <div className="mt-4 flex gap-2">
            <Button icon={Pencil} className="flex-1" onClick={() => (me ? onAccount() : onEdit(m))}>{me ? 'My account' : 'Edit'}</Button>
            {admin && !me && <Button icon={Trash2} className="hover:text-down" onClick={() => onRemove(m)} aria-label={`Remove ${m.name}`} />}
          </div>
        )}
      </div>
    </div>
  );
}

function MemberTable({ members, meId, admin, onEdit, onAccount, onRemove }) {
  return (
    <Card>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px]">
          <thead className="border-b border-divider">
            <tr>
              <th className="th">Name</th>
              <th className="th">Email</th>
              <th className="th">Last seen</th>
              <th className="th text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const me = m.id === meId;
              return (
                <tr key={m.id} className="border-b border-divider last:border-0">
                  <td className="td">
                    <span className="flex items-center gap-3">
                      <Avatar name={m.name} online={m.online} size="h-8 w-8 text-xs" dot="h-2.5 w-2.5 ring-2 ring-card" />
                      <span className="font-medium">{m.name}</span>
                      {me && <span className="rounded-full bg-raised px-2 py-0.5 text-[11px] font-medium">You</span>}
                    </span>
                  </td>
                  <td className="td text-muted">{m.email}</td>
                  <td className="td text-muted">{m.online ? 'Now' : m.last_seen ? timeAgo(m.last_seen) : 'Never'}</td>
                  <td className="td">
                    <div className="flex justify-end gap-0.5">
                      {(admin || me) && <IconButton icon={Pencil} label={me ? 'My account' : 'Edit'} onClick={() => (me ? onAccount() : onEdit(m))} />}
                      {admin && !me && <IconButton icon={Trash2} label="Remove" className="hover:text-down" onClick={() => onRemove(m)} />}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

const CardSkeleton = () => (
  <div className="rounded-xl2 bg-card p-3">
    <Skeleton className="block h-[120px] w-full rounded-xl" />
    <Skeleton className="mt-4 block h-4 w-28" />
    <Skeleton className="mt-2 block h-3.5 w-40" />
    <Skeleton className="mt-4 block h-6 w-24 rounded-full" />
  </div>
);

export default function Team({ team, notify, loading, admin }) {
  const members = [...(team?.members || [])].sort((a, b) => b.online - a.online || a.name.localeCompare(b.name));
  const online = members.filter((m) => m.online).length;
  const me = team?.me;
  const [form, setForm] = useState(null);
  const [account, setAccount] = useState(false);
  const [view, setView] = useView('team', 'grid');
  const [confirm, setConfirm] = useState(null);
  const remove = (m) => setConfirm({
    title: `Remove ${m.name}?`,
    text: 'Their account is deleted and SiteWatch signs them out on every PC straight away.',
    action: 'Remove',
    onConfirm: () => api.team.removeUser(m.id).then(() => notify(`${m.name} removed`)).catch((e) => notify(e.message)),
  });

  return (
    <>
      <PageHeader title="Team" subtitle={team?.connected ? `${online} of ${members.length} online` : 'Not connected to the team server'}>
        <ViewToggle value={view} onChange={setView} />
        {admin && <Button variant="primary" icon={Plus} onClick={() => setForm({})}>Add member</Button>}
      </PageHeader>

      {/* Members */}
      
      {loading && view === 'list' ? <Card><SkeletonRows rows={3} /></Card> : view === 'list' && members.length ? (
        <MemberTable members={members} meId={me?.id} admin={admin} onEdit={setForm} onAccount={() => setAccount(true)} onRemove={remove} />
      ) : loading ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">{[0, 1, 2].map((i) => <CardSkeleton key={i} />)}</div>
      ) : members.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
          {members.map((m) => <MemberCard key={m.id} m={m} me={m.id === me?.id} admin={admin} onEdit={setForm} onAccount={() => setAccount(true)} onRemove={remove} />)}
        </div>
      ) : (
        <Card><Empty icon={Users} title="No members yet" text="Admins add members with Add member." /></Card>
      )}

      {form && <UserForm user={form} notify={notify} onClose={() => setForm(null)} />}
      {account && <AccountForm me={me} notify={notify} onClose={() => setAccount(false)} />}
      {confirm && <Confirm {...confirm} onClose={() => setConfirm(null)} />}
    </>
  );
}