import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { explorerContract, formatAmount, pct, relativeTime, shortKey, type MilestoneDTO } from '@poi/shared';
import { api, STATIC_SNAPSHOT } from '../lib/api';
import { useActorState, useAsync } from '../lib/hooks';
import {
  Card,
  Empty,
  ErrorNote,
  Field,
  Money,
  ProgressBar,
  SectionTitle,
  Spinner,
  Stat,
  StatusPill,
  TxLink,
  btnGhost,
  btnPrimary,
  inputCls,
} from '../components/ui';

function MilestoneRow({ m, footer }: { m: MilestoneDTO; footer?: ReactNode }) {
  return (
    <div className="rounded-xl border border-ink-600/60 bg-ink-800/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-ink-700 font-mono text-xs text-moss-300">
            {m.idx + 1}
          </span>
          <div>
            <div className="text-sm font-semibold text-moss-50">{m.meta?.title ?? `Milestone ${m.idx + 1}`}</div>
            {m.meta?.description ? <div className="text-xs text-moss-200/50">{m.meta.description}</div> : null}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Money stroops={m.amount} className="text-sm font-semibold" />
          <StatusPill status={m.status} />
        </div>
      </div>
      {m.meta?.requirement ? (
        <div className="mt-2 text-xs text-moss-200/60">
          <span className="text-moss-300/70">Requirement:</span> {m.meta.requirement}
        </div>
      ) : null}
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-moss-200/50">
        <span>attempts {m.attempts}</span>
        <span>
          approvals {m.approvals.length ? m.approvals.map((a) => shortKey(a, 4, 4)).join(', ') : '—'}
        </span>
        <span>
          rejections {m.rejections.length ? m.rejections.map((a) => shortKey(a, 4, 4)).join(', ') : '—'}
        </span>
        {m.submittedAt ? <span>submitted {relativeTime(m.submittedAt)}</span> : null}
        {m.releasedAt ? <span>released {relativeTime(m.releasedAt)}</span> : null}
        {m.evidenceHash ? (
          <span className="font-mono">
            evidence {m.evidenceHash.slice(0, 10)}…
            {m.evidence.length ? (
              <>
                {' '}
                ·{' '}
                {m.evidence.map((e) =>
                  STATIC_SNAPSHOT ? (
                    <span key={e.id} className="text-moss-200/50" title="Evidence files need the live API — run locally">
                      {e.filename}
                    </span>
                  ) : (
                    <a key={e.id} className="text-moss-400 underline" href={e.url} target="_blank" rel="noreferrer">
                      {e.filename}
                    </a>
                  ),
                )}
              </>
            ) : null}
          </span>
        ) : null}
      </div>
      {footer}
    </div>
  );
}

