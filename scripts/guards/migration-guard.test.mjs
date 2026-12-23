import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import {
  assertContainersPreserved,
  migrationManifest,
  packageManagerInvocation,
  resetArguments,
  runMigrationDryRun,
  stopArguments,
} from '../migrations/local-migration-dry-run.mjs';
import { evaluateMigrationGuard, validateEvidence } from './migration-guard.mjs';

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'atlas-migration-test-'));
  mkdirSync(join(root, 'supabase', 'migrations'), { recursive: true });
  writeFileSync(
    join(root, 'supabase', 'config.toml'),
    readFileSync(resolve('supabase/config.toml')),
  );
  return root;
}

function successfulEvidence(root) {
  return {
    schemaVersion: 1,
    branch: 'test',
    head: 'a'.repeat(40),
    cliVersion: '2.109.1',
    docker: { context: 'desktop-linux', version: '29.6.1', os: 'linux' },
    projectId: 'atlas-test',
    tempWorkdir: join(root, 'removed'),
    migrations: migrationManifest(join(root, 'supabase', 'migrations')),
    resets: [
      { exitCode: 0, publicTableCount: 0 },
      { exitCode: 0, publicTableCount: 0 },
    ],
    remoteAccess: false,
    preExistingContainersPreserved: true,
    cleanup: { containers: true, volumes: true, networks: true, tempWorkdirRemoved: true },
    startedAt: '2026-11-18T00:00:00.000Z',
    finishedAt: '2026-11-18T00:01:00.000Z',
    success: true,
  };
}

function commandRunner(overrides = {}) {
  const calls = [];
  let stopped = false;
  const run = (command, args) => {
    calls.push({ command, args });
    const key = args.join(' ');
    if (overrides[key]) return overrides[key];
    if (key === 'exec supabase --version') return { exitCode: 0, stdout: '2.109.1\n', stderr: '' };
    if (key === 'context show') return { exitCode: 0, stdout: 'desktop-linux\n', stderr: '' };
    if (args[0] === 'info') return { exitCode: 0, stdout: '29.6.1|linux\n', stderr: '' };
    if (args[0] === 'ps' && args.includes('--format')) {
      return { exitCode: 0, stdout: 'existing|PrintFlow3D_App\n', stderr: '' };
    }
    if (args.includes('stop')) stopped = true;
    if (args[0] === 'ps') return { exitCode: 0, stdout: stopped ? '' : 'database\n', stderr: '' };
    if (args[0] === 'volume' || args[0] === 'network') {
      return { exitCode: 0, stdout: '', stderr: '' };
    }
    if (args[0] === 'inspect') return { exitCode: 0, stdout: '/atlas-test_db\n', stderr: '' };
    if (args[0] === 'exec') return { exitCode: 0, stdout: '0\n', stderr: '' };
    if (command === 'git') {
      return {
        exitCode: 0,
        stdout: args.includes('HEAD') ? `${'a'.repeat(40)}\n` : 'test\n',
        stderr: '',
      };
    }
    return { exitCode: 0, stdout: '', stderr: '' };
  };
  return { calls, run };
}

async function successfulRun(root, overrides = {}) {
  const workdir = join(root, 'workdir');
  const runner = commandRunner(overrides);
  const evidence = await runMigrationDryRun({
    root,
    evidencePath: join(root, 'evidence.json'),
    run: runner.run,
    env: {},
    platform: 'linux',
    makeTempDir: () => {
      mkdirSync(workdir, { recursive: true });
      return workdir;
    },
    projectId: 'atlas-test',
    allocatePort: async () => 40000,
  });
  assert.equal(evidence.preExistingContainersPreserved, true);
  assert.deepEqual(evidence.cleanup, {
    containers: true,
    volumes: true,
    networks: true,
    tempWorkdirRemoved: true,
  });
  assert.deepEqual(validateEvidence(evidence, []), []);
  return { evidence, runner };
}

