// Talking to the Apps Script backend. The token travels in the POST body, never in the URL.
// Bodies are sent as text/plain so Safari makes a "simple" request with no CORS preflight.

export interface Connection {
  url: string;
  token: string;
}

const KEY = 'plate.connection';

export function getConnection(): Connection | null {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) || 'null');
    return c?.url && c?.token ? c : null;
  } catch {
    return null;
  }
}

export function setConnection(c: Connection | null) {
  if (c) localStorage.setItem(KEY, JSON.stringify({ url: c.url.trim(), token: c.token.trim() }));
  else localStorage.removeItem(KEY);
}

export class ApiError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

const FRIENDLY: Record<string, string> = {
  not_configured: 'Plate isn’t connected yet. Add the Apps Script URL and token in Settings → Connection.',
  unauthorized: 'The app token doesn’t match the one in Apps Script. Check Settings → Connection.',
  rate_limited: 'The food database is busy (hourly limit reached). Saved foods still work; try a search again in a while.',
  bad_key: 'The USDA key in Apps Script isn’t working. Check USDA_API_KEY in Script Properties.',
  offline: 'No connection right now. Your entries are saved on this phone and will sync later.',
  network: 'Couldn’t reach Google. Your entries are saved on this phone and will sync later.',
  not_found: 'Not found.',
  usda_error: 'USDA’s food database isn’t answering right now. Your saved foods, recipes and barcode scanning still work; try the search again later.',
  off_error: 'Open Food Facts isn’t answering right now. Try again later, or enter the product from its label.',
  server: 'The Apps Script backend hit an error.'
};

export function friendly(code: string, fallback?: string) {
  return FRIENDLY[code] ?? fallback ?? 'Something went wrong.';
}

export function looksLikeAppsScriptUrl(url: string) {
  return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec\/?$/.test(url.trim());
}

export async function call<T = any>(action: string, payload: Record<string, unknown> = {}, conn = getConnection(), timeoutMs = 30000): Promise<T> {
  if (!conn) throw new ApiError('not_configured', friendly('not_configured'));
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new ApiError('offline', friendly('offline'));
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(conn.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ token: conn.token, action, ...payload }),
      redirect: 'follow',
      signal: ctl.signal,
      credentials: 'omit'
    });
  } catch {
    throw new ApiError('network', friendly('network'));
  } finally {
    clearTimeout(timer);
  }
  let data: any;
  try {
    data = await res.json();
  } catch {
    throw new ApiError('server', 'Apps Script didn’t answer with data. Check the deployment is a Web app with access “Anyone”.');
  }
  if (!data.ok) throw new ApiError(data.error || 'server', friendly(data.error, data.message));
  return data as T;
}
