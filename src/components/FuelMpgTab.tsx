import { useMemo, useState, type FormEvent } from 'react';
import { evaluateFuelLog, type FuelEntry, type Vehicle } from '../model/index.ts';
import type { CreateFuelInput } from '../lib/api.ts';
import { todayIsoLocal } from '../lib/format.ts';

interface FuelMpgTabProps {
  vehicle: Vehicle;
  fuelEntries: readonly FuelEntry[];
  onAddFuel: (input: CreateFuelInput) => Promise<void>;
  onDeleteFuel: (id: string) => Promise<void>;
}

export function FuelMpgTab({ vehicle, fuelEntries, onAddFuel, onDeleteFuel }: FuelMpgTabProps) {
  const { rows, summary } = useMemo(() => evaluateFuelLog(fuelEntries), [fuelEntries]);

  const latestOdom = rows[0]?.entry.odometer ?? vehicle.currentOdometer;

  const [showAdd, setShowAdd] = useState(false);
  const [fillDate, setFillDate] = useState(todayIsoLocal());
  const [gallonsText, setGallonsText] = useState('');
  const [prevOdomText, setPrevOdomText] = useState(latestOdom > 0 ? String(latestOdom) : '');
  const [odomText, setOdomText] = useState('');
  const [partialFill, setPartialFill] = useState(false);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Chart data (oldest -> newest valid MPG points)
  const chartPoints = useMemo(() => {
    return [...rows]
      .reverse()
      .filter((r) => r.mpg !== null && r.mpg > 5 && r.mpg < 80)
      .map((r) => ({
        date: r.entry.fillDate,
        mpg: r.mpg!,
        odometer: r.entry.odometer,
      }));
  }, [rows]);

  const previewMpg = useMemo(() => {
    const g = Number(gallonsText);
    const p = Number(prevOdomText);
    const o = Number(odomText);
    if (!Number.isFinite(g) || g <= 0 || !Number.isFinite(p) || !Number.isFinite(o) || o <= p) {
      return null;
    }
    return Math.round(((o - p) / g) * 10) / 10;
  }, [gallonsText, prevOdomText, odomText]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const gallons = Number(gallonsText);
    const odometer = Number(odomText.replace(/,/g, ''));
    const prevOdometer = prevOdomText.trim() !== '' ? Number(prevOdomText.replace(/,/g, '')) : null;

    if (!Number.isFinite(gallons) || gallons <= 0) {
      setError('Enter a valid positive number of gallons.');
      return;
    }
    if (!Number.isInteger(odometer) || odometer < 0) {
      setError('Enter a valid whole odometer reading.');
      return;
    }
    if (prevOdometer !== null && (!Number.isInteger(prevOdometer) || prevOdometer < 0)) {
      setError('Previous odometer must be a valid whole number.');
      return;
    }

    setSaving(true);
    try {
      await onAddFuel({
        fillDate,
        gallons,
        prevOdometer,
        odometer,
        partialFill,
        notes: notes.trim(),
      });
      setGallonsText('');
      setPrevOdomText(String(odometer));
      setOdomText('');
      setPartialFill(false);
      setNotes('');
      setShowAdd(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log fill-up.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string, date: string) {
    if (!window.confirm(`Delete fill-up from ${date}?`)) return;
    await onDeleteFuel(id);
  }

  // Auto-scaled SVG chart geometry
  const W = 720;
  const H = 210;
  const PAD_L = 38;
  const PAD_R = 16;
  const PAD_T = 16;
  const PAD_B = 26;
  const allVals = [
    ...chartPoints.map((p) => p.mpg),
    vehicle.epaCity ?? 21,
    vehicle.epaHighway ?? 29,
    vehicle.epaCombined ?? 24,
  ];
  const minY = Math.max(10, Math.floor((Math.min(...allVals) - 2) / 5) * 5);
  const maxY = Math.min(60, Math.ceil((Math.max(...allVals) + 2) / 5) * 5);
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;
  const yTicks: number[] = [];
  for (let t = minY; t <= maxY; t += 5) yTicks.push(t);

  const yFor = (val: number) => {
    const clamped = Math.max(minY, Math.min(maxY, val));
    return PAD_T + plotH - ((clamped - minY) / Math.max(1, maxY - minY)) * plotH;
  };
  const xFor = (idx: number, total: number) =>
    total <= 1 ? PAD_L + plotW / 2 : PAD_L + (idx / (total - 1)) * plotW;

  const polylinePoints = chartPoints
    .map((pt, idx) => `${xFor(idx, chartPoints.length).toFixed(1)},${yFor(pt.mpg).toFixed(1)}`)
    .join(' ');
  const areaPoints =
    chartPoints.length >= 2
      ? `${xFor(0, chartPoints.length).toFixed(1)},${(PAD_T + plotH).toFixed(1)} ${polylinePoints} ${xFor(chartPoints.length - 1, chartPoints.length).toFixed(1)},${(PAD_T + plotH).toFixed(1)}`
      : '';

  return (
    <div className="space-y-4">
      {/* Summary & Quick Add */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold tracking-tight text-slate-900">
              Fuel Economy &amp; Fill-Up Log ({summary.totalFillUps} fill-ups)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              EPA {vehicle.year} {vehicle.model} ratings: {vehicle.epaCity ?? 21} City /{' '}
              {vehicle.epaHighway ?? 29} Hwy / {vehicle.epaCombined ?? 24} Combined MPG
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setPrevOdomText(latestOdom > 0 ? String(latestOdom) : '');
              setShowAdd((v) => !v);
            }}
            className="self-start rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-sky-600 sm:self-auto"
          >
            {showAdd ? 'Close Form' : '+ Log Fill-Up'}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl bg-sky-50/80 px-3.5 py-2.5 ring-1 ring-sky-200/70">
            <div className="text-xs font-medium text-sky-800">Overall Average</div>
            <div className="tabular-nums mt-0.5 text-xl font-bold text-slate-950">
              {summary.overallMpg !== null ? `${summary.overallMpg.toFixed(1)} MPG` : '—'}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 ring-1 ring-slate-200/70">
            <div className="text-xs font-medium text-slate-600">Recent 10 Fills</div>
            <div className="tabular-nums mt-0.5 text-xl font-bold text-slate-900">
              {summary.recentMpg !== null ? `${summary.recentMpg.toFixed(1)} MPG` : '—'}
            </div>
          </div>
          <div className="rounded-xl bg-emerald-50/80 px-3.5 py-2.5 ring-1 ring-emerald-200/70">
            <div className="text-xs font-medium text-emerald-800">Best Tank</div>
            <div className="tabular-nums mt-0.5 text-xl font-bold text-emerald-950">
              {summary.bestMpg !== null ? `${summary.bestMpg.toFixed(1)} MPG` : '—'}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 ring-1 ring-slate-200/70">
            <div className="text-xs font-medium text-slate-600">Tracked Miles</div>
            <div className="tabular-nums mt-0.5 text-xl font-bold text-slate-900">
              {summary.totalMiles.toLocaleString()} mi
            </div>
          </div>
        </div>

        {showAdd && (
          <form
            onSubmit={handleSubmit}
            className="mt-4 space-y-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Log Fuel Fill-Up</h3>
              {previewMpg !== null && !partialFill && (
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                  Est. {previewMpg.toFixed(1)} MPG
                </span>
              )}
            </div>
            {error && (
              <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <label htmlFor="fuel-date" className="block text-xs font-medium text-slate-700">
                  Date *
                </label>
                <input
                  id="fuel-date"
                  type="date"
                  required
                  value={fillDate}
                  onChange={(e) => setFillDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="fuel-gal" className="block text-xs font-medium text-slate-700">
                  Gallons *
                </label>
                <input
                  id="fuel-gal"
                  type="number"
                  inputMode="decimal"
                  step="0.001"
                  required
                  placeholder="9.250"
                  value={gallonsText}
                  onChange={(e) => setGallonsText(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="fuel-prev" className="block text-xs font-medium text-slate-700">
                  Prev Odometer
                </label>
                <input
                  id="fuel-prev"
                  type="number"
                  inputMode="numeric"
                  step={1}
                  value={prevOdomText}
                  onChange={(e) => setPrevOdomText(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="fuel-odom" className="block text-xs font-medium text-slate-700">
                  New Odometer *
                </label>
                <input
                  id="fuel-odom"
                  type="number"
                  inputMode="numeric"
                  step={1}
                  required
                  placeholder={latestOdom ? String(latestOdom + 250) : '135700'}
                  value={odomText}
                  onChange={(e) => setOdomText(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                />
              </div>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-1 items-center gap-4">
                <label className="flex items-center gap-1.5 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={partialFill}
                    onChange={(e) => setPartialFill(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Partial fill (not full tank)
                </label>
                <input
                  type="text"
                  placeholder="Optional notes..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Fill-Up'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* SVG MPG Trend Chart */}
      {chartPoints.length >= 2 && (
        <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold tracking-tight text-slate-900">MPG Trend</h3>
            <div className="flex items-center gap-4 text-[11px] text-slate-500">
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2 w-3 rounded-xs bg-sky-600" /> Actual MPG
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-3 border-t-2 border-dashed border-emerald-500" />{' '}
                EPA Hwy ({vehicle.epaHighway ?? 29})
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-3 border-t-2 border-dashed border-amber-500" />{' '}
                EPA Comb ({vehicle.epaCombined ?? 24})
              </span>
            </div>
          </div>

          <div className="mt-3 overflow-x-auto">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="h-52 w-full min-w-[480px]"
              role="img"
              aria-label="Fuel economy MPG trend chart"
            >
              <defs>
                <linearGradient id="mpgAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0284c7" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#0284c7" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {yTicks.map((tick) => (
                <g key={tick}>
                  <line
                    x1={PAD_L}
                    x2={W - PAD_R}
                    y1={yFor(tick)}
                    y2={yFor(tick)}
                    stroke="#e2e8f0"
                    strokeWidth="1"
                  />
                  <text
                    x={PAD_L - 8}
                    y={yFor(tick) + 3}
                    textAnchor="end"
                    fontSize="10"
                    fill="#64748b"
                  >
                    {tick}
                  </text>
                </g>
              ))}

              {/* EPA reference lines */}
              <line
                x1={PAD_L}
                x2={W - PAD_R}
                y1={yFor(vehicle.epaHighway ?? 29)}
                y2={yFor(vehicle.epaHighway ?? 29)}
                stroke="#10b981"
                strokeWidth="1.25"
                strokeDasharray="4 4"
              />
              <line
                x1={PAD_L}
                x2={W - PAD_R}
                y1={yFor(vehicle.epaCombined ?? 24)}
                y2={yFor(vehicle.epaCombined ?? 24)}
                stroke="#f59e0b"
                strokeWidth="1.25"
                strokeDasharray="4 4"
              />

              {areaPoints && <polygon fill="url(#mpgAreaGrad)" points={areaPoints} />}

              <polyline
                fill="none"
                stroke="#0284c7"
                strokeWidth="2.2"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={polylinePoints}
              />

              {/* Start / End date labels */}
              <text x={PAD_L} y={H - 6} fontSize="10" fill="#64748b">
                {chartPoints[0].date}
              </text>
              <text x={W - PAD_R} y={H - 6} textAnchor="end" fontSize="10" fill="#64748b">
                {chartPoints[chartPoints.length - 1].date}
              </text>
            </svg>
          </div>
        </section>
      )}

      {/* Fill-up table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs">
        {rows.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No fuel fill-ups logged yet.</div>
        ) : (
          <div className="max-h-[32rem] overflow-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-3 py-2.5 text-right">Odometer</th>
                  <th className="px-3 py-2.5 text-right">Miles</th>
                  <th className="px-3 py-2.5 text-right">Gallons</th>
                  <th className="px-3 py-2.5 text-right">MPG</th>
                  <th className="px-3 py-2.5">Notes</th>
                  <th className="px-3 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map(({ entry, milesDriven, mpg }) => (
                  <tr key={entry.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-2 font-medium text-slate-900">
                      {entry.fillDate}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right text-slate-700">
                      {entry.odometer.toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right text-slate-600">
                      {milesDriven !== null ? milesDriven.toLocaleString() : '—'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right text-slate-600">
                      {entry.gallons.toFixed(3)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right font-semibold text-slate-900">
                      {entry.partialFill ? (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-800">
                          Partial
                        </span>
                      ) : mpg !== null ? (
                        mpg.toFixed(1)
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="max-w-xs truncate px-3 py-2 text-slate-500" title={entry.notes}>
                      {entry.notes}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDelete(entry.id, entry.fillDate)}
                        className="text-red-600 hover:underline"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
