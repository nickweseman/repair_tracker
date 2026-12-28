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

interface MaintenanceDashboardProps {
  vehicle: Vehicle;
  rules: readonly MaintenanceRule[];
  serviceEntries: readonly ServiceEntry[];
  watchItems: readonly WatchItem[];
  onUpdateOdometer: (miles: number) => Promise<void>;
  onChangeSchedule: (schedule: DrivingSchedule) => Promise<void>;
  onLogForRule: (rule: MaintenanceRule) => void;
  onEditEntry: (entry: ServiceEntry) => void;
}

type FilterMode = 'all' | 'attention' | 'ok' | 'unknown';

function statusBadge(ev: MaintenanceEvaluation): { label: string; classes: string } {
  if (ev.status === 'overdue') {
    const reasons: string[] = [];
    if (ev.milesRemaining !== null && ev.milesRemaining <= 0) {
      reasons.push(`${Math.abs(ev.milesRemaining).toLocaleString()} mi over`);
    }
    if (ev.daysRemaining !== null && ev.daysRemaining <= 0) {
      reasons.push(`${formatDurationDays(ev.daysRemaining)} over`);
    }
    return {
      label: reasons.length ? `Overdue (${reasons.join(' · ')})` : 'Overdue',
      classes: 'bg-red-100 text-red-800 border-red-200',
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
      label: reasons.length ? `Due Soon (${reasons.join(' · ')})` : 'Due Soon',
      classes: 'bg-amber-100 text-amber-900 border-amber-200',
    };
  }
  if (ev.status === 'unknown') {
    return {
      label: 'No Record Yet',
      classes: 'bg-slate-100 text-slate-700 border-slate-200',
    };
  }
  return {
    label: 'Up to Date',
    classes: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  };
}

