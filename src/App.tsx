import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  evaluateAllRules,
  type DrivingSchedule,
  type MaintenanceRule,
  type ServiceEntry,
} from './model/index.ts';
import {
  createFuelEntry,
  createServiceEntry,
  createWatchItem,
  deleteFuelEntry,
  deleteServiceEntry,
  deleteWatchItem,
  exportJsonBundle,
  fetchState,
  importJsonBundle,
  initializeVehicle,
  updateServiceEntry,
  updateVehicle,
  updateWatchItem,
  type AppState,
  type CreateFuelInput,
  type CreateServiceInput,
  type CreateWatchInput,
  type PatchWatchInput,
} from './lib/api.ts';
import { todayIsoLocal } from './lib/format.ts';
import { MaintenanceDashboard } from './components/MaintenanceDashboard.tsx';
import { ServiceHistoryTab } from './components/ServiceHistoryTab.tsx';
import { WatchItemsTab } from './components/WatchItemsTab.tsx';
import { FuelMpgTab } from './components/FuelMpgTab.tsx';
import { ServiceEntryModal } from './components/ServiceEntryModal.tsx';

type TabKey = 'dashboard' | 'history' | 'watch' | 'fuel';

const SELECTED_VEHICLE_STORAGE_KEY = 'repair_tracker_vehicle_id';