test('empty migrations without evidence remain NOT_APPLICABLE', () => {
  const root = fixture();
  try {
    assert.deepEqual(evaluateMigrationGuard({ root }), {
      status: 'NOT_APPLICABLE',
      errors: [],
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('SQL with missing, malformed, unsuccessful, stale or mismatched evidence fails', () => {
  const root = fixture();
  try {
    writeFileSync(join(root, 'supabase', 'migrations', '001.sql'), 'select 1;\n');
    assert.equal(evaluateMigrationGuard({ root }).status, 'FAIL_CLOSED');
    const path = join(root, 'evidence.json');
    writeFileSync(path, '{');
    assert.equal(evaluateMigrationGuard({ root, evidencePath: path }).status, 'FAIL_CLOSED');
    for (const mutate of [
      (evidence) => ({ ...evidence, success: false }),
      (evidence) => ({ ...evidence, finishedAt: 'stale' }),
      (evidence) => ({ ...evidence, migrations: [] }),
    ]) {
      writeFileSync(path, JSON.stringify(mutate(successfulEvidence(root))));
      assert.equal(evaluateMigrationGuard({ root, evidencePath: path }).status, 'FAIL_CLOSED');
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('an explicitly supplied missing evidence path fails without SQL', () => {
  const root = fixture();
  try {
    const result = evaluateMigrationGuard({ root, evidencePath: join(root, 'missing.json') });
    assert.equal(result.status, 'FAIL_CLOSED');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('missing Docker and unhealthy Docker fail before success', async () => {
  const root = fixture();
  try {
    for (const overrides of [
      { 'exec supabase --version': { exitCode: 1, stdout: '', stderr: 'missing CLI' } },
      { 'context show': { exitCode: 1, stdout: '', stderr: 'missing Docker' } },
      {
        'info --format {{.ServerVersion}}|{{.OSType}}': {
          exitCode: 1,
          stdout: '',
          stderr: 'unhealthy Docker',
        },
      },
    ]) {
      const runner = commandRunner(overrides);
      await assert.rejects(
        runMigrationDryRun({
          root,
          evidencePath: join(root, 'bad.json'),
          run: runner.run,
          env: {},
        }),
      );
      assert.equal(
        runner.calls.some(({ args }) => args.includes('reset')),
        false,
      );
      assert.throws(() => readFileSync(join(root, 'bad.json'), 'utf8'), { code: 'ENOENT' });
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('wrong CLI version and non-Linux Docker fail', async () => {
  const root = fixture();
  try {
    for (const overrides of [
      { 'exec supabase --version': { exitCode: 0, stdout: '2.0.0\n', stderr: '' } },
      {
        'info --format {{.ServerVersion}}|{{.OSType}}': {
          exitCode: 0,
          stdout: '29.6.1|windows\n',
          stderr: '',
        },
      },
    ]) {
      const runner = commandRunner(overrides);
      await assert.rejects(
        runMigrationDryRun({
          root,
          evidencePath: join(root, 'bad.json'),
          run: runner.run,
          env: {},
        }),
      );
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('either reset failure prevents success and still invokes scoped cleanup', async () => {
  const root = fixture();
  try {
    for (const failureAt of [0, 1]) {
      let resets = 0;
      const base = commandRunner();
      const calls = [];
      const run = (command, args) => {
        calls.push({ command, args });
        if (args.includes('reset')) {
          resets += 1;
          if (resets === failureAt + 1) return { exitCode: 1, stdout: '', stderr: 'reset failed' };
        }
        return base.run(command, args);
      };
      await assert.rejects(
        runMigrationDryRun({
          root,
          evidencePath: join(root, `failure-${failureAt}.json`),
          run,
          env: {},
          platform: 'linux',
          makeTempDir: () => {
            const path = join(root, `work-${failureAt}`);
            mkdirSync(path, { recursive: true });
            return path;
          },
          allocatePort: async () => 40000,
        }),
      );
      assert.equal(
        calls.some(({ args }) => args.includes('stop') && args.includes('--no-backup')),
        true,
      );
      const evidence = JSON.parse(readFileSync(join(root, `failure-${failureAt}.json`), 'utf8'));
      assert.equal(evidence.success, false);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('two successful resets and blank checks are required', async () => {
  const root = fixture();
  try {
    const { evidence, runner } = await successfulRun(root);
    assert.equal(evidence.success, true);
    assert.equal(evidence.resets.length, 2);
    const startIndexes = runner.calls.flatMap(({ args }, index) =>
      args.includes('start') ? [index] : [],
    );
    const resetIndexes = runner.calls.flatMap(({ args }, index) =>
      args.includes('reset') ? [index] : [],
    );
    assert.equal(startIndexes.length, 1);
    assert.equal(resetIndexes.length, 2);
    assert.ok(startIndexes[0] < resetIndexes[0]);
    assert.equal(
      runner.calls.filter(({ command, args }) => command === 'docker' && args[0] === 'exec').length,
      2,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('empty pre-existing Docker snapshots prove preservation and valid evidence', async () => {
  const root = fixture();
  try {
    const { evidence, runner } = await successfulRun(root, {
      'ps -a --format {{.ID}}|{{.Names}}': { exitCode: 0, stdout: '', stderr: '' },
    });
    assert.equal(evidence.success, true);
    assert.equal(
      runner.calls.filter(
        ({ command, args }) =>
          command === 'docker' && args[0] === 'ps' && args.includes('--format'),
      ).length,
      2,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('incomplete cleanup, remote access, linked state and unrelated mutation fail', async () => {
  const root = fixture();
  try {
    const evidence = successfulEvidence(root);
    for (const invalid of [
      { ...evidence, cleanup: { ...evidence.cleanup, volumes: false } },
      { ...evidence, remoteAccess: true },
      { ...evidence, preExistingContainersPreserved: false },
    ]) {
      assert.ok(validateEvidence(invalid, []).length > 0);
    }
    mkdirSync(join(root, 'supabase', '.temp'), { recursive: true });
    writeFileSync(join(root, 'supabase', '.temp', 'project-ref'), 'remote');
    await assert.rejects(
      runMigrationDryRun({ root, evidencePath: join(root, 'linked.json'), env: {} }),
    );
    assert.throws(() => assertContainersPreserved([{ id: 'one', name: 'app' }], []), /missing/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('leftover task container, volume or network fails cleanup', async () => {
  const root = fixture();
  try {
    for (const resource of ['ps', 'volume', 'network']) {
      const base = commandRunner();
      let stopping = false;
      const run = (command, args) => {
        if (args.includes('stop')) stopping = true;
        if (stopping && args[0] === resource)
          return { exitCode: 0, stdout: 'leftover\n', stderr: '' };
        return base.run(command, args);
      };
      await assert.rejects(
        runMigrationDryRun({
          root,
          evidencePath: join(root, `${resource}.json`),
          run,
          env: {},
          platform: 'linux',
          makeTempDir: () => {
            const path = join(root, `work-${resource}`);
            mkdirSync(path, { recursive: true });
            return path;
          },
          allocatePort: async () => 40000,
        }),
      );
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('commands are local/workdir-scoped and never broad or remote', async () => {
  const root = fixture();
  try {
    const { runner } = await successfulRun(root);
    const workdir = '/tmp/work dir';
    const reset = resetArguments(workdir);
    const stop = stopArguments(workdir);
    assert.deepEqual(reset, [
      'exec',
      'supabase',
      '--workdir',
      workdir,
      'db',
      'reset',
      '--local',
      '--no-seed',
    ]);
    assert.deepEqual(stop, ['exec', 'supabase', '--workdir', workdir, 'stop', '--no-backup']);
    assert.notEqual(reset[reset.indexOf('supabase') + 1], '--');
    assert.ok(reset.indexOf('--workdir') < reset.indexOf('db'));
    assert.ok(reset.indexOf('db') < reset.indexOf('reset'));
    for (const { args } of runner.calls) {
      assert.ok(Array.isArray(args));
      const commandLine = args.join(' ');
      assert.equal(commandLine.includes('supabase -- --workdir'), false);
      for (const forbidden of [
        'stop --all',
        'db push',
        'migration up --linked',
        'system prune',
        'container prune',
      ]) {
        assert.equal(commandLine.includes(forbidden), false);
      }
    }
    const args = runner.calls.flatMap((call) => call.args);
    for (const forbidden of ['--linked', '--remote', '--project-ref', '--db-url']) {
      assert.equal(args.includes(forbidden), false);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('Windows package-manager invocation resolves Node and the adjacent Corepack entry', () => {
  const launcher = 'C:\\tools\\pnpm.cmd';
  const entry = 'C:\\tools\\node_modules\\corepack\\dist\\pnpm.js';
  const args = ['exec', 'supabase', '--', '--workdir', 'C:\\work dir', 'db', 'reset'];
  const invocation = packageManagerInvocation(args, {
    platform: 'win32',
    env: { PATH: 'C:\\other;C:\\tools' },
    execPath: 'C:\\Program Files\\nodejs\\node.exe',
    fileExists: (path) => [launcher, entry, 'C:\\Program Files\\nodejs\\node.exe'].includes(path),
    readFile: (path) => {
      assert.equal(path, launcher);
      return '"%~dp0\\node_modules\\corepack\\dist\\pnpm.js" %*';
    },
    realpath: (path) => path,
  });
  assert.deepEqual(invocation, {
    command: 'C:\\Program Files\\nodejs\\node.exe',
    args: [entry, ...args],
  });
  assert.notEqual(invocation.args.slice(1), args);
  assert.equal(invocation.args.includes('shell'), false);
});

test('non-Windows package-manager invocation preserves the argument array', () => {
  const args = ['exec', 'supabase', '--version'];
  assert.deepEqual(packageManagerInvocation(args, { platform: 'linux' }), {
    command: 'pnpm',
    args,
  });
});

test('Windows package-manager invocation fails closed for missing launcher components', () => {
  const launcher = 'C:\\tools\\pnpm.cmd';
  const entry = 'C:\\tools\\node_modules\\corepack\\dist\\pnpm.js';
  const base = {
    platform: 'win32',
    env: { PATH: 'C:\\tools' },
    execPath: 'C:\\node\\node.exe',
    fileExists: (path) => [launcher, entry, 'C:\\node\\node.exe'].includes(path),
    readFile: () => 'corepack\\dist\\pnpm.js',
    realpath: (path) => path,
  };
  assert.throws(
    () => packageManagerInvocation([], { ...base, env: { PATH: 'C:\\missing' } }),
    /pnpm\.cmd/,
  );
  assert.throws(
    () => packageManagerInvocation([], { ...base, fileExists: (path) => path === launcher }),
    /JavaScript entry/,
  );
  assert.throws(
    () => packageManagerInvocation([], { ...base, readFile: () => 'unexpected launcher' }),
    /does not reference/,
  );
  assert.throws(
    () => packageManagerInvocation([], { ...base, realpath: () => 'D:\\elsewhere\\pnpm.js' }),
    /escapes|not adjacent/,
  );
});

test('default command runner uses argument arrays without a shell', () => {
  const source = readFileSync(resolve('scripts/migrations/local-migration-dry-run.mjs'), 'utf8');
  assert.match(source, /spawnSync\(command, args, \{/);
  assert.match(source, /shell: false/);
  assert.equal(source.includes('shell: true'), false);
});

test('CI orders the real harness before the guard with one runner-temp evidence path', () => {
  const workflow = readFileSync(resolve('.github/workflows/ci.yml'), 'utf8');
  const dryRun = workflow.indexOf('pnpm migration:dry-run -- --evidence "$MIGRATION_EVIDENCE"');
  const guard = workflow.indexOf('pnpm guard:migrations', dryRun);
  assert.ok(dryRun > 0 && guard > dryRun);
  assert.ok(workflow.includes('MIGRATION_EVIDENCE: ${{ runner.temp }}/migration-dry-run.json'));
  assert.equal(workflow.includes('supabase link'), false);
});
