import { navigateTo } from '@devvit/web/client';
import type { inferRouterOutputs } from '@trpc/server';
import { useCallback, useEffect, useMemo, useState } from 'react';

import type { AppRouter } from '../server/trpc';
import { trpc } from './trpc';

type RouterOutputs = inferRouterOutputs<AppRouter>;
type DashboardData = RouterOutputs['dashboard']['get'];
type ViolationRecord = DashboardData['recent'][number];

const formatDateTime = (value: string) =>
  new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));

const severityClass = (severity: ViolationRecord['severity']) => {
  if (severity === 'high') return 'border-red-200 bg-red-50 text-red-700';
  if (severity === 'medium') return 'border-amber-200 bg-amber-50 text-amber-700';
  return 'border-emerald-200 bg-emerald-50 text-emerald-700';
};

const EmptyState = ({ label }: { label: string }) => (
  <div className="rounded-lg border border-dashed border-zinc-300 bg-white px-4 py-8 text-center text-sm text-zinc-500">
    {label}
  </div>
);

const Stat = ({ label, value }: { label: string; value: number | string }) => (
  <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm">
    <div className="text-xs font-medium uppercase tracking-wide text-zinc-500">
      {label}
    </div>
    <div className="mt-2 text-3xl font-bold text-zinc-950">{value}</div>
  </div>
);

