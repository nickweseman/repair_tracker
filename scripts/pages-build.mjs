// Migration-first build wrapper for Cloudflare Pages and local builds.
// On Cloudflare Pages production builds (CF_PAGES=1 and CF_PAGES_BRANCH=master),
// pending remote D1 migrations are applied strictly BEFORE typecheck and Vite build.
// Any migration error exits non-zero immediately so new code never deploys ahead of schema.

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PRODUCTION_BRANCH = 'master';
export const REQUIRED_MIGRATION_ENV_VARS = ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID'];

export const MIGRATION_STEP = {
  name: 'remote D1 migrations',
  command: 'npx',
  args: ['--yes', 'wrangler@4', 'd1', 'migrations', 'apply', 'DB', '--remote', '--force'],
};

export const BUILD_STEPS = [
  { name: 'typecheck', command: 'npm', args: ['run', 'typecheck'] },
  { name: 'vite build', command: 'npm', args: ['run', 'build:vite'] },
];

export function shouldApplyRemoteMigrations(env = process.env) {
  return env.CF_PAGES === '1' && env.CF_PAGES_BRANCH === PRODUCTION_BRANCH;
}

export function getMissingMigrationEnvVars(env = process.env) {
  return REQUIRED_MIGRATION_ENV_VARS.filter((name) => {
    const val = env[name];
    return typeof val !== 'string' || val.trim().length === 0;
  });
}

export function defaultRunCommand(
  command,
  args,
  { env = process.env, platform = process.platform } = {},
) {
  const result =
    platform === 'win32'
      ? spawnSync([command, ...args].join(' '), { stdio: 'inherit', env, shell: true })
      : spawnSync(command, args, { stdio: 'inherit', env, shell: false });

  if (result.error) {
    return { status: 1, error: result.error };
  }
  return { status: result.status ?? 1, signal: result.signal ?? null };
}

export function runPagesBuild({
  env = process.env,
  runCommand = defaultRunCommand,
  log = console.log,
  errorLog = console.error,
} = {}) {
  if (shouldApplyRemoteMigrations(env)) {
    const missing = getMissingMigrationEnvVars(env);
    if (missing.length > 0) {
      errorLog(
        `[pages-build] Missing required environment variable(s) for remote D1 migrations: ${missing.join(', ')}. Aborting build before app compilation.`,
      );
      return 1;
    }

    log('[pages-build] Applying remote D1 migrations (DB) before app build...');
    const migrationEnv = { ...env, CI: env.CI || 'true' };
    const migrationResult = runCommand(MIGRATION_STEP.command, MIGRATION_STEP.args, {
      env: migrationEnv,
    });
    if (migrationResult.error || migrationResult.status !== 0) {
      const detail = migrationResult.error
        ? migrationResult.error.message
        : `exit code ${migrationResult.status ?? 1}`;
      errorLog(
        `[pages-build] Remote D1 migrations failed (${detail}). Aborting build so code does not deploy ahead of schema.`,
      );
      return migrationResult.status && migrationResult.status !== 0 ? migrationResult.status : 1;
    }
    log('[pages-build] Remote D1 migrations succeeded.');
  } else {
    log(
      `[pages-build] Skipping remote D1 migrations (CF_PAGES=${env.CF_PAGES ?? 'unset'}, CF_PAGES_BRANCH=${env.CF_PAGES_BRANCH ?? 'unset'}).`,
    );
  }

  for (const step of BUILD_STEPS) {
    log(`[pages-build] Running ${step.name}...`);
    const result = runCommand(step.command, step.args, { env });
    if (result.error || result.status !== 0) {
      const detail = result.error ? result.error.message : `exit code ${result.status ?? 1}`;
      errorLog(`[pages-build] Step "${step.name}" failed (${detail}).`);
      return result.status && result.status !== 0 ? result.status : 1;
    }
  }

  return 0;
}

const isMain =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  const exitCode = runPagesBuild();
  process.exit(exitCode);
}
