import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, posix, relative, resolve, sep, win32 } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PINNED_CLI_VERSION = '2.109.1';
const PROJECT_LABEL = 'com.docker.compose.project';

export function sqlFiles(directory) {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) return sqlFiles(path);
    return entry.isFile() && entry.name.toLowerCase().endsWith('.sql') ? [path] : [];
  });
}

export function migrationManifest(directory) {
  return sqlFiles(directory)
    .map((path) => ({
      path: relative(directory, path).split(sep).join('/'),
      sha256: createHash('sha256').update(readFileSync(path)).digest('hex'),
    }))
    .sort((left, right) => left.path.localeCompare(right.path));
}

export function defaultCommandRunner(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    shell: false,
    windowsHide: true,
    ...options,
  });
  if (result.error) return { exitCode: 1, stdout: '', stderr: result.error.message };
  return {
    exitCode: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

export function checked(run, command, args, label) {
  const result = run(command, args);
  if (result.exitCode !== 0) {
    throw new Error(`${label} failed (${result.exitCode}): ${result.stderr || result.stdout}`);
  }
  return result.stdout.trim();
}

export function packageManagerInvocation(
  args,
  {
    platform = process.platform,
    env = process.env,
    execPath = process.execPath,
    path = platform === 'win32' ? win32 : posix,
    fileExists = existsSync,
    readFile = readFileSync,
    realpath = realpathSync,
  } = {},
) {
  if (!Array.isArray(args)) throw new Error('Package-manager arguments must be an array');
  if (platform !== 'win32') return { command: 'pnpm', args: [...args] };

  const launcherName = 'pnpm.cmd';
  const directories = (env.PATH ?? env.Path ?? env.path ?? '')
    .split(path.delimiter)
    .filter(Boolean);
  const launcher = directories
    .map((directory) => path.resolve(directory, launcherName))
    .find((candidate) => fileExists(candidate));
  if (!launcher) throw new Error('Unable to resolve pnpm.cmd from PATH');

  const launcherDirectory = path.dirname(launcher);
  const corepackEntry = path.join(launcherDirectory, 'node_modules', 'corepack', 'dist', 'pnpm.js');
  const pnpmEntry = path.join(launcherDirectory, 'node_modules', 'pnpm', 'bin', 'pnpm.cjs');
  const entry = [corepackEntry, pnpmEntry].find((candidate) => fileExists(candidate));
  if (!entry) throw new Error('Unable to resolve the Node/Corepack pnpm JavaScript entry');

  const canonicalLauncher = realpath(launcher);
  const canonicalEntry = realpath(entry);
  if (path.dirname(canonicalLauncher) !== launcherDirectory) {
    throw new Error('Resolved pnpm.cmd escapes its PATH directory');
  }
  if (canonicalEntry !== corepackEntry && canonicalEntry !== pnpmEntry) {
    throw new Error('Resolved pnpm JavaScript entry is not adjacent to pnpm.cmd');
  }
  const source = readFile(launcher, 'utf8');
  if (!/(?:corepack|pnpm)(?:\\|\/|\.js|\.cjs)/i.test(source)) {
    throw new Error('pnpm.cmd does not reference a Node/Corepack pnpm launcher');
  }
  if (!fileExists(execPath)) throw new Error('Unable to resolve the Node.js executable');
  return { command: execPath, args: [entry, ...args] };
}

export function supabaseArguments(workdir, args) {
  return ['exec', 'supabase', '--workdir', workdir, ...args];
}

export function startArguments(workdir) {
  return supabaseArguments(workdir, ['start']);
}

export function resetArguments(workdir) {
  return supabaseArguments(workdir, ['db', 'reset', '--local', '--no-seed']);
}

export function stopArguments(workdir) {
  return supabaseArguments(workdir, ['stop', '--no-backup']);
}

export function assertLocalEnvironment(env = process.env) {
  const remoteVariables = [
    'SUPABASE_DB_URL',
    'DATABASE_URL',
    'SUPABASE_PROJECT_REF',
    'SUPABASE_ACCESS_TOKEN',
  ];
  if (remoteVariables.some((name) => env[name])) {
    throw new Error('Remote Supabase/database environment is forbidden');
  }
}

export function dockerSnapshot(run) {
  const output = checked(
    run,
    'docker',
    ['ps', '-a', '--format', '{{.ID}}|{{.Names}}'],
    'Docker container snapshot',
  );
  return output
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const [id, ...name] = line.split('|');
      return { id, name: name.join('|') };
    })
    .sort((left, right) => left.id.localeCompare(right.id));
}

