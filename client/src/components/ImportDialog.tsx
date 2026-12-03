import { useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Download } from 'lucide-react';
import { api, errorMessage, http } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

/** Validate-then-import dialog shared by the customer and job imports. */
export function ImportDialog({ open, onOpenChange, title, description, endpoint, templateFile, noun, invalidate, summary, help }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description: string;
  endpoint: string;
  templateFile: string;
  noun: string;
  invalidate: string[];
  summary: (r: any) => ReactNode;
  help?: ReactNode;
}) {
  const qc = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const run = async (commit: boolean) => {
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    setBusy(true);
    try {
      const r = await api.upload(`${endpoint}${commit ? '?commit=true' : ''}`, form, { retries: 0 });
      setPreview(r);
      if (commit) {
        toast.success(`Imported ${r.inserted} ${noun}`);
        for (const k of invalidate) qc.invalidateQueries({ queryKey: [k] });
      }
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  const template = async () => {
    try {
      const r = await http.get(`${endpoint}/template`, { responseType: 'blob' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(r.data); a.download = templateFile; a.click();
    } catch (e) { toast.error(errorMessage(e)); }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) { setPreview(null); setFile(null); } }}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <Button variant="link" className="h-auto p-0" onClick={template}><Download /> Download CSV template</Button>
          {help}
          <Input type="file" accept=".csv,.xlsx" aria-label="File to import" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPreview(null); }} />
          {preview && (
            <div className="rounded-md border bg-muted/40 p-3 text-sm" data-testid="import-summary">
              <p>{summary(preview)} · {preview.errors.length} with errors{preview.committed && ` · ${preview.inserted} imported`}</p>
              {preview.errors.length > 0 && <ul className="mt-2 max-h-40 list-disc overflow-y-auto pl-5 text-xs text-red-700">{preview.errors.map((e: any) => <li key={e.row}>Row {e.row}: {e.message}</li>)}</ul>}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={!file} loading={busy && !preview} onClick={() => run(false)}>Validate</Button>
          <Button disabled={!preview || preview.committed || !preview.valid} loading={busy && !!preview} onClick={() => run(true)}>Import {preview?.valid ?? ''} {noun}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
