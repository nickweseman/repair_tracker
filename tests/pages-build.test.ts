import { describe, expect, it } from 'vitest';
import {
  BUILD_STEPS,
  MIGRATION_STEP,
  getMissingMigrationEnvVars,
  runPagesBuild,
  shouldApplyRemoteMigrations,
  type CommandRunner,
} from '../scripts/pages-build.mjs';

describe('pages-build migration-first wrapper', () => {
  it('enables remote D1 migrations only when CF_PAGES=1 and CF_PAGES_BRANCH=master', () => {
    expect(shouldApplyRemoteMigrations({ CF_PAGES: '1', CF_PAGES_BRANCH: 'master' })).toBe(true);
    expect(shouldApplyRemoteMigrations({ CF_PAGES: '1', CF_PAGES_BRANCH: 'mc/issue-1' })).toBe(
      false,
    );
    expect(shouldApplyRemoteMigrations({ CF_PAGES: '0', CF_PAGES_BRANCH: 'master' })).toBe(false);
    expect(shouldApplyRemoteMigrations({ CF_PAGES_BRANCH: 'master' })).toBe(false);
    expect(shouldApplyRemoteMigrations({})).toBe(false);
  });

  it('detects missing or blank Cloudflare migration credentials', () => {
    expect(getMissingMigrationEnvVars({})).toEqual([
      'CLOUDFLARE_API_TOKEN',
      'CLOUDFLARE_ACCOUNT_ID',
    ]);
    expect(
      getMissingMigrationEnvVars({
        CLOUDFLARE_API_TOKEN: '   ',
        CLOUDFLARE_ACCOUNT_ID: 'acct-example',
      }),
    ).toEqual(['CLOUDFLARE_API_TOKEN']);
    expect(
      getMissingMigrationEnvVars({
        CLOUDFLARE_API_TOKEN: 'tok-example',
        CLOUDFLARE_ACCOUNT_ID: 'acct-example',
      }),
    ).toEqual([]);
  });

  it('runs remote D1 migrations strictly before typecheck and vite build on master Pages builds', () => {
    const calls: Array<{ command: string; args: string[]; ci?: string }> = [];
    const runCommand: CommandRunner = (command, args, opts) => {
      calls.push({ command, args, ci: opts?.env?.CI });
      return { status: 0 };
    };

    const code = runPagesBuild({
      env: {
        CF_PAGES: '1',
        CF_PAGES_BRANCH: 'master',
        CLOUDFLARE_API_TOKEN: 'tok-example',
        CLOUDFLARE_ACCOUNT_ID: 'acct-example',
      },
      runCommand,
      log: () => {},
      errorLog: () => {},
    });

    expect(code).toBe(0);
    expect(calls).toEqual([
      { command: MIGRATION_STEP.command, args: MIGRATION_STEP.args, ci: 'true' },
      { command: BUILD_STEPS[0].command, args: BUILD_STEPS[0].args, ci: undefined },
      { command: BUILD_STEPS[1].command, args: BUILD_STEPS[1].args, ci: undefined },
    ]);
  });

  it('aborts immediately before app build when remote D1 migrations fail', () => {
    const calls: string[] = [];
    const errors: string[] = [];
    const runCommand: CommandRunner = (command, args) => {
      calls.push(`${command} ${args.join(' ')}`);
      return { status: 1 };
    };

    const code = runPagesBuild({
      env: {
        CF_PAGES: '1',
        CF_PAGES_BRANCH: 'master',
        CLOUDFLARE_API_TOKEN: 'tok-example',
        CLOUDFLARE_ACCOUNT_ID: 'acct-example',
      },
      runCommand,
      log: () => {},
      errorLog: (msg) => errors.push(msg),
    });

    expect(code).toBe(1);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain('d1 migrations apply DB --remote --force');
    expect(errors.some((m) => m.includes('Aborting build'))).toBe(true);
  });

  it('aborts before app build when migration command fails to spawn', () => {
    const calls: string[] = [];
    const errors: string[] = [];
    const runCommand: CommandRunner = (command, args) => {
      calls.push(`${command} ${args.join(' ')}`);
      return { status: 1, error: new Error('spawn ENOENT') };
    };

    const code = runPagesBuild({
      env: {
        CF_PAGES: '1',
        CF_PAGES_BRANCH: 'master',
        CLOUDFLARE_API_TOKEN: 'tok-example',
        CLOUDFLARE_ACCOUNT_ID: 'acct-example',
      },
      runCommand,
      log: () => {},
      errorLog: (msg) => errors.push(msg),
    });

    expect(code).toBe(1);
    expect(calls).toHaveLength(1);
    expect(errors.some((m) => m.includes('spawn ENOENT'))).toBe(true);
  });

  it('fails closed before running migrations or app build when credentials are missing', () => {
    const calls: string[] = [];
    const errors: string[] = [];
    const runCommand: CommandRunner = (command, args) => {
      calls.push(`${command} ${args.join(' ')}`);
      return { status: 0 };
    };

    const code = runPagesBuild({
      env: {
        CF_PAGES: '1',
        CF_PAGES_BRANCH: 'master',
      },
      runCommand,
      log: () => {},
      errorLog: (msg) => errors.push(msg),
    });

    expect(code).toBe(1);
    expect(calls).toHaveLength(0);
    expect(errors.join('\n')).toContain('CLOUDFLARE_API_TOKEN');
    expect(errors.join('\n')).toContain('CLOUDFLARE_ACCOUNT_ID');
  });

  it('skips remote D1 migrations on non-master branches and local builds', () => {
    for (const env of [
      {},
      { CF_PAGES: '1', CF_PAGES_BRANCH: 'feature/preview-test' },
      { CF_PAGES_BRANCH: 'master' },
    ]) {
      const calls: string[] = [];
      const code = runPagesBuild({
        env,
        runCommand: (command, args) => {
          calls.push(`${command} ${args.join(' ')}`);
          return { status: 0 };
        },
        log: () => {},
        errorLog: () => {},
      });

      expect(code).toBe(0);
      expect(calls).toEqual(['npm run typecheck', 'npm run build:vite']);
    }
  });

  it('stops before vite build when typecheck fails', () => {
    const calls: string[] = [];
    const code = runPagesBuild({
      env: {},
      runCommand: (command, args) => {
        calls.push(`${command} ${args.join(' ')}`);
        if (args.includes('typecheck')) return { status: 2 };
        return { status: 0 };
      },
      log: () => {},
      errorLog: () => {},
    });

    expect(code).toBe(2);
    expect(calls).toEqual(['npm run typecheck']);
  });
});