export function assertContainersPreserved(before, after) {
  const remaining = new Map(after.map((container) => [container.id, container.name]));
  for (const container of before) {
    if (remaining.get(container.id) !== container.name) {
      throw new Error(`Pre-existing container changed or missing: ${container.id}`);
    }
  }
}

export function projectResources(run, projectId) {
  const ids = (resource) => {
    const output = checked(
      run,
      'docker',
      [
        resource,
        resource === 'ps' ? '-aq' : 'ls',
        ...(resource === 'ps' ? [] : ['-q']),
        '--filter',
        `label=${PROJECT_LABEL}=${projectId}`,
      ],
      `Docker ${resource} inventory`,
    );
    return output.split(/\r?\n/).filter(Boolean).sort();
  };
  return {
    containers: ids('ps'),
    volumes: ids('volume'),
    networks: ids('network'),
  };
}

export function assertCleanup(resources, tempWorkdir) {
  if (
    resources.containers.length ||
    resources.volumes.length ||
    resources.networks.length ||
    existsSync(tempWorkdir)
  ) {
    throw new Error('Scoped Docker resources or temporary workdir remain');
  }
}

function freePort() {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.unref();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close((error) => (error ? reject(error) : resolvePort(port)));
    });
  });
}

export async function isolatedConfig(configPath, destination, projectId, allocatePort = freePort) {
  let config = readFileSync(configPath, 'utf8');
  config = config.replace(/^project_id\s*=.*$/m, `project_id = "${projectId}"`);
  const ports = {
    api: await allocatePort(),
    db: await allocatePort(),
    shadow: await allocatePort(),
    pooler: await allocatePort(),
    studio: await allocatePort(),
    smtp: await allocatePort(),
    analytics: await allocatePort(),
    inspector: await allocatePort(),
  };
  const replacements = [
    [
      /\[api\][\s\S]*?(?=^\[)/m,
      (section) => section.replace(/^port\s*=.*$/m, `port = ${ports.api}`),
    ],
    [
      /\[db\][\s\S]*?(?=^\[)/m,
      (section) =>
        section
          .replace(/^port\s*=.*$/m, `port = ${ports.db}`)
          .replace(/^shadow_port\s*=.*$/m, `shadow_port = ${ports.shadow}`),
    ],
    [
      /\[db\.pooler\][\s\S]*?(?=^\[)/m,
      (section) => section.replace(/^port\s*=.*$/m, `port = ${ports.pooler}`),
    ],
    [
      /\[studio\][\s\S]*?(?=^\[)/m,
      (section) => section.replace(/^port\s*=.*$/m, `port = ${ports.studio}`),
    ],
    [
      /\[local_smtp\][\s\S]*?(?=^\[)/m,
      (section) => section.replace(/^port\s*=.*$/m, `port = ${ports.smtp}`),
    ],
    [
      /\[analytics\][\s\S]*?(?=^\[)/m,
      (section) => section.replace(/^port\s*=.*$/m, `port = ${ports.analytics}`),
    ],
    [
      /\[edge_runtime\][\s\S]*?(?=^\[)/m,
      (section) =>
        section.replace(/^inspector_port\s*=.*$/m, `inspector_port = ${ports.inspector}`),
    ],
  ];
  for (const [pattern, replace] of replacements) {
    if (!pattern.test(config))
      throw new Error('Frozen config is missing a required service section');
    config = config.replace(pattern, replace);
  }
  const disabled = [
    'api',
    'realtime',
    'studio',
    'local_smtp',
    'storage',
    'edge_runtime',
    'analytics',
  ];
  for (const service of disabled) {
    const pattern = new RegExp(`\\[${service.replace('.', '\\.')}\\][\\s\\S]*?(?=^\\[)`, 'm');
    config = config.replace(pattern, (section) =>
      section.replace(/^enabled\s*=.*$/m, 'enabled = false'),
    );
  }
  writeFileSync(destination, config);
  return ports;
}

function parseArguments(args) {
  const filtered = args[0] === '--' ? args.slice(1) : args;
  if (filtered.length !== 2 || filtered[0] !== '--evidence' || !filtered[1]) {
    throw new Error('Usage: migration:dry-run -- --evidence <absolute-path>');
  }
  if (!isAbsolute(filtered[1])) throw new Error('Evidence path must be absolute');
  return resolve(filtered[1]);
}

function writeEvidence(path, evidence) {
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.${process.pid}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(evidence, null, 2)}\n`, { flag: 'wx' });
  renameSync(temporary, path);
}

function repositoryRoot() {
  return resolve(dirname(fileURLToPath(import.meta.url)), '../..');
}

function gitValue(run, root, args) {
  return checked(run, 'git', ['-C', root, ...args], 'Git repository identity');
}

export async function runMigrationDryRun({
  root = repositoryRoot(),
  evidencePath,
  run = defaultCommandRunner,
  env = process.env,
  platform = process.platform,
  packageManager = (args) => packageManagerInvocation(args, { env, platform }),
  makeTempDir = () => mkdtempSync(join(tmpdir(), 'atlas-migration-')),
  projectId = `atlas-migration-${randomUUID().replaceAll('-', '').slice(0, 16)}`,
  allocatePort,
} = {}) {
  const startedAt = new Date().toISOString();
  let tempWorkdir;
  let before;
  let evidence;
  let failure;
  const cleanup = { containers: false, volumes: false, networks: false, tempWorkdirRemoved: false };
  try {
    if (!evidencePath) throw new Error('An explicit evidence path is required');
    assertLocalEnvironment(env);
    if (existsSync(join(root, 'supabase', '.temp', 'project-ref'))) {
      throw new Error('Linked Supabase project state is forbidden');
    }
    const pnpm = (args) => {
      const invocation = packageManager(args);
      return run(invocation.command, invocation.args);
    };
    const cliVersion = (() => {
      const result = pnpm(['exec', 'supabase', '--version']);
      if (result.exitCode !== 0) {
        throw new Error(
          `Workspace Supabase CLI failed (${result.exitCode}): ${result.stderr || result.stdout}`,
        );
      }
      return result.stdout.trim();
    })();
    if (cliVersion !== PINNED_CLI_VERSION)
      throw new Error(`Unsupported Supabase CLI: ${cliVersion}`);
    const context = checked(run, 'docker', ['context', 'show'], 'Docker context');
    const dockerInfo = checked(
      run,
      'docker',
      ['info', '--format', '{{.ServerVersion}}|{{.OSType}}'],
      'Docker daemon',
    );
    const [version, os] = dockerInfo.split('|');
    if (os !== 'linux') throw new Error(`Docker server must be Linux, got: ${os}`);
    before = dockerSnapshot(run);
    const migrations = migrationManifest(join(root, 'supabase', 'migrations'));
    tempWorkdir = makeTempDir();
    mkdirSync(join(tempWorkdir, 'supabase'), { recursive: true });
    cpSync(join(root, 'supabase', 'config.toml'), join(tempWorkdir, 'supabase', 'config.toml'));
    const sourceMigrations = join(root, 'supabase', 'migrations');
    if (existsSync(sourceMigrations)) {
      cpSync(sourceMigrations, join(tempWorkdir, 'supabase', 'migrations'), { recursive: true });
    } else {
      mkdirSync(join(tempWorkdir, 'supabase', 'migrations'));
    }
    await isolatedConfig(
      join(root, 'supabase', 'config.toml'),
      join(tempWorkdir, 'supabase', 'config.toml'),
      projectId,
      allocatePort,
    );
    evidence = {
      schemaVersion: 1,
      branch: gitValue(run, root, ['branch', '--show-current']),
      head: gitValue(run, root, ['rev-parse', 'HEAD']),
      cliVersion,
      docker: { context, version, os },
      projectId,
      tempWorkdir,
      migrations,
      resets: [],
      remoteAccess: false,
      preExistingContainersPreserved: false,
      cleanup,
      startedAt,
      finishedAt: null,
      success: false,
    };
    const start = pnpm(startArguments(tempWorkdir));
    if (start.exitCode !== 0) {
      throw new Error(`Local start failed: ${start.stderr || start.stdout}`);
    }
    for (let index = 0; index < 2; index += 1) {
      const reset = pnpm(resetArguments(tempWorkdir));
      if (reset.exitCode !== 0) {
        throw new Error(`Local reset ${index + 1} failed: ${reset.stderr || reset.stdout}`);
      }
      const containers = projectResources(run, projectId).containers;
      const database = containers.find((id) =>
        checked(
          run,
          'docker',
          ['inspect', '--format', '{{.Name}}', id],
          'Database container name',
        ).includes('_db'),
      );
      if (!database) throw new Error('Unique local database container was not found');
      const count = checked(
        run,
        'docker',
        [
          'exec',
          database,
          'psql',
          '-U',
          'postgres',
          '-d',
          'postgres',
          '-At',
          '-c',
          "SELECT count(*) FROM pg_tables WHERE schemaname = 'public';",
        ],
        'Blank public schema check',
      );
      const publicTableCount = Number(count);
      if (!Number.isInteger(publicTableCount) || publicTableCount !== 0) {
        throw new Error(`Public schema is not blank: ${count}`);
      }
      evidence.resets.push({ exitCode: reset.exitCode, publicTableCount });
    }
  } catch (error) {
    failure = error;
  } finally {
    if (tempWorkdir) {
      try {
        const stop = packageManager(stopArguments(tempWorkdir));
        const stopResult = run(stop.command, stop.args);
        if (stopResult.exitCode !== 0) {
          failure ??= new Error(`Scoped stop failed: ${stopResult.stderr || stopResult.stdout}`);
        } else {
          const resources = projectResources(run, projectId);
          cleanup.containers = resources.containers.length === 0;
          cleanup.volumes = resources.volumes.length === 0;
          cleanup.networks = resources.networks.length === 0;
        }
      } catch (error) {
        failure ??= error;
      }
      try {
        rmSync(tempWorkdir, { recursive: true, force: true });
        cleanup.tempWorkdirRemoved = !existsSync(tempWorkdir);
      } catch (error) {
        failure ??= error;
      }
    }
    if (before !== undefined) {
      try {
        assertContainersPreserved(before, dockerSnapshot(run));
        if (evidence) evidence.preExistingContainersPreserved = true;
      } catch (error) {
        failure ??= error;
      }
    }
  }
  const success =
    !failure && evidence?.resets.length === 2 && Object.values(cleanup).every(Boolean);
  if (evidence) {
    evidence.finishedAt = new Date().toISOString();
    evidence.success = success;
    if (!success)
      evidence.error = failure?.message ?? 'Two resets and complete cleanup are required';
    writeEvidence(evidencePath, evidence);
  }
  if (!success) throw failure ?? new Error('Migration dry-run did not complete');
  return evidence;
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : null;
if (invokedPath === fileURLToPath(import.meta.url)) {
  try {
    const evidencePath = parseArguments(process.argv.slice(2));
    const evidence = await runMigrationDryRun({ evidencePath });
    console.log(`Migration dry-run: PASS (${evidence.resets.length} blank local resets)`);
  } catch (error) {
    console.error(`Migration dry-run: FAIL_CLOSED (${error.message})`);
    process.exitCode = 1;
  }
}
