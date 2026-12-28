import { useMemo, useState } from 'react';
import type { MaintenanceRule, ServiceEntry } from '../model/index.ts';
import { formatCurrencyCents, formatMiles } from '../lib/format.ts';
import { IconPlus, IconSearch } from './Icons.tsx';

interface ServiceHistoryTabProps {
  rules: readonly MaintenanceRule[];
  serviceEntries: readonly ServiceEntry[];
  onAddEntry: () => void;
  onEditEntry: (entry: ServiceEntry) => void;
}

export function ServiceHistoryTab({
  rules,
  serviceEntries,
  onAddEntry,
  onEditEntry,
}: ServiceHistoryTabProps) {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [yearFilter, setYearFilter] = useState<string>('all');

  const ruleLabelByKey = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of rules) map.set(r.categoryKey, r.label);
    return map;
  }, [rules]);

  const years = useMemo(() => {
    const set = new Set<string>();
    for (const e of serviceEntries) {
      set.add(e.serviceDate.slice(0, 4));
    }
    return [...set].sort((a, b) => b.localeCompare(a));
  }, [serviceEntries]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return serviceEntries.filter((e) => {
      if (categoryFilter === 'unscheduled' && e.categoryKey !== null) return false;
      if (
        categoryFilter !== 'all' &&
        categoryFilter !== 'unscheduled' &&
        e.categoryKey !== categoryFilter
      ) {
        return false;
      }
      if (yearFilter !== 'all' && !e.serviceDate.startsWith(yearFilter)) return false;
      if (!q) return true;
      return (
        e.task.toLowerCase().includes(q) ||
        e.shop.toLowerCase().includes(q) ||
        e.comments.toLowerCase().includes(q) ||
        e.serviceDate.includes(q)
      );
    });
  }, [serviceEntries, query, categoryFilter, yearFilter]);

  const totalCostCents = useMemo(
    () => filtered.reduce((sum, e) => sum + (e.costCents ?? 0), 0),
    [filtered],
  );

  const hasFilters = query.trim() !== '' || categoryFilter !== 'all' || yearFilter !== 'all';

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold tracking-tight text-slate-900">
              Service &amp; Repair History ({filtered.length}
              {hasFilters ? ` of ${serviceEntries.length}` : ''})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Recorded spend in view:{' '}
              <span className="tabular-nums font-semibold text-slate-800">
                {formatCurrencyCents(totalCostCents)}
              </span>{' '}
              · Click any entry to edit or delete.
            </p>
          </div>
          <button
            type="button"
            onClick={onAddEntry}
            className="inline-flex items-center gap-1.5 self-start rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-sky-600 sm:self-auto"
          >
            <IconPlus className="h-3.5 w-3.5" />
            <span>Log Repair</span>
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="relative sm:col-span-6">
            <label htmlFor="history-search" className="sr-only">
              Search history
            </label>
            <IconSearch className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="history-search"
              type="search"
              placeholder="Search task, shop, part numbers, or notes..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50/50 py-2 pr-3 pl-9 text-sm text-slate-900 transition focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-4">
            <label htmlFor="history-category" className="sr-only">
              Filter by category
            </label>
            <select
              id="history-category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50/50 px-3 py-2 text-sm text-slate-900 transition focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
            >
              <option value="all">All Categories</option>
              <option value="unscheduled">General Repairs / Unscheduled</option>
              {rules.map((r) => (
                <option key={r.categoryKey} value={r.categoryKey}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="history-year" className="sr-only">
              Filter by year
            </label>
            <select
              id="history-year"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50/50 px-3 py-2 text-sm text-slate-900 transition focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
            >
              <option value="all">All Years</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        {hasFilters && (
          <div className="mt-2.5 flex justify-end">
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCategoryFilter('all');
                setYearFilter('all');
              }}
              className="text-xs font-semibold text-sky-700 hover:underline"
            >
              Clear filters
            </button>
          </div>
        )}
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No matching service entries found.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {filtered.map((entry) => {
              const catLabel = entry.categoryKey ? ruleLabelByKey.get(entry.categoryKey) : null;
              return (
                <li key={entry.id}>
                  <button
                    type="button"
                    onClick={() => onEditEntry(entry)}
                    className="flex w-full flex-col gap-2 px-4 py-3.5 text-left transition hover:bg-slate-50/90 sm:px-5"
                  >
                    <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-center">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">{entry.task}</span>
                        {catLabel && (
                          <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-800 ring-1 ring-sky-200/70">
                            {catLabel}
                          </span>
                        )}
                        {entry.shop && (
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                            {entry.shop}
                          </span>
                        )}
                      </div>
                      <div className="tabular-nums flex shrink-0 items-center gap-3 text-xs text-slate-600">
                        <span>
                          {entry.serviceDate}
                          {entry.dateEstimated && (
                            <span
                              className="ml-1 text-[10px] text-amber-700"
                              title="Estimated date"
                            >
                              (est)
                            </span>
                          )}
                        </span>
                        <span className="w-24 text-right">
                          {formatMiles(entry.mileage)}
                          {entry.mileageEstimated && (
                            <span
                              className="ml-0.5 text-[10px] text-amber-700"
                              title="Estimated mileage"
                            >
                              *
                            </span>
                          )}
                        </span>
                        <span className="w-16 text-right font-semibold text-slate-900">
                          {formatCurrencyCents(entry.costCents)}
                        </span>
                      </div>
                    </div>
                    {entry.comments && (
                      <p className="text-xs leading-relaxed text-slate-600">{entry.comments}</p>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