function accentBorder(status: MaintenanceEvaluation['status']): string {
  switch (status) {
    case 'overdue':
      return 'border-l-4 border-l-red-500';
    case 'due_soon':
      return 'border-l-4 border-l-amber-500';
    case 'unknown':
      return 'border-l-4 border-l-slate-300';
    case 'ok':
      return 'border-l-4 border-l-emerald-500';
  }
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
      {/* Vehicle Summary & Controls */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Current Odometer
            </div>
            {editingOdometer ? (
              <form onSubmit={handleOdometerSubmit} className="mt-1 flex items-center gap-2">
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={odometerInput}
                  onChange={(e) => setOdometerInput(e.target.value)}
                  className="w-36 rounded-lg border border-blue-400 px-3 py-1.5 text-base font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  autoFocus
                />
                <button
                  type="submit"
                  disabled={odometerSaving}
                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOdometerInput(String(vehicle.currentOdometer));
                    setEditingOdometer(false);
                  }}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <div className="mt-0.5 flex items-baseline gap-3">
                <span className="text-2xl font-bold tracking-tight text-slate-900">
                  {vehicle.currentOdometer.toLocaleString()} mi
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setOdometerInput(String(vehicle.currentOdometer));
                    setEditingOdometer(true);
                  }}
                  className="text-xs font-medium text-blue-600 hover:text-blue-800 hover:underline"
                >
                  Update
                </button>
                {vehicle.odometerUpdatedAt && (
                  <span className="text-xs text-slate-400">as of {vehicle.odometerUpdatedAt}</span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-col items-start gap-1.5 md:items-end">
            <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Official GM Schedule
            </span>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
              <button
                type="button"
                disabled={scheduleSaving}
                onClick={() => handleScheduleToggle('city')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  vehicle.drivingSchedule === 'city'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Short Trip / City
              </button>
              <button
                type="button"
                disabled={scheduleSaving}
                onClick={() => handleScheduleToggle('highway')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  vehicle.drivingSchedule === 'highway'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Long Trip / Highway
              </button>
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4">
          <div className="rounded-lg bg-red-50/80 px-3 py-2">
            <div className="text-xs font-medium text-red-700">Overdue</div>
            <div className="text-xl font-bold text-red-900">{overdueItems.length}</div>
          </div>
          <div className="rounded-lg bg-amber-50/80 px-3 py-2">
            <div className="text-xs font-medium text-amber-800">Due Soon</div>
            <div className="text-xl font-bold text-amber-900">{dueSoonItems.length}</div>
          </div>
          <div className="rounded-lg bg-emerald-50/80 px-3 py-2">
            <div className="text-xs font-medium text-emerald-700">Up to Date</div>
            <div className="text-xl font-bold text-emerald-900">{okItems.length}</div>
          </div>
          <div className="rounded-lg bg-indigo-50/80 px-3 py-2">
            <div className="text-xs font-medium text-indigo-700">Active Watch Items</div>
            <div className="text-xl font-bold text-indigo-900">{activeWatchItems.length}</div>
          </div>
        </div>
      </section>

      {/* Active Watch Items Banner (if any high/medium open items) */}
      {activeWatchItems.length > 0 && (
        <section className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-indigo-900">
              Active Watch Items &amp; Known Issues ({activeWatchItems.length})
            </h2>
          </div>
          <ul className="mt-3 space-y-2">
            {activeWatchItems.map((item) => (
              <li
                key={item.id}
                className="flex flex-col justify-between gap-1 rounded-lg border border-indigo-100 bg-white px-3.5 py-2.5 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-block h-2 w-2 rounded-full ${
                        item.severity === 'high'
                          ? 'bg-red-500'
                          : item.severity === 'medium'
                            ? 'bg-amber-500'
                            : 'bg-slate-400'
                      }`}
                    />
                    <span className="text-sm font-semibold text-slate-900">{item.title}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium uppercase text-slate-600">
                      {item.status}
                    </span>
                  </div>
                  {item.notes && <p className="mt-0.5 text-xs text-slate-600">{item.notes}</p>}
                </div>
                <span className="shrink-0 text-xs text-slate-400">Since {item.firstNotedDate}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Official Maintenance Schedule */}
      <section>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Official Maintenance Schedule ({evaluations.length} items)
            </h2>
            <p className="text-xs text-slate-500">
              Evaluated by mileage and elapsed time (whichever comes first) for the {vehicle.year}{' '}
              {vehicle.make} {vehicle.model}
              {vehicle.engine ? ` (${vehicle.engine})` : ''}.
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
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  filter === key
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          {filteredEvaluations.map((ev) => {
            const badge = statusBadge(ev);
            return (
              <article
                key={ev.rule.id}
                className={`flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs ${accentBorder(ev.status)}`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{ev.rule.label}</h3>
                      <p className="text-xs text-slate-500">
                        {formatInterval(ev.intervalMiles, ev.intervalMonths)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.classes}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  {ev.rule.description && (
                    <p className="mt-2 text-xs text-slate-600">{ev.rule.description}</p>
                  )}

                  <dl className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs">
                    <div>
                      <dt className="text-slate-500">Last Done</dt>
                      <dd className="font-semibold text-slate-900">
                        {ev.lastServiceDate ? ev.lastServiceDate : 'Never recorded'}
                        {ev.lastServiceMileage !== null && (
                          <span className="block font-normal text-slate-500">
                            @ {formatMiles(ev.lastServiceMileage)}
                          </span>
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Next Due</dt>
                      <dd className="font-semibold text-slate-900">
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

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <span
                    className="truncate text-[11px] text-slate-400"
                    title={ev.rule.officialSource}
                  >
                    {ev.rule.officialSource}
                  </span>
                  <button
                    type="button"
                    onClick={() => onLogForRule(ev.rule)}
                    className="shrink-0 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                  >
                    Log Service
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Recent Service Entries */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            Recent Service &amp; Repair Entries ({serviceEntries.length} total)
          </h2>
          <span className="text-xs text-slate-400">Click any entry to edit</span>
        </div>

        {recentEntries.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            No service entries recorded yet. Click &ldquo;+ Log Repair&rdquo; above or import your
            history JSON.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {recentEntries.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  onClick={() => onEditEntry(entry)}
                  className="flex w-full flex-col gap-1 py-3 text-left transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">{entry.task}</span>
                      {entry.shop && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                          {entry.shop}
                        </span>
                      )}
                    </div>
                    {entry.comments && (
                      <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{entry.comments}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-3 text-xs text-slate-600">
                    <span>
                      {entry.serviceDate}
                      {entry.dateEstimated ? ' (est)' : ''}
                    </span>
                    <span className="w-20 text-right">
                      {formatMiles(entry.mileage)}
                      {entry.mileageEstimated ? '*' : ''}
                    </span>
                    <span className="w-16 text-right font-medium text-slate-900">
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
