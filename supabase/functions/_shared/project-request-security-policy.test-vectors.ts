import type {
  ProjectRequestSecurityAction,
  ProjectRequestSecurityDecision,
  ProjectRequestSecurityIdentity,
  ProjectRequestSecurityIdentityKind,
} from './project-request-security-policy.ts';

const allow = { decision: 'allow', reason: 'AUTHORIZED' } as const;
const deny = <Reason extends string>(reason: Reason) => ({ decision: 'deny', reason }) as const;

const customer = { kind: 'customer', subject: 'customer-a' } as const;
const staff = {
  kind: 'staff',
  subject: 'staff-a',
  capabilities: ['submit_intake', 'read_intake', 'transition_intake'],
} as const;
const service = (capability: string) => ({ kind: 'service', capability }) as const;

const matrixEntry = (
  identityKind: ProjectRequestSecurityIdentityKind,
  action: ProjectRequestSecurityAction,
  identity: ProjectRequestSecurityIdentity,
  expected: ProjectRequestSecurityDecision,
) => ({
  name: `${identityKind} ${action}`,
  identityKind,
  action,
  input: {
    action,
    boundary: 'edge_function',
    identity,
    ownerSubject: 'customer-a',
  },
  expected,
});

const MATRIX = [
  matrixEntry('public', 'submit_intake', { kind: 'public' }, allow),
  matrixEntry('public', 'read_intake', { kind: 'public' }, deny('ACTION_DENIED')),
  matrixEntry('public', 'transition_intake', { kind: 'public' }, deny('ACTION_DENIED')),
  matrixEntry('customer', 'submit_intake', customer, allow),
  matrixEntry('customer', 'read_intake', customer, allow),
  matrixEntry('customer', 'transition_intake', customer, deny('ACTION_DENIED')),
  matrixEntry('staff', 'submit_intake', staff, deny('ACTION_DENIED')),
  matrixEntry('staff', 'read_intake', staff, allow),
  matrixEntry('staff', 'transition_intake', staff, allow),
  matrixEntry('service', 'submit_intake', service('submit_intake'), allow),
  matrixEntry('service', 'read_intake', service('read_intake'), allow),
  matrixEntry('service', 'transition_intake', service('transition_intake'), allow),
] as const;

const publicRead = {
  action: 'read_intake',
  boundary: 'edge_function',
  identity: { kind: 'public' },
} as const;

