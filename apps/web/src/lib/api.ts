export class ApiError extends Error {
  constructor(public status: number, message: string, public details?: unknown) { super(message); }
}

async function request<T>(method: string, url: string, body?: unknown, opts: { raw?: boolean } = {}): Promise<T> {
  const isForm = body instanceof FormData;
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: { ...(method !== 'GET' ? { 'x-studio-csrf': '1' } : {}), ...(body !== undefined && !isForm ? { 'content-type': 'application/json' } : {}) },
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    let details: unknown;
    try { const j = await res.json(); msg = j.error ?? msg; details = j.details; } catch { /* non-JSON */ }
    throw new ApiError(res.status, msg, details);
  }
  if (opts.raw) return (await res.blob()) as T;
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export const api = {
  get: <T>(u: string) => request<T>('GET', u),
  post: <T>(u: string, b?: unknown) => request<T>('POST', u, b ?? {}),
  put: <T>(u: string, b?: unknown) => request<T>('PUT', u, b ?? {}),
  del: <T>(u: string, b?: unknown) => request<T>('DELETE', u, b),
  blob: (u: string, b: unknown) => request<Blob>('POST', u, b, { raw: true }),
  upload: <T>(u: string, form: FormData) => request<T>('POST', u, form),
};
