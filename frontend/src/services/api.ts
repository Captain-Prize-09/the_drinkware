import axios, { AxiosError } from 'axios';

export const api = axios.create({ baseURL: '/api/v1', withCredentials: true, timeout: 20_000 });

const readCookie = (name: string) =>
  document.cookie.split('; ').find((c) => c.startsWith(`${name}=`))?.split('=')[1];

let csrfPromise: Promise<string> | null = null;
async function csrfToken(): Promise<string> {
  const existing = readCookie('dw_csrf');
  if (existing) return decodeURIComponent(existing);
  csrfPromise ??= api.get<{ csrfToken: string }>('/auth/csrf').then((r) => r.data.csrfToken).finally(() => (csrfPromise = null));
  return csrfPromise;
}

api.interceptors.request.use(async (config) => {
  const method = (config.method ?? 'get').toUpperCase();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) config.headers.set('X-CSRF-Token', await csrfToken());
  return config;
});

// One automatic retry if the CSRF cookie expired or was cleared.
api.interceptors.response.use(undefined, async (error: AxiosError<{ error?: { code?: string } }>) => {
  const cfg = error.config as (typeof error.config & { _retried?: boolean }) | undefined;
  if (cfg && !cfg._retried && error.response?.data?.error?.code === 'CSRF') {
    cfg._retried = true;
    document.cookie = 'dw_csrf=; Max-Age=0; path=/';
    cfg.headers.set('X-CSRF-Token', await csrfToken());
    return api.request(cfg);
  }
  throw error;
});

export interface ApiErrorShape {
  code: string;
  message: string;
  details?: { fieldErrors?: Record<string, string[]>; formErrors?: string[] } | unknown;
}

/** Human-readable message for any thrown API error. */
export function errorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(err)) {
    if (!err.response) return 'You appear to be offline. Check your connection and try again.';
    const e = (err.response.data as { error?: ApiErrorShape })?.error;
    return e?.message ?? fallback;
  }
  return fallback;
}

/** Field-level validation errors from a zod-validated endpoint. */
export function fieldErrors(err: unknown): Record<string, string> {
  if (!axios.isAxiosError(err)) return {};
  const details = (err.response?.data as { error?: ApiErrorShape })?.error?.details as { fieldErrors?: Record<string, string[]> } | undefined;
  return Object.fromEntries(Object.entries(details?.fieldErrors ?? {}).map(([k, v]) => [k, v[0] ?? 'Invalid value']));
}
