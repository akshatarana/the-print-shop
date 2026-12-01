import request from 'supertest';
import type { Express } from 'express';

export interface ApiResult<T = any> {
  status: number;
  body: { success: boolean; data: T; meta?: any; error?: { code: string; message: string; details?: unknown } };
}

/** Logged-in API session (cookie jar) used by the seed scenario and the E2E tests. */
export class ApiSession {
  agent: ReturnType<typeof request.agent>;
  constructor(public app: Express, public label: string) {
    this.agent = request.agent(app);
  }
  async login(email: string, password: string) {
    const r = await this.agent.post('/api/auth/login').set('X-Requested-With', 'XMLHttpRequest').send({ email, password });
    if (r.status !== 200) throw new Error(`${this.label} login failed: ${r.status} ${JSON.stringify(r.body)}`);
    return r.body.data;
  }
  get<T = any>(url: string) {
    return this.agent.get(url) as unknown as Promise<ApiResult<T>>;
  }
  post<T = any>(url: string, body?: unknown) {
    return this.agent.post(url).set('X-Requested-With', 'XMLHttpRequest').send(body as object) as unknown as Promise<ApiResult<T>>;
  }
  patch<T = any>(url: string, body?: unknown) {
    return this.agent.patch(url).set('X-Requested-With', 'XMLHttpRequest').send(body as object) as unknown as Promise<ApiResult<T>>;
  }
  put<T = any>(url: string, body?: unknown) {
    return this.agent.put(url).set('X-Requested-With', 'XMLHttpRequest').send(body as object) as unknown as Promise<ApiResult<T>>;
  }
  upload<T = any>(url: string, files: { field: string; buffer: Buffer; name: string; type?: string }[], fields: Record<string, string> = {}) {
    let req = this.agent.post(url).set('X-Requested-With', 'XMLHttpRequest');
    for (const [k, v] of Object.entries(fields)) req = req.field(k, v);
    for (const f of files) req = req.attach(f.field, f.buffer, { filename: f.name, contentType: f.type ?? 'image/jpeg' });
    return req as unknown as Promise<ApiResult<T>>;
  }
  /** Asserts 2xx and returns data. */
  async ok<T = any>(p: Promise<ApiResult<T>>, what: string): Promise<T> {
    const r = await p;
    if (r.status >= 300) throw new Error(`[${this.label}] ${what} failed: ${r.status} ${JSON.stringify(r.body?.error ?? r.body)}`);
    return r.body.data;
  }
}
