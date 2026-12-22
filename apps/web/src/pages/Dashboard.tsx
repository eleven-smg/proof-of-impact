import { Link } from 'react-router-dom';
import { countdown, formatAmount, type CampaignSummaryDTO } from '@poi/shared';
import { api } from '../lib/api';
import { useAsync } from '../lib/hooks';
import { Card, Empty, ErrorNote, Money, ProgressBar, SectionTitle, Spinner, Stat } from '../components/ui';

function CampaignCard({ c }: { c: CampaignSummaryDTO }) {
  const { campaign: k, meta, progress, counts } = c;
  return (
    <Link to={`/campaigns/${k.id}`} className="block">
      <Card className="h-full transition hover:border-moss-500/50">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-xs font-mono text-moss-200/40">#{k.id} · {meta.ngoName || 'NGO'}</div>
            <h3 className="mt-0.5 text-base font-semibold text-moss-50">{meta.title}</h3>
            {meta.location ? <div className="mt-0.5 text-xs text-moss-200/50">{meta.location}</div> : null}
          </div>
          <span className="shrink-0 rounded-full border border-ink-600 bg-ink-800 px-2 py-0.5 text-[11px] text-moss-200/70">
            {k.status}
          </span>
        </div>
        <div className="mt-4 space-y-1.5">
          <div className="flex justify-between text-xs text-moss-200/60">
            <span>
              Raised {formatAmount(k.deposited, 7, 2)} of {formatAmount(k.goal, 7, 2)}
            </span>
            <span>{progress.raisedPct}%</span>
          </div>
          <ProgressBar pct={progress.raisedPct} />
          <div className="flex justify-between text-[11px] text-moss-200/40">
            <span>released {progress.releasedPct}%</span>
            <span>{countdown(k.deadline)}</span>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-moss-200/50">
          <span>{counts.releasedMilestones}/{k.milestoneCount} milestones released</span>
          <span>{counts.evidence} evidence</span>
          <span>{counts.attestations} attestations</span>
        </div>
      </Card>
    </Link>
  );
}

export default function Dashboard() {
  const stats = useAsync(() => api.stats(), [], { pollMs: 10000 });
  const campaigns = useAsync(() => api.campaigns(), [], { pollMs: 10000 });

  if (stats.error) return <ErrorNote message={stats.error} />;
  if (stats.loading && !stats.data) return <Spinner label="Loading stats…" />;

  const s = stats.data;
  const list = campaigns.data ?? [];
  const active = list.filter((c) => c.campaign.status === 'Active');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">Verified donation streams</h1>
        <p className="mt-1 text-sm text-moss-200/60">
          Money unlocks only when an auditor quorum approves the evidence. Streams vest linearly; releases are gated by vesting.
        </p>
      </div>

      {s ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Campaigns" value={s.campaigns} sub={`${s.activeCampaigns} active`} />
          <Stat label="Donated" value={<Money stroops={s.donated} />} sub={`${s.donors} donors`} />
          <Stat label="Released" value={<Money stroops={s.released} />} sub={`${s.releases} releases`} />
          <Stat label="Locked / refunded" value={<Money stroops={s.locked} />} sub={`${formatAmount(s.refunded, s.tokenDecimals, 2)} ${s.tokenSymbol} refunded`} />
        </div>
      ) : null}

      <div>
        <SectionTitle
          right={
            campaigns.error ? null : (
              <button className="text-xs text-moss-400 hover:text-moss-300" onClick={() => campaigns.reload()}>
                refresh
              </button>
            )
          }
        >
          Campaigns ({active.length} active)
        </SectionTitle>
        {campaigns.error ? <ErrorNote message={campaigns.error} /> : null}
        {campaigns.loading && !campaigns.data ? <Spinner /> : null}
        {campaigns.data && campaigns.data.length === 0 ? (
          <Empty>
            No campaigns yet.{' '}
            <Link className="text-moss-400 underline" to="/create">
              Create the first one
            </Link>{' '}
            (NGO identity) or run the judge seed.
          </Empty>
        ) : null}
        <div className="grid gap-4 md:grid-cols-2">
          {list.map((c) => (
            <CampaignCard key={c.campaign.id} c={c} />
          ))}
        </div>
      </div>
    </div>
  );
}