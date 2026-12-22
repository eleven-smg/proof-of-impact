import { createContext, useContext, type ReactNode } from 'react';
import { STATUS_TONE, formatAmount, statusLabel, type CampaignStatus, type MilestoneStatus } from '@poi/shared';

// ---------------------------------------------------------------- token ctx

interface TokenInfo {
  symbol: string;
  decimals: number;
}
const TokenCtx = createContext<TokenInfo>({ symbol: 'TUSD', decimals: 7 });
export const TokenProvider = TokenCtx.Provider;
export function useToken(): TokenInfo {
  return useContext(TokenCtx);
}

export function Money({ stroops, className = '' }: { stroops: string | number | bigint; className?: string }) {
  const { symbol, decimals } = useToken();
  return (
    <span className={className}>
      {formatAmount(String(stroops), decimals, 2)} <span className="text-moss-400/80">{symbol}</span>
    </span>
  );
}

// ------------------------------------------------------------------ layout

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-ink-600/60 bg-ink-900/80 p-5 shadow-lg shadow-black/20 ${className}`}>
      {children}
    </section>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-moss-300/90">{children}</h2>
      {right}
    </div>
  );
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 py-6 text-sm text-moss-200/60">
      <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-moss-400 border-t-transparent" />
      {label}
    </div>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-red-500/40 bg-red-950/40 px-4 py-3 text-sm text-red-200">
      {message}
      <span className="mt-1 block text-xs text-red-300/60">Is the backend running? (pnpm backend — demo signer on :8787)</span>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed border-ink-600 px-4 py-6 text-center text-sm text-moss-200/50">{children}</div>;
}

// ------------------------------------------------------------------ status

const TONE_CLASSES: Record<string, string> = {
  ok: 'border-moss-500/50 bg-moss-500/15 text-moss-200',
  pending: 'border-amber-glow/50 bg-amber-glow/10 text-amber-200',
  warn: 'border-orange-400/50 bg-orange-500/10 text-orange-200',
  bad: 'border-red-500/50 bg-red-500/10 text-red-200',
  muted: 'border-ink-600 bg-ink-800 text-moss-200/60',
};

export function StatusPill({ status }: { status: CampaignStatus | MilestoneStatus }) {
  const tone = STATUS_TONE[status] ?? 'muted';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${TONE_CLASSES[tone]}`}>
      {statusLabel(status)}
    </span>
  );
}

export function ProgressBar({ pct, tone = 'moss' }: { pct: number; tone?: 'moss' | 'amber' }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const bar = tone === 'moss' ? 'bg-moss-500' : 'bg-amber-glow';
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-ink-700">
      <div className={`h-full rounded-full ${bar} transition-all`} style={{ width: `${clamped}%` }} />
    </div>
  );
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-xl border border-ink-600/60 bg-ink-800/60 px-4 py-3">
      <div className="text-xs uppercase tracking-wider text-moss-200/50">{label}</div>
      <div className="mt-1 text-lg font-semibold text-moss-50">{value}</div>
      {sub ? <div className="mt-0.5 text-xs text-moss-200/50">{sub}</div> : null}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium uppercase tracking-wider text-moss-200/60">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-moss-200/40">{hint}</span> : null}
    </label>
  );
}

export const inputCls =
  'w-full rounded-xl border border-ink-600 bg-ink-950/80 px-3 py-2 text-sm text-moss-50 placeholder:text-moss-200/30 outline-none focus:border-moss-500/70';

export const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-moss-500 px-4 py-2 text-sm font-semibold text-ink-950 transition hover:bg-moss-400 disabled:cursor-not-allowed disabled:opacity-40';

export const btnGhost =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-ink-600 px-4 py-2 text-sm font-medium text-moss-100 transition hover:border-moss-500/60 hover:text-moss-50 disabled:cursor-not-allowed disabled:opacity-40';

export function TxLink({ hash, children }: { hash: string; children?: ReactNode }) {
  return (
    <a
      className="font-mono text-xs text-moss-300 underline decoration-moss-500/40 underline-offset-2 hover:text-moss-200"
      href={`https://stellar.expert/explorer/testnet/tx/${hash}`}
      target="_blank"
      rel="noreferrer"
    >
      {children ?? `${hash.slice(0, 8)}…${hash.slice(-6)}`}
    </a>
  );
}