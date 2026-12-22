import { useState } from 'react';
import { Link } from 'react-router-dom';
import { relativeTime, shortKey } from '@poi/shared';
import { api } from '../lib/api';
import { useActorState, useAsync } from '../lib/hooks';
import { Card, Empty, ErrorNote, Field, Money, SectionTitle, Spinner, Stat, TxLink, btnPrimary, inputCls } from '../components/ui';

export default function Portfolio() {
  const { isDonor, actor, roles } = useActorState();
  const donorRole = roles.find((r) => r.role === 'donor' || r.role === 'donor2');
  const [address, setAddress] = useState('');
  const [query, setQuery] = useState<string | null>(null);

  // Explicit lookup wins; otherwise a donor actor sees their own portfolio.
  const effective = query ?? (isDonor && donorRole ? donorRole.publicKey : null);

  const portfolio = useAsync(
    () => (effective ? api.donor(effective) : Promise.resolve(null)),
    [effective],
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">Donor portfolio</h1>
        <p className="mt-1 text-sm text-moss-200/60">
          Every donation and refund, indexed from testnet events. The contract remains the source of truth — this is a read
          model.
        </p>
      </div>

      <Card>
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(address.trim());
          }}
        >
          <div className="min-w-64 flex-1">
            <Field label="Stellar account (G…)" hint="e.g. the demo donor you are acting as">
              <input className={inputCls} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="G…" />
            </Field>
          </div>
          <button className={btnPrimary} type="submit" disabled={!/^G[A-Z2-7]{55}$/.test(address.trim())}>
            Look up
          </button>
          {isDonor && donorRole ? (
            <button className="text-xs text-moss-400 hover:text-moss-300" type="button" onClick={() => setQuery(null)}>
              use my donor identity
            </button>
          ) : null}
        </form>
        {!query && !(isDonor && donorRole) ? (
          <p className="mt-2 text-xs text-moss-200/40">
            Enter any testnet account, or switch the actor to a donor identity to see its portfolio.
          </p>
        ) : null}
      </Card>

      {effective === null ? null : portfolio.error ? (
        <ErrorNote message={portfolio.error} />
      ) : portfolio.loading && !portfolio.data ? (
        <Spinner />
      ) : portfolio.data ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Account" value={<span className="font-mono text-sm">{shortKey(portfolio.data.address, 8, 8)}</span>} sub={portfolio.data.label ?? 'unlabelled'} />
            <Stat label="Donated" value={<Money stroops={portfolio.data.totals.donated} />} />
            <Stat label="Refunded" value={<Money stroops={portfolio.data.totals.refunded} />} />
            <Stat label="Still locked*" value={<Money stroops={portfolio.data.totals.activeLocked} />} sub="estimate — exact accounting is on-chain" />
          </div>

          <div>
            <SectionTitle>Donations ({portfolio.data.donations.length})</SectionTitle>
            {portfolio.data.donations.length === 0 ? (
              <Empty>No donations from this account.</Empty>
            ) : (
              <Card className="divide-y divide-ink-600/50 p-0">
                {portfolio.data.donations.map((d) => (
                  <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                    <Link to={`/campaigns/${d.campaignId}`} className="text-moss-300 hover:text-moss-200">
                      campaign #{d.campaignId}
                    </Link>
                    <span className="text-xs text-moss-200/40">{d.kind === 'stream' ? `stream ${d.duration}s` : 'once'}</span>
                    <Money stroops={d.amount} className="font-semibold" />
                    <TxLink hash={d.txHash} />
                    <span className="text-[11px] text-moss-200/40">{relativeTime(d.createdAt)}</span>
                  </div>
                ))}
              </Card>
            )}
          </div>

          {portfolio.data.refunds.length > 0 ? (
            <div>
              <SectionTitle>Refunds ({portfolio.data.refunds.length})</SectionTitle>
              <Card className="divide-y divide-ink-600/50 p-0">
                {portfolio.data.refunds.map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                    <Link to={`/campaigns/${r.campaignId}`} className="text-moss-300 hover:text-moss-200">
                      campaign #{r.campaignId}
                    </Link>
                    <Money stroops={r.amount} className="font-semibold" />
                    <TxLink hash={r.txHash} />
                    <span className="text-[11px] text-moss-200/40">{relativeTime(r.createdAt)}</span>
                  </div>
                ))}
              </Card>
            </div>
          ) : null}

          <p className="text-[11px] text-moss-200/40">
            * “Still locked” is a display estimate bounded by campaign balances; per-donor refund accounting is pull-based in
            the contract (<span className="font-mono">claim_refund</span>).
          </p>
          {actor && !isDonor ? (
            <p className="text-[11px] text-moss-200/40">Viewing as {actor} — any account can be looked up.</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}