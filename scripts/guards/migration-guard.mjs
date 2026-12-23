import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrationManifest, PINNED_CLI_VERSION } from '../migrations/local-migration-dry-run.mjs';

function validString(value) {
  return typeof value === 'string' && value.length > 0;
}

export function validateEvidence(evidence, migrations) {
  const errors = [];
  if (!evidence || typeof evidence !== 'object' || Array.isArray(evidence)) {
    return ['Evidence must be a JSON object'];
  }
  if (evidence.schemaVersion !== 1) errors.push('schemaVersion must be 1');
  if (!validString(evidence.branch) || !/^[0-9a-f]{40}$/.test(evidence.head ?? '')) {
    errors.push('branch and HEAD are required');
  }
  if (evidence.cliVersion !== PINNED_CLI_VERSION) errors.push('CLI version is not pinned');
  if (
    !validString(evidence.docker?.context) ||
    !validString(evidence.docker?.version) ||
    evidence.docker?.os !== 'linux'
  ) {
    errors.push('Linux Docker context/version evidence is required');
  }
  if (!validString(evidence.projectId) || !validString(evidence.tempWorkdir)) {
    errors.push('project ID and temporary workdir are required');
  }
  if (evidence.remoteAccess !== false) errors.push('remote access is forbidden');
  if (evidence.preExistingContainersPreserved !== true) {
    errors.push('pre-existing containers were not preserved');
  }
  if (!Array.isArray(evidence.resets) || evidence.resets.length !== 2) {
    errors.push('exactly two resets are required');
  } else {
    evidence.resets.forEach((reset, index) => {
      if (reset?.exitCode !== 0 || reset?.publicTableCount !== 0) {
        errors.push(`reset ${index + 1} did not produce a blank schema`);
      }
    });
  }
  for (const resource of ['containers', 'volumes', 'networks', 'tempWorkdirRemoved']) {
    if (evidence.cleanup?.[resource] !== true) errors.push(`cleanup.${resource} is not proven`);
  }
  if (existsSync(evidence.tempWorkdir)) errors.push('temporary workdir still exists');
  if (
    !validString(evidence.startedAt) ||
    !validString(evidence.finishedAt) ||
    !Number.isFinite(Date.parse(evidence.startedAt)) ||
    !Number.isFinite(Date.parse(evidence.finishedAt))
  ) {
    errors.push('valid timestamps are required');
  }
  if (JSON.stringify(evidence.migrations) !== JSON.stringify(migrations)) {
    errors.push('migration manifest does not match current bytes');
  }
  if (evidence.success !== true) errors.push('evidence is not successful');
  return errors;
}

export function evaluateMigrationGuard({ root = process.cwd(), evidencePath } = {}) {
  const migrations = migrationManifest(resolve(root, 'supabase/migrations'));
  if (!evidencePath && migrations.length === 0) {
    return { status: 'NOT_APPLICABLE', errors: [] };
  }
  if (!evidencePath) return { status: 'FAIL_CLOSED', errors: ['Evidence path is required'] };
  let evidence;
  try {
    evidence = JSON.parse(readFileSync(resolve(evidencePath), 'utf8'));
  } catch (error) {
    return {
      status: 'FAIL_CLOSED',
      errors: [`Evidence is missing or malformed: ${error.message}`],
    };
  }
  const errors = validateEvidence(evidence, migrations);
  return { status: errors.length ? 'FAIL_CLOSED' : 'PASS', errors };
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : null;
if (invokedPath === fileURLToPath(import.meta.url)) {
  const result = evaluateMigrationGuard({ evidencePath: process.env.ATLAS_MIGRATION_EVIDENCE });
  if (result.status === 'NOT_APPLICABLE') {
    console.log('Migration dry-run: NOT_APPLICABLE (no migration SQL files)');
  } else if (result.status === 'PASS') {
    console.log('Migration dry-run: PASS (validated local evidence)');
  } else {
    console.error(`Migration dry-run: FAIL_CLOSED (${result.errors.join('; ')})`);
    process.exitCode = 1;
  }
}
