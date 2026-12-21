export type ShoalErrorCode = "INVALID_TICKER" | "NOT_FOUND" | "NOT_SUPPORTED" | "UPSTREAM";

export class ShoalError extends Error {
  constructor(
    public readonly code: ShoalErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ShoalError";
  }
}

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

interface CacheEntry {
  expires: number;
  value: Promise<unknown>;
}

/**
 * A tiny JSON client with a timeout and a short in-memory cache.
 * The cache stores the promise, so ten parallel calls for CBA make one request.
 */
export class JsonClient {
  private cache = new Map<string, CacheEntry>();

  constructor(
    private readonly fetcher: Fetcher = globalThis.fetch.bind(globalThis),
    private readonly ttlMs = 30_000,
    private readonly timeoutMs = 10_000,
  ) {}

  get<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
    const now = Date.now();
    const hit = this.cache.get(url);
    if (hit && hit.expires > now) return hit.value as Promise<T>;

    const value = this.request<T>(url, headers);
    this.cache.set(url, { expires: now + this.ttlMs, value });
    // A failed request should not be served from cache.
    value.catch(() => this.cache.delete(url));
    return value;
  }

  private async request<T>(url: string, headers: Record<string, string>): Promise<T> {
    let res: Response;
    try {
      res = await this.fetcher(url, {
        headers: { accept: "application/json", ...headers },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      throw new ShoalError("UPSTREAM", `Could not reach ${new URL(url).host}: ${(err as Error).message}`);
    }
    if (res.status === 400 || res.status === 404) {
      throw new ShoalError("NOT_FOUND", `No data at ${new URL(url).pathname}`);
    }
    if (!res.ok) {
      throw new ShoalError("UPSTREAM", `${new URL(url).host} answered ${res.status}`);
    }
    return (await res.json()) as T;
  }
}
