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
import {
  IconAlertTriangle,
  IconCar,
  IconChevronDown,
  IconDownload,
  IconFuel,
  IconGauge,
  IconHistory,
  IconPlus,
  IconUpload,
  IconX,
} from './components/Icons.tsx';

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
      <header className="sticky top-0 z-30 shadow-xs">
        <div className="bg-slate-950 text-white">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400 ring-1 ring-sky-400/30">
                <IconCar className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                {state && state.vehicles.length > 1 && state.vehicle ? (
                  <div className="relative inline-flex max-w-full items-center">
                    <label htmlFor="vehicle-switcher" className="sr-only">
                      Select vehicle
                    </label>
                    <select
                      id="vehicle-switcher"
                      value={state.activeVehicleId ?? state.vehicle.id}
                      disabled={switchingVehicle}
                      onChange={(e) => void handleSelectVehicle(e.target.value)}
                      className="max-w-full appearance-none truncate rounded-lg bg-slate-900 py-1 pr-8 pl-2.5 text-sm font-semibold tracking-tight text-white ring-1 ring-white/15 transition hover:bg-slate-800 hover:ring-white/25 focus:ring-2 focus:ring-sky-400 focus:outline-none disabled:opacity-60 sm:text-base"
                    >
                      {state.vehicles.map((v) => (
                        <option key={v.id} value={v.id} className="bg-slate-900 text-white">
                          {v.name}
                        </option>
                      ))}
                    </select>
                    <IconChevronDown className="pointer-events-none absolute right-2 h-4 w-4 text-slate-400" />
                  </div>
                ) : (
                  <h1 className="truncate text-base font-semibold tracking-tight text-white sm:text-lg">
                    {state?.vehicle?.name ?? 'Repair Tracker'}
                  </h1>
                )}
                <p className="mt-0.5 truncate text-xs text-slate-400">
                  {state?.vehicle
                    ? `${state.vehicle.engine} · Official Maintenance Log`
                    : 'Vehicle Maintenance & Repair Tracker'}
                </p>
              </div>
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
                title="Import JSON backup"
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/5 px-2.5 py-2 text-xs font-medium text-slate-200 ring-1 ring-white/10 transition hover:bg-white/10 hover:text-white sm:px-3"
              >
                <IconUpload className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Import</span>
              </button>
              {state?.vehicle && (
                <>
                  <button
                    type="button"
                    onClick={handleExport}
                    title="Export JSON backup"
                    className="hidden items-center gap-1.5 rounded-lg bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 ring-1 ring-white/10 transition hover:bg-white/10 hover:text-white sm:inline-flex"
                  >
                    <IconDownload className="h-3.5 w-3.5" />
                    <span>Export</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openNewEntry()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-slate-950 shadow-xs transition hover:bg-sky-400 active:scale-[0.99] sm:px-3.5 sm:text-sm"
                  >
                    <IconPlus className="h-4 w-4" />
                    <span>Log Repair</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {state?.vehicle && (
          <div className="border-b border-slate-200/90 bg-white/95 backdrop-blur-sm">
            <nav
              aria-label="Primary sections"
              className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-4 sm:px-6"
            >
              {(
                [
                  [
                    'dashboard',
                    'Dashboard',
                    IconGauge,
                    overdueCount > 0 ? `${overdueCount} due` : null,
                    true,
                  ],
                  [
                    'history',
                    'Service History',
                    IconHistory,
                    String(state.serviceEntries.length),
                    false,
                  ],
                  [
                    'watch',
                    'Watch Items',
                    IconAlertTriangle,
                    activeWatchCount > 0 ? String(activeWatchCount) : null,
                    false,
                  ],
                  ['fuel', 'Fuel / MPG', IconFuel, String(state.fuelEntries.length), false],
                ] as const
              ).map(([key, label, Icon, badge, isAlert]) => {
                const active = activeTab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveTab(key)}
                    className={`flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-xs font-semibold transition sm:px-3.5 sm:text-sm ${
                      active
                        ? 'border-sky-600 text-slate-900'
                        : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${active ? 'text-sky-600' : 'text-slate-400'}`} />
                    <span>{label}</span>
                    {badge && (
                      <span
                        className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                          isAlert
                            ? 'bg-red-100 text-red-700'
                            : active
                              ? 'bg-sky-100 text-sky-800'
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
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6">
        {error && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 shadow-2xs">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadState()}
              className="ml-3 rounded-lg bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-900 transition hover:bg-red-200"
            >
              Retry
            </button>
          </div>
        )}

        {notice && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900 shadow-2xs">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss notice"
              className="ml-3 rounded-md p-1 text-emerald-700 transition hover:bg-emerald-100"
            >
              <IconX className="h-4 w-4" />
            </button>
          </div>
        )}

        {loading ? (
          <div className="space-y-4">
            <div className="h-40 animate-pulse rounded-2xl bg-slate-200/80" />
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="h-36 animate-pulse rounded-xl bg-slate-200/70" />
              <div className="h-36 animate-pulse rounded-xl bg-slate-200/70" />
            </div>
          </div>
        ) : !state?.vehicle ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs sm:p-10">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-sky-600 ring-1 ring-sky-200">
              <IconCar className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">Welcome to Repair Tracker</h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600">
              Your D1 database is connected and ready. Import your existing JSON backup file to
              populate all historical repairs, watch items, and fuel logs, or start fresh with the
              official maintenance schedule.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800"
              >
                <IconUpload className="h-4 w-4" />
                <span>Import History JSON</span>
              </button>
              <button
                type="button"
                onClick={() => void handleStartFresh()}
                className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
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
            onOpenWatchTab={() => setActiveTab('watch')}
            onOpenHistoryTab={() => setActiveTab('history')}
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

      <footer className="no-print border-t border-slate-200/80 bg-white/70 px-4 py-3 text-center text-xs text-slate-400">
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
