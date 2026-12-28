import type { DrivingSchedule, MaintenanceRule, ServiceEntry } from './schemas.ts';

export type MaintenanceStatus = 'overdue' | 'due_soon' | 'ok' | 'unknown';

export interface MaintenanceEvaluation {
  rule: MaintenanceRule;
  status: MaintenanceStatus;
  lastServiceDate: string | null;
  lastServiceMileage: number | null;
  lastServiceTask: string | null;
  intervalMiles: number | null;
  intervalMonths: number | null;
  milesSince: number | null;
  milesRemaining: number | null;
  nextDueMileage: number | null;
  monthsSince: number | null;
  daysRemaining: number | null;
  nextDueDate: string | null;
  dueReason: 'mileage' | 'time' | 'both' | 'never_recorded' | null;
}

export interface OfficialRulePreset {
  categoryKey: string;
  label: string;
  description: string;
  cityIntervalMiles: number | null;
  cityIntervalMonths: number | null;
  highwayIntervalMiles: number | null;
  highwayIntervalMonths: number | null;
  officialSource: string;
  sortOrder: number;
}

/**
 * Official 2001 Chevrolet Cavalier 2.2L OHV (LN2) maintenance schedule intervals.
 * Sources: 2001 Chevrolet Cavalier Owner's Manual (Short Trip/City & Long Trip/Highway)
 * plus standard GM hydraulic fluid & wear-item inspection ranges.
 */
