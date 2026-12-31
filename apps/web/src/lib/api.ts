import snapshotJson from '../demo-snapshot.json';
import type {
  AttestationDTO,
  AuditorQueueItemDTO,
  CampaignDetailDTO,
  CampaignMetaDTO,
  CampaignSummaryDTO,
  DonorPortfolioDTO,
  EvidenceDTO,
  FactoryInfoDTO,
  HealthDTO,
  RoleDTO,
  RoleName,
  StatsDTO,
  StreamDTO,
  TxResponse,
} from '@poi/shared';

const ACTOR_KEY = 'poi.actor';
const ACTOR_EVENT = 'poi-actor-change';

/** True only for the read-only GitHub Pages build (`vite build --mode static`). */
export const STATIC_SNAPSHOT = import.meta.env.VITE_STATIC_SNAPSHOT === '1';
export const STATIC_SNAPSHOT_MESSAGE =
  'Read-only static demo snapshot — run locally with `node scripts/judge.mjs` for live transactions.';
const SNAPSHOT: Record<string, unknown> = snapshotJson as Record<string, unknown>;

/** Same canonical key scheme as scripts/snapshot-api.mjs. */
function snapshotKey(rawPath: string): string {
  const url = new URL(rawPath, 'http://snapshot.local');
  let pathname = url.pathname.replace(/\/+$/, '');
  if (!pathname) pathname = '/';
  const params = [...url.searchParams.entries()].sort(([a], [b]) => a.localeCompare(b));
  const qs = params.length ? `?${new URLSearchParams(params).toString()}` : '';
  return `${pathname}${qs}`;
}

/** Look up a captured GET response: exact key, else /api/metadata hash-prefix, else pathname. */
function lookupSnapshot(rawPath: string): unknown {
  const url = new URL(rawPath, 'http://snapshot.local');
  let pathname = url.pathname.replace(/\/+$/, '');
  if (!pathname) pathname = '/';
  const exact = snapshotKey(rawPath);
  if (Object.prototype.hasOwnProperty.call(SNAPSHOT, exact)) return SNAPSHOT[exact];
  if (pathname === '/api/metadata') {
    const wanted = (url.searchParams.get('hash') ?? '').toLowerCase();
    if (wanted) {
      for (const [key, value] of Object.entries(SNAPSHOT)) {
        if (!key.startsWith('/api/metadata?')) continue;
        const stored = (new URLSearchParams(key.slice(key.indexOf('?') + 1)).get('hash') ?? '').toLowerCase();
        if (stored && stored.startsWith(wanted) && value && typeof value === 'object') {
          return { ...(value as Record<string, unknown>), hash: wanted };
        }
      }
    }
  }
  if (Object.prototype.hasOwnProperty.call(SNAPSHOT, pathname)) return SNAPSHOT[pathname];
  return undefined;
}

/** Campaign ids present in the captured `/api/campaigns` list (for the banner). */
export function staticCampaignIds(): number[] {
  const list = SNAPSHOT['/api/campaigns'];
  if (!Array.isArray(list)) return [];
  const ids = list
    .map((row) => (row && typeof row === 'object' ? (row as { campaign?: { id?: unknown } }).campaign?.id : undefined))
    .filter((id): id is number => typeof id === 'number');
  return [...new Set(ids)];
}

export function currentActor(): string {
  try {
    return localStorage.getItem(ACTOR_KEY) || 'ngo';
  } catch {
    return 'ngo';
  }
}

export function setCurrentActor(actor: string): void {
  try {
    localStorage.setItem(ACTOR_KEY, actor);
  } catch {
    /* private mode */
  }
  window.dispatchEvent(new Event(ACTOR_EVENT));
}

export function subscribeActor(cb: () => void): () => void {
  window.addEventListener(ACTOR_EVENT, cb);
  return () => window.removeEventListener(ACTOR_EVENT, cb);
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

interface PoiRequestOpts {
  method?: string;
  /** A JSON-serialisable object, a FormData, or a raw string body. */
  body?: unknown;
  headers?: HeadersInit;
  actor?: string;
}

async function request<T>(path: string, opts: PoiRequestOpts = {}): Promise<T> {
  if (STATIC_SNAPSHOT) {
    const method = (opts.method ?? 'GET').toUpperCase();
    if (method !== 'GET') throw new ApiError(STATIC_SNAPSHOT_MESSAGE, 409);
    const data = lookupSnapshot(path);
    if (data === undefined) throw new ApiError(STATIC_SNAPSHOT_MESSAGE, 409);
    // Own copy per caller so UI edits never mutate the embedded snapshot table.
    return structuredClone(data) as T;
  }
  const headers = new Headers(opts.headers);
  headers.set('x-poi-actor', opts.actor ?? currentActor());
  const raw: unknown = opts.body;
  let body: BodyInit | undefined;
  if (raw != null) {
    if (raw instanceof FormData || typeof raw === 'string') {
      body = raw as BodyInit;
    } else {
      headers.set('content-type', 'application/json');
      body = JSON.stringify(raw);
    }
  }
  let res: Response;
  try {
    res = await fetch(path, { method: opts.method, headers, body });
  } catch {
    throw new ApiError('Cannot reach the API. Is `pnpm dev` running?', 0);
  }
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* non-json */
  }
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    if (data && typeof data === 'object' && 'error' in data) {
      const err = (data as { error: unknown }).error;
      if (err != null && err !== '') msg = String(err);
    }
    throw new ApiError(msg, res.status);
  }
  return data as T;
}

