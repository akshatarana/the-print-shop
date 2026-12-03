import { parse } from 'csv-parse/sync';
import ExcelJS from 'exceljs';
import { ApiError } from './ApiError';

export const MAX_IMPORT_ROWS = 5000;

function cellText(v: any): string {
  if (v == null) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if ('text' in v) return String(v.text);
    if ('result' in v) return cellText(v.result);
    if ('richText' in v) return v.richText.map((t: any) => t.text).join('');
  }
  return String(v);
}

/** Parses an uploaded .csv or .xlsx into rows keyed by lower-cased, trimmed header names. */
export async function readImportFile(file: Express.Multer.File | undefined): Promise<Record<string, string>[]> {
  if (!file) throw ApiError.badRequest('Attach a .csv or .xlsx file');
  let rows: Record<string, string>[] = [];
  if (/\.csv$/i.test(file.originalname)) {
    rows = parse(file.buffer, { columns: (h: string[]) => h.map((x) => x.trim().toLowerCase()), skip_empty_lines: true, trim: true, bom: true });
  } else if (/\.xlsx$/i.test(file.originalname)) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(file.buffer as any);
    const ws = wb.worksheets[0];
    if (!ws) throw ApiError.badRequest('The workbook has no sheets');
    const header = (ws.getRow(1).values as any[]).slice(1).map((h) => cellText(h).trim().toLowerCase());
    ws.eachRow((row, n) => {
      if (n === 1) return;
      const vals = (row.values as any[]).slice(1);
      const obj: Record<string, string> = {};
      header.forEach((h, i) => (obj[h] = cellText(vals[i]).trim()));
      if (Object.values(obj).some((x) => x !== '')) rows.push(obj);
    });
  } else throw ApiError.badRequest('Only .csv and .xlsx files are supported');
  if (rows.length > MAX_IMPORT_ROWS) throw ApiError.badRequest(`Import at most ${MAX_IMPORT_ROWS} rows at a time`);
  return rows;
}
