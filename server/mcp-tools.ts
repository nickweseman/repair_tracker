// MCP tool definitions and D1 handlers for Repair Tracker.
// Read tools require `cars:read`; write tools require `cars:write`.

import type { D1Database } from '@cloudflare/workers-types';
import {
  evaluateAllRules,
  evaluateFuelLog,
  type DrivingSchedule,
  type Vehicle,
  type WatchSeverity,
  type WatchStatus,
} from '../src/model/index.ts';
import { getVehicleBundleData, listVehicles } from './db.ts';
import { SCOPE_READ, SCOPE_WRITE, type McpScope } from './mcp-auth.ts';
import { searchVehicles } from './search.ts';

export interface McpToolDef {
  name: string;
  scope: McpScope;
  description: string;
  inputSchema: Record<string, unknown>;
}

export const TOOL_DEFS: McpToolDef[] = [
  {
    name: 'list_vehicles',
    scope: SCOPE_READ,
    description:
      'List all tracked vehicles with their ID, name, year, make, model, engine, current odometer, and driving schedule.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'get_maintenance_summary',
    scope: SCOPE_READ,
    description:
      'Get a vehicle maintenance summary: official recommended intervals, overdue/due-soon/ok statuses with miles & months remaining, and open watch item count.',
    inputSchema: {
      type: 'object',
      properties: {
        vehicleId: {
          type: 'string',
          description:
            'Vehicle ID (e.g. "cavalier-2001", "equinox-2016") or partial name match (e.g. "equinox"). Defaults to the primary vehicle if omitted.',
        },
        statusFilter: {
          type: 'string',
          enum: ['all', 'overdue', 'due_soon', 'needs_attention', 'ok', 'unknown'],
          description: 'Filter maintenance items by status (default "all").',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'list_service_history',
    scope: SCOPE_READ,
    description:
      'Search and filter service/repair history entries for a vehicle, with total cost summary.',
    inputSchema: {
      type: 'object',
      properties: {
        vehicleId: {
          type: 'string',
          description: 'Vehicle ID or partial name match. Defaults to primary vehicle if omitted.',
        },
        categoryKey: {
          type: 'string',
          description: 'Optional maintenance category key filter (e.g. "oil_change", "brakes").',
        },
        year: {
          type: 'integer',
          description: 'Optional 4-digit year filter (e.g. 2026).',
        },
        query: {
          type: 'string',
          description: 'Optional keyword search across task, shop, and comments.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 200,
          description: 'Maximum entries to return (default 50).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'list_watch_items',
    scope: SCOPE_READ,
    description: 'List ongoing watch items (leaks, noises, mechanic advisories) for a vehicle.',
    inputSchema: {
      type: 'object',
      properties: {
        vehicleId: {
          type: 'string',
          description: 'Vehicle ID or partial name match. Defaults to primary vehicle if omitted.',
        },
        status: {
          type: 'string',
          enum: ['all', 'open', 'monitoring', 'resolved'],
          description: 'Filter by watch item status (default "all").',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_fuel_summary',
    scope: SCOPE_READ,
    description:
      'Get fuel economy summary (overall MPG, recent 10-fillup MPG, EPA comparison) and recent fill-ups for a vehicle.',
    inputSchema: {
      type: 'object',
      properties: {
        vehicleId: {
          type: 'string',
          description: 'Vehicle ID or partial name match. Defaults to primary vehicle if omitted.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          description: 'Number of recent fill-ups to include (default 20).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'list_maintenance_rules',
    scope: SCOPE_READ,
    description:
      'List all configured official manufacturer maintenance interval rules for a vehicle.',
    inputSchema: {
      type: 'object',
      properties: {
        vehicleId: {
          type: 'string',
          description: 'Vehicle ID or partial name match. Defaults to primary vehicle if omitted.',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'search_vehicles',
    scope: SCOPE_READ,
    description:
      'Search by words across every vehicle at once: service and repair history, watch items, maintenance rules and all fuel fill-ups.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description:
            'Words from a task, shop, note, vehicle, rule or fill-up. Any word may match; best matches first.',
        },
        after: { type: 'string', description: 'Only records on or after this date (YYYY-MM-DD).' },
        before: { type: 'string', description: 'Only records before this date (YYYY-MM-DD).' },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          description: 'Max results (default 20).',
        },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_odometer',
    scope: SCOPE_WRITE,
    description:
      'Update a vehicle current odometer reading (and optionally odometerUpdatedAt date or drivingSchedule).',
    inputSchema: {
      type: 'object',
      properties: {
        vehicleId: {
          type: 'string',
          description: 'Vehicle ID or partial name match (required when multiple vehicles exist).',
        },
        currentOdometer: {
          type: 'integer',
          minimum: 0,
          description: 'New odometer reading in miles.',
        },
        odometerUpdatedAt: {
          type: 'string',
          description: 'YYYY-MM-DD date of reading (defaults to today).',
        },
        drivingSchedule: {
          type: 'string',
          enum: ['city', 'highway'],
          description: 'Optional updated driving schedule.',
        },
      },
      required: ['currentOdometer'],
      additionalProperties: false,
    },
  },
  {
    name: 'log_service_entry',
    scope: SCOPE_WRITE,
    description:
      'Log a new maintenance or repair entry for a vehicle. Automatically advances currentOdometer if mileage is higher.',
    inputSchema: {
      type: 'object',
      properties: {
        vehicleId: {
          type: 'string',
          description: 'Vehicle ID or partial name match.',
        },
        task: {
          type: 'string',
          description: 'Short description of the repair or maintenance performed.',
        },
        serviceDate: {
          type: 'string',
          description: 'YYYY-MM-DD date of service (defaults to today).',
        },
        categoryKey: {
          type: 'string',
          description:
            'Optional maintenance rule categoryKey (e.g. "oil_change", "tire_rotation", "cabin_air_filter").',
        },
        mileage: {
          type: 'integer',
          minimum: 0,
          description: 'Odometer mileage when service was performed.',
        },
        costDollars: {
          type: 'number',
          minimum: 0,
          description: 'Total cost in USD (e.g. 64.50).',
        },
        shop: {
          type: 'string',
          description: 'Shop name or "DIY".',
        },
        comments: {
          type: 'string',
          description: 'Additional notes or parts details.',
        },
      },
      required: ['task'],
      additionalProperties: false,
    },
  },
  {
    name: 'upsert_watch_item',
    scope: SCOPE_WRITE,
    description: 'Create a new watch item or update an existing one (when id is provided).',
    inputSchema: {
      type: 'object',
      properties: {
        vehicleId: {
          type: 'string',
          description: 'Vehicle ID or partial name match.',
        },
        id: {
          type: 'string',
          description: 'Existing watch item ID to update; omit to create a new watch item.',
        },
        title: {
          type: 'string',
          description: 'Short title of the issue to watch.',
        },
        severity: {
          type: 'string',
          enum: ['high', 'medium', 'low'],
          description: 'Severity level (default "medium").',
        },
        status: {
          type: 'string',
          enum: ['open', 'monitoring', 'resolved'],
          description: 'Current status (default "open").',
        },
        notes: {
          type: 'string',
          description: 'Detailed notes or symptoms.',
        },
        firstNotedDate: {
          type: 'string',
          description: 'YYYY-MM-DD date first noticed (defaults to today for new items).',
        },
        resolvedDate: {
          type: 'string',
          description: 'YYYY-MM-DD date resolved (auto-set to today if status is "resolved").',
        },
      },
      required: ['title'],
      additionalProperties: false,
    },
  },
  {
    name: 'log_fuel_entry',
    scope: SCOPE_WRITE,
    description: 'Log a fuel fill-up for a vehicle.',
    inputSchema: {
      type: 'object',
      properties: {
        vehicleId: {
          type: 'string',
          description: 'Vehicle ID or partial name match.',
        },
        fillDate: {
          type: 'string',
          description: 'YYYY-MM-DD date of fill-up (defaults to today).',
        },
        gallons: {
          type: 'number',
          exclusiveMinimum: 0,
          description: 'Gallons pumped.',
        },
        odometer: {
          type: 'integer',
          minimum: 0,
          description: 'Odometer reading at fill-up.',
        },
        prevOdometer: {
          type: 'integer',
          minimum: 0,
          description: 'Optional previous odometer reading.',
        },
        partialFill: {
          type: 'boolean',
          description: 'Whether this was a partial fill (default false).',
        },
        notes: {
          type: 'string',
          description: 'Optional notes.',
        },
      },
      required: ['gallons', 'odometer'],
      additionalProperties: false,
    },
  },
];

export const TOOL_BY_NAME = new Map<string, McpToolDef>(TOOL_DEFS.map((t) => [t.name, t]));

async function resolveVehicle(
  db: D1Database,
  vehicleIdArg: unknown,
  requireExplicitIfMultiple = false,
): Promise<{ vehicle: Vehicle; allVehicles: Vehicle[] }> {
  const allVehicles = await listVehicles(db);
  if (allVehicles.length === 0) {
    throw new Error('No vehicles found in database.');
  }
  const raw = typeof vehicleIdArg === 'string' ? vehicleIdArg.trim() : '';
  if (!raw) {
    if (requireExplicitIfMultiple && allVehicles.length > 1) {
      const ids = allVehicles.map((v) => `${v.id} (${v.name})`).join(', ');
      throw new Error(`Multiple vehicles exist; specify vehicleId: ${ids}`);
    }
    return { vehicle: allVehicles[0], allVehicles };
  }

  const lower = raw.toLowerCase();
  const exact = allVehicles.find((v) => v.id.toLowerCase() === lower);
  if (exact) return { vehicle: exact, allVehicles };

  const partial = allVehicles.filter(
    (v) =>
      v.id.toLowerCase().includes(lower) ||
      v.name.toLowerCase().includes(lower) ||
      v.model.toLowerCase().includes(lower),
  );
  if (partial.length === 1) return { vehicle: partial[0], allVehicles };

  const ids = allVehicles.map((v) => `${v.id} (${v.name})`).join(', ');
  throw new Error(`Could not uniquely match vehicle "${raw}". Available: ${ids}`);
}

function isoDate(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    return raw.trim();
  }
  return fallback;
}

export async function callTool(
  name: string,
  args: Record<string, unknown>,
  db: D1Database,
  opts: { now?: () => Date } = {},
): Promise<unknown> {
  const nowDate = (opts.now ?? (() => new Date()))();
  const nowIso = nowDate.toISOString();
  const today = nowIso.slice(0, 10);

  if (name === 'list_vehicles') {
    const vehicles = await listVehicles(db);
    return {
      count: vehicles.length,
      vehicles: vehicles.map((v) => ({
        id: v.id,
        name: v.name,
        year: v.year,
        make: v.make,
        model: v.model,
        engine: v.engine,
        currentOdometer: v.currentOdometer,
        odometerUpdatedAt: v.odometerUpdatedAt,
        drivingSchedule: v.drivingSchedule,
        epaCity: v.epaCity,
        epaHighway: v.epaHighway,
        epaCombined: v.epaCombined,
      })),
    };
  }

  if (name === 'get_maintenance_summary') {
    const { vehicle, allVehicles } = await resolveVehicle(db, args.vehicleId, false);
    const data = await getVehicleBundleData(db, vehicle);
    const statuses = evaluateAllRules(
      data.rules,
      data.serviceEntries,
      vehicle.currentOdometer,
      today,
      vehicle.drivingSchedule,
    );
    const filter = typeof args.statusFilter === 'string' ? args.statusFilter : 'all';
    const filtered = statuses.filter((s) => {
      if (filter === 'all') return true;
      if (filter === 'needs_attention') return s.status === 'overdue' || s.status === 'due_soon';
      return s.status === filter;
    });
    const openWatch = data.watchItems.filter((w) => w.status !== 'resolved');

    return {
      availableVehicles: allVehicles.map((v) => ({ id: v.id, name: v.name })),
      vehicle: {
        id: vehicle.id,
        name: vehicle.name,
        engine: vehicle.engine,
        currentOdometer: vehicle.currentOdometer,
        odometerUpdatedAt: vehicle.odometerUpdatedAt,
        drivingSchedule: vehicle.drivingSchedule,
      },
      asOfDate: today,
      counts: {
        overdue: statuses.filter((s) => s.status === 'overdue').length,
        dueSoon: statuses.filter((s) => s.status === 'due_soon').length,
        ok: statuses.filter((s) => s.status === 'ok').length,
        unknown: statuses.filter((s) => s.status === 'unknown').length,
        openWatchItems: openWatch.length,
      },
      items: filtered.map((s) => ({
        categoryKey: s.rule.categoryKey,
        label: s.rule.label,
        status: s.status,
        dueReason: s.dueReason,
        intervalMiles: s.intervalMiles,
        intervalMonths: s.intervalMonths,
        lastServiceDate: s.lastServiceDate,
        lastServiceMileage: s.lastServiceMileage,
        lastServiceTask: s.lastServiceTask,
        milesRemaining: s.milesRemaining,
        daysRemaining: s.daysRemaining,
        nextDueMileage: s.nextDueMileage,
        nextDueDate: s.nextDueDate,
        officialSource: s.rule.officialSource,
      })),
    };
  }

  if (name === 'list_service_history') {
    const { vehicle } = await resolveVehicle(db, args.vehicleId, false);
    const data = await getVehicleBundleData(db, vehicle);
    const categoryKey =
      typeof args.categoryKey === 'string' && args.categoryKey.trim()
        ? args.categoryKey.trim()
        : null;
    const year = typeof args.year === 'number' && Number.isInteger(args.year) ? args.year : null;
    const query =
      typeof args.query === 'string' && args.query.trim() ? args.query.trim().toLowerCase() : null;
    const limit =
      typeof args.limit === 'number' && args.limit >= 1 && args.limit <= 200
        ? Math.floor(args.limit)
        : 50;

    const matched = data.serviceEntries.filter((e) => {
      if (categoryKey && e.categoryKey !== categoryKey) return false;
      if (year && !e.serviceDate.startsWith(`${year}-`)) return false;
      if (query) {
        const hay = `${e.task} ${e.shop} ${e.comments} ${e.categoryKey ?? ''}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    const totalCostCents = matched.reduce((sum, e) => sum + (e.costCents ?? 0), 0);
    return {
      vehicleId: vehicle.id,
      vehicleName: vehicle.name,
      totalMatched: matched.length,
      returned: Math.min(matched.length, limit),
      totalCostDollars: Number((totalCostCents / 100).toFixed(2)),
      entries: matched.slice(0, limit).map((e) => ({
        id: e.id,
        serviceDate: e.serviceDate,
        dateEstimated: e.dateEstimated,
        mileage: e.mileage,
        mileageEstimated: e.mileageEstimated,
        categoryKey: e.categoryKey,
        task: e.task,
        costDollars: e.costCents !== null ? Number((e.costCents / 100).toFixed(2)) : null,
        shop: e.shop,
        comments: e.comments,
      })),
    };
  }

  if (name === 'list_watch_items') {
    const { vehicle } = await resolveVehicle(db, args.vehicleId, false);
    const data = await getVehicleBundleData(db, vehicle);
    const status = typeof args.status === 'string' ? args.status : 'all';
    const items = data.watchItems.filter((w) => (status === 'all' ? true : w.status === status));
    return {
      vehicleId: vehicle.id,
      vehicleName: vehicle.name,
      count: items.length,
      items,
    };
  }

  if (name === 'get_fuel_summary') {
    const { vehicle } = await resolveVehicle(db, args.vehicleId, false);
    const data = await getVehicleBundleData(db, vehicle);
    const { rows, summary } = evaluateFuelLog(data.fuelEntries);
    const limit =
      typeof args.limit === 'number' && args.limit >= 1 && args.limit <= 100
        ? Math.floor(args.limit)
        : 20;
    return {
      vehicleId: vehicle.id,
      vehicleName: vehicle.name,
      epa: {
        city: vehicle.epaCity,
        highway: vehicle.epaHighway,
        combined: vehicle.epaCombined,
      },
      summary,
      recentFillups: rows.slice(0, limit).map((r) => ({
        fillDate: r.entry.fillDate,
        odometer: r.entry.odometer,
        gallons: r.entry.gallons,
        milesDriven: r.milesDriven,
        mpg: r.mpg,
        partialFill: r.entry.partialFill,
        notes: r.entry.notes,
      })),
    };
  }

  if (name === 'list_maintenance_rules') {
    const { vehicle } = await resolveVehicle(db, args.vehicleId, false);
    const data = await getVehicleBundleData(db, vehicle);
    return {
      vehicleId: vehicle.id,
      vehicleName: vehicle.name,
      drivingSchedule: vehicle.drivingSchedule,
      count: data.rules.length,
      rules: data.rules,
    };
  }

  if (name === 'search_vehicles') {
    const query = typeof args.query === 'string' ? args.query.trim().slice(0, 300) : '';
    if (!query) throw new Error('Provide at least one word in query');
    const bundles = await Promise.all(
      (await listVehicles(db)).map((v) => getVehicleBundleData(db, v)),
    );
    return searchVehicles(bundles, {
      query,
      after: isoDate(args.after, '') || undefined,
      before: isoDate(args.before, '') || undefined,
      limit:
        typeof args.limit === 'number' && args.limit >= 1
          ? Math.min(100, Math.floor(args.limit))
          : 20,
    });
  }

  if (name === 'update_odometer') {
    const { vehicle } = await resolveVehicle(db, args.vehicleId, true);
    const odo = Number(args.currentOdometer);
    if (!Number.isInteger(odo) || odo < 0 || odo > 2_000_000) {
      throw new Error('currentOdometer must be an integer between 0 and 2,000,000');
    }
    const updatedAtDate = isoDate(args.odometerUpdatedAt, today);
    const schedule: DrivingSchedule =
      args.drivingSchedule === 'highway'
        ? 'highway'
        : args.drivingSchedule === 'city'
          ? 'city'
          : vehicle.drivingSchedule;

    await db
      .prepare(
        `UPDATE vehicles
         SET current_odometer = ?, odometer_updated_at = ?, driving_schedule = ?, updated_at = ?
         WHERE id = ?`,
      )
      .bind(odo, updatedAtDate, schedule, nowIso, vehicle.id)
      .run();

    return {
      updated: true,
      vehicleId: vehicle.id,
      vehicleName: vehicle.name,
      previousOdometer: vehicle.currentOdometer,
      currentOdometer: odo,
      odometerUpdatedAt: updatedAtDate,
      drivingSchedule: schedule,
    };
  }

  if (name === 'log_service_entry') {
    const { vehicle } = await resolveVehicle(db, args.vehicleId, true);
    const task = typeof args.task === 'string' ? args.task.trim() : '';
    if (!task) throw new Error('task is required');
    const serviceDate = isoDate(args.serviceDate, today);
    const categoryKey =
      typeof args.categoryKey === 'string' && args.categoryKey.trim()
        ? args.categoryKey.trim()
        : null;
    const mileage =
      typeof args.mileage === 'number' && Number.isInteger(args.mileage) && args.mileage >= 0
        ? args.mileage
        : null;
    const costCents =
      typeof args.costDollars === 'number' &&
      Number.isFinite(args.costDollars) &&
      args.costDollars >= 0
        ? Math.round(args.costDollars * 100)
        : null;
    const shop = typeof args.shop === 'string' ? args.shop.trim() : '';
    const comments = typeof args.comments === 'string' ? args.comments.trim() : '';
    const id = `${vehicle.id}:svc-${crypto.randomUUID().slice(0, 8)}`;

    const stmts = [
      db
        .prepare(
          `INSERT INTO service_entries (
            id, vehicle_id, category_key, task, service_date, date_estimated,
            mileage, mileage_estimated, cost_cents, shop, comments, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, 0, ?, 0, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id,
          vehicle.id,
          categoryKey,
          task,
          serviceDate,
          mileage,
          costCents,
          shop,
          comments,
          nowIso,
          nowIso,
        ),
    ];

    if (mileage !== null && mileage > vehicle.currentOdometer) {
      stmts.push(
        db
          .prepare(
            `UPDATE vehicles SET current_odometer = ?, odometer_updated_at = ?, updated_at = ? WHERE id = ?`,
          )
          .bind(mileage, serviceDate, nowIso, vehicle.id),
      );
    }

    await db.batch(stmts);
    return {
      created: true,
      id,
      vehicleId: vehicle.id,
      vehicleName: vehicle.name,
      task,
      serviceDate,
      categoryKey,
      mileage,
      costDollars: costCents !== null ? Number((costCents / 100).toFixed(2)) : null,
      shop,
      comments,
    };
  }

  if (name === 'upsert_watch_item') {
    const { vehicle } = await resolveVehicle(db, args.vehicleId, true);
    const title = typeof args.title === 'string' ? args.title.trim() : '';
    if (!title) throw new Error('title is required');
    const severity: WatchSeverity =
      args.severity === 'high' || args.severity === 'low' ? args.severity : 'medium';
    const status: WatchStatus =
      args.status === 'monitoring' || args.status === 'resolved' ? args.status : 'open';
    const notes = typeof args.notes === 'string' ? args.notes.trim() : '';
    const firstNotedDate = isoDate(args.firstNotedDate, today);
    const resolvedDate = status === 'resolved' ? isoDate(args.resolvedDate, today) : null;

    const existingId = typeof args.id === 'string' && args.id.trim() ? args.id.trim() : null;
    if (existingId) {
      const res = await db
        .prepare(
          `UPDATE watch_items
           SET title = ?, severity = ?, status = ?, notes = ?, resolved_date = ?, updated_at = ?
           WHERE id = ? AND vehicle_id = ?`,
        )
        .bind(title, severity, status, notes, resolvedDate, nowIso, existingId, vehicle.id)
        .run();
      if (!res.meta.changes) {
        throw new Error(`Watch item "${existingId}" not found for vehicle "${vehicle.id}"`);
      }
      return { updated: true, id: existingId, vehicleId: vehicle.id, title, severity, status };
    }

    const id = `${vehicle.id}:watch-${crypto.randomUUID().slice(0, 8)}`;
    await db
      .prepare(
        `INSERT INTO watch_items (
          id, vehicle_id, title, severity, status, notes,
          first_noted_date, resolved_date, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        vehicle.id,
        title,
        severity,
        status,
        notes,
        firstNotedDate,
        resolvedDate,
        nowIso,
        nowIso,
      )
      .run();

    return { created: true, id, vehicleId: vehicle.id, title, severity, status, firstNotedDate };
  }

  if (name === 'log_fuel_entry') {
    const { vehicle } = await resolveVehicle(db, args.vehicleId, true);
    const gallons = Number(args.gallons);
    const odometer = Number(args.odometer);
    if (!Number.isFinite(gallons) || gallons <= 0 || gallons > 100) {
      throw new Error('gallons must be a positive number');
    }
    if (!Number.isInteger(odometer) || odometer < 0 || odometer > 2_000_000) {
      throw new Error('odometer must be a valid integer');
    }
    const fillDate = isoDate(args.fillDate, today);
    const prevOdometer =
      typeof args.prevOdometer === 'number' && Number.isInteger(args.prevOdometer)
        ? args.prevOdometer
        : null;
    const partialFill = Boolean(args.partialFill);
    const notes = typeof args.notes === 'string' ? args.notes.trim() : '';
    const id = `${vehicle.id}:fuel-${crypto.randomUUID().slice(0, 8)}`;

    const stmts = [
      db
        .prepare(
          `INSERT INTO fuel_entries (
            id, vehicle_id, fill_date, gallons, prev_odometer, odometer,
            partial_fill, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id,
          vehicle.id,
          fillDate,
          gallons,
          prevOdometer,
          odometer,
          partialFill ? 1 : 0,
          notes,
          nowIso,
        ),
    ];

    if (odometer > vehicle.currentOdometer) {
      stmts.push(
        db
          .prepare(
            `UPDATE vehicles SET current_odometer = ?, odometer_updated_at = ?, updated_at = ? WHERE id = ?`,
          )
          .bind(odometer, fillDate, nowIso, vehicle.id),
      );
    }

    await db.batch(stmts);
    return {
      created: true,
      id,
      vehicleId: vehicle.id,
      vehicleName: vehicle.name,
      fillDate,
      gallons,
      odometer,
      partialFill,
    };
  }

  throw new Error(`Unknown tool: ${name}`);
}
