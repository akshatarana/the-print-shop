import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Download, FileSpreadsheet, Lock } from 'lucide-react';
import { api, errorMessage, http } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState, ErrorState, Loading, PageHeader } from '@/components/common';
import { P } from '@/utils/constants';
import { fdate, money } from '@/utils/format';
import { cn } from '@/lib/utils';

export default function ReportsPage() {
  const { can } = useAuth();
  const list = useQuery({ queryKey: ['reports'], queryFn: () => api.get('/reports') });
  const [key, setKey] = useState<string | null>(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const active = key ?? list.data?.[0]?.key;
  const report = useQuery({ queryKey: ['report', active, from, to], queryFn: () => api.get(`/reports/${active}`, { from, to }), enabled: !!active });
  const download = async (format: 'csv' | 'xlsx') => {
    try {
      const r = await http.get(`/reports/${active}`, { params: { format, from: from || undefined, to: to || undefined }, responseType: 'blob' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(r.data); a.download = `${active}.${format}`; a.click();
    } catch (e) { toast.error(errorMessage(e)); }
  };
  const cell = (c: any, v: any) => (v == null || v === '' ? '—' : c.type === 'money' ? money(v) : c.type === 'date' ? fdate(v) : String(v));
  return (
    <div>
      <PageHeader title="Reports" description="Operational and financial reports with Excel / CSV export" />
      <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
        <Card className="h-fit p-2">
          {list.isLoading ? <Loading /> : list.data?.map((r: any) => (
            <button key={r.key} onClick={() => setKey(r.key)} className={cn('flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm hover:bg-accent', active === r.key && 'bg-accent font-medium')}>
              {r.title}{r.finance && <Lock className="h-3.5 w-3.5 text-muted-foreground" />}
            </button>
          ))}
        </Card>
        <div className="min-w-0 space-y-3">
          <Card className="flex flex-wrap items-center gap-2 p-3">
            <Input type="date" className="w-40" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" />
            <Input type="date" className="w-40" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" />
            {can(P.DATA_EXPORT) && <div className="ml-auto flex gap-2"><Button variant="outline" onClick={() => download('csv')}><Download /> CSV</Button><Button variant="outline" onClick={() => download('xlsx')}><FileSpreadsheet /> Excel</Button></div>}
          </Card>
          {report.isLoading ? <Loading /> : report.error ? <ErrorState error={report.error} /> : !report.data ? null : !report.data.rows.length ? <EmptyState title="No data for this report" /> : (
            <Card>
              <div className="border-b px-4 py-3 font-semibold">{report.data.title} <span className="text-sm font-normal text-muted-foreground">· {report.data.rows.length} rows</span></div>
              <Table>
                <TableHeader><TableRow>{report.data.columns.map((c: any) => <TableHead key={c.key} className={['money', 'number'].includes(c.type) ? 'text-right' : ''}>{c.label}</TableHead>)}</TableRow></TableHeader>
                <TableBody>{report.data.rows.map((r: any, i: number) => (
                  <TableRow key={i}>{report.data.columns.map((c: any) => <TableCell key={c.key} className={['money', 'number'].includes(c.type) ? 'text-right tabular-nums' : ''}>{cell(c, r[c.key])}</TableCell>)}</TableRow>
                ))}</TableBody>
              </Table>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