function readSavedVehicleId(): string | null {
  try {
    return window.localStorage.getItem(SELECTED_VEHICLE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveVehicleId(id: string | null) {
  try {
    if (id) window.localStorage.setItem(SELECTED_VEHICLE_STORAGE_KEY, id);
  } catch {
    // ignore storage errors
  }
}

export function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [loading, setLoading] = useState(true);
  const [switchingVehicle, setSwitchingVehicle] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');

  const [modalOpen, setModalOpen] = useState(false);
  const [modalCategoryKey, setModalCategoryKey] = useState<string | null>(null);
  const [modalTask, setModalTask] = useState('');
  const [editingEntry, setEditingEntry] = useState<ServiceEntry | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadState = useCallback(async (vehicleId?: string | null) => {
    setLoading(true);
    setError(null);
    try {
      const targetId = vehicleId !== undefined ? vehicleId : readSavedVehicleId();
      const data = await fetchState(targetId);
      setState(data);
      if (data.activeVehicleId) saveVehicleId(data.activeVehicleId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach database API');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  async function handleSelectVehicle(nextVehicleId: string) {
    if (!nextVehicleId || nextVehicleId === state?.activeVehicleId) return;
    setSwitchingVehicle(true);
    setError(null);
    setNotice(null);
    try {
      const data = await fetchState(nextVehicleId);
      setState(data);
      saveVehicleId(data.activeVehicleId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to switch vehicle');
    } finally {
      setSwitchingVehicle(false);
    }
  }

  const overdueCount = useMemo(() => {
    if (!state?.vehicle) return 0;
    return evaluateAllRules(
      state.rules,
      state.serviceEntries,
      state.vehicle.currentOdometer,
      todayIsoLocal(),
      state.vehicle.drivingSchedule,
    ).filter((e) => e.status === 'overdue').length;
  }, [state]);

  const activeWatchCount = useMemo(
    () => (state?.watchItems ?? []).filter((w) => w.status !== 'resolved').length,
    [state],
  );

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
      const { entry, currentOdometer } = await createServiceEntry({
        ...input,
        vehicleId: state?.vehicle?.id,
      });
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
    setNotice('Service entry deleted.');
  }

  async function handleCreateWatch(input: CreateWatchInput) {
    const { item } = await createWatchItem({ ...input, vehicleId: state?.vehicle?.id });
    setState((prev) => (prev ? { ...prev, watchItems: [item, ...prev.watchItems] } : prev));
    setNotice(`Added watch item "${item.title}".`);
  }

  async function handleUpdateWatch(id: string, input: PatchWatchInput) {
    const { item } = await updateWatchItem(id, input);
    setState((prev) =>
      prev
        ? { ...prev, watchItems: prev.watchItems.map((w) => (w.id === item.id ? item : w)) }
        : prev,
    );
    setNotice(`Updated "${item.title}".`);
  }

  async function handleDeleteWatch(id: string) {
    await deleteWatchItem(id);
    setState((prev) =>
      prev ? { ...prev, watchItems: prev.watchItems.filter((w) => w.id !== id) } : prev,
    );
    setNotice('Watch item deleted.');
  }

  async function handleAddFuel(input: CreateFuelInput) {
    const { entry, currentOdometer } = await createFuelEntry({
      ...input,
      vehicleId: state?.vehicle?.id,
    });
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
                      ? entry.fillDate
                      : prev.vehicle.odometerUpdatedAt,
                }
              : null,
            fuelEntries: [entry, ...prev.fuelEntries],
          }
        : prev,
    );
    setNotice(`Logged fill-up on ${entry.fillDate}.`);
  }

  async function handleDeleteFuel(id: string) {
    await deleteFuelEntry(id);
    setState((prev) =>
      prev ? { ...prev, fuelEntries: prev.fuelEntries.filter((f) => f.id !== id) } : prev,
    );
    setNotice('Fill-up deleted.');
  }

  async function handleUpdateOdometer(miles: number) {
    const { vehicle } = await updateVehicle({
      vehicleId: state?.vehicle?.id,
      currentOdometer: miles,
    });
    setState((prev) =>
      prev
        ? {
            ...prev,
            vehicle,
            vehicles: prev.vehicles.map((v) => (v.id === vehicle.id ? vehicle : v)),
          }
        : prev,
    );
    setNotice(`Odometer updated to ${miles.toLocaleString()} mi.`);
  }

  async function handleChangeSchedule(drivingSchedule: DrivingSchedule) {
    const { vehicle } = await updateVehicle({
      vehicleId: state?.vehicle?.id,
      drivingSchedule,
    });
    setState((prev) =>
      prev
        ? {
            ...prev,
            vehicle,
            vehicles: prev.vehicles.map((v) => (v.id === vehicle.id ? vehicle : v)),
          }
        : prev,
    );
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
      if (res.state.activeVehicleId) saveVehicleId(res.state.activeVehicleId);
      setNotice(
        `Imported ${res.counts.vehicles ?? 1} vehicle${(res.counts.vehicles ?? 1) === 1 ? '' : 's'}: ${res.counts.serviceEntries} service entries, ${res.counts.watchItems} watch items, and ${res.counts.fuelEntries} fuel logs.`,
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
            {state && state.vehicles.length > 1 && state.vehicle ? (
              <div className="flex items-center gap-2">
                <label htmlFor="vehicle-switcher" className="sr-only">
                  Select vehicle
                </label>
                <select
                  id="vehicle-switcher"
                  value={state.activeVehicleId ?? state.vehicle.id}
                  disabled={switchingVehicle}
                  onChange={(e) => void handleSelectVehicle(e.target.value)}
                  className="max-w-full truncate rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-base font-bold tracking-tight text-slate-900 shadow-2xs focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 sm:text-lg"
                >
                  {state.vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <h1 className="truncate text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                {state?.vehicle?.name ?? 'Repair Tracker'}
              </h1>
            )}
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {state?.vehicle
                ? `${state.vehicle.engine} · Official Maintenance & Repair Log`
                : 'Vehicle Maintenance & Repair Tracker'}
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

        {state?.vehicle && (
          <nav
            aria-label="Primary sections"
            className="mx-auto flex max-w-5xl gap-1 overflow-x-auto border-t border-slate-100 px-4 sm:px-6"
          >
            {(
              [
                ['dashboard', 'Dashboard', overdueCount > 0 ? `${overdueCount} due` : null, true],
                ['history', 'Service History', String(state.serviceEntries.length), false],
                [
                  'watch',
                  'Watch Items',
                  activeWatchCount > 0 ? String(activeWatchCount) : null,
                  false,
                ],
                ['fuel', 'Fuel / MPG', String(state.fuelEntries.length), false],
              ] as const
            ).map(([key, label, badge, isAlert]) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className={`flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition sm:text-sm ${
                    active
                      ? 'border-blue-600 text-blue-700'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>{label}</span>
                  {badge && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                        isAlert
                          ? 'bg-red-100 text-red-700'
                          : active
                            ? 'bg-blue-100 text-blue-700'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        )}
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
        ) : activeTab === 'dashboard' ? (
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
        ) : activeTab === 'history' ? (
          <ServiceHistoryTab
            rules={state.rules}
            serviceEntries={state.serviceEntries}
            onAddEntry={() => openNewEntry()}
            onEditEntry={(entry) => openEditEntry(entry)}
          />
        ) : activeTab === 'watch' ? (
          <WatchItemsTab
            watchItems={state.watchItems}
            onCreate={handleCreateWatch}
            onUpdate={handleUpdateWatch}
            onDelete={handleDeleteWatch}
          />
        ) : (
          <FuelMpgTab
            vehicle={state.vehicle}
            fuelEntries={state.fuelEntries}
            onAddFuel={handleAddFuel}
            onDeleteFuel={handleDeleteFuel}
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