function EvidenceBox({
  campaignId,
  m,
  maxAttempts,
  onDone,
}: {
  campaignId: number;
  m: MilestoneDTO;
  maxAttempts: number;
  onDone: () => void;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (STATIC_SNAPSHOT) {
    return (
      <div className="mt-3 rounded-lg border border-ink-600/60 bg-ink-900/60 px-3 py-2 text-xs text-moss-200/50">
        Evidence upload needs the live API — run locally with <code className="font-mono">node scripts/judge.mjs</code>.
      </div>
    );
  }

  const send = async () => {
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await api.submitEvidence(campaignId, m.idx, files, note);
      setMsg(`Evidence submitted — tx ${res.txHash.slice(0, 10)}… (bundle ${res.evidenceHash.slice(0, 10)}…)`);
      setFiles([]);
      setNote('');
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 space-y-2 rounded-xl border border-moss-500/25 bg-ink-900/60 p-3">
      <div className="text-xs font-medium text-moss-300">
        {m.status === 'Rejected' ? 'Resubmit evidence' : 'Submit evidence'} · attempt {m.attempts + 1} of {maxAttempts}
        <span className="text-moss-200/40"> (rejections so far: {m.attempts})</span>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <input
          className={inputCls}
          type="file"
          multiple
          onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
          aria-label="Evidence files"
        />
        <input
          className={inputCls}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Short note for the auditors (hashed on-chain)"
          aria-label="Evidence note"
        />
      </div>
      <div className="flex items-center gap-2">
        <button
          className={btnPrimary}
          disabled={busy || files.length === 0}
          onClick={() => void send()}
          title={files.length === 0 ? 'Attach at least one file' : undefined}
        >
          {busy ? 'Submitting…' : m.status === 'Rejected' ? 'Resubmit evidence (testnet tx)' : 'Submit evidence (testnet tx)'}
        </button>
        {files.length > 0 ? (
          <span className="text-[11px] text-moss-200/50">
            {files.length} file{files.length === 1 ? '' : 's'} selected
          </span>
        ) : null}
      </div>
      {msg ? <div className="text-xs text-moss-300">{msg}</div> : null}
      {err ? <div className="text-xs text-red-300">{err}</div> : null}
    </div>
  );
}

function RefundClaimBox({ campaignId, alreadyClaimed, onDone }: { campaignId: number; alreadyClaimed: boolean; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (STATIC_SNAPSHOT) {
    return (
      <p className="mt-2 text-[11px] text-moss-200/50">
        Refund claims need the live API — run locally with <code className="font-mono">node scripts/judge.mjs</code>.
      </p>
    );
  }
  if (alreadyClaimed) {
    return <p className="mt-2 text-xs text-moss-300">Your refund for this campaign has already been claimed.</p>;
  }

  const claim = async () => {
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await api.refund(campaignId);
      setMsg(`Refund claimed — ${formatAmount(res.amount, 7, 2)} TUSD · tx ${res.txHash.slice(0, 10)}…`);
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 space-y-2">
      <button className={btnPrimary} disabled={busy} onClick={() => void claim()}>
        {busy ? 'Claiming…' : 'Claim my refund (testnet tx)'}
      </button>
      {msg ? <div className="text-xs text-moss-300">{msg}</div> : null}
      {err ? <div className="text-xs text-red-300">{err}</div> : null}
    </div>
  );
}

function DonateBox({ campaignId, onDone }: { campaignId: number; onDone: () => void }) {
  const { isDonor, actor } = useActorState();
  const [amount, setAmount] = useState('10');
  const [duration, setDuration] = useState('604800');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (!isDonor) {
    return (
      <div className="text-xs text-moss-200/50">
        Switch the actor to a donor identity to give. Donations are real testnet transactions signed by the demo signer.
      </div>
    );
  }

  const send = async (kind: 'once' | 'stream') => {
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const stroops = String(BigInt(Math.round(Number(amount) * 10_000_000)));
      const res =
        kind === 'once'
          ? await api.donate(campaignId, stroops, actor)
          : await api.stream(campaignId, stroops, Math.max(1, Math.round(Number(duration))), actor);
      setMsg(`${kind === 'once' ? 'Donation' : 'Stream'} sent — tx ${res.txHash.slice(0, 10)}…`);
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Amount (TUSD)">
          <input className={inputCls} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" />
        </Field>
        <Field label="Stream duration (seconds)" hint="0 = 7 days default; streams vest linearly">
          <input className={inputCls} value={duration} onChange={(e) => setDuration(e.target.value)} inputMode="numeric" />
        </Field>
      </div>
      <div className="flex gap-2">
        <button className={btnPrimary} disabled={busy} onClick={() => void send('once')}>
          {busy ? 'Sending…' : 'Donate once'}
        </button>
        <button className={btnGhost} disabled={busy} onClick={() => void send('stream')}>
          Stream it
        </button>
      </div>
      {msg ? <div className="text-xs text-moss-300">{msg}</div> : null}
      {err ? <div className="text-xs text-red-300">{err}</div> : null}
    </div>
  );
}

export default function CampaignDetail() {
  const { id } = useParams();
  const campaignId = Number(id);
  const { isNgo, isDonor, actor, roles } = useActorState();
  const detail = useAsync(() => api.campaign(campaignId), [campaignId], { pollMs: 10000 });
  const streams = useAsync(() => api.streams(campaignId), [campaignId], { pollMs: 10000 });
  const [cancelMsg, setCancelMsg] = useState<string | null>(null);
  const [expireMsg, setExpireMsg] = useState<string | null>(null);

  if (Number.isNaN(campaignId)) return <ErrorNote message="Invalid campaign id." />;
  if (detail.error) return <ErrorNote message={detail.error} />;
  if (detail.loading && !detail.data) return <Spinner />;
  const d = detail.data;
  if (!d) return <Empty>Campaign not found.</Empty>;

  const k = d.campaign;
  const now = Math.floor(Date.now() / 1000);
  const canCancel = isNgo && k.status === 'Active' && k.releasedCount === 0;
  const canExpire = k.status === 'Active' && now >= k.deadline;
  const donorRole = roles.find((r) => r.role === actor);
  const alreadyRefunded = isDonor && donorRole ? d.refunds.some((r) => r.donor === donorRole.publicKey) : false;
  const canSubmitEvidence = (m: MilestoneDTO, idx: number) =>
    isNgo &&
    k.status === 'Active' &&
    (m.status === 'Locked' || m.status === 'Rejected') &&
    m.attempts < k.maxAttempts &&
    now < k.deadline &&
    (idx === 0 || d.milestones[idx - 1]?.status === 'Released');

  return (
    <div className="space-y-6">
      <div className="text-xs text-moss-200/40">
        <Link to="/" className="hover:text-moss-300">
          ← Dashboard
        </Link>
      </div>

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-mono text-moss-200/40">
              #{k.id} · {d.meta.ngoName || 'NGO'} ·{' '}
              <a
                className="underline decoration-moss-500/40 hover:text-moss-300"
                href={explorerContract(k.ngo)}
                target="_blank"
                rel="noreferrer"
              >
                NGO account
              </a>
            </div>
            <h1 className="mt-1 text-2xl font-bold">{d.meta.title}</h1>
            {d.meta.location ? <div className="mt-1 text-sm text-moss-200/60">{d.meta.location}</div> : null}
          </div>
          <div className="flex items-center gap-2">
            <StatusPill status={k.status} />
            {STATIC_SNAPSHOT ? (
              <span className={`${btnGhost} cursor-not-allowed opacity-40`} title="CSV export needs the live API — run locally">
                CSV
              </span>
            ) : (
              <a className={btnGhost} href={`/api/export/donations.csv?campaignId=${k.id}`} target="_blank" rel="noreferrer">
                CSV
              </a>
            )}
          </div>
        </div>
        {d.meta.summary ? <p className="mt-3 text-sm leading-relaxed text-moss-100/80">{d.meta.summary}</p> : null}
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Goal" value={<Money stroops={k.goal} />} />
          <Stat label="Deposited" value={<Money stroops={k.deposited} />} sub={`${pct(BigInt(k.deposited), BigInt(k.goal))}% raised`} />
          <Stat label="Released" value={<Money stroops={k.released} />} sub={`${d.progress.releasedPct}% of goal`} />
          <Stat
            label="Available now"
            value={<Money stroops={k.available} />}
            sub={`vested ${formatAmount(k.vested, 7, 2)} · refund pool ${formatAmount(k.refundPool, 7, 2)}`}
          />
        </div>
        <div className="mt-4 space-y-2">
          <div className="flex justify-between text-xs text-moss-200/60">
            <span>released {d.progress.releasedPct}% · pending {d.progress.pendingPct}% · locked {d.progress.lockedPct}%</span>
          </div>
          <ProgressBar pct={d.progress.releasedPct} />
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div>
            <SectionTitle right={<span className="text-xs text-moss-200/40">{k.milestoneCount} tranches</span>}>
              Milestones
            </SectionTitle>
            <div className="space-y-3">
              {d.milestones.map((m) => (
                <MilestoneRow
                  key={m.idx}
                  m={m}
                  footer={
                    canSubmitEvidence(m, m.idx) ? (
                      <EvidenceBox campaignId={k.id} m={m} maxAttempts={k.maxAttempts} onDone={detail.reload} />
                    ) : null
                  }
                />
              ))}
              {d.milestones.length === 0 ? <Empty>No milestones projected yet.</Empty> : null}
            </div>
          </div>

          <div>
            <SectionTitle>Donations ({d.donations.length})</SectionTitle>
            {d.donations.length === 0 ? (
              <Empty>No donations yet.</Empty>
            ) : (
              <Card className="divide-y divide-ink-600/50 p-0">
                {d.donations.map((don) => (
                  <div key={don.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                    <span className="font-mono text-xs text-moss-200/60">{shortKey(don.donor, 6, 6)}</span>
                    <span className="text-xs text-moss-200/40">{don.kind === 'stream' ? `stream ${don.duration}s` : 'once'}</span>
                    <Money stroops={don.amount} className="font-semibold" />
                    <TxLink hash={don.txHash} />
                    <span className="text-[11px] text-moss-200/40">{relativeTime(don.createdAt)}</span>
                  </div>
                ))}
              </Card>
            )}
          </div>

          <div>
            <SectionTitle>Streams & vesting ({(streams.data ?? []).length})</SectionTitle>
            {(streams.data ?? []).length === 0 ? (
              <Empty>No streams on this campaign.</Empty>
            ) : (
              <div className="space-y-3">
                {(streams.data ?? []).map((s) => (
                  <Card key={s.id} className="p-4">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-mono text-xs text-moss-200/60">{shortKey(s.donor, 6, 6)}</span>
                      <span className="text-xs text-moss-200/50">
                        {s.pct}% vested · {s.duration}s
                      </span>
                    </div>
                    <div className="mt-2">
                      <ProgressBar pct={s.pct} tone="amber" />
                    </div>
                    <div className="mt-1.5 flex justify-between text-xs text-moss-200/50">
                      <Money stroops={s.vested} />
                      <span>remaining {formatAmount(s.remaining, 7, 2)}</span>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div>
            <SectionTitle>Give</SectionTitle>
            <Card>
              <DonateBox campaignId={k.id} onDone={detail.reload} />
            </Card>
          </div>

          {k.status !== 'Active' && k.refundOpenAt > 0 ? (
            <div>
              <SectionTitle>Refunds</SectionTitle>
              <Card>
                <p className="text-xs text-moss-200/60">
                  Refunds are open. Donors can claim their pro-rata share of the unreleased pool.
                </p>
                {isDonor ? (
                  <RefundClaimBox campaignId={k.id} alreadyClaimed={alreadyRefunded} onDone={detail.reload} />
                ) : !STATIC_SNAPSHOT ? (
                  <p className="mt-2 text-[11px] text-moss-200/40">
                    Switch the actor to donor (Amina) or donor2 (Kofi) to claim their share.
                  </p>
                ) : null}
                {d.refunds.length > 0 ? (
                  <div className="mt-2 space-y-1 text-xs text-moss-200/60">
                    {d.refunds.map((r) => (
                      <div key={r.id} className="flex justify-between">
                        <span className="font-mono">{shortKey(r.donor, 6, 6)}</span>
                        <Money stroops={r.amount} />
                        <TxLink hash={r.txHash} />
                      </div>
                    ))}
                  </div>
                ) : null}
              </Card>
            </div>
          ) : null}

          {canExpire ? (
            <div>
              <SectionTitle>Deadline passed</SectionTitle>
              <Card>
                <p className="text-xs text-moss-200/60">
                  The deadline has passed while the campaign is still active. Anyone can mark it expired; unreleased funds
                  become claimable by donors.
                </p>
                <button
                  className={`${btnGhost} mt-3`}
                  disabled={Boolean(expireMsg)}
                  onClick={async () => {
                    try {
                      const res = await api.expire(k.id);
                      setExpireMsg(`Campaign expired — tx ${res.txHash.slice(0, 10)}…`);
                      detail.reload();
                    } catch (e) {
                      setExpireMsg((e as Error).message);
                    }
                  }}
                >
                  Mark expired &amp; open refunds
                </button>
                {expireMsg ? <div className="mt-2 text-xs text-moss-300">{expireMsg}</div> : null}
              </Card>
            </div>
          ) : null}

          {canCancel ? (
            <div>
              <SectionTitle>NGO actions</SectionTitle>
              <Card>
                <p className="text-xs text-moss-200/60">
                  Cancel before any release opens refunds for everything unreleased. This cannot be undone.
                </p>
                <button
                  className={`${btnGhost} mt-3 border-red-500/40 text-red-200 hover:border-red-400`}
                  disabled={Boolean(cancelMsg)}
                  onClick={async () => {
                    try {
                      await api.cancel(k.id);
                      setCancelMsg('Campaign cancelled.');
                      detail.reload();
                    } catch (e) {
                      setCancelMsg((e as Error).message);
                    }
                  }}
                >
                  Cancel campaign
                </button>
                {cancelMsg ? <div className="mt-2 text-xs text-moss-300">{cancelMsg}</div> : null}
              </Card>
            </div>
          ) : null}

          <div>
            <SectionTitle>Attestations ({d.attestations.length})</SectionTitle>
            {d.attestations.length === 0 ? (
              <Empty>No attestations yet.</Empty>
            ) : (
              <Card className="divide-y divide-ink-600/50 p-0">
                {d.attestations.map((a) => (
                  <div key={a.id} className="px-4 py-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-moss-200/60">{shortKey(a.auditor, 6, 6)}</span>
                      <span className={a.approve ? 'text-moss-300' : 'text-red-300'}>{a.approve ? 'APPROVE' : 'REJECT'}</span>
                      <span className="text-moss-200/40">milestone {a.milestoneIdx + 1}</span>
                    </div>
                    {a.reason ? <div className="mt-1 text-moss-200/60">“{a.reason}”</div> : null}
                  </div>
                ))}
              </Card>
            )}
          </div>

          <div>
            <SectionTitle>Activity</SectionTitle>
            <Card className="max-h-72 space-y-2 overflow-y-auto p-4">
              {d.activity.length === 0 ? (
                <div className="text-xs text-moss-200/40">No indexed events yet.</div>
              ) : (
                d.activity.map((ev) => (
                  <div key={ev.id} className="text-xs text-moss-200/60">
                    <span className="font-mono text-moss-300/70">{ev.topic}</span> · {ev.summary} ·{' '}
                    <TxLink hash={ev.txHash} />
                  </div>
                ))
              )}
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}