export const CAVALIER_2001_OHV_RULES: readonly OfficialRulePreset[] = [
  {
    categoryKey: 'oil_change',
    label: 'Engine Oil & Filter Change',
    description: 'SAE 5W-30 (~4.0–4.5 qt with filter).',
    cityIntervalMiles: 3000,
    cityIntervalMonths: 6,
    highwayIntervalMiles: 7500,
    highwayIntervalMonths: 12,
    officialSource: "2001 Cavalier Owner's Manual (3k mi/3-6 mo City; 7.5k mi/12 mo Highway)",
    sortOrder: 10,
  },
  {
    categoryKey: 'tire_rotation',
    label: 'Tire Rotation',
    description: 'Rotate tires and inspect tread depth & lug studs.',
    cityIntervalMiles: 3000,
    cityIntervalMonths: 6,
    highwayIntervalMiles: 7500,
    highwayIntervalMonths: 12,
    officialSource: "2001 Cavalier Owner's Manual (every oil change)",
    sortOrder: 20,
  },
  {
    categoryKey: 'wiper_blades',
    label: 'Windshield Wiper Blades',
    description: '17" passenger / 22" driver blades.',
    cityIntervalMiles: null,
    cityIntervalMonths: 12,
    highwayIntervalMiles: null,
    highwayIntervalMonths: 12,
    officialSource: 'Annual wear-item replacement',
    sortOrder: 30,
  },
  {
    categoryKey: 'air_filter',
    label: 'Engine Air Filter',
    description: 'Inspect in dusty/city driving; replace at interval.',
    cityIntervalMiles: 15000,
    cityIntervalMonths: 36,
    highwayIntervalMiles: 30000,
    highwayIntervalMonths: 36,
    officialSource: "2001 Cavalier Owner's Manual (15k severe / 30k normal)",
    sortOrder: 40,
  },
  {
    categoryKey: 'fuel_filter',
    label: 'Inline Fuel Filter',
    description: 'Underbody inline fuel filter.',
    cityIntervalMiles: 30000,
    cityIntervalMonths: 48,
    highwayIntervalMiles: 45000,
    highwayIntervalMonths: 60,
    officialSource: 'Recommended GM inline fuel filter interval',
    sortOrder: 50,
  },
  {
    categoryKey: 'brake_fluid',
    label: 'Brake Fluid Flush & Brake Check',
    description: 'DOT 3 brake fluid flush; inspect lines, calipers, and rear drums.',
    cityIntervalMiles: 30000,
    cityIntervalMonths: 36,
    highwayIntervalMiles: 45000,
    highwayIntervalMonths: 36,
    officialSource: 'Recommended 3-year / 30k–45k hydraulic brake fluid service',
    sortOrder: 60,
  },
  {
    categoryKey: 'brake_pads',
    label: 'Brake Pads & Rotors Inspection',
    description: 'Front disc pads/rotors & rear drum shoes.',
    cityIntervalMiles: 30000,
    cityIntervalMonths: 48,
    highwayIntervalMiles: 45000,
    highwayIntervalMonths: 60,
    officialSource: 'Wear-item inspection & replacement range',
    sortOrder: 70,
  },
  {
    categoryKey: 'battery',
    label: '12V Battery Test / Replacement',
    description: 'Load-test CCA; typical lifespan 3–5 years.',
    cityIntervalMiles: null,
    cityIntervalMonths: 48,
    highwayIntervalMiles: null,
    highwayIntervalMonths: 48,
    officialSource: 'Standard 4-year battery lifecycle check',
    sortOrder: 80,
  },
  {
    categoryKey: 'trans_fluid',
    label: 'Automatic Transaxle Fluid & Filter',
    description: 'Drain pan, clean magnet, replace filter & gasket (Dexron).',
    cityIntervalMiles: 50000,
    cityIntervalMonths: 60,
    highwayIntervalMiles: 60000,
    highwayIntervalMonths: 72,
    officialSource: "2001 Cavalier Owner's Manual (50k mi Severe/City)",
    sortOrder: 90,
  },
  {
    categoryKey: 'power_steering',
    label: 'Power Steering Fluid Service',
    description: 'Check level cold; flush aged fluid to protect pump.',
    cityIntervalMiles: 50000,
    cityIntervalMonths: 60,
    highwayIntervalMiles: 60000,
    highwayIntervalMonths: 72,
    officialSource: 'Recommended hydraulic steering fluid service',
    sortOrder: 100,
  },
  {
    categoryKey: 'drive_belt',
    label: 'Serpentine / Accessory Drive Belt',
    description: 'Inspect for cracks, glazing, and tensioner play.',
    cityIntervalMiles: 60000,
    cityIntervalMonths: 60,
    highwayIntervalMiles: 60000,
    highwayIntervalMonths: 72,
    officialSource: "2001 Cavalier Owner's Manual (60k mi inspection)",
    sortOrder: 110,
  },
  {
    categoryKey: 'coolant',
    label: 'Cooling System Service (DEX-COOL)',
    description: 'Drain, flush, and refill with 50/50 orange DEX-COOL (~10.3 qt).',
    cityIntervalMiles: 150000,
    cityIntervalMonths: 60,
    highwayIntervalMiles: 150000,
    highwayIntervalMonths: 60,
    officialSource: "2001 Cavalier Owner's Manual (150k mi or 60 months)",
    sortOrder: 120,
  },
  {
    categoryKey: 'spark_plugs',
    label: 'Spark Plugs & Ignition Wires',
    description: 'Replace plugs (gap 0.040") and inspect ignition wire set.',
    cityIntervalMiles: 100000,
    cityIntervalMonths: 96,
    highwayIntervalMiles: 100000,
    highwayIntervalMonths: 120,
    officialSource: "2001 Cavalier Owner's Manual (100k mi plugs & wire inspection)",
    sortOrder: 130,
  },
  {
    categoryKey: 'chassis_lube',
    label: 'Chassis & Suspension Inspection',
    description: 'Lubricate & inspect tie rods, struts, ball joints, and mounts.',
    cityIntervalMiles: 6000,
    cityIntervalMonths: 12,
    highwayIntervalMiles: 7500,
    highwayIntervalMonths: 12,
    officialSource: "2001 Cavalier Owner's Manual (Chassis Lubrication)",
    sortOrder: 140,
  },
];

/**
 * Official 2016 Chevrolet Equinox LS FWD 2.4L DOHC I4 maintenance schedule intervals.
 * Sources: 2016 Chevrolet Equinox Owner's Manual (GM OLM / Normal & Severe Service)
 * plus standard wear-item inspection ranges.
 */
