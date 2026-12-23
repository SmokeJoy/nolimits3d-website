import { describe, expect, expectTypeOf, it } from 'vitest';
import { CLIENT_DATA_STATUS, GOVERNED_CLIENT_DATA_FIELDS } from '@atlas/domain';
import {
  CLIENT_DATA_API_OPERATIONS,
  CLIENT_DATA_API_OPERATION_VALUES,
  CLIENT_DATA_CAPABILITY,
  CLIENT_DATA_CAPABILITY_VALUES,
  validateClientDataCommand,
  type ClientDataCapability,
  type ClientDataServerContext,
} from '@atlas/api-contracts';

interface TestFieldInput {
  id: string;
  label?: string;
  required?: unknown;
  status: string;
  providedValue?: unknown;
  approvalSignature?: unknown;
  secretPathApproved?: unknown;
}

interface TestCategoryInput {
  id: string;
  label: string;
  fields: TestFieldInput[];
}

interface TestManifestInput {
  $schemaVersion: string;
  purpose: string;
  categories: TestCategoryInput[];
}

function buildSyntheticApprovedManifest(): TestManifestInput {
  const categoriesMap: Record<string, TestFieldInput[]> = {
    'business-identity': [],
    'commerce-catalog': [],
    'content-media': [],
    'testimonials-claims': [],
    'legal-commercial-copy': [],
    'provider-credentials': [],
  };

  for (const def of GOVERNED_CLIENT_DATA_FIELDS) {
    const fieldObj: TestFieldInput = {
      id: def.id,
      label: def.label,
      required: def.required,
      status: CLIENT_DATA_STATUS.APPROVED,
      approvalSignature: 'SYNTHETIC_TEST_AUDITOR_SIG_2026',
    };

    if (def.id === 'provider.secrets') {
      fieldObj.secretPathApproved = 'synthetic://vault/credentials/test-only';
      fieldObj.providedValue = null;
    } else {
      fieldObj.providedValue = `SYNTHETIC_VALID_VALUE_FOR_${def.id.toUpperCase()}`;
    }

    const catFields = categoriesMap[def.categoryId];
    if (catFields) {
      catFields.push(fieldObj);
    }
  }

  return {
    $schemaVersion: '1.0',
    purpose: 'SYNTHETIC_TEST_ONLY_MANIFEST_NOT_REAL_DATA',
    categories: Object.entries(categoriesMap).map(([id, fields]) => ({
      id,
      label: `Category ${id}`,
      fields,
    })),
  };
}

function buildSyntheticMissingManifest(): TestManifestInput {
  const categoriesMap: Record<string, TestFieldInput[]> = {
    'business-identity': [],
    'commerce-catalog': [],
    'content-media': [],
    'testimonials-claims': [],
    'legal-commercial-copy': [],
    'provider-credentials': [],
  };

  for (const def of GOVERNED_CLIENT_DATA_FIELDS) {
    const fieldObj: TestFieldInput = {
      id: def.id,
      label: def.label,
      required: def.required,
      status: CLIENT_DATA_STATUS.MISSING,
      providedValue: null,
      approvalSignature: null,
    };

    const catFields = categoriesMap[def.categoryId];
    if (catFields) {
      catFields.push(fieldObj);
    }
  }

  return {
    $schemaVersion: '1.0',
    purpose: 'SYNTHETIC_CURRENT_MISSING_MANIFEST_TEST',
    categories: Object.entries(categoriesMap).map(([id, fields]) => ({
      id,
      label: `Category ${id}`,
      fields,
    })),
  };
}

function buildValidServerContext(
  capabilities: readonly string[] = [CLIENT_DATA_CAPABILITY.WRITE, CLIENT_DATA_CAPABILITY.READ],
): ClientDataServerContext {
  return {
    actorId: 'srv_admin_test_001',
    requestTimestamp: '2026-11-05T14:30:00.000Z',
    capabilities,
  };
}

