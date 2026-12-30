export const PRODUCTION_BRANCH: 'master';
export const REQUIRED_MIGRATION_ENV_VARS: readonly string[];

export interface BuildStep {
  name: string;
  command: string;
  args: string[];
}

export const MIGRATION_STEP: BuildStep;
export const BUILD_STEPS: readonly BuildStep[];

export interface RunCommandOptions {
  env?: Record<string, string | undefined>;
  platform?: NodeJS.Platform;
}

export interface RunCommandResult {
  status: number;
  error?: Error;
  signal?: NodeJS.Signals | null;
}

export type CommandRunner = (
  command: string,
  args: string[],
  options?: RunCommandOptions,
) => RunCommandResult;

export interface RunPagesBuildOptions {
  env?: Record<string, string | undefined>;
  runCommand?: CommandRunner;
  log?: (message: string) => void;
  errorLog?: (message: string) => void;
}

export function shouldApplyRemoteMigrations(env?: Record<string, string | undefined>): boolean;
export function getMissingMigrationEnvVars(env?: Record<string, string | undefined>): string[];
export function defaultRunCommand(
  command: string,
  args: string[],
  options?: RunCommandOptions,
): RunCommandResult;
export function runPagesBuild(options?: RunPagesBuildOptions): number;
