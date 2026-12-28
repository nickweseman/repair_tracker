import { z } from 'zod';

export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD date');

export const drivingScheduleSchema = z.enum(['city', 'highway']);
export type DrivingSchedule = z.infer<typeof drivingScheduleSchema>;

export const watchSeveritySchema = z.enum(['high', 'medium', 'low']);
export type WatchSeverity = z.infer<typeof watchSeveritySchema>;

export const watchStatusSchema = z.enum(['open', 'monitoring', 'resolved']);
export type WatchStatus = z.infer<typeof watchStatusSchema>;

export const vehicleSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    year: z.number().int().min(1900).max(2100),
    make: z.string().min(1),
    model: z.string().min(1),
    engine: z.string().default(''),
    vin: z.string().default(''),
    purchaseInfo: z.string().default(''),
    currentOdometer: z.number().int().min(0),
    odometerUpdatedAt: isoDateSchema.nullable().default(null),
    drivingSchedule: drivingScheduleSchema.default('city'),
    epaCity: z.number().positive().nullable().default(null),
    epaHighway: z.number().positive().nullable().default(null),
    epaCombined: z.number().positive().nullable().default(null),
  })
  .strict();

export type Vehicle = z.infer<typeof vehicleSchema>;

export const maintenanceRuleSchema = z
  .object({
    id: z.string().min(1),
    vehicleId: z.string().min(1),
    categoryKey: z.string().min(1),
    label: z.string().min(1),
    description: z.string().default(''),
    cityIntervalMiles: z.number().int().positive().nullable().default(null),
    cityIntervalMonths: z.number().int().positive().nullable().default(null),
    highwayIntervalMiles: z.number().int().positive().nullable().default(null),
    highwayIntervalMonths: z.number().int().positive().nullable().default(null),
    officialSource: z.string().default(''),
    enabled: z.boolean().default(true),
    sortOrder: z.number().int().default(0),
  })
  .strict();

export type MaintenanceRule = z.infer<typeof maintenanceRuleSchema>;

export const serviceEntrySchema = z
  .object({
    id: z.string().min(1),
    vehicleId: z.string().min(1),
    categoryKey: z.string().min(1).nullable().default(null),
    task: z.string().min(1),
    serviceDate: isoDateSchema,
    dateEstimated: z.boolean().default(false),
    mileage: z.number().int().min(0).nullable().default(null),
    mileageEstimated: z.boolean().default(false),
    costCents: z.number().int().min(0).nullable().default(null),
    shop: z.string().default(''),
    comments: z.string().default(''),
  })
  .strict();

export type ServiceEntry = z.infer<typeof serviceEntrySchema>;

export const watchItemSchema = z
  .object({
    id: z.string().min(1),
    vehicleId: z.string().min(1),
    title: z.string().min(1),
    severity: watchSeveritySchema.default('medium'),
    status: watchStatusSchema.default('open'),
    notes: z.string().default(''),
    firstNotedDate: isoDateSchema,
    resolvedDate: isoDateSchema.nullable().default(null),
  })
  .strict();

export type WatchItem = z.infer<typeof watchItemSchema>;

export const fuelEntrySchema = z
  .object({
    id: z.string().min(1),
    vehicleId: z.string().min(1),
    fillDate: isoDateSchema,
    gallons: z.number().positive(),
    prevOdometer: z.number().int().min(0).nullable().default(null),
    odometer: z.number().int().min(0),
    partialFill: z.boolean().default(false),
    notes: z.string().default(''),
  })
  .strict();

export type FuelEntry = z.infer<typeof fuelEntrySchema>;

export const vehicleBundleDataSchema = z
  .object({
    vehicle: vehicleSchema,
    rules: z.array(maintenanceRuleSchema),
    serviceEntries: z.array(serviceEntrySchema),
    watchItems: z.array(watchItemSchema),
    fuelEntries: z.array(fuelEntrySchema),
  })
  .strict();

export type VehicleBundleData = z.infer<typeof vehicleBundleDataSchema>;

export const importBundleSchema = z
  .object({
    version: z.literal(1),
    exportedAt: z.string().min(1),
    vehicle: vehicleSchema,
    rules: z.array(maintenanceRuleSchema),
    serviceEntries: z.array(serviceEntrySchema),
    watchItems: z.array(watchItemSchema),
    fuelEntries: z.array(fuelEntrySchema),
  })
  .strict();

export type ImportBundle = z.infer<typeof importBundleSchema>;

export const multiImportBundleSchema = z
  .object({
    version: z.literal(2),
    exportedAt: z.string().min(1),
    vehicles: z.array(vehicleBundleDataSchema).min(1),
  })
  .strict();

export type MultiImportBundle = z.infer<typeof multiImportBundleSchema>;

export const anyImportBundleSchema = z.union([importBundleSchema, multiImportBundleSchema]);
export type AnyImportBundle = z.infer<typeof anyImportBundleSchema>;
