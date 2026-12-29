import { NavLink, Route, Routes } from 'react-router-dom';
import { useActorState, useAsync } from './lib/hooks';
import { api, STATIC_SNAPSHOT, staticCampaignIds } from './lib/api';
import { TokenProvider } from './components/ui';
import Dashboard from './pages/Dashboard';
import CampaignDetail from './pages/CampaignDetail';
import CreateCampaign from './pages/CreateCampaign';
import NgoConsole from './pages/NgoConsole';
import AuditorConsole from './pages/AuditorConsole';
import Portfolio from './pages/Portfolio';
import MetadataBrowser from './pages/MetadataBrowser';

const nav = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/create', label: 'New campaign', ngo: true },
  { to: '/ngo', label: 'NGO console', ngo: true },
  { to: '/auditor', label: 'Auditor console', auditor: true },
  { to: '/portfolio', label: 'Donor portfolio', donor: true },
  { to: '/metadata', label: 'Metadata' },
];

export default function App() {
  const { actor, setActor, roles, isNgo, isAuditor, isDonor } = useActorState();
  const health = useAsync(() => api.health(), [], { pollMs: 15000 });
  const symbol = health.data?.tokenSymbol ?? 'TUSD';
  const snapshotIds = STATIC_SNAPSHOT ? staticCampaignIds() : [];

  return (
    <TokenProvider value={{ symbol, decimals: 7 }}>
      <div className="min-h-screen bg-ink-950 font-sans text-moss-50 antialiased">
        {STATIC_SNAPSHOT ? (
          <div
            role="status"
            className="border-b border-moss-500/30 bg-moss-500/10 px-4 py-2 text-center text-xs leading-relaxed text-moss-100 sm:text-sm"
          >
            Read-only static snapshot of live Stellar testnet state
            {snapshotIds.length ? ` (campaigns ${snapshotIds.map((id) => `#${id}`).join(', ')})` : ''}. Run{' '}
            <code className="rounded bg-ink-900 px-1.5 py-0.5 font-mono text-moss-300">node scripts/judge.mjs</code> locally
            for live transactions.
          </div>
        ) : null}
        <header className="sticky top-0 z-20 border-b border-ink-600/50 bg-ink-950/90 backdrop-blur">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
            <NavLink to="/" className="mr-2 flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-moss-500 font-black text-ink-950">P</span>
              <span className="text-sm font-bold tracking-tight">
                Proof of <span className="text-moss-400">Impact</span>
              </span>
            </NavLink>
            <nav className="flex flex-wrap items-center gap-1 text-sm">
              {nav
                .filter((n) => !n.ngo || isNgo)
                .filter((n) => !n.auditor || isAuditor)
                .filter((n) => !n.donor || isDonor)
                .map((n) => (
                  <NavLink
                    key={n.to}
                    to={n.to}
                    end={n.end}
                    className={({ isActive }) =>
                      `rounded-lg px-3 py-1.5 transition ${
                        isActive ? 'bg-ink-700 text-moss-200' : 'text-moss-200/60 hover:text-moss-100'
                      }`
                    }
                  >
                    {n.label}
                  </NavLink>
                ))}
            </nav>
            <div className="ml-auto flex items-center gap-2">
              <label className="text-xs text-moss-200/50" htmlFor="actor-switch">
                Acting as
              </label>
              <select
                id="actor-switch"
                value={actor}
                onChange={(e) => setActor(e.target.value)}
                className="rounded-lg border border-ink-600 bg-ink-900 px-2 py-1.5 text-xs text-moss-100 outline-none focus:border-moss-500/70"
                title="Demo signer identity — testnet keys only"
              >
                {roles.length === 0 ? <option value={actor}>{actor}</option> : null}
                {roles.map((r) => (
                  <option key={r.role} value={r.role}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-6">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/campaigns/:id" element={<CampaignDetail />} />
            <Route path="/create" element={<CreateCampaign />} />
            <Route path="/ngo" element={<NgoConsole />} />
            <Route path="/auditor" element={<AuditorConsole />} />
            <Route path="/portfolio" element={<Portfolio />} />
            <Route path="/metadata" element={<MetadataBrowser />} />
            <Route
              path="*"
              element={<div className="py-20 text-center text-moss-200/50">Page not found — <NavLink className="text-moss-400 underline" to="/">go home</NavLink></div>}
            />
          </Routes>
        </main>

        <footer className="mt-10 border-t border-ink-600/50 bg-ink-900/60">
          <div className="mx-auto max-w-6xl px-4 py-5 text-xs leading-relaxed text-moss-200/50">
            <p>
              <span className="font-semibold text-moss-300/80">Demo signer — testnet keys only.</span> This app signs real
              Stellar testnet transactions with demo keys held by the backend; those keys hold no real value.
            </p>
            <p className="mt-1">
              Donation asset: <span className="font-semibold text-moss-300/80">Test USDC ({symbol})</span> — a clearly-labelled
              demo token, <span className="font-semibold">not official USDC</span>.{' '}
              {health.data?.contractId ? (
                <>
                  Campaign contract{' '}
                  <a
                    className="font-mono text-moss-400 underline decoration-moss-500/40"
                    href={`https://stellar.expert/explorer/testnet/contract/${health.data.contractId}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {health.data.contractId.slice(0, 8)}…{health.data.contractId.slice(-6)}
                  </a>
                </>
              ) : (
                'No contract configured (CONTRACT_ID empty).'
              )}{' '}
              Network: {health.data?.network ?? 'testnet'} · ledger {health.data?.latestLedger ?? '—'}
            </p>
          </div>
        </footer>
      </div>
    </TokenProvider>
  );
}