const RecentViolation = ({ record }: { record: ViolationRecord }) => (
  <article className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <div className="text-sm font-semibold text-zinc-950">
          u/{record.username}
        </div>
        <button
          className="mt-1 text-left text-sm text-zinc-600 underline-offset-2 hover:text-zinc-950 hover:underline"
          onClick={() => navigateTo(record.targetPermalink)}
        >
          {record.targetTitle}
        </button>
      </div>
      <span
        className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${severityClass(
          record.severity
        )}`}
      >
        {record.severity}
      </span>
    </div>
    <div className="mt-3 grid gap-2 text-sm text-zinc-700 sm:grid-cols-2">
      <div>
        <span className="font-medium text-zinc-950">Rule:</span>{' '}
        {record.ruleLabel}
      </div>
      <div>
        <span className="font-medium text-zinc-950">Count:</span>{' '}
        {record.countForRule}
      </div>
      <div className="sm:col-span-2">
        <span className="font-medium text-zinc-950">Recommendation:</span>{' '}
        {record.recommendation}
      </div>
      <div className="sm:col-span-2">
        <span className="font-medium text-zinc-950">Outcome:</span>{' '}
        {record.actionOutcome}
      </div>
    </div>
    {record.note ? (
      <p className="mt-3 rounded-md bg-zinc-50 px-3 py-2 text-sm text-zinc-600">
        {record.note}
      </p>
    ) : null}
    <div className="mt-3 text-xs text-zinc-500">
      {formatDateTime(record.createdAt)} by {record.modName}
    </div>
  </article>
);

export const RuleLadderDashboard = () => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);

  const [username, setUsername] = useState('');
  const [selectedRule, setSelectedRule] = useState('Spam');
  const [selectedSeverity, setSelectedSeverity] = useState('medium');
  const [note, setNote] = useState('');
  const [localRecent, setLocalRecent] = useState<ViolationRecord[]>([]);
  const [violationCount, setViolationCount] = useState(0);
  const [trackedUsers, setTrackedUsers] = useState<string[]>([]);
  const fetchDashboard = useCallback(async () => {

    setLoading(true);
    setError(null);
    try {
      const dashboard = await trpc.dashboard.get.query();
      setData(dashboard);
    } catch (cause) {
      console.error(cause);
      setError('Dashboard data is unavailable right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void fetchDashboard();
    }, 0);

    return () => window.clearTimeout(timeout);
  }, [fetchDashboard]);

  const recent = localRecent.length > 0 ? localRecent : data?.recent ?? [];
  const topUsers = data?.topUsers ?? [];
  const topRules = data?.topRules ?? [];
  const rules = data?.rules ?? [];
  const subredditName = data?.subredditName ?? 'this subreddit';
  const lastUpdated = useMemo(
    () => (data ? formatDateTime(data.generatedAt) : ''),
    [data]
  );

  return (
    <main className="min-h-screen bg-zinc-100 text-zinc-950">
      <section className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-orange-700">
                r/{subredditName}
              </p>
              <h1 className="mt-1 text-3xl font-bold tracking-normal text-zinc-950">
                RuleLadder
              </h1>
            </div>
              <div className="flex items-center gap-2">
                <button
                  className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-800 shadow-sm hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60"
                  onClick={() => void fetchDashboard()}
                  disabled={loading}
                >
                  Refresh
                </button>

                <button
                  className="rounded-md bg-red-600 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-red-700"
                  onClick={() => setShowForm((prev) => !prev)}
                >
                  Log Violation
                </button>

                <button
                  className="rounded-md bg-orange-600 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-orange-700"
                  onClick={() =>
                    navigateTo(
                      'https://developers.reddit.com/docs/capabilities/client/menu-actions'
                    )
                  }
                >
                  Docs
                </button>
              </div>
                </div>
{showForm ? (
  <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm">
    <h2 className="text-lg font-semibold text-zinc-950">
      Log New Violation
    </h2>

    <div className="mt-4 grid gap-3">
      <input
        className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
        placeholder="Username"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
      />

      <select
        className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
        value={selectedRule}
        onChange={(e) => setSelectedRule(e.target.value)}
      >
        <option>Spam</option>
        <option>Personal attacks</option>
        <option>Off-topic</option>
      </select>

      <select
        className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
        value={selectedSeverity}
        onChange={(e) => setSelectedSeverity(e.target.value)}
      >
        <option value="low">Low</option>
        <option value="medium">Medium</option>
        <option value="high">High</option>
      </select>

      <textarea
        className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
        placeholder="Moderator note"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />

      <button
        className="rounded-md bg-orange-600 px-3 py-2 text-sm font-medium text-white hover:bg-orange-700"
        onClick={() => {
          if (!username.trim()) {
            alert('Please enter a username');
            return;
          }

          const newViolation = {
            id: crypto.randomUUID(),
            username,
            targetPermalink: 'https://reddit.com',
            targetTitle: 'Manual dashboard report',
            severity: selectedSeverity as ViolationRecord['severity'],
            ruleLabel: selectedRule,
            countForRule: 1,
            recommendation:
              selectedSeverity === 'high'
                ? 'Temporary ban recommended'
                : 'Warning recommended',
            actionOutcome: 'Logged from dashboard',
            note,
            createdAt: new Date().toISOString(),
            modName: 'Moderator',
          };

          setLocalRecent([newViolation as ViolationRecord, ...recent]);
          setViolationCount((prev) => prev + 1);

          if (!trackedUsers.includes(username)) {
            setTrackedUsers((prev) => [...prev, username]);
          }
          
          setUsername('');
          setSelectedRule('Spam');
          setSelectedSeverity('medium');
          setNote('');

          setShowForm(false);
        }}
      >
        Submit Violation
      </button>
    </div>
  </div>
) : null}
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat
              label="Violations"
              value={(data?.totals.violations ?? 0) + violationCount}
            />
            <Stat
              label="Tracked users"
              value={Math.max(data?.totals.users ?? 0, trackedUsers.length)}
            />
            <Stat label="Active rules" value={rules.length} />
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[1fr_320px] lg:px-8">
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-zinc-950">
              Recent violations
            </h2>
            <span className="text-sm text-zinc-500">
              {lastUpdated ? `Updated ${lastUpdated}` : ''}
            </span>
          </div>

          {error ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          ) : null}

          {loading && recent.length === 0 ? (
            <EmptyState label="Loading RuleLadder activity" />
          ) : null}

          {!loading && recent.length === 0 ? (
            <EmptyState label="No violations logged yet" />
          ) : null}

          <div className="space-y-3">
            {recent.map((record) => (
              <RecentViolation key={record.id} record={record} />
            ))}
          </div>
        </div>

        <aside className="space-y-5">
          <section className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm">
            <h2 className="text-base font-semibold text-zinc-950">
              Repeat offenders
            </h2>
            <div className="mt-3 space-y-3">
              {topUsers.length === 0 ? (
                <div className="text-sm text-zinc-500">No users tracked</div>
              ) : null}
              {topUsers.map((user) => (
                <div
                  className="flex items-center justify-between gap-3 rounded-md bg-zinc-50 px-3 py-2"
                  key={user.username}
                >
                  <span className="min-w-0 truncate text-sm font-medium text-zinc-900">
                    u/{user.username}
                  </span>
                  <span className="rounded-full bg-zinc-900 px-2 py-0.5 text-xs font-semibold text-white">
                    {user.count}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm">
            <h2 className="text-base font-semibold text-zinc-950">
              Rules by volume
            </h2>
            <div className="mt-3 space-y-3">
              {topRules.length === 0 ? (
                <div className="text-sm text-zinc-500">No rule activity</div>
              ) : null}
              {topRules.map((rule) => (
                <div
                  className="flex items-center justify-between gap-3 rounded-md bg-zinc-50 px-3 py-2"
                  key={rule.rule}
                >
                  <span className="min-w-0 truncate text-sm font-medium text-zinc-900">
                    {rule.label}
                  </span>
                  <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-semibold text-orange-800">
                    {rule.count}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm">
            <h2 className="text-base font-semibold text-zinc-950">
              Escalation thresholds
            </h2>
            <dl className="mt-3 space-y-2 text-sm text-zinc-700">
              <div className="flex justify-between gap-3">
                <dt>Final warning</dt>
                <dd className="font-semibold text-zinc-950">
                  {data?.thresholds.finalWarningThreshold ?? 2}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>Temporary ban</dt>
                <dd className="font-semibold text-zinc-950">
                  {data?.thresholds.tempBanThreshold ?? 3}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>Long ban review</dt>
                <dd className="font-semibold text-zinc-950">
                  {data?.thresholds.longBanThreshold ?? 4}
                </dd>
              </div>
            </dl>
          </section>
        </aside>
      </section>
    </main>
  );
};

