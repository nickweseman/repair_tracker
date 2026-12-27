-- Initial schema for Vehicle Maintenance & Repair Tracker (Cloudflare D1 / SQLite)

CREATE TABLE IF NOT EXISTS vehicles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  year INTEGER NOT NULL,
  make TEXT NOT NULL,
  model TEXT NOT NULL,
  engine TEXT NOT NULL DEFAULT '',
  vin TEXT NOT NULL DEFAULT '',
  purchase_info TEXT NOT NULL DEFAULT '',
  current_odometer INTEGER NOT NULL DEFAULT 0,
  odometer_updated_at TEXT,
  driving_schedule TEXT NOT NULL DEFAULT 'city' CHECK (driving_schedule IN ('city', 'highway')),
  epa_city REAL,
  epa_highway REAL,
  epa_combined REAL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS maintenance_rules (
  id TEXT PRIMARY KEY,
  vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  category_key TEXT NOT NULL,
  label TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  city_interval_miles INTEGER,
  city_interval_months INTEGER,
  highway_interval_miles INTEGER,
  highway_interval_months INTEGER,
  official_source TEXT NOT NULL DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE(vehicle_id, category_key)
);

CREATE TABLE IF NOT EXISTS service_entries (
  id TEXT PRIMARY KEY,
  vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  category_key TEXT,
  task TEXT NOT NULL,
  service_date TEXT NOT NULL,
  date_estimated INTEGER NOT NULL DEFAULT 0,
  mileage INTEGER,
  mileage_estimated INTEGER NOT NULL DEFAULT 0,
  cost_cents INTEGER,
  shop TEXT NOT NULL DEFAULT '',
  comments TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_service_entries_vehicle_date
  ON service_entries(vehicle_id, service_date DESC);

CREATE INDEX IF NOT EXISTS idx_service_entries_vehicle_category
  ON service_entries(vehicle_id, category_key);

CREATE TABLE IF NOT EXISTS watch_items (
  id TEXT PRIMARY KEY,
  vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('high', 'medium', 'low')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'monitoring', 'resolved')),
  notes TEXT NOT NULL DEFAULT '',
  first_noted_date TEXT NOT NULL,
  resolved_date TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_watch_items_vehicle_status
  ON watch_items(vehicle_id, status);

CREATE TABLE IF NOT EXISTS fuel_entries (
  id TEXT PRIMARY KEY,
  vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  fill_date TEXT NOT NULL,
  gallons REAL NOT NULL,
  prev_odometer INTEGER,
  odometer INTEGER NOT NULL,
  partial_fill INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_fuel_entries_vehicle_date
  ON fuel_entries(vehicle_id, fill_date DESC);
