import type {
  AnyImportBundle,
  DrivingSchedule,
  FuelEntry,
  MaintenanceRule,
  ServiceEntry,
  Vehicle,
  WatchItem,
} from '../model/index.ts';

export interface AppState {
  vehicles: Vehicle[];
  activeVehicleId: string | null;
  vehicle: Vehicle | null;
  rules: MaintenanceRule[];
  serviceEntries: ServiceEntry[];
  watchItems: WatchItem[];
  fuelEntries: FuelEntry[];
}

export interface CreateServiceInput {
  vehicleId?: string;
  categoryKey: string | null;
  task: string;
  serviceDate: string;
  dateEstimated?: boolean;
  mileage: number | null;
  mileageEstimated?: boolean;
  costCents: number | null;
  shop: string;
  comments: string;
}

export interface PatchVehicleInput {
  vehicleId?: string;
  name?: string;
  currentOdometer?: number;
  odometerUpdatedAt?: string | null;
  drivingSchedule?: DrivingSchedule;
  vin?: string;
  purchaseInfo?: string;
}

async function apiRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  const method = (init?.method ?? 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    headers.set('X-Requested-With', 'XMLHttpRequest');
    if (init?.body && !headers.has('content-type')) {
      headers.set('content-type', 'application/json');
    }
  }

  const res = await fetch(url, { ...init, headers });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    const msg =
      (data as { error?: { message?: string } } | null)?.error?.message ??
      `Request failed (HTTP ${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export function fetchState(vehicleId?: string | null): Promise<AppState> {
  const qs = vehicleId ? `?vehicleId=${encodeURIComponent(vehicleId)}` : '';
  return apiRequest<AppState>(`/api/state${qs}`);
}

export function initializeVehicle(input?: {
  currentOdometer?: number;
  drivingSchedule?: DrivingSchedule;
}): Promise<AppState> {
  return apiRequest<AppState>('/api/state', {
    method: 'POST',
    body: JSON.stringify(input ?? {}),
  });
}

export function updateVehicle(input: PatchVehicleInput): Promise<{ vehicle: Vehicle }> {
  return apiRequest<{ vehicle: Vehicle }>('/api/vehicle', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function createServiceEntry(
  input: CreateServiceInput,
): Promise<{ entry: ServiceEntry; currentOdometer: number }> {
  return apiRequest<{ entry: ServiceEntry; currentOdometer: number }>('/api/services', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateServiceEntry(
  id: string,
  input: Partial<CreateServiceInput>,
): Promise<{ entry: ServiceEntry }> {
  return apiRequest<{ entry: ServiceEntry }>(`/api/services/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function deleteServiceEntry(id: string): Promise<{ deleted: boolean; id: string }> {
  return apiRequest<{ deleted: boolean; id: string }>(`/api/services/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export interface CreateWatchInput {
  vehicleId?: string;
  title: string;
  severity: WatchItem['severity'];
  status: WatchItem['status'];
  notes: string;
  firstNotedDate: string;
}

export interface PatchWatchInput {
  title?: string;
  severity?: WatchItem['severity'];
  status?: WatchItem['status'];
  notes?: string;
  resolvedDate?: string | null;
}

export interface CreateFuelInput {
  vehicleId?: string;
  fillDate: string;
  gallons: number;
  prevOdometer: number | null;
  odometer: number;
  partialFill: boolean;
  notes: string;
}

export function createWatchItem(input: CreateWatchInput): Promise<{ item: WatchItem }> {
  return apiRequest<{ item: WatchItem }>('/api/watch', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateWatchItem(id: string, input: PatchWatchInput): Promise<{ item: WatchItem }> {
  return apiRequest<{ item: WatchItem }>(`/api/watch/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function deleteWatchItem(id: string): Promise<{ deleted: boolean; id: string }> {
  return apiRequest<{ deleted: boolean; id: string }>(`/api/watch/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function createFuelEntry(
  input: CreateFuelInput,
): Promise<{ entry: FuelEntry; currentOdometer: number }> {
  return apiRequest<{ entry: FuelEntry; currentOdometer: number }>('/api/fuel', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function deleteFuelEntry(id: string): Promise<{ deleted: boolean; id: string }> {
  return apiRequest<{ deleted: boolean; id: string }>(`/api/fuel/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function importJsonBundle(
  bundle: unknown,
): Promise<{ imported: boolean; counts: Record<string, number>; state: AppState }> {
  return apiRequest<{ imported: boolean; counts: Record<string, number>; state: AppState }>(
    '/api/import',
    {
      method: 'POST',
      body: JSON.stringify(bundle),
    },
  );
}

export function exportJsonBundle(): Promise<AnyImportBundle> {
  return apiRequest<AnyImportBundle>('/api/export');
}
