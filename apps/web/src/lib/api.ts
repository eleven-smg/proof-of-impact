import type {
  AttestationDTO,
  CampaignDetailDTO,
  CampaignSummaryDTO,
  DonorPortfolioDTO,
  EvidenceDTO,
  HealthDTO,
  RoleDTO,
  RoleName,
  StatsDTO,
  StreamDTO,
  TxResponse,
} from '@poi/shared';

const ACTOR_KEY = 'poi.actor';
const ACTOR_EVENT = 'poi-actor-change';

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

async function request<T>(path: string, opts: RequestInit & { actor?: string } = {}): Promise<T> {
  const headers = new Headers(opts.headers);
  headers.set('x-poi-actor', opts.actor ?? currentActor());
  let body = opts.body;
  if (body && !(body instanceof FormData) && typeof body !== 'string') {
    headers.set('content-type', 'application/json');
    body = JSON.stringify(body);
  }
  let res: Response;
  try {
    res = await fetch(path, { ...opts, headers, body });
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
    const msg =
      (data && typeof data === 'object' && 'error' in data && String((data as { error: unknown }).error)) ||
      `Request failed (${res.status})`;
    throw new ApiError(msg, res.status);
  }
  return data as T;
}

export const api = {
  health: () => request<HealthDTO>('/api/health'),
  roles: () => request<RoleDTO[]>('/api/roles'),
  stats: () => request<StatsDTO>('/api/stats'),
  campaigns: () => request<CampaignSummaryDTO[]>('/api/campaigns'),
  campaign: (id: number | string) => request<CampaignDetailDTO>(`/api/campaigns/${id}`),
  streams: (id: number | string) => request<StreamDTO[]>(`/api/campaigns/${id}/streams`),
  donor: (address: string) => request<DonorPortfolioDTO>(`/api/donors/${address}`),
  sync: () => request<{ events: number; campaigns: number[] }>('/api/sync', { method: 'POST', body: {} }),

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
