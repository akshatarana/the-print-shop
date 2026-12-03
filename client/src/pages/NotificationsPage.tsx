import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { api } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EmptyState, Loading, PageHeader, Pagination } from '@/components/common';
import { ago } from '@/utils/format';
import { cn } from '@/lib/utils';

export default function NotificationsPage() {
  const qc = useQueryClient();
  const nav = useNavigate();
  const [unread, setUnread] = useState(false);
  const [page, setPage] = useState(1);
  const { data, isLoading } = useQuery({ queryKey: ['notifications', unread, page], queryFn: () => api.getPaged('/notifications', { unread: unread || undefined, page }), refetchInterval: 20_000 });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['notifications'] }); qc.invalidateQueries({ queryKey: ['unread'] }); };
  const open = async (n: any) => {
    if (!n.read) { await api.post(`/notifications/${n._id}/read`); refresh(); }
    if (n.link) nav(n.link);
  };
  return (
    <div>
      <PageHeader title="Notifications" actions={<Button variant="outline" onClick={async () => { await api.post('/notifications/read-all'); refresh(); }}><CheckCheck /> Mark all read</Button>} />
      <Tabs value={unread ? 'unread' : 'all'} onValueChange={(v) => { setUnread(v === 'unread'); setPage(1); }} className="mb-4"><TabsList><TabsTrigger value="all">All</TabsTrigger><TabsTrigger value="unread">Unread {data?.meta.unread ? `(${data.meta.unread})` : ''}</TabsTrigger></TabsList></Tabs>
      {isLoading ? <Loading /> : !data?.data.length ? <EmptyState icon={Bell} title="You're all caught up" /> : (
        <Card className="divide-y">
          {data.data.map((n: any) => (
            <button key={n._id} onClick={() => open(n)} className={cn('flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-muted/40', !n.read && 'bg-sky-50/60')}>
              <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-sky-500')} />
              <span className="min-w-0 flex-1"><span className={cn('block text-sm', !n.read && 'font-semibold')}>{n.title}</span>{n.message && <span className="block truncate text-sm text-muted-foreground">{n.message}</span>}<span className="block text-xs text-muted-foreground">{ago(n.createdAt)}</span></span>
            </button>
          ))}
        </Card>
      )}
      {data && <Pagination page={data.meta.page} pages={data.meta.pages} total={data.meta.total} onPage={setPage} />}
    </div>
  );
}
