import { useRef, useState } from 'react';
import { Camera, CheckCircle2, FileUp, RotateCcw, X, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { api, errorMessage } from '@/services/api';
import { bytes } from '@/utils/format';

const MAX_MB = 25;

export interface UploadProps {
  url: string;
  field: string;
  accept: string;
  multiple?: boolean;
  camera?: boolean; // show "Take photo" (uses phone camera)
  extra?: Record<string, string | undefined>;
  label?: string;
  required?: boolean;
  buttonLabel?: string;
  onDone?: (data: any) => void;
  /** If set, files are collected and returned instead of uploaded immediately. */
  collectOnly?: (files: File[]) => void;
  disabled?: boolean;
}

/**
 * File picker with client-side validation (type + size), upload progress,
 * automatic retries (api.upload) and a manual retry button when it still fails.
 */
export function FileUpload({ url, field, accept, multiple, camera, extra, buttonLabel = 'Upload', onDone, collectOnly, disabled }: UploadProps) {
  const input = useRef<HTMLInputElement>(null);
  const cam = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const validate = (list: File[]) => {
    const ok: File[] = [];
    const patterns = accept.split(',').map((a) => a.trim().toLowerCase());
    for (const f of list) {
      if (f.size > MAX_MB * 1024 * 1024) { toast.error(`${f.name} is larger than ${MAX_MB} MB`); continue; }
      const ext = '.' + (f.name.split('.').pop() ?? '').toLowerCase();
      const matches = patterns.some((p) => p === ext || (p.endsWith('/*') ? f.type.startsWith(p.slice(0, -1)) : p === f.type));
      if (!matches) { toast.error(`${f.name}: file type not allowed`); continue; }
      ok.push(f);
    }
    return ok;
  };

  const pick = (list: FileList | null) => {
    if (!list) return;
    const ok = validate(Array.from(list));
    const next = multiple ? [...files, ...ok] : ok.slice(0, 1);
    setFiles(next);
    setFailed(null);
    setDone(false);
    collectOnly?.(next);
  };

  const upload = async () => {
    if (!files.length) return;
    const form = new FormData();
    files.forEach((f) => form.append(field, f));
    Object.entries(extra ?? {}).forEach(([k, v]) => v !== undefined && v !== '' && form.append(k, v));
    setProgress(0);
    setFailed(null);
    try {
      const data = await api.upload(url, form, { onProgress: setProgress });
      setDone(true);
      setFiles([]);
      toast.success(files.length > 1 ? `${files.length} files uploaded` : 'Uploaded');
      onDone?.(data);
    } catch (e) {
      const msg = errorMessage(e);
      setFailed(msg);
      toast.error(`Upload failed: ${msg}`);
    } finally {
      setProgress(null);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {camera && (
          <Button type="button" variant="outline" disabled={disabled} onClick={() => cam.current?.click()}>
            <Camera /> Take photo
          </Button>
        )}
        <Button type="button" variant="outline" disabled={disabled} onClick={() => input.current?.click()}>
          <FileUp /> {camera ? 'Choose from gallery' : multiple ? 'Choose files' : 'Choose file'}
        </Button>
        <input ref={input} type="file" hidden accept={accept} multiple={multiple} onChange={(e) => { pick(e.target.files); e.target.value = ''; }} />
        {camera && <input ref={cam} type="file" hidden accept="image/*" capture="environment" onChange={(e) => { pick(e.target.files); e.target.value = ''; }} />}
      </div>
      {files.length > 0 && (
        <ul className="space-y-1">
          {files.map((f, i) => (
            <li key={i} className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-2.5 py-1.5 text-sm">
              <span className="truncate">{f.name} <span className="text-xs text-muted-foreground">({bytes(f.size)})</span></span>
              {progress === null && (
                <button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => { const n = files.filter((_, j) => j !== i); setFiles(n); collectOnly?.(n); }} aria-label="Remove"><X className="h-4 w-4" /></button>
              )}
            </li>
          ))}
        </ul>
      )}
      {progress !== null && (
        <div className="space-y-1">
          <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary transition-all" style={{ width: `${progress}%` }} /></div>
          <p className="text-xs text-muted-foreground">Uploading… {progress}%</p>
        </div>
      )}
      {failed && (
        <div className="flex items-center justify-between gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          <span className="flex items-center gap-1.5"><AlertCircle className="h-4 w-4" />{failed}</span>
          <Button size="sm" variant="outline" onClick={upload}><RotateCcw /> Retry</Button>
        </div>
      )}
      {done && !files.length && <p className={cn('flex items-center gap-1 text-xs text-emerald-700')}><CheckCircle2 className="h-3.5 w-3.5" /> Upload complete</p>}
      {!collectOnly && files.length > 0 && progress === null && (
        <Button type="button" onClick={upload} disabled={disabled}>{buttonLabel} {files.length > 1 ? `${files.length} files` : ''}</Button>
      )}
    </div>
  );
}
