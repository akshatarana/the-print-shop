import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, CalendarClock, CheckCircle2, ClipboardList, Clock, CreditCard, FileCheck2, Hammer, Inbox, PhoneCall, Truck, UserPlus, Wallet, XCircle, Ban } from 'lucide-react';
import { api } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, Loading, PageHeader, PriorityBadge, StageBadge, StatCard, TaskBadge, DeliveryBadge, EnquiryBadge } from '@/components/common';
import { STAGE_LABEL, STAGES, type Stage } from '@/utils/constants';
import { ago, fdate, isOverdue, money } from '@/utils/format';
import { cn } from '@/lib/utils';

const STAGE_HEX: Record<string, string> = { confirmed: '#94a3b8', design: '#8b5cf6', customer_approval: '#f59e0b', production: '#3b82f6', quality_check: '#06b6d4', delivery: '#6366f1', on_hold: '#f97316' };

function JobRows({ jobs, empty, showStage = true }: { jobs: any[]; empty: string; showStage?: boolean }) {
  if (!jobs?.length) return <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y">
      {jobs.map((j) => (
        <li key={j._id}>
          <Link to={`/jobs/${j._id}`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-muted/40 -mx-2 px-2 rounded-md">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{j.jobNumber} <span className="font-normal text-muted-foreground">· {j.customer?.company || j.customer?.name}</span></p>
              <p className="truncate text-xs text-muted-foreground">{j.spec?.jobType}{j.productionDeadline && <> · due <span className={cn(isOverdue(j.productionDeadline) && 'font-medium text-red-600')}>{fdate(j.productionDeadline)}</span></>}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">{j.priority && j.priority !== 'normal' && <PriorityBadge priority={j.priority} />}{showStage && <StageBadge stage={j.stage} />}</div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Panel({ title, children, action, className }: { title: string; children: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <Card className={className}>
      <CardHeader className="flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm">{title}</CardTitle>{action}</CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function MyWork({ d }: { d: any }) {
  return (
    <>
      <Panel title="My open tasks" action={<Link to="/tasks" className="text-xs text-primary hover:underline">All tasks</Link>}>
        {d.myTasks?.length ? (
          <ul className="divide-y">
            {d.myTasks.map((t: any) => (
              <li key={t._id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <Link to={`/jobs/${t.job?._id}?tab=tasks`} className="min-w-0 truncate hover:underline">{t.title} <span className="text-muted-foreground">· {t.job?.jobNumber}</span></Link>
                <div className="flex shrink-0 items-center gap-2">{t.deadline && <span className={cn('text-xs', isOverdue(t.deadline) ? 'text-red-600' : 'text-muted-foreground')}>{fdate(t.deadline)}</span>}<TaskBadge status={t.status} /></div>
              </li>
            ))}
          </ul>
        ) : <p className="py-6 text-center text-sm text-muted-foreground">No open tasks 🎉</p>}
      </Panel>
      {d.pendingHandovers?.length > 0 && (
        <Panel title="Handovers waiting for you">
          <ul className="divide-y">{d.pendingHandovers.map((h: any) => (
            <li key={h._id} className="py-2 text-sm"><Link className="hover:underline" to={`/jobs/${h.job}?tab=handovers`}><span className="font-medium">{h.jobNumber}</span> from {h.fromUser?.name} · {ago(h.createdAt)}</Link></li>
          ))}</ul>
        </Panel>
      )}
    </>
  );
}

export default function DashboardPage() {
  const { user, can } = useAuth();
  const nav = useNavigate();
  const { data: d, isLoading, error, refetch } = useQuery({ queryKey: ['dashboard'], queryFn: () => api.get('/dashboard'), refetchInterval: 30_000 });
  if (isLoading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  const role = user!.role;
  const greeting = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <div>
      <PageHeader title={`${greeting}, ${user!.name.split(' ')[0]}`} description={`${user!.roleName} dashboard · ${fdate(new Date())}`} />

      {(role === 'owner' || role === 'operations') && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label="Active jobs" value={d.activeJobs} icon={ClipboardList} onClick={() => nav('/jobs?stage=active')} />
            <StatCard label="Due today" value={d.dueToday.length} icon={CalendarClock} tone={d.dueToday.length ? 'warn' : 'default'} onClick={() => nav('/jobs?deadline=today')} />
            <StatCard label="Overdue" value={d.overdue.length} icon={AlertTriangle} tone={d.overdue.length ? 'danger' : 'good'} onClick={() => nav('/jobs?deadline=overdue')} />
            <StatCard label="Pending approvals" value={d.pendingApprovals} icon={FileCheck2} tone={d.pendingApprovals ? 'warn' : 'default'} onClick={() => nav('/approvals')} />
            <StatCard label="Follow-ups due" value={d.pendingFollowUps} icon={PhoneCall} onClick={() => nav('/enquiries?followUp=today')} />
            <StatCard label="Blocked jobs" value={d.blocked.length} icon={Ban} tone={d.blocked.length ? 'danger' : 'default'} />
            {d.outstanding && <StatCard label="Outstanding balances" value={money(d.outstanding.total)} hint={`${d.outstanding.jobs} jobs`} icon={Wallet} onClick={() => nav('/payments')} />}
            {d.paymentsAwaitingVerification != null && <StatCard label="Payments to verify" value={d.paymentsAwaitingVerification} icon={CreditCard} tone={d.paymentsAwaitingVerification ? 'warn' : 'default'} onClick={() => nav('/payments?unverified=true')} />}
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Panel title="Jobs by workflow stage" className="lg:col-span-2">
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={[...STAGES.filter((s) => s !== 'completed'), 'on_hold'].map((s) => ({ stage: s, name: STAGE_LABEL[s as Stage].replace(' / Installation', ''), count: d.jobsByStage.find((x: any) => x.stage === s)?.count ?? 0 }))} margin={{ left: -20, right: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-20} textAnchor="end" height={50} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip cursor={{ fill: '#f1f5f9' }} />
                    <Bar dataKey="count" radius={[4, 4, 0, 0]}>{[...STAGES.filter((s) => s !== 'completed'), 'on_hold'].map((s) => <Cell key={s} fill={STAGE_HEX[s]} />)}</Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel title="Employee workload (active jobs)">
              {d.workload.length ? (
                <ul className="space-y-2">{d.workload.map((w: any) => (
                  <li key={w.name} className="text-sm">
                    <div className="flex justify-between"><span>{w.name}</span><span className="tabular-nums text-muted-foreground">{w.jobs}</span></div>
                    <div className="mt-1 h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-primary/70" style={{ width: `${Math.min(100, (w.jobs / Math.max(...d.workload.map((x: any) => x.jobs))) * 100)}%` }} /></div>
                  </li>
                ))}</ul>
              ) : <p className="py-6 text-center text-sm text-muted-foreground">No assignments yet</p>}
            </Panel>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Panel title="Awaiting assignment" action={<UserPlus className="h-4 w-4 text-muted-foreground" />}><JobRows jobs={d.awaitingAssignment} empty="Every job has someone assigned" showStage={false} /></Panel>
            <Panel title="Awaiting payment verification" action={<CreditCard className="h-4 w-4 text-muted-foreground" />}><JobRows jobs={d.awaitingPayment} empty="No jobs blocked on payment" /></Panel>
            <Panel title="Approaching deadlines (3 days)" action={<Clock className="h-4 w-4 text-muted-foreground" />}><JobRows jobs={d.approaching} empty="Nothing due in the next 3 days" /></Panel>
            <Panel title="Overdue & production delays" action={<AlertTriangle className="h-4 w-4 text-red-500" />}><JobRows jobs={d.overdue} empty="No overdue jobs" /></Panel>
            <Panel title="Upcoming deliveries & handovers" action={<Truck className="h-4 w-4 text-muted-foreground" />}>
              {d.upcomingDeliveries.length ? (
                <ul className="divide-y">{d.upcomingDeliveries.map((x: any) => (
                  <li key={x._id}><Link to={`/jobs/${x.job}?tab=delivery`} className="flex items-center justify-between gap-2 py-2.5 text-sm hover:underline">
                    <span className="min-w-0 truncate"><span className="font-medium">{x.jobNumber}</span> · {x.customer?.company || x.customer?.name}<span className="block text-xs text-muted-foreground">{fdate(x.scheduledDate)} · {x.team.map((t: any) => t.name).join(', ') || 'No team'}</span></span>
                    <DeliveryBadge status={x.status} />
                  </Link></li>
                ))}</ul>
              ) : <p className="py-6 text-center text-sm text-muted-foreground">No deliveries this week</p>}
            </Panel>
            <Panel title="Blocked jobs"><JobRows jobs={d.blocked} empty="No blocked jobs" /></Panel>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Panel title="Recent activity" className="lg:col-span-2" action={can('activity:view_all') ? <Link to="/activity" className="text-xs text-primary hover:underline">Full log</Link> : undefined}>
              <ul className="space-y-2.5">{d.recentActivity.map((a: any) => (
                <li key={a._id} className="flex gap-3 text-sm"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary/60" /><span className="min-w-0"><span className="font-medium">{a.actorName}</span> <span className="text-muted-foreground">{a.summary}</span><span className="block text-xs text-muted-foreground">{ago(a.createdAt)}</span></span></li>
              ))}</ul>
            </Panel>
            <div className="space-y-4"><MyWork d={d} /></div>
          </div>
        </div>
      )}

      {role === 'support' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label="New enquiries" value={d.newEnquiries.length} icon={Inbox} onClick={() => nav('/enquiries?status=new')} />
            <StatCard label="Quotes awaiting follow-up" value={d.quotationsAwaiting.length} icon={PhoneCall} />
            <StatCard label="Won (30 days)" value={d.won30} icon={CheckCircle2} tone="good" />
            <StatCard label="Lost (30 days)" value={d.lost30} icon={XCircle} tone={d.lost30 ? 'danger' : 'default'} />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Follow-ups due today" action={<Link to="/enquiries?followUp=today" className="text-xs text-primary hover:underline">View all</Link>}><EnquiryRows items={d.followUpsDue} empty="No follow-ups due" /></Panel>
            <Panel title="New enquiries"><EnquiryRows items={d.newEnquiries} empty="No new enquiries" /></Panel>
            <Panel title="Quotations awaiting follow-up"><EnquiryRows items={d.quotationsAwaiting} empty="Nothing waiting" /></Panel>
            <Panel title="Artwork awaiting customer approval" action={<Link to="/approvals" className="text-xs text-primary hover:underline">Approvals</Link>}>
              {d.pendingApprovals.length ? <ul className="divide-y">{d.pendingApprovals.map((a: any) => (
                <li key={a._id}><Link to={`/jobs/${a.job?._id}?tab=artwork`} className="block py-2 text-sm hover:underline"><span className="font-medium">{a.job?.jobNumber}</span> · v{a.version} · {a.job?.customer?.company || a.job?.customer?.name}</Link></li>
              ))}</ul> : <p className="py-6 text-center text-sm text-muted-foreground">Nothing pending</p>}
            </Panel>
            <MyWork d={d} />
          </div>
        </div>
      )}

      {role === 'designer' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label="Assigned design jobs" value={d.assignedDesignJobs.length} icon={ClipboardList} />
            <StatCard label="Revisions requested" value={d.pendingRevisions.length} icon={AlertTriangle} tone={d.pendingRevisions.length ? 'warn' : 'default'} />
            <StatCard label="Awaiting customer" value={d.awaitingCustomer.length} icon={FileCheck2} />
            <StatCard label="Due this week" value={d.upcomingDeadlines.length} icon={CalendarClock} />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="My design jobs"><JobRows jobs={d.assignedDesignJobs} empty="No design jobs assigned to you" /></Panel>
            <Panel title="Revisions requested by customer">
              {d.pendingRevisions.length ? <ul className="divide-y">{d.pendingRevisions.map((v: any) => <li key={v._id}><Link className="block py-2 text-sm hover:underline" to={`/jobs/${v.job?._id}?tab=artwork`}><span className="font-medium">{v.job?.jobNumber}</span> · v{v.version} rejected</Link></li>)}</ul> : <p className="py-6 text-center text-sm text-muted-foreground">No pending revisions</p>}
            </Panel>
            <Panel title="Awaiting customer approval">
              {d.awaitingCustomer.length ? <ul className="divide-y">{d.awaitingCustomer.map((v: any) => <li key={v._id}><Link className="block py-2 text-sm hover:underline" to={`/jobs/${v.job?._id}?tab=artwork`}><span className="font-medium">{v.job?.jobNumber}</span> · v{v.version} submitted {ago(v.submittedAt)}</Link></li>)}</ul> : <p className="py-6 text-center text-sm text-muted-foreground">Nothing waiting</p>}
            </Panel>
            <MyWork d={d} />
          </div>
        </div>
      )}

      {role === 'production' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label="Assigned jobs" value={d.assignedJobs.length} icon={ClipboardList} />
            <StatCard label="In production" value={d.inProgress.length} icon={Hammer} />
            <StatCard label="Pending QC" value={d.pendingQc.length} icon={CheckCircle2} tone={d.pendingQc.length ? 'warn' : 'default'} />
            <StatCard label="Upcoming installs" value={d.upcomingInstallations.length} icon={Truck} />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="My jobs"><JobRows jobs={d.assignedJobs} empty="No jobs assigned to you" /></Panel>
            <Panel title="Upcoming deliveries & installations">
              {d.upcomingInstallations.length ? <ul className="divide-y">{d.upcomingInstallations.map((x: any) => (
                <li key={x._id}><Link to={`/jobs/${x.job?._id}?tab=delivery`} className="flex items-center justify-between py-2.5 text-sm hover:underline"><span><span className="font-medium">{x.jobNumber}</span> · {x.customer?.company || x.customer?.name}<span className="block text-xs text-muted-foreground">{fdate(x.scheduledDate)} · {x.address}</span></span><DeliveryBadge status={x.status} /></Link></li>
              ))}</ul> : <p className="py-6 text-center text-sm text-muted-foreground">None scheduled</p>}
            </Panel>
            <Panel title="Blocked tasks">
              {d.blockedTasks.length ? <ul className="divide-y">{d.blockedTasks.map((t: any) => <li key={t._id} className="py-2 text-sm"><Link to={`/jobs/${t.job?._id}?tab=tasks`} className="hover:underline">{t.title} · {t.job?.jobNumber}</Link><p className="text-xs text-red-600">{t.blockerNote}</p></li>)}</ul> : <p className="py-6 text-center text-sm text-muted-foreground">Nothing blocked</p>}
            </Panel>
            <MyWork d={d} />
          </div>
        </div>
      )}
      {!['owner', 'operations', 'support', 'designer', 'production'].includes(role) && <EmptyState title="No dashboard for this role" />}
    </div>
  );
}

function EnquiryRows({ items, empty }: { items: any[]; empty: string }) {
  if (!items?.length) return <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y">{items.map((e) => (
      <li key={e._id}><Link to={`/enquiries/${e._id}`} className="flex items-center justify-between gap-2 py-2.5 text-sm hover:underline">
        <span className="min-w-0 truncate"><span className="font-medium">{e.reference}</span> · {e.customer?.company || e.customer?.name}<span className="block text-xs text-muted-foreground">{e.customer?.phone}{e.followUpDate && <> · follow up <span className={cn(isOverdue(e.followUpDate) && 'text-red-600')}>{fdate(e.followUpDate)}</span></>}</span></span>
        <EnquiryBadge status={e.status} />
      </Link></li>
    ))}</ul>
  );
}
