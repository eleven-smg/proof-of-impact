import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAsync } from '../lib/hooks';
import { Card, Empty, ErrorNote, Field, SectionTitle, btnPrimary, inputCls } from '../components/ui';

export default function MetadataBrowser() {
  const [hash, setHash] = useState('');
  const [query, setQuery] = useState<string | null>(null);
  const search = useAsync(() => (query ? api.metadataSearch(query) : Promise.resolve(null)), [query]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">Metadata JSON store</h1>
        <p className="mt-1 text-sm text-moss-200/60">
          Campaign metadata lives off-chain (SQLite + JSON files); only its SHA-256 is anchored on-chain in{' '}
          <span className="font-mono">create_campaign</span>. Search by hash — exact 64-hex or a unique prefix — to find the
          campaign a metadata hash belongs to.
        </p>
      </div>

      <Card>
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const h = hash.trim().toLowerCase();
            if (/^[0-9a-f]{8,64}$/.test(h)) setQuery(h);
          }}
        >
          <div className="min-w-64 flex-1">
            <Field label="Metadata hash (SHA-256, 8–64 hex chars)">
              <input
                className={`${inputCls} font-mono`}
                value={hash}
                onChange={(e) => setHash(e.target.value)}
                placeholder="e.g. the metadata_hash shown on a campaign"
              />
            </Field>
          </div>
          <button
            className={btnPrimary}
            type="submit"
            disabled={!/^[0-9a-fA-F]{8,64}$/.test(hash.trim())}
          >
            Search
          </button>
        </form>
      </Card>

      {search.error ? <ErrorNote message={search.error} /> : null}
      {query && search.data && search.data.matches.length === 0 ? (
        <Empty>No campaign matches hash prefix “{query}”.</Empty>
      ) : null}

      {(search.data?.matches ?? []).map((m) => (
        <div key={m.campaignId} className="space-y-2">
          <SectionTitle
            right={
              <a className="text-xs text-moss-400 hover:text-moss-300" href={m.explorerUrl} target="_blank" rel="noreferrer">
                contract on explorer
              </a>
            }
          >
            Campaign #{m.campaignId} ·{' '}
            <Link className="text-moss-300 underline" to={`/campaigns/${m.campaignId}`}>
              open
            </Link>
          </SectionTitle>
          <Card className="space-y-3">
            <div>
              <div className="text-base font-semibold">{m.meta.title}</div>
              <div className="text-xs text-moss-200/50">
                {[m.meta.ngoName, m.meta.location, m.meta.category].filter(Boolean).join(' · ')}
              </div>
            </div>
            {m.meta.summary ? <p className="text-sm text-moss-100/80">{m.meta.summary}</p> : null}
            {m.meta.milestones.length > 0 ? (
              <ol className="list-decimal space-y-1 pl-5 text-xs text-moss-200/70">
                {m.meta.milestones.map((ms, i) => (
                  <li key={i}>
                    <span className="font-semibold text-moss-100">{ms.title}</span>
                    {ms.description ? ` — ${ms.description}` : ''}
                    {ms.requirement ? <span className="text-moss-200/40"> (evidence: {ms.requirement})</span> : null}
                  </li>
                ))}
              </ol>
            ) : null}
            <details>
              <summary className="cursor-pointer text-xs text-moss-300/70 hover:text-moss-200">raw JSON</summary>
              <pre className="mt-2 overflow-x-auto rounded-xl bg-ink-950 p-3 font-mono text-[11px] leading-relaxed text-moss-200/70">
                {JSON.stringify(m.meta, null, 2)}
              </pre>
            </details>
          </Card>
        </div>
      ))}

      {!query && !search.error ? (
        <p className="text-xs text-moss-200/40">
          Tip: campaign detail pages and the judge seed write <span className="font-mono">metadata_hash</span> values you can
          paste here.
        </p>
      ) : null}
    </div>
  );
}