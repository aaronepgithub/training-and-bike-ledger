import type { ApiRecord, ConnectionMode, ConnectionSettings, RawActivitiesState } from './types';

export const DEFAULT_API_BASE = 'https://aaronep.pythonanywhere.com';
export const IS_STATIC_DEPLOYMENT = import.meta.env.VITE_STATIC_DEPLOYMENT === 'true';
const REQUEST_TIMEOUT_MS = 35_000;

export interface FetchResult<T = ApiRecord> {
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
}

export interface HealthInfo {
  ok: boolean;
  mode: string;
  readOnly: boolean;
  defaultApiBase?: string;
}

function normalizeBase(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function isObjectRecord(value: unknown): value is ApiRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function extractArrayFromResponse(payload: unknown): ApiRecord[] {
  if (Array.isArray(payload)) {
    return payload.filter(isObjectRecord);
  }
  if (!isObjectRecord(payload)) {
    return [];
  }
  for (const key of ['activities', 'data', 'items', 'results', 'records', 'rows']) {
    const val = payload[key];
    if (Array.isArray(val)) {
      return val.filter(isObjectRecord);
    }
  }
  return [];
}

function parsePaginationMeta(payload: unknown): { totalPages: number | null; totalCount: number | null } {
  if (!isObjectRecord(payload)) {
    return { totalPages: null, totalCount: null };
  }
  const pagination = isObjectRecord(payload.pagination) ? payload.pagination : payload;
  const totalPagesRaw = pagination.total_pages ?? pagination.pages ?? pagination.last_page;
  const totalCountRaw = pagination.total ?? pagination.total_count ?? pagination.count;
  const totalPages = typeof totalPagesRaw === 'number' && Number.isFinite(totalPagesRaw) ? totalPagesRaw : null;
  const totalCount = typeof totalCountRaw === 'number' && Number.isFinite(totalCountRaw) ? totalCountRaw : null;
  return { totalPages, totalCount };
}

function extractActivityDateMs(item: ApiRecord): number | null {
  const raw =
    item.start_date_local ??
    item.start_date ??
    item.date ??
    item.activity_date ??
    item.timestamp;
  if (typeof raw !== 'string' || !raw) {
    return null;
  }
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

export class FitnessApiClient {
  private settings: ConnectionSettings;
  private cache = new Map<string, ApiRecord>();

  constructor(settings: ConnectionSettings) {
    this.settings = {
      apiBase: normalizeBase(settings.apiBase || DEFAULT_API_BASE),
      mode: settings.mode,
    };
  }

  public updateSettings(settings: ConnectionSettings): void {
    const nextBase = normalizeBase(settings.apiBase || DEFAULT_API_BASE);
    if (nextBase !== this.settings.apiBase || settings.mode !== this.settings.mode) {
      this.cache.clear();
    }
    this.settings = { apiBase: nextBase, mode: settings.mode };
  }

  public getSettings(): ConnectionSettings {
    return { ...this.settings };
  }

  public clearCache(): void {
    this.cache.clear();
  }

  public async checkHealth(): Promise<HealthInfo | null> {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch('/health', { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) return null;
      const json = (await res.json()) as HealthInfo;
      return json.ok ? json : null;
    } catch {
      return null;
    }
  }

  private buildRequest(path: string, query?: Record<string, string | number | undefined>): {
    url: string;
    headers: Record<string, string>;
  } {
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const qs = new URLSearchParams();
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== '') {
          qs.set(key, String(value));
        }
      }
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : '';

    if (this.settings.mode === 'proxy') {
      return {
        url: `/proxy${cleanPath}${suffix}`,
        headers: {
          Accept: 'application/json',
          'X-Target-Base': this.settings.apiBase,
        },
      };
    }

    return {
      url: `${this.settings.apiBase}${cleanPath}${suffix}`,
      headers: {
        Accept: 'application/json',
      },
    };
  }

  public async getJson(
    path: string,
    options?: {
      query?: Record<string, string | number | undefined>;
      bypassCache?: boolean;
      timeoutMs?: number;
    }
  ): Promise<FetchResult<ApiRecord>> {
    const { url, headers } = this.buildRequest(path, options?.query);
    const cacheKey = `${this.settings.mode}|${this.settings.apiBase}|${url}`;

    if (!options?.bypassCache && this.cache.has(cacheKey)) {
      return {
        ok: true,
        status: 200,
        data: this.cache.get(cacheKey) ?? null,
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options?.timeoutMs ?? REQUEST_TIMEOUT_MS);

    try {
      const res = await fetch(url, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });
      const text = await res.text();
      let parsed: unknown = null;
      try {
        parsed = text ? JSON.parse(text) : null;
      } catch {
        parsed = null;
      }

      if (!res.ok) {
        const errMsg =
          isObjectRecord(parsed) && typeof parsed.error === 'string'
            ? parsed.error
            : `HTTP ${res.status} returned from ${path}`;
        return { ok: false, status: res.status, data: null, error: errMsg };
      }

      const record: ApiRecord = Array.isArray(parsed)
        ? { items: parsed }
        : isObjectRecord(parsed)
          ? parsed
          : { value: parsed };

      this.cache.set(cacheKey, record);
      return { ok: true, status: res.status, data: record };
    } catch (err: unknown) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      return {
        ok: false,
        status: isAbort ? 504 : 0,
        data: null,
        error: isAbort
          ? 'Request timed out waiting for the fitness API.'
          : this.settings.mode === 'direct'
            ? 'Direct browser fetch failed (often due to CORS or unreachable host). Try Server Proxy mode.'
            : 'Unable to reach the configured backend fitness API.',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  public async fetchActivitiesRange(options: {
    existing?: RawActivitiesState;
    startPage?: number;
    maxPages?: number;
    perPage?: number;
    cutoffDays?: number;
    bypassCache?: boolean;
  }): Promise<FetchResult<RawActivitiesState>> {
    const startPage = options.startPage ?? 1;
    const maxPages = options.maxPages ?? 6;
    const perPage = options.perPage ?? 100;
    const cutoffMs =
      options.cutoffDays !== undefined ? Date.now() - options.cutoffDays * 86_400_000 : null;

    const mergedById = new Map<string, ApiRecord>();
    if (options.existing) {
      options.existing.items.forEach((item, idx) => {
        const key = String(item.id ?? item.activity_id ?? `existing-${idx}`);
        mergedById.set(key, item);
      });
    }

    let lastLoadedPage = options.existing?.lastLoadedPage ?? 0;
    let totalPages: number | null = options.existing?.totalPages ?? null;
    let totalCount: number | null = options.existing?.totalCount ?? null;
    let hasMoreOlder = false;

    for (let offset = 0; offset < maxPages; offset++) {
      const currentPage = startPage + offset;
      const res = await this.getJson('/api/v1/activities', {
        query: { page: currentPage, per_page: perPage },
        bypassCache: options.bypassCache,
      });

      if (!res.ok || !res.data) {
        if (offset === 0 && !options.existing) {
          return { ok: false, status: res.status, data: null, error: res.error };
        }
        hasMoreOlder = true;
        break;
      }

      const items = extractArrayFromResponse(res.data);
      const meta = parsePaginationMeta(res.data);
      if (meta.totalPages !== null) totalPages = meta.totalPages;
      if (meta.totalCount !== null) totalCount = meta.totalCount;

      lastLoadedPage = currentPage;

      if (items.length === 0) {
        hasMoreOlder = false;
        break;
      }

      items.forEach((item, idx) => {
        const key = String(item.id ?? item.activity_id ?? `p${currentPage}-${idx}`);
        mergedById.set(key, item);
      });

      const knownLastPage = totalPages !== null ? currentPage >= totalPages : items.length < perPage;
      if (knownLastPage) {
        hasMoreOlder = false;
        break;
      }

      // Check cutoff date on the oldest item of this page
      let oldestMs: number | null = null;
      for (const item of items) {
        const ms = extractActivityDateMs(item);
        if (ms !== null && (oldestMs === null || ms < oldestMs)) {
          oldestMs = ms;
        }
      }

      if (cutoffMs !== null && oldestMs !== null && oldestMs < cutoffMs) {
        hasMoreOlder = true;
        break;
      }

      hasMoreOlder = true;
    }

    return {
      ok: true,
      status: 200,
      data: {
        items: Array.from(mergedById.values()),
        lastLoadedPage,
        totalPages,
        totalCount,
        hasMoreOlder,
      },
    };
  }

  public fetchActivityDetail(activityId: string): Promise<FetchResult<ApiRecord>> {
    const safeId = encodeURIComponent(activityId);
    return this.getJson(`/api/v1/activity/${safeId}`);
  }

  public fetchPowerProfile(bypassCache = false): Promise<FetchResult<ApiRecord>> {
    return this.getJson('/api/v1/power-profile', { bypassCache });
  }

  public fetchPowerTrends(bypassCache = false): Promise<FetchResult<ApiRecord>> {
    return this.getJson('/api/v1/power-trends', { bypassCache });
  }

  public fetchPowerTrendsByGear(bypassCache = false): Promise<FetchResult<ApiRecord>> {
    return this.getJson('/api/v1/power-trends-by-gear', { bypassCache });
  }

  public fetchActualPowerTrends(bypassCache = false): Promise<FetchResult<ApiRecord>> {
    return this.getJson('/api/v1/actual-power-trends', { bypassCache });
  }

  public fetchSpeedTrends(bypassCache = false): Promise<FetchResult<ApiRecord>> {
    return this.getJson('/api/v1/speed-trends', { bypassCache });
  }

  public fetchSegmentReport(bypassCache = false): Promise<FetchResult<ApiRecord>> {
    return this.getJson('/api/v1/segment-report', { bypassCache });
  }

  public fetchBikeComparison(refresh = false): Promise<FetchResult<ApiRecord>> {
    return this.getJson('/api/v1/bike-comparison', {
      query: refresh ? { refresh: 1 } : undefined,
      bypassCache: refresh,
    });
  }

  public fetchBicycleUsage(bypassCache = false): Promise<FetchResult<ApiRecord>> {
    return this.getJson('/api/v1/bicycle-usage', { bypassCache });
  }

  public fetchChainUsage(bypassCache = false): Promise<FetchResult<ApiRecord>> {
    return this.getJson('/api/v1/chain-usage', { bypassCache });
  }

  public async testConnection(): Promise<{ ok: boolean; mode: ConnectionMode; message: string; status: number }> {
    const res = await this.getJson('/api/v1/activities', {
      query: { page: 1, per_page: 1 },
      bypassCache: true,
      timeoutMs: 12_000,
    });
    if (res.ok) {
      return {
        ok: true,
        mode: this.settings.mode,
        status: res.status,
        message: 'Connected successfully to read-only fitness API.',
      };
    }
    return {
      ok: false,
      mode: this.settings.mode,
      status: res.status,
      message: res.error ?? 'Connection check failed.',
    };
  }
}
