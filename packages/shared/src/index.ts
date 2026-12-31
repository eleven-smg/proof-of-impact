/**
 * Shared API contract between the Fastify backend and the React app.
 * Money is always a string of stroops (1e-7 units) to avoid float drift.
 */

export type CampaignStatus = 'Active' | 'Completed' | 'Failed' | 'Cancelled' | 'Expired';

export type MilestoneStatus =
  | 'Locked'
  | 'Pending'
  | 'Rejected'
  | 'Approved'
  | 'Released'
  | 'Failed';

export interface CampaignDTO {
  id: number;
  ngo: string;
  token: string;
  goal: string;
  deadline: number;
  metadataHash: string;
  status: CampaignStatus;
  deposited: string;
  released: string;
  refunded: string;
  verifiedTotal: string;
  oneTimeTotal: string;
  auditors: string[];
  quorum: number;
  maxAttempts: number;
  milestoneCount: number;
  releasedCount: number;
  donorCount: number;
  createdAt: number;
  refundOpenAt: number;
  refundPool: string;
  refundWeight: string;
  /** derived from the contract */
  vested: string;
  available: string;
  balance: string;
}

export interface MilestoneMeta {
  title: string;
  description: string;
  requirement: string;
}

export interface MilestoneDTO {
  campaignId: number;
  idx: number;
  amount: string;
  requirementHash: string;
  status: MilestoneStatus;
  attempts: number;
  evidenceHash: string | null;
  noteHash: string | null;
  approvals: string[];
  rejections: string[];
  submittedAt: number;
  releasedAt: number;
  meta: MilestoneMeta | null;
  evidence: EvidenceDTO[];
}

export interface CampaignMetaDTO {
  title: string;
  summary: string;
  location: string;
  category: string;
  imageUrl: string;
  ngoName: string;
  milestones: MilestoneMeta[];
}

export interface CampaignSummaryDTO {
  campaign: CampaignDTO;
  meta: CampaignMetaDTO;
  progress: {
    raisedPct: number;
    releasedPct: number;
    pendingPct: number;
    lockedPct: number;
  };
  counts: {
    evidence: number;
    attestations: number;
    pendingMilestones: number;
    releasedMilestones: number;
    lockedMilestones: number;
    rejectedMilestones: number;
  };
}

export interface EvidenceDTO {
  id: number;
  campaignId: number;
  milestoneIdx: number;
  hash: string;
  filename: string;
  mime: string;
  size: number;
  note: string;
  uploader: string;
  txHash: string | null;
  createdAt: number;
  url: string;
}

export interface AttestationDTO {
  id: number;
  campaignId: number;
  milestoneIdx: number;
  auditor: string;
  auditorLabel: string | null;
  approve: boolean;
  reason: string;
  reasonHash: string;
  txHash: string;
  ledger: number;
  createdAt: number;
}

export interface DonationDTO {
  id: number;
  campaignId: number;
  donor: string;
  donorLabel: string | null;
  amount: string;
  kind: 'once' | 'stream';
  streamId: number | null;
  duration: number | null;
  txHash: string;
  ledger: number;
  createdAt: number;
}

export interface RefundDTO {
  id: number;
  campaignId: number;
  donor: string;
  amount: string;
  txHash: string;
  ledger: number;
  createdAt: number;
}

export interface StreamDTO {
  id: number;
  campaignId: number;
  donor: string;
  total: string;
  start: number;
  duration: number;
  vested: string;
  remaining: string;
  pct: number;
}

export interface CampaignDetailDTO extends CampaignSummaryDTO {
  milestones: MilestoneDTO[];
  evidence: EvidenceDTO[];
  attestations: AttestationDTO[];
  donations: DonationDTO[];
  streams: StreamDTO[];
  refunds: RefundDTO[];
  activity: ActivityDTO[];
}

export interface ActivityDTO {
  id: string;
  ledger: number;
  txHash: string;
  topic: string;
  campaignId: number | null;
  summary: string;
  createdAt: number;
}

export interface StatsDTO {
  campaigns: number;
  activeCampaigns: number;
  donated: string;
  released: string;
  locked: string;
  refunded: string;
  evidence: number;
  attestations: number;
  releases: number;
  donors: number;
  tokenSymbol: string;
  tokenDecimals: number;
  assetMode: 'demo' | 'official';
  network: string;
  contractId: string;
  latestLedger: number;
  indexedLedger: number;
  indexedAt: number;
}

export interface RoleDTO {
  role: RoleName;
  label: string;
  publicKey: string;
  description: string;
}

export type RoleName = 'ngo' | 'donor' | 'donor2' | 'auditor1' | 'auditor2' | 'auditor3';

export interface TxResponse {
  txHash: string;
  ledger: number;
  campaignId?: number;
  streamId?: number;
  amount?: string;
  evidenceHash?: string;
  status?: string;
  viaFactory?: boolean;
}

export interface ApiError {
  error: string;
  detail?: string;
}

