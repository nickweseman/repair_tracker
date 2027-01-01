// Text search across every vehicle. Pure and read-only.

import { evaluateFuelLog, type VehicleBundleData } from '../src/model/index.ts';

export interface SearchRow {
  id: string;
  type: 'service' | 'watch' | 'maintenance' | 'fuel';
  title: string;
  date: string | null;
  status: string | null;
  amount: number | null;
  text: string;
}

export interface SearchOptions {
  query: string;
  after?: string;
  before?: string;
  limit: number;
}

const join = (...parts: Array<string | null | undefined | false>) =>
  parts.filter((p): p is string => Boolean(p)).join(' · ');

function rowsOf(data: VehicleBundleData): SearchRow[] {
  const { id: vid, name } = data.vehicle;
  return [
    ...data.serviceEntries.map((e): SearchRow => ({
      id: e.id,
      type: 'service',
      title: e.task,
      date: e.serviceDate,
      status: null,
      amount: e.costCents === null ? null : e.costCents / 100,
      text: join(name, e.shop, e.mileage !== null && `${e.mileage} miles`, e.comments),
    })),
    ...data.watchItems.map((w): SearchRow => ({
      id: w.id,
      type: 'watch',
      title: w.title,
      date: w.firstNotedDate,
      status: w.status,
      amount: null,
      text: join(name, `${w.severity} severity`, w.notes),
    })),
    ...data.rules.map((r): SearchRow => ({
      id: `${vid}:${r.id}`,
      type: 'maintenance',
      title: r.label,
      date: null,
      status: r.enabled ? null : 'off',
      amount: null,
      text: join(name, r.description, r.officialSource),
    })),
    ...evaluateFuelLog(data.fuelEntries).rows.map(({ entry, mpg }): SearchRow => ({
      id: entry.id,
      type: 'fuel',
      title: `Fuel fill-up, ${entry.gallons} gallons`,
      date: entry.fillDate,
      status: entry.partialFill ? 'partial fill' : null,
      amount: null,
      text: join(name, `${entry.odometer} miles`, mpg !== null && `${mpg} mpg`, entry.notes),
    })),
  ];
}

/** Any word may match. More matching words first, then newest. `after` is inclusive, `before` is not. */
export function searchVehicles(bundles: VehicleBundleData[], opts: SearchOptions) {
  const words = opts.query.toLowerCase().split(/\s+/).filter(Boolean);
  const scored = bundles
    .flatMap(rowsOf)
    .filter((r) => !opts.after || (r.date !== null && r.date >= opts.after))
    .filter((r) => !opts.before || (r.date !== null && r.date < opts.before))
    .map((row) => {
      const hay =
        `${row.type} ${row.title} ${row.status ?? ''} ${row.date ?? ''} ${row.text}`.toLowerCase();
      return { row, hits: words.filter((w) => hay.includes(w)).length };
    })
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits || (b.row.date ?? '').localeCompare(a.row.date ?? ''));
  return {
    query: opts.query,
    count: scored.length,
    results: scored.slice(0, opts.limit).map((x) => x.row),
  };
}
