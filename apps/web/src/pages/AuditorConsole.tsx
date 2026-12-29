import { useState } from 'react';
import { Link } from 'react-router-dom';
import { shortKey } from '@poi/shared';
import { api, STATIC_SNAPSHOT } from '../lib/api';
import { useActorState, useAsync } from '../lib/hooks';
import { Card, Empty, ErrorNote, Field, Money, SectionTitle, Spinner, StatusPill, btnGhost, btnPrimary, inputCls } from '../components/ui';

function AttestBox({
  campaignId,
  milestoneIdx,
  onDone,
}: {
  campaignId: number;
  milestoneIdx: number;
  onDone: () => void;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const send = async (approve: boolean) => {
    setBusy(approve ? 'approve' : 'reject');
    setErr(null);
    try {
      await api.attest(campaignId, milestoneIdx, approve, reason);
      setReason('');
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mt-3 space-y-2">
      <Field label="Reason (hashed on-chain, shown to the NGO)">
        <input
          className={inputCls}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Why approve or reject? (min 4 characters — hashed on-chain)"
        />
      </Field>
      <div className="flex gap-2">
        <button className={btnPrimary} disabled={busy !== null || reason.trim().length < 4} onClick={() => void send(true)}>
          {busy === 'approve' ? 'Signing…' : 'Approve'}
        </button>
        <button
          className={`${btnGhost} border-red-500/40 text-red-200 hover:border-red-400`}
          disabled={busy !== null || reason.trim().length < 4}
          onClick={() => void send(false)}
        >
          {busy === 'reject' ? 'Signing…' : 'Reject'}
        </button>
      </div>
      {err ? <div className="text-xs text-red-300">{err}</div> : null}
    </div>
  );
}

export default function AuditorConsole() {
  const { isAuditor, actor } = useActorState();
  const queue = useAsync(() => api.auditorQueue(), [], { pollMs: 8000 });

  if (!isAuditor) {
    return (
      <Card>
        <SectionTitle>Auditor identity required</SectionTitle>
        <p className="text-sm text-moss-200/60">
          Switch the actor in the header to an auditor (Amara, Luis or Chen) to review evidence. Quorum rules are enforced
          by the contract — your attestation only counts if you sit on that campaign&apos;s panel. (Acting as{' '}
          <span className="font-mono">{actor}</span>.)
        </p>
      </Card>
    );
  }

  if (queue.error) return <ErrorNote message={queue.error} />;
  if (queue.loading && !queue.data) return <Spinner />;
  const items = queue.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">Auditor console</h1>
        <p className="mt-1 text-sm text-moss-200/60">
          Evidence review queue. Approvals at quorum release the tranche automatically when funds have vested; rejections
          send it back to the NGO (max attempts → campaign fails and refunds open).
        </p>
      </div>

      {items.length === 0 ? (
        <Empty>Queue is clear — no pending milestones on your campaigns.</Empty>
      ) : null}

      {items.map((item) => (
        <div key={item.campaignId} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <Link to={`/campaigns/${item.campaignId}`} className="text-base font-semibold text-moss-50 hover:text-moss-300">
                #{item.campaignId} · {item.meta.title}
              </Link>
              <div className="text-xs text-moss-200/50">
                NGO <span className="font-mono">{shortKey(item.ngo, 6, 6)}</span> · quorum {item.quorum} ·{' '}
                {item.pending.length} pending · {item.approvedUnreleased.length} approved-awaiting-vesting
              </div>
            </div>
          </div>

          {item.pending.map((m) => (
            <Card key={`p-${m.idx}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold">{m.meta?.title ?? `Milestone ${m.idx + 1}`}</div>
                  {m.meta?.requirement ? <div className="text-xs text-moss-200/50">Requirement: {m.meta.requirement}</div> : null}
                </div>
                <div className="flex items-center gap-3">
                  <Money stroops={m.amount} className="text-sm font-semibold" />
                  <StatusPill status={m.status} />
                </div>
              </div>
              {m.evidence.length === 0 ? (
                <div className="mt-2 text-xs text-amber-200/80">No evidence uploaded yet — ask the NGO to submit.</div>
              ) : (
                <ul className="mt-2 space-y-1 text-xs">
                  {m.evidence.map((e) => (
                    <li key={e.id} className="flex flex-wrap items-center gap-2 text-moss-200/70">
                      {STATIC_SNAPSHOT ? (
                        <span className="text-moss-200/50" title="Evidence files need the live API — run locally">
                          {e.filename}
                        </span>
                      ) : (
                        <a className="text-moss-400 underline" href={e.url} target="_blank" rel="noreferrer">
                          {e.filename}
                        </a>
                      )}
                      <span className="font-mono text-moss-200/40">{e.hash.slice(0, 12)}…</span>
                      <span>{(e.size / 1024).toFixed(1)} KiB</span>
                      {e.note ? <span className="text-moss-200/50">“{e.note}”</span> : null}
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-1 text-[11px] text-moss-200/40">
                attempts {m.attempts} · approvals {m.approvals.length}/{item.quorum}
                {m.approvals.includes(actor) ? ' · you already attested' : ''}
              </div>
              <AttestBox campaignId={item.campaignId} milestoneIdx={m.idx} onDone={queue.reload} />
            </Card>
          ))}

          {item.approvedUnreleased.map((m) => (
            <Card key={`a-${m.idx}`} className="border-amber-glow/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold">{m.meta?.title ?? `Milestone ${m.idx + 1}`}</div>
                  <div className="text-xs text-moss-200/50">
                    Approved — funds not vested yet. Anyone can poke release once the stream vests.
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Money stroops={m.amount} className="text-sm font-semibold" />
                  <button
                    className={btnGhost}
                    onClick={async () => {
                      try {
                        await api.release(item.campaignId, m.idx);
                        queue.reload();
                      } catch {
                        /* vesting may not have completed; polling will refresh */
                      }
                    }}
                  >
                    Try release
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ))}
    </div>
  );
}