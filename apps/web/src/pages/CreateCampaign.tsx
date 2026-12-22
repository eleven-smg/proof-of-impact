import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatAmount } from '@poi/shared';
import { api } from '../lib/api';
import { useActorState } from '../lib/hooks';
import { Card, ErrorNote, Field, SectionTitle, btnGhost, btnPrimary, inputCls } from '../components/ui';

interface Draft {
  title: string;
  description: string;
  requirement: string;
  amount: string; // TUSD decimal
}

const emptyDraft = (): Draft => ({ title: '', description: '', requirement: '', amount: '' });

export default function CreateCampaign() {
  const nav = useNavigate();
  const { isNgo, actor, roles } = useActorState();
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [location, setLocation] = useState('');
  const [category, setCategory] = useState('Community');
  const [ngoName, setNgoName] = useState('');
  const [deadline, setDeadline] = useState('');
  const [drafts, setDrafts] = useState<Draft[]>([emptyDraft(), emptyDraft()]);
  const [auditors, setAuditors] = useState<string[]>(['auditor1', 'auditor2', 'auditor3']);
  const [quorum, setQuorum] = useState('2');
  const [maxAttempts, setMaxAttempts] = useState('2');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const auditorRoles = roles.filter((r) => r.role.startsWith('auditor'));

  const goalStroops = useMemo(() => {
    let sum = 0n;
    for (const d of drafts) {
      const n = Number(d.amount);
      if (!Number.isFinite(n) || n <= 0) continue;
      sum += BigInt(Math.round(n * 10_000_000));
    }
    return sum;
  }, [drafts]);

  const setDraft = (i: number, patch: Partial<Draft>) =>
    setDrafts((ds) => ds.map((d, j) => (j === i ? { ...d, ...patch } : d)));

  if (!isNgo) {
    return (
      <Card>
        <SectionTitle>NGO identity required</SectionTitle>
        <p className="text-sm text-moss-200/60">
          Campaigns are opened by the NGO role. Switch the actor in the header to “NGO — Solar Future Collective”, then come
          back. (Demo signer — testnet keys only.)
        </p>
      </Card>
    );
  }

  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      const deadlineSecs = deadline ? Math.floor(new Date(deadline).getTime() / 1000) : 0;
      const res = await api.createCampaign({
        actor,
        title,
        summary,
        location,
        category,
        ngoName: ngoName || 'Solar Future Collective',
        goal: goalStroops.toString(),
        deadline: deadlineSecs,
        auditors,
        quorum: Number(quorum),
        maxAttempts: Number(maxAttempts),
        milestones: drafts
          .filter((d) => d.title.trim() && Number(d.amount) > 0)
          .map((d) => ({
            title: d.title.trim(),
            description: d.description.trim(),
            requirement: d.requirement.trim(),
            amount: String(BigInt(Math.round(Number(d.amount) * 10_000_000))),
          })),
      });
      if (res.campaignId != null) nav(`/campaigns/${res.campaignId}`);
      else nav('/');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">New campaign</h1>
        <p className="mt-1 text-sm text-moss-200/60">
          Milestone amounts must add up <em>exactly</em> to the goal — the goal is the sum of your tranches. Releases happen
          only on auditor-quorum approval of submitted evidence.
        </p>
      </div>

      <Card className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Title">
            <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Clean water for Kandi" />
          </Field>
          <Field label="NGO name">
            <input className={inputCls} value={ngoName} onChange={(e) => setNgoName(e.target.value)} placeholder="Solar Future Collective" />
          </Field>
          <Field label="Location">
            <input className={inputCls} value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Kandi, Burkina Faso" />
          </Field>
          <Field label="Category">
            <select className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}>
              {['Community', 'Water', 'Education', 'Health', 'Climate', 'Disaster relief'].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Summary">
          <textarea className={inputCls} rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="What the money is for, in one or two sentences." />
        </Field>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Deadline" hint="Money stops being earnable after this">
            <input className={inputCls} type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </Field>
          <Field label="Auditor quorum" hint={`of ${auditors.length || 3} auditors`}>
            <input className={inputCls} type="number" min={1} value={quorum} onChange={(e) => setQuorum(e.target.value)} />
          </Field>
          <Field label="Max evidence attempts" hint="rejections before the milestone fails">
            <input className={inputCls} type="number" min={1} max={10} value={maxAttempts} onChange={(e) => setMaxAttempts(e.target.value)} />
          </Field>
        </div>
        <div>
          <span className="mb-1 block text-xs font-medium uppercase tracking-wider text-moss-200/60">Auditor panel</span>
          <div className="flex flex-wrap gap-3">
            {(auditorRoles.length ? auditorRoles.map((r) => r.role) : ['auditor1', 'auditor2', 'auditor3']).map((role) => (
              <label key={role} className="flex items-center gap-2 text-sm text-moss-100">
                <input
                  type="checkbox"
                  className="accent-moss-500"
                  checked={auditors.includes(role)}
                  onChange={(e) =>
                    setAuditors((as) => (e.target.checked ? [...as, role] : as.filter((r) => r !== role)))
                  }
                />
                {role}
              </label>
            ))}
          </div>
        </div>
      </Card>

      <div>
        <SectionTitle
          right={
            <span className="text-xs text-moss-200/60">
              goal = {formatAmount(goalStroops.toString(), 7, 2)} TUSD
            </span>
          }
        >
          Milestones ({drafts.length})
        </SectionTitle>
        <div className="space-y-3">
          {drafts.map((d, i) => (
            <Card key={i} className="p-4">
              <div className="grid gap-3 md:grid-cols-12">
                <div className="md:col-span-4">
                  <Field label={`Milestone ${i + 1} title`}>
                    <input className={inputCls} value={d.title} onChange={(e) => setDraft(i, { title: e.target.value })} placeholder="Drill & test borehole" />
                  </Field>
                </div>
                <div className="md:col-span-4">
                  <Field label="Description">
                    <input className={inputCls} value={d.description} onChange={(e) => setDraft(i, { description: e.target.value })} placeholder="What gets done" />
                  </Field>
                </div>
                <div className="md:col-span-3">
                  <Field label="Evidence requirement">
                    <input className={inputCls} value={d.requirement} onChange={(e) => setDraft(i, { requirement: e.target.value })} placeholder="Photos + invoice" />
                  </Field>
                </div>
                <div className="md:col-span-1">
                  <Field label="TUSD">
                    <input className={inputCls} inputMode="decimal" value={d.amount} onChange={(e) => setDraft(i, { amount: e.target.value })} placeholder="250" />
                  </Field>
                </div>
              </div>
              {drafts.length > 1 ? (
                <button
                  className="mt-2 text-xs text-red-300/70 hover:text-red-300"
                  onClick={() => setDrafts((ds) => ds.filter((_, j) => j !== i))}
                >
                  remove milestone
                </button>
              ) : null}
            </Card>
          ))}
        </div>
        <button className={`${btnGhost} mt-3`} onClick={() => setDrafts((ds) => [...ds, emptyDraft()])}>
          + Add milestone
        </button>
      </div>

      {err ? <ErrorNote message={err} /> : null}
      <div className="flex items-center gap-3">
        <button className={btnPrimary} disabled={busy || !title.trim() || goalStroops === 0n || !deadline}>
          {busy ? 'Deploying to testnet…' : 'Create campaign (real testnet tx)'}
        </button>
        {!title.trim() || goalStroops === 0n || !deadline ? (
          <span className="text-xs text-moss-200/40">title, at least one milestone amount and a deadline are required</span>
        ) : null}
      </div>
    </div>
  );
}