describe('WPR-M2 Client Data API Contracts (@atlas/api-contracts)', () => {
  it('exports literal operations and capabilities', () => {
    expect(CLIENT_DATA_API_OPERATIONS.VALIDATE).toBe('validate');
    expect(CLIENT_DATA_API_OPERATIONS.STAGE).toBe('stage');
    expect(CLIENT_DATA_API_OPERATION_VALUES).toEqual(['validate', 'stage']);
    expect(CLIENT_DATA_CAPABILITY.WRITE).toBe('client-data.write');
    expect(CLIENT_DATA_CAPABILITY.READ).toBe('client-data.read');
    expect(CLIENT_DATA_CAPABILITY_VALUES).toEqual(['client-data.write', 'client-data.read']);
  });

  it('derives ClientDataCapability from literal constants, not arbitrary string', () => {
    // Correction #3: ClientDataCapability must be a literal union, not string
    expectTypeOf<'client-data.write'>().toMatchTypeOf<ClientDataCapability>();
    expectTypeOf<'client-data.read'>().toMatchTypeOf<ClientDataCapability>();
    expectTypeOf<string>().not.toMatchTypeOf<ClientDataCapability>();
  });

  describe('Valid request envelopes', () => {
    it('processes a valid validation request without staging or persistence authority', () => {
      const manifest = buildSyntheticApprovedManifest();
      const context = buildValidServerContext();
      const command = {
        operation: CLIENT_DATA_API_OPERATIONS.VALIDATE,
        idempotencyKey: 'idemp-val-001',
        manifest,
      };

      const result = validateClientDataCommand(command, context);

      expect(result.ok).toBe(true);
      expect(result.operation).toBe('validate');
      expect(result.idempotencyKey).toBe('idemp-val-001');
      expect(result.stageEligible).toBe(false);
      expect(result.domainValid).toBe(true);
      expect(result.isProductionReady).toBe(true);
      expect(result.issues).toHaveLength(0);
      expect(result.details?.approvedRequiredCount).toBe(26);
    });

    it('processes a valid stage request with write capability and production-ready manifest', () => {
      const manifest = buildSyntheticApprovedManifest();
      const context = buildValidServerContext([CLIENT_DATA_CAPABILITY.WRITE]);
      const command = {
        operation: CLIENT_DATA_API_OPERATIONS.STAGE,
        idempotencyKey: 'idemp-stage-001',
        manifest,
      };

      const result = validateClientDataCommand(command, context);

      expect(result.ok).toBe(true);
      expect(result.operation).toBe('stage');
      expect(result.idempotencyKey).toBe('idemp-stage-001');
      expect(result.stageEligible).toBe(true);
      expect(result.domainValid).toBe(true);
      expect(result.isProductionReady).toBe(true);
      expect(result.issues).toHaveLength(0);
    });
  });

  describe('No persistence-success fields in any response', () => {
    it('never contains staged, persisted, saved, committed or other persistence fields', () => {
      const manifest = buildSyntheticApprovedManifest();
      const context = buildValidServerContext([CLIENT_DATA_CAPABILITY.WRITE]);

      // Test both validate and stage operations
      for (const op of [CLIENT_DATA_API_OPERATIONS.VALIDATE, CLIENT_DATA_API_OPERATIONS.STAGE]) {
        const command = {
          operation: op,
          idempotencyKey: `idemp-persist-check-${op}`,
          manifest,
        };
        const result = validateClientDataCommand(command, context);
        const resultKeys = Object.keys(result);

        expect(resultKeys).not.toContain('staged');
        expect(resultKeys).not.toContain('persisted');
        expect(resultKeys).not.toContain('saved');
        expect(resultKeys).not.toContain('committed');
        expect(resultKeys).not.toContain('written');
        expect(resultKeys).not.toContain('stored');
        expect(resultKeys).not.toContain('inserted');
        expect(resultKeys).not.toContain('updated');
        expect(resultKeys).not.toContain('deleted');
      }
    });

    it('failure responses also lack persistence-success fields', () => {
      const context = buildValidServerContext();
      const result = validateClientDataCommand(null, context);
      const resultKeys = Object.keys(result);

      expect(resultKeys).not.toContain('staged');
      expect(resultKeys).not.toContain('persisted');
      expect(resultKeys).not.toContain('saved');
      expect(resultKeys).not.toContain('committed');
    });
  });

  describe('Envelope and unknown property boundaries', () => {
    it('fails closed on malformed command envelope', () => {
      const context = buildValidServerContext();
      const invalidCommands: unknown[] = [null, undefined, 'string', 12345, true, []];

      for (const cmd of invalidCommands) {
        const result = validateClientDataCommand(cmd, context);
        expect(result.ok).toBe(false);
        expect(result.stageEligible).toBe(false);
        expect(result.issues.some((i) => i.code === 'INVALID_COMMAND_ENVELOPE')).toBe(true);
      }
    });

    it('rejects caller-supplied identity, capabilities or unknown command properties', () => {
      const manifest = buildSyntheticApprovedManifest();
      const context = buildValidServerContext();
      const maliciousCommand = {
        operation: CLIENT_DATA_API_OPERATIONS.VALIDATE,
        idempotencyKey: 'idemp-002',
        manifest,
        actorId: 'attacker_impersonated_actor',
        capabilities: ['root.bypass'],
        approvalDecision: 'auto-approved',
        secrets: 'stolen_credentials',
      };

      const result = validateClientDataCommand(maliciousCommand, context);

      expect(result.ok).toBe(false);
      expect(result.stageEligible).toBe(false);
      const forbiddenIssues = result.issues.filter((i) => i.code === 'FORBIDDEN_COMMAND_PROPERTY');
      expect(forbiddenIssues.length).toBeGreaterThanOrEqual(4);
    });
  });

  describe('Operation and idempotency validations', () => {
    it('rejects invalid or missing command operations', () => {
      const manifest = buildSyntheticApprovedManifest();
      const context = buildValidServerContext();

      const invalidOps: unknown[] = ['publish', 'delete', 'execute', '', 123, null, undefined];
      for (const op of invalidOps) {
        const command = {
          operation: op,
          idempotencyKey: 'idemp-test',
          manifest,
        };
        const result = validateClientDataCommand(command, context);
        expect(result.ok).toBe(false);
        expect(result.issues.some((i) => i.code === 'INVALID_OPERATION')).toBe(true);
      }
    });

    it('requires a bounded non-empty idempotency key', () => {
      const manifest = buildSyntheticApprovedManifest();
      const context = buildValidServerContext();

      const invalidKeys: unknown[] = [
        '',
        '   ',
        null,
        undefined,
        12345,
        'a'.repeat(129), // exceeds 128 characters
      ];

      for (const key of invalidKeys) {
        const command = {
          operation: CLIENT_DATA_API_OPERATIONS.VALIDATE,
          idempotencyKey: key,
          manifest,
        };
        const result = validateClientDataCommand(command, context);
        expect(result.ok).toBe(false);
        expect(result.issues.some((i) => i.code === 'INVALID_IDEMPOTENCY_KEY')).toBe(true);
      }
    });
  });

  describe('Server context validations', () => {
    it('fails closed on malformed or missing server context', () => {
      const manifest = buildSyntheticApprovedManifest();
      const command = {
        operation: CLIENT_DATA_API_OPERATIONS.VALIDATE,
        idempotencyKey: 'idemp-ctx-test',
        manifest,
      };

      const invalidContexts: unknown[] = [
        null,
        undefined,
        'context-string',
        [],
        { actorId: '', requestTimestamp: '2026-11-05T14:00:00Z', capabilities: [] },
        { actorId: 'valid_actor', requestTimestamp: 'invalid-date', capabilities: [] },
        {
          actorId: 'valid_actor',
          requestTimestamp: '2026-11-05T14:00:00Z',
          capabilities: 'not-array',
        },
      ];

      for (const ctx of invalidContexts) {
        const result = validateClientDataCommand(command, ctx);
        expect(result.ok).toBe(false);
        expect(
          result.issues.some(
            (i) =>
              i.code === 'INVALID_SERVER_CONTEXT' ||
              i.code === 'INVALID_CONTEXT_ACTOR_ID' ||
              i.code === 'INVALID_CONTEXT_TIMESTAMP' ||
              i.code === 'INVALID_CONTEXT_CAPABILITIES',
          ),
        ).toBe(true);
      }
    });

    it('rejects server context with mixed/non-string capability array members', () => {
      // Correction #2: Reject the complete server context when any capability
      // member is not a string. Do not filter malformed members and continue.
      const manifest = buildSyntheticApprovedManifest();
      const command = {
        operation: CLIENT_DATA_API_OPERATIONS.STAGE,
        idempotencyKey: 'idemp-mixed-caps',
        manifest,
      };

      const mixedCapabilityContexts: unknown[] = [
        {
          actorId: 'valid',
          requestTimestamp: '2026-11-05T14:00:00Z',
          capabilities: ['client-data.write', 123],
        },
        {
          actorId: 'valid',
          requestTimestamp: '2026-11-05T14:00:00Z',
          capabilities: [null, 'client-data.write'],
        },
        {
          actorId: 'valid',
          requestTimestamp: '2026-11-05T14:00:00Z',
          capabilities: ['client-data.write', undefined],
        },
        { actorId: 'valid', requestTimestamp: '2026-11-05T14:00:00Z', capabilities: [true, false] },
        {
          actorId: 'valid',
          requestTimestamp: '2026-11-05T14:00:00Z',
          capabilities: [{ cap: 'client-data.write' }],
        },
        {
          actorId: 'valid',
          requestTimestamp: '2026-11-05T14:00:00Z',
          capabilities: [['client-data.write']],
        },
      ];

      for (const ctx of mixedCapabilityContexts) {
        const result = validateClientDataCommand(command, ctx);
        expect(result.ok).toBe(false);
        expect(result.stageEligible).toBe(false);
        expect(result.issues.some((i) => i.code === 'INVALID_CONTEXT_CAPABILITIES')).toBe(true);
      }
    });

    it('rejects stage with invalid actor even when capabilities and manifest are valid', () => {
      const manifest = buildSyntheticApprovedManifest();
      const command = {
        operation: CLIENT_DATA_API_OPERATIONS.STAGE,
        idempotencyKey: 'idemp-bad-actor',
        manifest,
      };

      const badActorContexts: unknown[] = [
        {
          actorId: '',
          requestTimestamp: '2026-11-05T14:00:00Z',
          capabilities: ['client-data.write'],
        },
        {
          actorId: '   ',
          requestTimestamp: '2026-11-05T14:00:00Z',
          capabilities: ['client-data.write'],
        },
        {
          actorId: 123,
          requestTimestamp: '2026-11-05T14:00:00Z',
          capabilities: ['client-data.write'],
        },
      ];

      for (const ctx of badActorContexts) {
        const result = validateClientDataCommand(command, ctx);
        expect(result.ok).toBe(false);
        expect(result.stageEligible).toBe(false);
        expect(result.issues.some((i) => i.code === 'INVALID_CONTEXT_ACTOR_ID')).toBe(true);
      }
    });

    it('rejects stage with invalid timestamp even when actor and capabilities are valid', () => {
      const manifest = buildSyntheticApprovedManifest();
      const command = {
        operation: CLIENT_DATA_API_OPERATIONS.STAGE,
        idempotencyKey: 'idemp-bad-ts',
        manifest,
      };

      const badTimestampContexts: unknown[] = [
        { actorId: 'valid', requestTimestamp: 'not-a-date', capabilities: ['client-data.write'] },
        { actorId: 'valid', requestTimestamp: '', capabilities: ['client-data.write'] },
        { actorId: 'valid', requestTimestamp: 12345, capabilities: ['client-data.write'] },
        { actorId: 'valid', requestTimestamp: '2026', capabilities: ['client-data.write'] },
        { actorId: 'valid', requestTimestamp: '0', capabilities: ['client-data.write'] },
        { actorId: 'valid', requestTimestamp: '11/17/2026', capabilities: ['client-data.write'] },
        { actorId: 'valid', requestTimestamp: '2026-11-17', capabilities: ['client-data.write'] },
        {
          actorId: 'valid',
          requestTimestamp: '2026-02-30T14:00:00Z',
          capabilities: ['client-data.write'],
        },
      ];

      for (const ctx of badTimestampContexts) {
        const result = validateClientDataCommand(command, ctx);
        expect(result.ok).toBe(false);
        expect(result.stageEligible).toBe(false);
        expect(result.issues.some((i) => i.code === 'INVALID_CONTEXT_TIMESTAMP')).toBe(true);
      }
    });
  });

  describe('Staging capability and production-readiness security enforcement', () => {
    it('rejects stage operation when context lacks client-data.write capability', () => {
      const manifest = buildSyntheticApprovedManifest();
      // Context has only read capability
      const context = buildValidServerContext([CLIENT_DATA_CAPABILITY.READ]);
      const command = {
        operation: CLIENT_DATA_API_OPERATIONS.STAGE,
        idempotencyKey: 'idemp-stage-no-perm',
        manifest,
      };

      const result = validateClientDataCommand(command, context);

      expect(result.ok).toBe(false);
      expect(result.stageEligible).toBe(false);
      expect(result.issues.some((i) => i.code === 'UNAUTHORIZED_STAGE_CAPABILITY')).toBe(true);
    });

    it('rejects stage operation with empty capabilities array', () => {
      const manifest = buildSyntheticApprovedManifest();
      const context = buildValidServerContext([]);
      const command = {
        operation: CLIENT_DATA_API_OPERATIONS.STAGE,
        idempotencyKey: 'idemp-stage-empty-caps',
        manifest,
      };

      const result = validateClientDataCommand(command, context);

      expect(result.ok).toBe(false);
      expect(result.stageEligible).toBe(false);
      expect(result.issues.some((i) => i.code === 'UNAUTHORIZED_STAGE_CAPABILITY')).toBe(true);
    });

    it('rejects stage operation when manifest is not production ready (e.g. missing fields)', () => {
      const manifest = buildSyntheticMissingManifest();
      const context = buildValidServerContext([CLIENT_DATA_CAPABILITY.WRITE]);
      const command = {
        operation: CLIENT_DATA_API_OPERATIONS.STAGE,
        idempotencyKey: 'idemp-stage-not-ready',
        manifest,
      };

      const result = validateClientDataCommand(command, context);

      expect(result.ok).toBe(false);
      expect(result.stageEligible).toBe(false);
      expect(result.issues.some((i) => i.code === 'STAGE_MANIFEST_NOT_PRODUCTION_READY')).toBe(
        true,
      );
      expect(result.issues.some((i) => i.code === 'REQUIRED_FIELD_NOT_APPROVED')).toBe(true);
    });

    it('propagates domain raw secret rejection through the API envelope', () => {
      const manifest = buildSyntheticApprovedManifest();
      const providerCat = manifest.categories.find((c) => c.id === 'provider-credentials');
      const secretField = providerCat?.fields.find((f) => f.id === 'provider.secrets');
      if (secretField) {
        secretField.providedValue = 'sk_live_unauthorized_raw_secret_leak';
      }

      const context = buildValidServerContext([CLIENT_DATA_CAPABILITY.WRITE]);
      const command = {
        operation: CLIENT_DATA_API_OPERATIONS.STAGE,
        idempotencyKey: 'idemp-stage-secret-leak',
        manifest,
      };

      const result = validateClientDataCommand(command, context);

      expect(result.ok).toBe(false);
      expect(result.stageEligible).toBe(false);
      expect(
        result.issues.some(
          (i) => i.code === 'RAW_SECRET_FORBIDDEN' && i.fieldId === 'provider.secrets',
        ),
      ).toBe(true);
    });

    it('stageEligible is false for validate operations even with valid manifest and write capability', () => {
      const manifest = buildSyntheticApprovedManifest();
      const context = buildValidServerContext([CLIENT_DATA_CAPABILITY.WRITE]);
      const command = {
        operation: CLIENT_DATA_API_OPERATIONS.VALIDATE,
        idempotencyKey: 'idemp-validate-no-stage',
        manifest,
      };

      const result = validateClientDataCommand(command, context);

      expect(result.ok).toBe(true);
      expect(result.stageEligible).toBe(false);
    });
  });

  describe('Immutability guarantee', () => {
    it('does not mutate caller command or context inputs', () => {
      const manifest = buildSyntheticApprovedManifest();
      const context = buildValidServerContext();
      const command = {
        operation: CLIENT_DATA_API_OPERATIONS.VALIDATE,
        idempotencyKey: 'idemp-immut-001',
        manifest,
      };

      const cloneCmdBefore: unknown = JSON.parse(JSON.stringify(command));
      const cloneCtxBefore: unknown = JSON.parse(JSON.stringify(context));

      const result = validateClientDataCommand(command, context);

      expect(result.ok).toBe(true);
      expect(command).toEqual(cloneCmdBefore);
      expect(context).toEqual(cloneCtxBefore);
    });
  });
});