export interface DonorPortfolioDTO {
  address: string;
  label: string | null;
  donations: DonationDTO[];
  refunds: RefundDTO[];
  totals: {
    donated: string;
    refunded: string;
    activeLocked: string;
  };
}

export interface AuditorQueueItemDTO {
  campaignId: number;
  ngo: string;
  meta: CampaignMetaDTO;
  quorum: number;
  /** Milestones awaiting attestation (status Pending). */
  pending: MilestoneDTO[];
  /** Approved tranches whose funds have not vested/released yet. */
  approvedUnreleased: MilestoneDTO[];
  /** My current approvals on the pending milestones, for quorum context. */
  alreadyAttested: number;
}

export interface HealthDTO {
  ok: boolean;
  network: string;
  contractId: string;
  factoryId?: string;
  latestLedger: number;
  indexedLedger: number;
  assetMode: string;
  tokenSymbol: string;
}

export interface FactoryInfoDTO {
  configured: boolean;
  factoryId?: string;
  initialized?: boolean;
  admin?: string;
  token?: string;
  campaignContract?: string;
  quorum?: number;
  maxAttempts?: number;
  error?: string;
}

// ---------------------------------------------------------------- helpers

export const STROOPS = 10_000_000n;

export function formatAmount(stroops: string | bigint, decimals = 7, maxFrac = 2): string {
  const v = typeof stroops === 'bigint' ? stroops : BigInt(stroops || '0');
  const neg = v < 0n;
  const abs = neg ? -v : v;
  const base = 10n ** BigInt(decimals);
  const whole = abs / base;
  const frac = abs % base;
  let fracStr = frac.toString().padStart(decimals, '0').slice(0, maxFrac).replace(/0+$/, '');
  const wholeStr = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${neg ? '-' : ''}${wholeStr}${fracStr ? '.' + fracStr : ''}`;
}

export function toStroops(amount: string | number, decimals = 7): bigint {
  const s = String(amount).trim();
  if (!/^\d*\.?\d*$/.test(s) || s === '' || s === '.') throw new Error('Invalid amount');
  const [w = '0', f = ''] = s.split('.');
  const frac = (f + '0'.repeat(decimals)).slice(0, decimals);
  return BigInt(w || '0') * 10n ** BigInt(decimals) + BigInt(frac || '0');
}

export function pct(part: string | bigint, total: string | bigint): number {
  const p = typeof part === 'bigint' ? part : BigInt(part || '0');
  const t = typeof total === 'bigint' ? total : BigInt(total || '0');
  if (t === 0n) return 0;
  return Math.min(100, Number((p * 10_000n) / t) / 100);
}

export function shortKey(key: string, head = 4, tail = 4): string {
  if (!key) return '';
  return key.length <= head + tail + 3 ? key : `${key.slice(0, head)}…${key.slice(-tail)}`;
}

export function shortHash(hash: string, head = 8, tail = 6): string {
  return shortKey(hash, head, tail);
}

export function explorerTx(hash: string): string {
  return `https://stellar.expert/explorer/testnet/tx/${hash}`;
}

export function explorerContract(id: string): string {
  return `https://stellar.expert/explorer/testnet/contract/${id}`;
}

export function explorerAccount(addr: string): string {
  return `https://stellar.expert/explorer/testnet/account/${addr}`;
}

export const STATUS_TONE: Record<CampaignStatus | MilestoneStatus, 'ok' | 'pending' | 'warn' | 'bad' | 'muted'> = {
  Active: 'ok',
  Completed: 'ok',
  Released: 'ok',
  Approved: 'ok',
  Pending: 'pending',
  Locked: 'muted',
  Rejected: 'warn',
  Failed: 'bad',
  Cancelled: 'bad',
  Expired: 'warn',
};

export function statusLabel(s: CampaignStatus | MilestoneStatus): string {
  switch (s) {
    case 'Approved':
      return 'Approved · awaiting funds';
    case 'Pending':
      return 'In review';
    case 'Locked':
      return 'Locked';
    case 'Rejected':
      return 'Rejected · resubmit';
    case 'Released':
      return 'Released';
    case 'Failed':
      return 'Failed';
    case 'Completed':
      return 'Completed';
    case 'Cancelled':
      return 'Cancelled';
    case 'Expired':
      return 'Expired';
    case 'Active':
      return 'Active';
  }
}

export function countdown(deadline: number, nowSec = Math.floor(Date.now() / 1000)): string {
  const diff = deadline - nowSec;
  if (diff <= 0) return 'deadline passed';
  const d = Math.floor(diff / 86400);
  const h = Math.floor((diff % 86400) / 3600);
  if (d > 0) return `${d}d ${h}h left`;
  const m = Math.floor((diff % 3600) / 60);
  return `${h}h ${m}m left`;
}

export function relativeTime(ts: number, nowSec = Math.floor(Date.now() / 1000)): string {
  const diff = nowSec - ts;
  if (diff < 60) return `${Math.max(1, diff)}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}