export interface MetadataSearchDTO {
  hash: string;
  matches: Array<{ campaignId: number; meta: CampaignMetaDTO; explorerUrl: string }>;
}

export const api = {
  health: () => request<HealthDTO>('/api/health'),
  factory: () => request<FactoryInfoDTO>('/api/factory'),
  roles: () => request<RoleDTO[]>('/api/roles'),
  stats: () => request<StatsDTO>('/api/stats'),
  campaigns: (filters: { ngo?: string; status?: string } = {}) => {
    const q = new URLSearchParams();
    if (filters.ngo) q.set('ngo', filters.ngo);
    if (filters.status) q.set('status', filters.status);
    const qs = q.toString();
    return request<CampaignSummaryDTO[]>(`/api/campaigns${qs ? `?${qs}` : ''}`);
  },
  campaign: (id: number | string) => request<CampaignDetailDTO>(`/api/campaigns/${id}`),
  streams: (id: number | string) => request<StreamDTO[]>(`/api/campaigns/${id}/streams`),
  donor: (address: string) => request<DonorPortfolioDTO>(`/api/donors/${address}`),
  sync: () => request<{ events: number; campaigns: number[] }>('/api/sync', { method: 'POST', body: {} }),

  ngoCampaigns: () => request<CampaignSummaryDTO[]>('/api/ngo/campaigns'),
  updateMeta: (id: number | string, meta: CampaignMetaDTO) =>
    request<CampaignMetaDTO>(`/api/campaigns/${id}/meta`, { method: 'PUT', body: meta }),
  auditorQueue: () => request<AuditorQueueItemDTO[]>('/api/auditor/queue'),
  metadataSearch: (hash: string) => request<MetadataSearchDTO>(`/api/metadata?hash=${encodeURIComponent(hash)}`),

  donate: (id: number, amount: string, actor?: string) =>
    request<TxResponse>(`/api/campaigns/${id}/donate`, { method: 'POST', body: { amount, actor } }),
  stream: (id: number, amount: string, durationSecs: number, actor?: string) =>
    request<TxResponse>(`/api/campaigns/${id}/stream`, {
      method: 'POST',
      body: { amount, durationSecs, actor },
    }),
  createCampaign: (payload: Record<string, unknown>) =>
    request<TxResponse>('/api/campaigns', { method: 'POST', body: payload }),
  submitEvidence: (id: number, idx: number, files: File[], note: string) => {
    const form = new FormData();
    for (const f of files) form.append('file', f);
    form.append('note', note);
    return request<TxResponse & { evidenceHash: string }>(`/api/campaigns/${id}/milestones/${idx}/evidence`, {
      method: 'POST',
      body: form,
    });
  },
  attest: (id: number, idx: number, approve: boolean, reason: string) =>
    request<TxResponse>(`/api/campaigns/${id}/milestones/${idx}/attest`, {
      method: 'POST',
      body: { approve, reason },
    }),
  release: (id: number, idx: number) =>
    request<TxResponse>(`/api/campaigns/${id}/milestones/${idx}/release`, { method: 'POST', body: {} }),
  cancel: (id: number) => request<TxResponse>(`/api/campaigns/${id}/cancel`, { method: 'POST', body: {} }),
  expire: (id: number) => request<TxResponse>(`/api/campaigns/${id}/expire`, { method: 'POST', body: {} }),
  refund: (id: number) => request<TxResponse & { amount: string }>(`/api/campaigns/${id}/refund`, { method: 'POST', body: {} }),
  evidenceByHash: (hash: string) => request<{ hash: string; evidence: EvidenceDTO[]; attestations: AttestationDTO[] }>(`/api/evidence/${hash}`),

  judgeSeed: (force = false) => request<{ skipped: boolean; seed: unknown }>('/api/judge/seed', { method: 'POST', body: { force } }),
  judgeResync: () => request<{ ok: boolean; campaigns: number[] }>('/api/judge/resync', { method: 'POST', body: {} }),
};

export type { RoleName };
