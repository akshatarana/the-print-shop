import axios, { AxiosError, type AxiosProgressEvent } from 'axios';

/** All requests go to the Express API (proxied by Vite in development). Cookies carry the session. */
export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
  withCredentials: true,
  headers: { 'X-Requested-With': 'XMLHttpRequest' },
});

export interface Paged<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; pages: number; [k: string]: unknown };
}

export class ApiRequestError extends Error {
  status: number;
  code?: string;
  details?: unknown;
  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: () => void) => (onUnauthorized = fn);

http.interceptors.response.use(
  (r) => r,
  (err: AxiosError<any>) => {
    const status = err.response?.status ?? 0;
    const e = err.response?.data?.error;
    if (status === 401 && !err.config?.url?.includes('/auth/')) onUnauthorized?.();
    const message = e?.message ?? (status === 0 ? 'Cannot reach the server. Check your connection.' : err.message);
    return Promise.reject(new ApiRequestError(message, status, e?.code, e?.details));
  },
);

export const api = {
  get: async <T = any>(url: string, params?: Record<string, unknown>) => (await http.get(url, { params: clean(params) })).data.data as T,
  getPaged: async <T = any>(url: string, params?: Record<string, unknown>) => {
    const r = await http.get(url, { params: clean(params) });
    return { data: r.data.data, meta: r.data.meta } as Paged<T>;
  },
  post: async <T = any>(url: string, body?: unknown) => (await http.post(url, body)).data.data as T,
  patch: async <T = any>(url: string, body?: unknown) => (await http.patch(url, body)).data.data as T,
  put: async <T = any>(url: string, body?: unknown) => (await http.put(url, body)).data.data as T,
  del: async <T = any>(url: string) => (await http.delete(url)).data.data as T,
  /** Multipart upload with progress and automatic retry on network / 5xx failures. */
  upload: async <T = any>(url: string, form: FormData, opts: { onProgress?: (pct: number) => void; retries?: number } = {}) => {
    const retries = opts.retries ?? 2;
    for (let attempt = 0; ; attempt++) {
      try {
        const r = await http.post(url, form, {
          onUploadProgress: (e: AxiosProgressEvent) => e.total && opts.onProgress?.(Math.round((e.loaded / e.total) * 100)),
          timeout: 5 * 60 * 1000,
        });
        return r.data.data as T;
      } catch (e) {
        const err = e as ApiRequestError;
        const retryable = err.status === 0 || err.status >= 500;
        if (!retryable || attempt >= retries) throw err;
        await new Promise((res) => setTimeout(res, 1000 * 2 ** attempt));
      }
    }
  },
};

function clean(p?: Record<string, unknown>) {
  if (!p) return undefined;
  return Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== '' && v !== null));
}

export const fileUrl = (id: string, opts: { compressed?: boolean; download?: boolean } = {}) =>
  `${http.defaults.baseURL}/files/${id}${opts.compressed ? '?variant=compressed' : opts.download ? '?download=1' : ''}`;

export const errorMessage = (e: unknown) => {
  if (e instanceof ApiRequestError) {
    if (Array.isArray(e.details) && e.details.every((d) => typeof d === 'string')) return `${e.message}: ${(e.details as string[]).join(' ')}`;
    return e.message;
  }
  return e instanceof Error ? e.message : 'Something went wrong';
};