export const EQUINOX_2016_24L_RULES: readonly OfficialRulePreset[] = [
  {
    categoryKey: 'oil_change',
    label: 'Engine Oil & Filter Change',
    description: 'SAE 5W-30 dexos1 full synthetic (~5.0 qt with filter). Check level every 1k mi.',
    cityIntervalMiles: 5000,
    cityIntervalMonths: 12,
    highwayIntervalMiles: 7500,
    highwayIntervalMonths: 12,
    officialSource: "2016 Equinox Owner's Manual (OLM / 7.5k mi max; 5k mi severe)",
    sortOrder: 10,
  },
  {
    categoryKey: 'tire_rotation',
    label: 'Tire Rotation & Inspection',
    description: 'P225/65R17 (35 PSI). Rotate and inspect tread depth & TPMS.',
    cityIntervalMiles: 7500,
    cityIntervalMonths: 12,
    highwayIntervalMiles: 7500,
    highwayIntervalMonths: 12,
    officialSource: "2016 Equinox Owner's Manual (every 7,500 miles)",
    sortOrder: 20,
  },
  {
    categoryKey: 'wiper_blades',
    label: 'Windshield Wiper Blades',
    description: '17" passenger / 24" driver PTB blades (keep blue adapter insert).',
    cityIntervalMiles: null,
    cityIntervalMonths: 12,
    highwayIntervalMiles: null,
    highwayIntervalMonths: 12,
    officialSource: 'Annual wear-item replacement',
    sortOrder: 30,
  },
  {
    categoryKey: 'cabin_air_filter',
    label: 'Cabin Air Filter',
    description: 'Behind glovebox (no tools needed; airflow arrow points down).',
    cityIntervalMiles: 22500,
    cityIntervalMonths: 24,
    highwayIntervalMiles: 22500,
    highwayIntervalMonths: 24,
    officialSource: "2016 Equinox Owner's Manual (22,500 mi / 2 years)",
    sortOrder: 35,
  },
  {
    categoryKey: 'air_filter',
    label: 'Engine Air Filter',
    description: '4 Phillips screws on airbox; detach MAF clip.',
    cityIntervalMiles: 22500,
    cityIntervalMonths: 36,
    highwayIntervalMiles: 45000,
    highwayIntervalMonths: 48,
    officialSource: "2016 Equinox Owner's Manual (45,000 mi / 4 years; earlier if dusty)",
    sortOrder: 40,
  },
  {
    categoryKey: 'brake_fluid',
    label: 'Brake Fluid Exchange & Inspection',
    description: 'DOT 3 brake fluid flush; inspect pads, rotors, and calipers.',
    cityIntervalMiles: 45000,
    cityIntervalMonths: 60,
    highwayIntervalMiles: 150000,
    highwayIntervalMonths: 60,
    officialSource: "2016 Equinox Owner's Manual (5 years / 150,000 miles)",
    sortOrder: 60,
  },
  {
    categoryKey: 'brake_pads',
    label: 'Brake Pads & Rotors Inspection',
    description: 'Front & rear disc pads and rotors (replace at 3-4 mm).',
    cityIntervalMiles: 30000,
    cityIntervalMonths: 48,
    highwayIntervalMiles: 45000,
    highwayIntervalMonths: 60,
    officialSource: 'Wear-item inspection & replacement range',
    sortOrder: 70,
  },
  {
    categoryKey: 'battery',
    label: '12V Battery Test / Replacement',
    description: 'Load-test CCA; 10mm fasteners.',
    cityIntervalMiles: null,
    cityIntervalMonths: 48,
    highwayIntervalMiles: null,
    highwayIntervalMonths: 48,
    officialSource: 'Standard 4-year battery lifecycle check',
    sortOrder: 80,
  },
  {
    categoryKey: 'trans_fluid',
    label: 'Automatic Transmission Fluid',
    description: 'DEXRON-VI drain & fill (~5.5–7 qt).',
    cityIntervalMiles: 45000,
    cityIntervalMonths: 60,
    highwayIntervalMiles: 60000,
    highwayIntervalMonths: 72,
    officialSource: "2016 Equinox Owner's Manual (45,000 mi Severe Service)",
    sortOrder: 90,
  },
  {
    categoryKey: 'drive_belt',
    label: 'Serpentine / Accessory Drive Belt',
    description: 'Inspect belt and tensioner annually; replace if worn.',
    cityIntervalMiles: 60000,
    cityIntervalMonths: 72,
    highwayIntervalMiles: 150000,
    highwayIntervalMonths: 120,
    officialSource: "2016 Equinox Owner's Manual (150k mi / 10 yr max)",
    sortOrder: 110,
  },
  {
    categoryKey: 'coolant',
    label: 'Cooling System Service (DEX-COOL)',
    description: 'Drain & fill 50/50 orange DEX-COOL.',
    cityIntervalMiles: 150000,
    cityIntervalMonths: 60,
    highwayIntervalMiles: 150000,
    highwayIntervalMonths: 60,
    officialSource: "2016 Equinox Owner's Manual (150,000 mi or 5 years)",
    sortOrder: 120,
  },
  {
    categoryKey: 'spark_plugs',
    label: 'Spark Plugs (Iridium)',
    description: 'Replace iridium spark plugs and inspect boots.',
    cityIntervalMiles: 97500,
    cityIntervalMonths: 96,
    highwayIntervalMiles: 97500,
    highwayIntervalMonths: 120,
    officialSource: "2016 Equinox Owner's Manual (97,500 miles)",
    sortOrder: 130,
  },
];

