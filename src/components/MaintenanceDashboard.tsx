import { useMemo, useState, type FormEvent } from 'react';
import {
  evaluateAllRules,
  type DrivingSchedule,
  type MaintenanceEvaluation,
  type MaintenanceRule,
  type ServiceEntry,
  type Vehicle,
  type WatchItem,
} from '../model/index.ts';
import {
  formatCurrencyCents,
  formatDurationDays,
  formatInterval,
  formatMiles,
  todayIsoLocal,
} from '../lib/format.ts';
import { IconAlertTriangle, IconCheckCircle, IconClock, IconWrench } from './Icons.tsx';

interface MaintenanceDashboardProps {
  vehicle: Vehicle;
  rules: readonly MaintenanceRule[];
  serviceEntries: readonly ServiceEntry[];
  watchItems: readonly WatchItem[];
  onUpdateOdometer: (miles: number) => Promise<void>;
  onChangeSchedule: (schedule: DrivingSchedule) => Promise<void>;
  onLogForRule: (rule: MaintenanceRule) => void;
  onEditEntry: (entry: ServiceEntry) => void;
  onOpenWatchTab?: () => void;
  onOpenHistoryTab?: () => void;
}

type FilterMode = 'all' | 'attention' | 'ok' | 'unknown';

function computeUsagePercent(ev: MaintenanceEvaluation): number | null {
  if (ev.status === 'unknown') return null;
  let pct = 0;
  let hasMetric = false;
  if (ev.intervalMiles && ev.milesSince !== null) {
    pct = Math.max(pct, (ev.milesSince / ev.intervalMiles) * 100);
    hasMetric = true;
  }
  if (ev.intervalMonths && ev.monthsSince !== null) {
    pct = Math.max(pct, (ev.monthsSince / ev.intervalMonths) * 100);
    hasMetric = true;
  }
  if (!hasMetric) return null;
  return Math.max(0, Math.min(100, Math.round(pct)));
}

function progressBarClasses(status: MaintenanceEvaluation['status']): string {
  switch (status) {
    case 'overdue':
      return 'bg-red-500';
    case 'due_soon':
      return 'bg-amber-500';
    case 'ok':
      return 'bg-emerald-500';
    case 'unknown':
      return 'bg-slate-300';
  }
}

function statusBadge(ev: MaintenanceEvaluation): {
  label: string;
  classes: string;
  kind: MaintenanceEvaluation['status'];
} {
  if (ev.status === 'overdue') {
    const reasons: string[] = [];
    if (ev.milesRemaining !== null && ev.milesRemaining <= 0) {
      reasons.push(`${Math.abs(ev.milesRemaining).toLocaleString()} mi over`);
    }
    if (ev.daysRemaining !== null && ev.daysRemaining <= 0) {
      reasons.push(`${formatDurationDays(ev.daysRemaining)} over`);
    }
    return {
      label: reasons.length ? `Overdue · ${reasons.join(' · ')}` : 'Overdue',
      classes: 'bg-red-50 text-red-700 ring-1 ring-red-200',
      kind: 'overdue',
    };
  }
  if (ev.status === 'due_soon') {
    const reasons: string[] = [];
    if (ev.milesRemaining !== null && ev.milesRemaining > 0) {
      reasons.push(`in ${ev.milesRemaining.toLocaleString()} mi`);
    }
    if (ev.daysRemaining !== null && ev.daysRemaining > 0) {
      reasons.push(`in ${formatDurationDays(ev.daysRemaining)}`);
    }
    return {
      label: reasons.length ? `Due Soon · ${reasons.join(' · ')}` : 'Due Soon',
      classes: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
      kind: 'due_soon',
    };
  }
  if (ev.status === 'unknown') {
    return {
      label: 'No Record Yet',
      classes: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
      kind: 'unknown',
    };
  }
  return {
    label: 'Up to Date',
    classes: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
    kind: 'ok',
  };
}

