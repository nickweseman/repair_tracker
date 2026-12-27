import { useEffect, useState } from 'react';
import { CAVALIER_2001_OHV_RULES } from './model/schedule.ts';

interface HealthPayload {
  ok: boolean;
  db: string;
  vehicleCount: number;
  authMode: string;
  timestamp: string;
}

export function App() {
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/health')
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as HealthPayload;
      })
      .then((data) => {
        if (!cancelled) {
          setHealth(data);
          setHealthError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setHealthError(err instanceof Error ? err.message : 'Unable to reach API');
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">Repair Tracker</h1>
            <p className="text-sm text-slate-500">
              2001 Chevrolet Cavalier 2.2L OHV — Maintenance &amp; Repair Log
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              health?.ok
                ? 'bg-emerald-100 text-emerald-800'
                : healthError
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-slate-100 text-slate-600'
            }`}
          >
            {health?.ok
              ? `D1 Connected (${health.vehicleCount} vehicle${health.vehicleCount === 1 ? '' : 's'})`
              : healthError
                ? `API Offline (${healthError})`
                : 'Checking API...'}
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6">
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-base font-semibold text-slate-900">
            Phase 0 Foundation Ready ({CAVALIER_2001_OHV_RULES.length} Official Maintenance Rules)
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            D1 database schema, Cloudflare Access middleware, and official 2001 Chevrolet Cavalier
            2.2L OHV maintenance interval calculations are initialized. Phase 1 will add the
            interactive maintenance dashboard and quick-entry forms.
          </p>
        </section>
      </main>

      <footer className="no-print border-t border-slate-200 bg-white px-4 py-3 text-center text-xs text-slate-400">
        Build {__BUILD_SHA__}
      </footer>
    </div>
  );
}