export function buildRulesFromPresets(
  vehicleId: string,
  presets: readonly OfficialRulePreset[],
): MaintenanceRule[] {
  return presets.map((preset) => ({
    id: `${vehicleId}:${preset.categoryKey}`,
    vehicleId,
    categoryKey: preset.categoryKey,
    label: preset.label,
    description: preset.description,
    cityIntervalMiles: preset.cityIntervalMiles,
    cityIntervalMonths: preset.cityIntervalMonths,
    highwayIntervalMiles: preset.highwayIntervalMiles,
    highwayIntervalMonths: preset.highwayIntervalMonths,
    officialSource: preset.officialSource,
    enabled: true,
    sortOrder: preset.sortOrder,
  }));
}

export function buildDefaultRules(vehicleId: string): MaintenanceRule[] {
  return buildRulesFromPresets(vehicleId, CAVALIER_2001_OHV_RULES);
}

function parseUtcDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatUtcDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addMonthsIso(isoDate: string, months: number): string {
  const dt = parseUtcDate(isoDate);
  const startDay = dt.getUTCDate();
  dt.setUTCMonth(dt.getUTCMonth() + months);
  // Clamp end-of-month rollover (e.g., Jan 31 + 1 mo -> Feb 28)
  if (dt.getUTCDate() < startDay) {
    dt.setUTCDate(0);
  }
  return formatUtcDate(dt);
}

export function diffDays(fromIso: string, toIso: string): number {
  const ms = parseUtcDate(toIso).getTime() - parseUtcDate(fromIso).getTime();
  return Math.round(ms / 86_400_000);
}

/**
 * Evaluates a single maintenance rule against the vehicle's current odometer,
 * current date, driving schedule, and recorded service history.
 */