export function MaintenanceDashboard({
  vehicle,
  rules,
  serviceEntries,
  watchItems,
  onUpdateOdometer,
  onChangeSchedule,
  onLogForRule,
  onEditEntry,
  onOpenWatchTab,
  onOpenHistoryTab,
}: MaintenanceDashboardProps) {
  const today = todayIsoLocal();
  const [editingOdometer, setEditingOdometer] = useState(false);
  const [odometerInput, setOdometerInput] = useState(String(vehicle.currentOdometer));
  const [odometerSaving, setOdometerSaving] = useState(false);
  const [scheduleSaving, setScheduleSaving] = useState(false);
  const [filter, setFilter] = useState<FilterMode>('all');

  const evaluations = useMemo(
    () =>
      evaluateAllRules(
        rules,
        serviceEntries,
        vehicle.currentOdometer,
        today,
        vehicle.drivingSchedule,
      ),
    [rules, serviceEntries, vehicle.currentOdometer, today, vehicle.drivingSchedule],
  );

  const overdueItems = evaluations.filter((e) => e.status === 'overdue');
  const dueSoonItems = evaluations.filter((e) => e.status === 'due_soon');
  const okItems = evaluations.filter((e) => e.status === 'ok');
  const activeWatchItems = watchItems.filter((w) => w.status !== 'resolved');

  const filteredEvaluations = evaluations.filter((ev) => {
    if (filter === 'attention') return ev.status === 'overdue' || ev.status === 'due_soon';
    if (filter === 'ok') return ev.status === 'ok';
    if (filter === 'unknown') return ev.status === 'unknown';
    return true;
  });

  const recentEntries = serviceEntries.slice(0, 8);

  async function handleOdometerSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = Number(odometerInput.replace(/,/g, ''));
    if (!Number.isInteger(parsed) || parsed < 0) return;
    setOdometerSaving(true);
    try {
      await onUpdateOdometer(parsed);
      setEditingOdometer(false);
    } finally {
      setOdometerSaving(false);
    }
  }

  async function handleScheduleToggle(next: DrivingSchedule) {
    if (next === vehicle.drivingSchedule || scheduleSaving) return;
    setScheduleSaving(true);
    try {
      await onChangeSchedule(next);
    } finally {
      setScheduleSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Vehicle Instrument Card */}
      <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 p-5 text-white shadow-md ring-1 ring-slate-800 sm:p-6">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              Current Odometer
            </div>
            {editingOdometer ? (
              <form onSubmit={handleOdometerSubmit} className="mt-1.5 flex items-center gap-2">
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={odometerInput}
                  onChange={(e) => setOdometerInput(e.target.value)}
                  className="tabular-nums w-36 rounded-lg border border-sky-400 bg-slate-950 px-3 py-1.5 text-base font-semibold text-white focus:ring-2 focus:ring-sky-400/30 focus:outline-none"
                  autoFocus
                />
                <button
                  type="submit"
                  disabled={odometerSaving}
                  className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOdometerInput(String(vehicle.currentOdometer));
                    setEditingOdometer(false);
                  }}
                  className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-white/15"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <div className="mt-1 flex flex-wrap items-baseline gap-3">
                <span className="tabular-nums text-3xl font-bold tracking-tight text-white sm:text-4xl">
                  {vehicle.currentOdometer.toLocaleString()}
                  <span className="ml-1.5 text-base font-medium text-slate-400">mi</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setOdometerInput(String(vehicle.currentOdometer));
                    setEditingOdometer(true);
                  }}
                  className="rounded-md bg-white/10 px-2.5 py-1 text-xs font-medium text-sky-300 ring-1 ring-white/10 transition hover:bg-white/15 hover:text-sky-200"
                >
                  Update
                </button>
                {vehicle.odometerUpdatedAt && (
                  <span className="tabular-nums text-xs text-slate-400">
                    as of {vehicle.odometerUpdatedAt}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-col items-start gap-1.5 md:items-end">
            <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              Official GM Schedule
            </span>
            <div className="inline-flex rounded-xl bg-slate-950/70 p-1 ring-1 ring-white/10">
              <button
                type="button"
                disabled={scheduleSaving}
                onClick={() => handleScheduleToggle('city')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  vehicle.drivingSchedule === 'city'
                    ? 'bg-sky-500 text-slate-950 shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Short Trip / City
              </button>
              <button
                type="button"
                disabled={scheduleSaving}
                onClick={() => handleScheduleToggle('highway')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  vehicle.drivingSchedule === 'highway'
                    ? 'bg-sky-500 text-slate-950 shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Long Trip / Highway
              </button>
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2.5 border-t border-white/10 pt-5 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => setFilter('attention')}
            className="group rounded-xl bg-white/5 px-3.5 py-3 text-left ring-1 ring-white/10 transition hover:bg-red-500/15 hover:ring-red-400/40"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-red-300">Overdue</span>
              <span
                className={`h-2 w-2 rounded-full ${overdueItems.length > 0 ? 'bg-red-400' : 'bg-slate-600'}`}
              />
            </div>
            <div className="tabular-nums mt-1 text-2xl font-bold text-white">
              {overdueItems.length}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilter('attention')}
            className="group rounded-xl bg-white/5 px-3.5 py-3 text-left ring-1 ring-white/10 transition hover:bg-amber-500/15 hover:ring-amber-400/40"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-amber-300">Due Soon</span>
              <span
                className={`h-2 w-2 rounded-full ${dueSoonItems.length > 0 ? 'bg-amber-400' : 'bg-slate-600'}`}
              />
            </div>
            <div className="tabular-nums mt-1 text-2xl font-bold text-white">
              {dueSoonItems.length}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilter('ok')}
            className="group rounded-xl bg-white/5 px-3.5 py-3 text-left ring-1 ring-white/10 transition hover:bg-emerald-500/15 hover:ring-emerald-400/40"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-emerald-300">Up to Date</span>
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
            </div>
            <div className="tabular-nums mt-1 text-2xl font-bold text-white">{okItems.length}</div>
          </button>

          <button
            type="button"
            onClick={() => onOpenWatchTab?.()}
            className="group rounded-xl bg-white/5 px-3.5 py-3 text-left ring-1 ring-white/10 transition hover:bg-sky-500/15 hover:ring-sky-400/40"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-sky-300">Watch Items</span>
              <span
                className={`h-2 w-2 rounded-full ${activeWatchItems.length > 0 ? 'bg-sky-400' : 'bg-slate-600'}`}
              />
            </div>
            <div className="tabular-nums mt-1 text-2xl font-bold text-white">
              {activeWatchItems.length}
            </div>
          </button>
        </div>
      </section>

      {/* Active Watch Items Banner */}
      {activeWatchItems.length > 0 && (
        <section className="rounded-2xl border border-amber-200/80 bg-white p-4 shadow-xs sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <IconAlertTriangle className="h-4 w-4 text-amber-600" />
              <h2 className="text-xs font-bold tracking-wider text-slate-900 uppercase">
                Active Watch Items ({activeWatchItems.length})
              </h2>
            </div>
            {onOpenWatchTab && (
              <button
                type="button"
                onClick={onOpenWatchTab}
                className="text-xs font-semibold text-sky-700 hover:text-sky-900 hover:underline"
              >
                Manage →
              </button>
            )}
          </div>
          <ul className="mt-3 divide-y divide-slate-100">
            {activeWatchItems.map((item) => (
              <li
                key={item.id}
                className="flex flex-col justify-between gap-1 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                        item.severity === 'high'
                          ? 'bg-red-500'
                          : item.severity === 'medium'
                            ? 'bg-amber-500'
                            : 'bg-slate-400'
                      }`}
                    />
                    <span className="text-sm font-semibold text-slate-900">{item.title}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-slate-600 uppercase">
                      {item.status}
                    </span>
                  </div>
                  {item.notes && <p className="mt-0.5 text-xs text-slate-600">{item.notes}</p>}
                </div>
                <span className="tabular-nums shrink-0 text-xs text-slate-400">
                  Since {item.firstNotedDate}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Official Maintenance Schedule */}
      <section>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-base font-bold tracking-tight text-slate-900">
              Official Maintenance Schedule
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Evaluated by mileage and elapsed time (whichever comes first) · {vehicle.year}{' '}
              {vehicle.make} {vehicle.model}
              {vehicle.engine ? ` (${vehicle.engine})` : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', `All (${evaluations.length})`],
                ['attention', `Needs Attention (${overdueItems.length + dueSoonItems.length})`],
                ['ok', `Up to Date (${okItems.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  filter === key
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3.5 grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {filteredEvaluations.map((ev) => {
            const badge = statusBadge(ev);
            const usagePct = computeUsagePercent(ev);
            return (
              <article
                key={ev.rule.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs transition hover:border-slate-300 hover:shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900">{ev.rule.label}</h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatInterval(ev.intervalMiles, ev.intervalMonths)}
                      </p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.classes}`}
                    >
                      {badge.kind === 'overdue' && <IconAlertTriangle className="h-3 w-3" />}
                      {badge.kind === 'due_soon' && <IconClock className="h-3 w-3" />}
                      {badge.kind === 'ok' && <IconCheckCircle className="h-3 w-3" />}
                      <span>{badge.label}</span>
                    </span>
                  </div>

                  {usagePct !== null && (
                    <div className="mt-3">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full transition-all ${progressBarClasses(ev.status)}`}
                          style={{ width: `${Math.max(4, usagePct)}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {ev.rule.description && (
                    <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
                      {ev.rule.description}
                    </p>
                  )}

                  <dl className="mt-3 grid grid-cols-2 gap-2.5 rounded-xl bg-slate-50/90 p-2.5 text-xs ring-1 ring-slate-100">
                    <div>
                      <dt className="text-[11px] font-medium text-slate-500">Last Done</dt>
                      <dd className="tabular-nums mt-0.5 font-semibold text-slate-900">
                        {ev.lastServiceDate ? ev.lastServiceDate : 'Never recorded'}
                        {ev.lastServiceMileage !== null && (
                          <span className="block font-normal text-slate-500">
                            @ {formatMiles(ev.lastServiceMileage)}
                          </span>
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-medium text-slate-500">Next Due</dt>
                      <dd className="tabular-nums mt-0.5 font-semibold text-slate-900">
                        {ev.nextDueDate ? ev.nextDueDate : '—'}
                        {ev.nextDueMileage !== null && (
                          <span className="block font-normal text-slate-500">
                            @ {formatMiles(ev.nextDueMileage)}
                          </span>
                        )}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <span
                    className="truncate text-[11px] text-slate-400"
                    title={ev.rule.officialSource}
                  >
                    {ev.rule.officialSource}
                  </span>
                  <button
                    type="button"
                    onClick={() => onLogForRule(ev.rule)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-600"
                  >
                    <IconWrench className="h-3 w-3" />
                    <span>Log Service</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Recent Service Entries */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold tracking-tight text-slate-900">
              Recent Service Activity
            </h2>
            <p className="text-xs text-slate-500">
              {serviceEntries.length} total entries · Click any row to edit
            </p>
          </div>
          {onOpenHistoryTab && serviceEntries.length > recentEntries.length && (
            <button
              type="button"
              onClick={onOpenHistoryTab}
              className="text-xs font-semibold text-sky-700 hover:text-sky-900 hover:underline"
            >
              View all →
            </button>
          )}
        </div>

        {recentEntries.length === 0 ? (
          <p className="mt-4 rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">
            No service entries recorded yet. Click &ldquo;Log Repair&rdquo; above or import your
            history JSON.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {recentEntries.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  onClick={() => onEditEntry(entry)}
                  className="-mx-2 flex w-[calc(100%+1rem)] flex-col gap-1 rounded-xl px-2 py-3 text-left transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">{entry.task}</span>
                      {entry.shop && (
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                          {entry.shop}
                        </span>
                      )}
                    </div>
                    {entry.comments && (
                      <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{entry.comments}</p>
                    )}
                  </div>
                  <div className="tabular-nums flex shrink-0 items-center gap-3 text-xs text-slate-600">
                    <span>
                      {entry.serviceDate}
                      {entry.dateEstimated ? ' (est)' : ''}
                    </span>
                    <span className="w-20 text-right">
                      {formatMiles(entry.mileage)}
                      {entry.mileageEstimated ? '*' : ''}
                    </span>
                    <span className="w-16 text-right font-semibold text-slate-900">
                      {formatCurrencyCents(entry.costCents)}
                    </span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
