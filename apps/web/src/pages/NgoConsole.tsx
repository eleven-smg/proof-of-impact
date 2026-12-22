import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatAmount, type CampaignMetaDTO } from '@poi/shared';
import { api } from '../lib/api';
import { useActorState, useAsync } from '../lib/hooks';
import { Card, Empty, ErrorNote, Field, Money, SectionTitle, Spinner, StatusPill, btnGhost, btnPrimary, inputCls } from '../components/ui';

function MetaEditor({ campaignId, onSaved }: { campaignId: number; onSaved: () => void }) {
  const detail = useAsync(() => api.campaign(campaignId), [campaignId]);
  const [meta, setMeta] = useState<CampaignMetaDTO | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (detail.data) setMeta(detail.data.meta);
  }, [detail.data]);

  if (detail.error) return <ErrorNote message={detail.error} />;
  if (!meta) return <Spinner label="Loading metadata…" />;

  const set = (patch: Partial<CampaignMetaDTO>) => setMeta((m) => (m ? { ...m, ...patch } : m));
  const setMs = (i: number, patch: Partial<CampaignMetaDTO['milestones'][number]>) =>
    setMeta((m) => (m ? { ...m, milestones: m.milestones.map((x, j) => (j === i ? { ...x, ...patch } : x)) } : m));

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await api.updateMeta(campaignId, meta);
      setMsg('Metadata saved (off-chain store; hash unchanged until a new tx anchors it).');
      onSaved();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-4">
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Title">
          <input className={inputCls} value={meta.title} onChange={(e) => set({ title: e.target.value })} />
        </Field>
        <Field label="NGO name">
          <input className={inputCls} value={meta.ngoName} onChange={(e) => set({ ngoName: e.target.value })} />
        </Field>
        <Field label="Location">
          <input className={inputCls} value={meta.location} onChange={(e) => set({ location: e.target.value })} />
        </Field>
        <Field label="Category">
          <input className={inputCls} value={meta.category} onChange={(e) => set({ category: e.target.value })} />
        </Field>
      </div>
      <Field label="Summary">
        <textarea className={inputCls} rows={3} value={meta.summary} onChange={(e) => set({ summary: e.target.value })} />
      </Field>
      <div>
        <span className="mb-2 block text-xs font-medium uppercase tracking-wider text-moss-200/60">
          Milestone descriptions
        </span>
        <div className="space-y-3">
          {meta.milestones.map((ms, i) => (
            <div key={i} className="grid gap-2 rounded-xl border border-ink-600/50 p-3 md:grid-cols-3">
              <Field label={`M${i + 1} title`}>
                <input className={inputCls} value={ms.title} onChange={(e) => setMs(i, { title: e.target.value })} />
              </Field>
              <Field label="Description">
                <input className={inputCls} value={ms.description} onChange={(e) => setMs(i, { description: e.target.value })} />
              </Field>
              <Field label="Evidence requirement">
                <input className={inputCls} value={ms.requirement} onChange={(e) => setMs(i, { requirement: e.target.value })} />
              </Field>
            </div>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button className={btnPrimary} disabled={busy || !meta.title.trim()} onClick={() => void save()}>
          {busy ? 'Saving…' : 'Save metadata'}
        </button>
        {msg ? <span className="text-xs text-moss-300">{msg}</span> : null}
      </div>
    </Card>
  );
}

export default function NgoConsole() {
  const { isNgo, actor } = useActorState();
  const campaigns = useAsync(() => (isNgo ? api.ngoCampaigns() : Promise.resolve(null)), [isNgo]);
  const [editing, setEditing] = useState<number | null>(null);

  if (!isNgo) {
    return (
      <Card>
        <SectionTitle>NGO identity required</SectionTitle>
        <p className="text-sm text-moss-200/60">
          Switch the actor to the NGO role to manage campaigns. (Acting as <span className="font-mono">{actor}</span>.)
        </p>
      </Card>
    );
  }

  if (campaigns.error) return <ErrorNote message={campaigns.error} />;
  if (campaigns.loading && !campaigns.data) return <Spinner />;
  const list = campaigns.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">NGO console</h1>
        <p className="mt-1 text-sm text-moss-200/60">
          Your campaigns. Evidence submission happens per milestone from the campaign page once tranches are unlocked;
          metadata edits land in the off-chain JSON store.
        </p>
      </div>

      {list.length === 0 ? (
        <Empty>
          You have no campaigns yet. <Link className="text-moss-400 underline" to="/create">Create one</Link>.
        </Empty>
      ) : null}

      {list.map(({ campaign: k, meta, progress }) => (
        <div key={k.id} className="space-y-2">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <Link to={`/campaigns/${k.id}`} className="text-base font-semibold hover:text-moss-300">
                  #{k.id} · {meta.title}
                </Link>
                <div className="mt-0.5 text-xs text-moss-200/50">
                  {formatAmount(k.deposited, 7, 2)} / {formatAmount(k.goal, 7, 2)} raised · {progress.releasedPct}% released ·{' '}
                  <Money stroops={k.balance} /> in escrow
                </div>
              </div>
              <div className="flex items-center gap-2">
                <StatusPill status={k.status} />
                <button className={btnGhost} onClick={() => setEditing(editing === k.id ? null : k.id)}>
                  {editing === k.id ? 'Close editor' : 'Edit metadata'}
                </button>
              </div>
            </div>
          </Card>
          {editing === k.id ? <MetaEditor campaignId={k.id} onSaved={campaigns.reload} /> : null}
        </div>
      ))}
    </div>
  );
}