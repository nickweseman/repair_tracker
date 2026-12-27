import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import type { DrivingSchedule, MaintenanceRule, ServiceEntry } from './model/index.ts';
import {
  createServiceEntry,
  deleteServiceEntry,
  exportJsonBundle,
  fetchState,
  importJsonBundle,
  initializeVehicle,
  updateServiceEntry,
  updateVehicle,
  type AppState,
  type CreateServiceInput,
} from './lib/api.ts';
import { MaintenanceDashboard } from './components/MaintenanceDashboard.tsx';
import { ServiceEntryModal } from './components/ServiceEntryModal.tsx';

export function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalCategoryKey, setModalCategoryKey] = useState<string | null>(null);
  const [modalTask, setModalTask] = useState('');
  const [editingEntry, setEditingEntry] = useState<ServiceEntry | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadState = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchState();
      setState(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach database API');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  function openNewEntry(rule?: MaintenanceRule) {
    setEditingEntry(null);
    setModalCategoryKey(rule?.categoryKey ?? null);
    setModalTask(rule?.label ?? '');
    setModalOpen(true);
  }

  function openEditEntry(entry: ServiceEntry) {
    setEditingEntry(entry);
    setModalCategoryKey(entry.categoryKey);
    setModalTask(entry.task);
    setModalOpen(true);
  }

  async function handleSaveEntry(input: CreateServiceInput, editingId?: string) {
    if (editingId) {
      const { entry } = await updateServiceEntry(editingId, input);
      setState((prev) =>
        prev
          ? {
              ...prev,
              serviceEntries: prev.serviceEntries
                .map((e) => (e.id === entry.id ? entry : e))
                .sort((a, b) => b.serviceDate.localeCompare(a.serviceDate)),
            }
          : prev,
      );
      setNotice(`Updated "${entry.task}".`);
    } else {
      const { entry, currentOdometer } = await createServiceEntry(input);
      setState((prev) =>
        prev
          ? {
              ...prev,
              vehicle: prev.vehicle
                ? {
                    ...prev.vehicle,
                    currentOdometer,
                    odometerUpdatedAt:
                      currentOdometer > prev.vehicle.currentOdometer
                        ? entry.serviceDate
                        : prev.vehicle.odometerUpdatedAt,
                  }
                : null,
              serviceEntries: [entry, ...prev.serviceEntries].sort((a, b) =>
                b.serviceDate.localeCompare(a.serviceDate),
              ),
            }
          : prev,
      );
      setNotice(`Logged "${entry.task}".`);
    }
  }

  async function handleDeleteEntry(id: string) {
    await deleteServiceEntry(id);
    setState((prev) =>
      prev ? { ...prev, serviceEntries: prev.serviceEntries.filter((e) => e.id !== id) } : prev,
    );
    setNotice('Entry deleted.');
  }

  async function handleUpdateOdometer(miles: number) {
    const { vehicle } = await updateVehicle({ currentOdometer: miles });
    setState((prev) => (prev ? { ...prev, vehicle } : prev));
    setNotice(`Odometer updated to ${miles.toLocaleString()} mi.`);
  }

  async function handleChangeSchedule(drivingSchedule: DrivingSchedule) {
    const { vehicle } = await updateVehicle({ drivingSchedule });
    setState((prev) => (prev ? { ...prev, vehicle } : prev));
  }

  async function handleStartFresh() {
    setError(null);
    try {
      const next = await initializeVehicle({ drivingSchedule: 'city' });
      setState(next);
      setNotice('Initialized 2001 Chevrolet Cavalier with 14 official maintenance rules.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initialize vehicle');
    }
  }

  async function handleImportFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setNotice(null);
    try {
      const raw = JSON.parse(await file.text()) as unknown;
      const res = await importJsonBundle(raw);
      setState(res.state);
      setNotice(
        `Imported ${res.counts.serviceEntries} service entries, ${res.counts.watchItems} watch items, and ${res.counts.fuelEntries} fuel logs.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import JSON file');
    }
  }

  async function handleExport() {
    setError(null);
    try {
      const bundle = await exportJsonBundle();
      const blob = new Blob([JSON.stringify(bundle, null, 2) + '\n'], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `repair-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export backup');
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
              {state?.vehicle?.name ?? 'Repair Tracker'}
            </h1>
            <p className="truncate text-xs text-slate-500">
              {state?.vehicle
                ? `${state.vehicle.engine} · Official Maintenance & Repair Log`
                : '2001 Chevrolet Cavalier 2.2L OHV'}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:text-sm"
            >
              Import JSON
            </button>
            {state?.vehicle && (
              <>
                <button
                  type="button"
                  onClick={handleExport}
                  className="hidden rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 sm:inline-block"
                >
                  Export
                </button>
                <button
                  type="button"
                  onClick={() => openNewEntry()}
                  className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 sm:text-sm"
                >
                  + Log Repair
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6">
        {error && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadState()}
              className="ml-3 rounded-lg bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-900 hover:bg-red-200"
            >
              Retry
            </button>
          </div>
        )}

        {notice && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="ml-3 text-xs font-medium text-emerald-700 hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading vehicle maintenance data...
          </div>
        ) : !state?.vehicle ? (
          <section className="rounded-xl border border-slate-200 bg-white p-6 text-center shadow-xs sm:p-8">
            <h2 className="text-lg font-bold text-slate-900">
              Welcome to Your 2001 Cavalier Repair Tracker
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600">
              Your D1 database is connected and ready. Import your existing JSON backup file to
              populate all historical repairs, watch items, and fuel logs, or start fresh with the
              14 official 2001 Chevrolet Cavalier 2.2L OHV intervals.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-700"
              >
                Import History JSON
              </button>
              <button
                type="button"
                onClick={() => void handleStartFresh()}
                className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Start Fresh (Empty Log)
              </button>
            </div>
          </section>
        ) : (
          <MaintenanceDashboard
            vehicle={state.vehicle}
            rules={state.rules}
            serviceEntries={state.serviceEntries}
            watchItems={state.watchItems}
            onUpdateOdometer={handleUpdateOdometer}
            onChangeSchedule={handleChangeSchedule}
            onLogForRule={(rule) => openNewEntry(rule)}
            onEditEntry={(entry) => openEditEntry(entry)}
          />
        )}
      </main>

      <footer className="no-print border-t border-slate-200 bg-white px-4 py-3 text-center text-xs text-slate-400">
        Build {__BUILD_SHA__}
      </footer>

      {state?.vehicle && (
        <ServiceEntryModal
          open={modalOpen}
          rules={state.rules}
          currentOdometer={state.vehicle.currentOdometer}
          initialCategoryKey={modalCategoryKey}
          initialTask={modalTask}
          editingEntry={editingEntry}
          onClose={() => setModalOpen(false)}
          onSave={handleSaveEntry}
          onDelete={handleDeleteEntry}
        />
      )}
    </div>
  );
}
