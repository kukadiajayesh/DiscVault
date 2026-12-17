/**
 * `fetch` that aborts after `timeoutMs` — shared by every module that calls a third-party API directly
 * from the browser. The deadline covers the whole exchange, body included: the timer is deliberately
 * not cleared once headers arrive, so a server that stalls mid-body (`response.json()`) is still cut
 * off. Aborting a response whose body has already been read is a no-op.
 */
export function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { ...init, signal: controller.signal }).catch((err: unknown) => {
    clearTimeout(timer);
    throw err;
  });
}