export const PROJECT_REQUEST_SECURITY_TEST_VECTORS = {
  matrix: MATRIX,
  directBoundary: MATRIX.map((vector) => ({
    name: `direct browser/database ${vector.name}`,
    input: { ...vector.input, boundary: 'direct_browser_database' },
    expected: deny('BOUNDARY_DENIED'),
  })),
  negative: [
    {
      name: 'customer cross-account read',
      input: { ...MATRIX[4].input, ownerSubject: 'customer-b' },
      expected: deny('OWNER_MISMATCH'),
    },
    {
      name: 'customer read with omitted owner',
      input: {
        action: 'read_intake',
        boundary: 'edge_function',
        identity: customer,
      },
      expected: deny('OWNER_REQUIRED'),
    },
    {
      name: 'customer read with null owner',
      input: { ...MATRIX[4].input, ownerSubject: null },
      expected: deny('OWNER_REQUIRED'),
    },
    {
      name: 'staff missing capabilities',
      input: {
        ...MATRIX[7].input,
        identity: { kind: 'staff', subject: 'staff-a' },
      },
      expected: deny('INVALID_INPUT'),
    },
    {
      name: 'staff empty capabilities',
      input: {
        ...MATRIX[7].input,
        identity: { kind: 'staff', subject: 'staff-a', capabilities: [] },
      },
      expected: deny('CAPABILITY_DENIED'),
    },
    {
      name: 'staff wrong read capability',
      input: {
        ...MATRIX[7].input,
        identity: { kind: 'staff', subject: 'staff-a', capabilities: ['transition_intake'] },
      },
      expected: deny('CAPABILITY_DENIED'),
    },
    {
      name: 'staff wrong transition capability',
      input: {
        ...MATRIX[8].input,
        identity: { kind: 'staff', subject: 'staff-a', capabilities: ['read_intake'] },
      },
      expected: deny('CAPABILITY_DENIED'),
    },
    {
      name: 'staff wildcard capability',
      input: {
        ...MATRIX[7].input,
        identity: { kind: 'staff', subject: 'staff-a', capabilities: ['*'] },
      },
      expected: deny('CAPABILITY_DENIED'),
    },
    {
      name: 'staff role name is not a shortcut',
      input: {
        ...MATRIX[7].input,
        identity: { kind: 'staff', subject: 'staff-a', role: 'admin' },
      },
      expected: deny('INVALID_INPUT'),
    },
    {
      name: 'staff role cannot augment exact capabilities',
      input: {
        ...MATRIX[7].input,
        identity: {
          kind: 'staff',
          subject: 'staff-a',
          capabilities: ['read_intake'],
          role: 'admin',
        },
      },
      expected: deny('INVALID_INPUT'),
    },
    {
      name: 'service mismatched operation',
      input: { ...MATRIX[9].input, identity: service('read_intake') },
      expected: deny('CAPABILITY_DENIED'),
    },
    {
      name: 'service wildcard operation',
      input: { ...MATRIX[9].input, identity: service('*') },
      expected: deny('CAPABILITY_DENIED'),
    },
    {
      name: 'unknown action',
      input: { ...MATRIX[0].input, action: 'upload_intake' },
      expected: deny('INVALID_INPUT'),
    },
    {
      name: 'unknown boundary',
      input: { ...MATRIX[0].input, boundary: 'browser' },
      expected: deny('INVALID_INPUT'),
    },
    {
      name: 'unknown identity',
      input: { ...MATRIX[0].input, identity: { kind: 'admin' } },
      expected: deny('INVALID_INPUT'),
    },
    {
      name: 'unknown root key on otherwise allowed command',
      input: { ...MATRIX[0].input, extra: true },
      expected: deny('INVALID_INPUT'),
    },
    {
      name: 'unknown identity key',
      input: { ...MATRIX[0].input, identity: { kind: 'public', subject: 'anonymous' } },
      expected: deny('INVALID_INPUT'),
    },
    {
      name: 'null identity',
      input: { ...MATRIX[0].input, identity: null },
      expected: deny('INVALID_INPUT'),
    },
    {
      name: 'array identity',
      input: { ...MATRIX[0].input, identity: [] },
      expected: deny('INVALID_INPUT'),
    },
    {
      name: 'customer missing subject',
      input: { ...MATRIX[3].input, identity: { kind: 'customer' } },
      expected: deny('INVALID_INPUT'),
    },
    {
      name: 'customer empty subject',
      input: { ...MATRIX[3].input, identity: { kind: 'customer', subject: '' } },
      expected: deny('INVALID_INPUT'),
    },
    {
      name: 'staff capabilities are not an array',
      input: {
        ...MATRIX[7].input,
        identity: { kind: 'staff', subject: 'staff-a', capabilities: 'read_intake' },
      },
      expected: deny('INVALID_INPUT'),
    },
    {
      name: 'staff capability is not a string',
      input: {
        ...MATRIX[7].input,
        identity: { kind: 'staff', subject: 'staff-a', capabilities: [1] },
      },
      expected: deny('INVALID_INPUT'),
    },
    {
      name: 'service missing capability',
      input: { ...MATRIX[9].input, identity: { kind: 'service' } },
      expected: deny('INVALID_INPUT'),
    },
    {
      name: 'null root',
      input: null,
      expected: deny('INVALID_INPUT'),
    },
    {
      name: 'array root',
      input: [],
      expected: deny('INVALID_INPUT'),
    },
  ],
  denialInvariance: [
    {
      name: 'request metadata cannot change a public read denial',
      base: { input: publicRead, expected: deny('ACTION_DENIED') },
      variants: [
        {
          input: { ...publicRead, requestId: 'request-id-sensitive-marker' },
          expected: deny('INVALID_INPUT'),
        },
        {
          input: { ...publicRead, contactEmail: 'private@example.invalid' },
          expected: deny('INVALID_INPUT'),
        },
        {
          input: { ...publicRead, filename: 'sensitive-part-name.stl' },
          expected: deny('INVALID_INPUT'),
        },
        {
          input: { ...publicRead, canonicalPayload: 'canonical-payload-sensitive-marker' },
          expected: deny('INVALID_INPUT'),
        },
        {
          input: { ...publicRead, idempotencyKey: 'idempotency-sensitive-marker' },
          expected: deny('INVALID_INPUT'),
        },
      ],
      forbidden: [
        'request-id-sensitive-marker',
        'private@example.invalid',
        'sensitive-part-name.stl',
        'canonical-payload-sensitive-marker',
        'idempotency-sensitive-marker',
      ],
    },
  ],
  sensitive: [
    {
      name: 'ownership denial contains no subject values',
      input: {
        action: 'read_intake',
        boundary: 'edge_function',
        identity: { kind: 'customer', subject: 'customer-sensitive-subject' },
        ownerSubject: 'owner-sensitive-subject',
      },
      expected: deny('OWNER_MISMATCH'),
      forbidden: ['customer-sensitive-subject', 'owner-sensitive-subject'],
    },
    {
      name: 'capability denial contains no capability value',
      input: {
        ...MATRIX[9].input,
        identity: service('service-sensitive-capability'),
      },
      expected: deny('CAPABILITY_DENIED'),
      forbidden: ['service-sensitive-capability'],
    },
  ],
} as const;