export function evaluateRule(
  rule: MaintenanceRule,
  entries: readonly ServiceEntry[],
  currentOdometer: number,
  todayIso: string,
  schedule: DrivingSchedule,
): MaintenanceEvaluation {
  const intervalMiles = schedule === 'city' ? rule.cityIntervalMiles : rule.highwayIntervalMiles;
  const intervalMonths = schedule === 'city' ? rule.cityIntervalMonths : rule.highwayIntervalMonths;

  const matching = entries
    .filter((e) => e.categoryKey === rule.categoryKey)
    .sort((a, b) => {
      if (a.serviceDate !== b.serviceDate) {
        return b.serviceDate.localeCompare(a.serviceDate);
      }
      return (b.mileage ?? -1) - (a.mileage ?? -1);
    });

  const latest = matching[0] ?? null;

  if (!latest) {
    return {
      rule,
      status: 'unknown',
      lastServiceDate: null,
      lastServiceMileage: null,
      lastServiceTask: null,
      intervalMiles,
      intervalMonths,
      milesSince: null,
      milesRemaining: null,
      nextDueMileage: null,
      monthsSince: null,
      daysRemaining: null,
      nextDueDate: null,
      dueReason: 'never_recorded',
    };
  }

  // If latest entry has no mileage, fall back to the most recent matching entry that had mileage
  const latestMileage = latest.mileage ?? matching.find((e) => e.mileage !== null)?.mileage ?? null;

  let milesSince: number | null = null;
  let milesRemaining: number | null = null;
  let nextDueMileage: number | null = null;
  let mileageOverdue = false;
  let mileageDueSoon = false;

  if (intervalMiles !== null && latestMileage !== null) {
    milesSince = Math.max(0, currentOdometer - latestMileage);
    nextDueMileage = latestMileage + intervalMiles;
    milesRemaining = nextDueMileage - currentOdometer;
    const dueSoonMileThreshold = Math.max(500, Math.round(intervalMiles * 0.15));
    if (milesRemaining <= 0) {
      mileageOverdue = true;
    } else if (milesRemaining <= dueSoonMileThreshold) {
      mileageDueSoon = true;
    }
  }

  let monthsSince: number | null = null;
  let daysRemaining: number | null = null;
  let nextDueDate: string | null = null;
  let timeOverdue = false;
  let timeDueSoon = false;

  if (intervalMonths !== null) {
    const daysElapsed = Math.max(0, diffDays(latest.serviceDate, todayIso));
    monthsSince = Math.round((daysElapsed / 30.4375) * 10) / 10;
    nextDueDate = addMonthsIso(latest.serviceDate, intervalMonths);
    daysRemaining = diffDays(todayIso, nextDueDate);
    const dueSoonDayThreshold = Math.max(30, Math.round(intervalMonths * 30.4375 * 0.15));
    if (daysRemaining <= 0) {
      timeOverdue = true;
    } else if (daysRemaining <= dueSoonDayThreshold) {
      timeDueSoon = true;
    }
  }

  let status: MaintenanceStatus = 'ok';
  let dueReason: MaintenanceEvaluation['dueReason'] = null;

  if (mileageOverdue || timeOverdue) {
    status = 'overdue';
    dueReason = mileageOverdue && timeOverdue ? 'both' : mileageOverdue ? 'mileage' : 'time';
  } else if (mileageDueSoon || timeDueSoon) {
    status = 'due_soon';
    dueReason = mileageDueSoon && timeDueSoon ? 'both' : mileageDueSoon ? 'mileage' : 'time';
  }

  return {
    rule,
    status,
    lastServiceDate: latest.serviceDate,
    lastServiceMileage: latestMileage,
    lastServiceTask: latest.task,
    intervalMiles,
    intervalMonths,
    milesSince,
    milesRemaining,
    nextDueMileage,
    monthsSince,
    daysRemaining,
    nextDueDate,
    dueReason,
  };
}

const STATUS_PRIORITY: Record<MaintenanceStatus, number> = {
  overdue: 0,
  due_soon: 1,
  unknown: 2,
  ok: 3,
};

export function evaluateAllRules(
  rules: readonly MaintenanceRule[],
  entries: readonly ServiceEntry[],
  currentOdometer: number,
  todayIso: string,
  schedule: DrivingSchedule,
): MaintenanceEvaluation[] {
  return rules
    .filter((r) => r.enabled)
    .map((rule) => evaluateRule(rule, entries, currentOdometer, todayIso, schedule))
    .sort((a, b) => {
      const pDiff = STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status];
      if (pDiff !== 0) return pDiff;
      return a.rule.sortOrder - b.rule.sortOrder;
    });
}
