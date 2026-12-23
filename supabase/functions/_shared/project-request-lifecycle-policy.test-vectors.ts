import { PROJECT_REQUEST_LIMITS } from './project-request-contract.ts';
import type { ProjectRequestLifecycleDecision } from './project-request-lifecycle-policy.ts';

export interface ProjectRequestLifecycleTestVector {
  readonly name: string;
  readonly input: unknown;
  readonly expected: ProjectRequestLifecycleDecision;
  readonly forbidden?: readonly string[];
}

const OPEN = { decision: 'retain', reason: 'REQUEST_OPEN' } as const;
const CONVERTED = {
  decision: 'separate_schedule_required',
  reason: 'CONVERTED_ORDER',
} as const;
const INVALID = { decision: 'invalid', reason: 'INVALID_INPUT' } as const;
const DELETE_DUE = {
  decision: 'delete_due',
  reason: 'CLOSED_UNCONVERTED_30_DAYS',
} as const;

const OPEN_PROJECT = {
  kind: 'project',
  state: 'open',
  evaluatedAt: '2026-01-01T00:00:00.000Z',
} as const;
const CLOSED_PROJECT = {
  kind: 'project',
  state: 'closed_unconverted',
  closedAt: '2026-01-01T00:00:00.000Z',
  evaluatedAt: '2026-01-15T00:00:00.000Z',
} as const;

const valid = (
  name: string,
  input: unknown,
  expected: ProjectRequestLifecycleDecision,
): ProjectRequestLifecycleTestVector => ({ name, input, expected });

const invalid = (
  name: string,
  input: unknown,
  forbidden?: readonly string[],
): ProjectRequestLifecycleTestVector => ({
  name,
  input,
  expected: INVALID,
  ...(forbidden === undefined ? {} : { forbidden }),
});

const retainUntil = (deleteAt: string): ProjectRequestLifecycleDecision => ({
  decision: 'retain_until',
  reason: 'CLOSED_UNCONVERTED_WINDOW',
  deleteAt,
});

const sensitiveUnknown = (
  key: string,
  value: unknown,
  forbidden: readonly string[],
): ProjectRequestLifecycleTestVector =>
  invalid(`unknown sensitive field: ${key}`, { ...OPEN_PROJECT, [key]: value }, forbidden);

export const PROJECT_REQUEST_LIFECYCLE_POLICY_TEST_VECTORS = {
  valid: [
    valid('project open with omitted attachment count', OPEN_PROJECT, OPEN),
    valid('project open with zero attachments', { ...OPEN_PROJECT, attachmentCount: 0 }, OPEN),
    valid('project open with one attachment', { ...OPEN_PROJECT, attachmentCount: 1 }, OPEN),
    valid(
      'print quote open with zero attachments',
      { ...OPEN_PROJECT, kind: 'print_quote', attachmentCount: 0 },
      OPEN,
    ),
    valid(
      'print quote open with in-limit positive attachment count',
      {
        ...OPEN_PROJECT,
        kind: 'print_quote',
        attachmentCount: PROJECT_REQUEST_LIMITS.attachmentCountMaximum,
      },
      OPEN,
    ),
    valid(
      'closed project one millisecond before thirty days',
      { ...CLOSED_PROJECT, evaluatedAt: '2026-01-30T23:59:59.999Z' },
      retainUntil('2026-01-31T00:00:00.000Z'),
    ),
    valid(
      'closed project exactly at thirty days',
      { ...CLOSED_PROJECT, evaluatedAt: '2026-01-31T00:00:00.000Z' },
      DELETE_DUE,
    ),
    valid(
      'closed project one millisecond after thirty days',
      { ...CLOSED_PROJECT, evaluatedAt: '2026-01-31T00:00:00.001Z' },
      DELETE_DUE,
    ),
    valid(
      'closed print quote with zero attachments',
      {
        ...CLOSED_PROJECT,
        kind: 'print_quote',
        attachmentCount: 0,
        evaluatedAt: '2026-01-02T00:00:00.000Z',
      },
      retainUntil('2026-01-31T00:00:00.000Z'),
    ),
    valid(
      'closed print quote with one attachment',
      {
        ...CLOSED_PROJECT,
        kind: 'print_quote',
        attachmentCount: 1,
        evaluatedAt: '2026-01-31T00:00:00.000Z',
      },
      DELETE_DUE,
    ),
    valid(
      'month crossing preserves exact UTC time',
      {
        ...CLOSED_PROJECT,
        closedAt: '2026-01-15T12:34:56.789Z',
        evaluatedAt: '2026-02-01T00:00:00.000Z',
      },
      retainUntil('2026-02-14T12:34:56.789Z'),
    ),
    valid(
      'year crossing reaches deletion due at exact UTC threshold',
      {
        ...CLOSED_PROJECT,
        closedAt: '2026-12-02T12:00:00.000Z',
        evaluatedAt: '2027-01-01T12:00:00.000Z',
      },
      DELETE_DUE,
    ),
    valid(
      'leap day crossing uses elapsed UTC hours',
      {
        ...CLOSED_PROJECT,
        closedAt: '2024-02-10T00:00:00.000Z',
        evaluatedAt: '2024-03-10T23:59:59.999Z',
      },
      retainUntil('2024-03-11T00:00:00.000Z'),
    ),
    valid(
      'spring DST crossing does not shift UTC threshold',
      {
        ...CLOSED_PROJECT,
        closedAt: '2024-03-09T12:34:56.789Z',
        evaluatedAt: '2024-04-08T12:34:56.788Z',
      },
      retainUntil('2024-04-08T12:34:56.789Z'),
    ),
    valid(
      'autumn DST crossing does not shift UTC threshold',
      {
        ...CLOSED_PROJECT,
        closedAt: '2024-10-26T01:30:00.000Z',
        evaluatedAt: '2024-11-25T01:30:00.000Z',
      },
      DELETE_DUE,
    ),
    valid(
      'converted project requires a separate schedule',
      {
        kind: 'project',
        state: 'converted_to_order',
        attachmentCount: 0,
        evaluatedAt: '2099-01-01T00:00:00.000Z',
      },
      CONVERTED,
    ),
    valid(
      'converted print quote never receives a deletion time',
      {
        kind: 'print_quote',
        state: 'converted_to_order',
        attachmentCount: PROJECT_REQUEST_LIMITS.attachmentCountMaximum,
        evaluatedAt: '2026-01-01T00:00:00.000Z',
      },
      CONVERTED,
    ),
  ] satisfies readonly ProjectRequestLifecycleTestVector[],
  invalid: [
    invalid('null root', null),
    invalid('array root', []),
    invalid('string root', 'open'),
    invalid('missing kind', { state: 'open', evaluatedAt: '2026-01-01T00:00:00.000Z' }),
    invalid('missing state', { kind: 'project', evaluatedAt: '2026-01-01T00:00:00.000Z' }),
    invalid('missing evaluatedAt', { kind: 'project', state: 'open' }),
    invalid('unsupported lantern kind', { ...OPEN_PROJECT, kind: 'lantern' }),
    invalid('unsupported generic upload kind', { ...OPEN_PROJECT, kind: 'generic_upload' }),
    invalid('non-string kind', { ...OPEN_PROJECT, kind: 1 }),
    invalid('unknown lifecycle state', { ...OPEN_PROJECT, state: 'deleted' }),
    invalid('non-string lifecycle state', { ...OPEN_PROJECT, state: null }),
    invalid('negative attachment count', { ...OPEN_PROJECT, attachmentCount: -1 }),
    invalid('fractional attachment count', { ...OPEN_PROJECT, attachmentCount: 1.5 }),
    invalid('non-finite attachment count', { ...OPEN_PROJECT, attachmentCount: Number.NaN }),
    invalid('infinite attachment count', {
      ...OPEN_PROJECT,
      attachmentCount: Number.POSITIVE_INFINITY,
    }),
    invalid('excess attachment count', {
      ...OPEN_PROJECT,
      attachmentCount: PROJECT_REQUEST_LIMITS.attachmentCountMaximum + 1,
    }),
    invalid('non-number attachment count', { ...OPEN_PROJECT, attachmentCount: '0' }),
    invalid('explicit undefined attachment count', {
      ...OPEN_PROJECT,
      attachmentCount: undefined,
    }),
    invalid('unknown root key', { ...OPEN_PROJECT, extra: true }),
    invalid('open request cannot carry closure timestamp', {
      ...OPEN_PROJECT,
      closedAt: '2025-12-01T00:00:00.000Z',
    }),
    invalid('converted order cannot carry closure timestamp', {
      kind: 'project',
      state: 'converted_to_order',
      closedAt: '2025-12-01T00:00:00.000Z',
      evaluatedAt: '2026-01-01T00:00:00.000Z',
    }),
    invalid('closed request missing closedAt', {
      kind: 'project',
      state: 'closed_unconverted',
      evaluatedAt: '2026-01-01T00:00:00.000Z',
    }),
    invalid('closed request with undefined closedAt', {
      ...CLOSED_PROJECT,
      closedAt: undefined,
    }),
    invalid('offset evaluatedAt', {
      ...CLOSED_PROJECT,
      evaluatedAt: '2026-01-15T01:00:00.000+01:00',
    }),
    invalid('offset closedAt', {
      ...CLOSED_PROJECT,
      closedAt: '2026-01-01T01:00:00.000+01:00',
    }),
    invalid('malformed evaluatedAt', { ...CLOSED_PROJECT, evaluatedAt: 'not-a-timestamp' }),
    invalid('impossible closedAt leap day', {
      ...CLOSED_PROJECT,
      closedAt: '2023-02-29T00:00:00.000Z',
    }),
    invalid('impossible evaluatedAt calendar day', {
      ...CLOSED_PROJECT,
      evaluatedAt: '2024-04-31T00:00:00.000Z',
    }),
    invalid('impossible month', { ...CLOSED_PROJECT, closedAt: '2024-13-01T00:00:00.000Z' }),
    invalid('noncanonical closedAt without milliseconds', {
      ...CLOSED_PROJECT,
      closedAt: '2026-01-01T00:00:00Z',
    }),
    invalid('noncanonical evaluatedAt with lowercase z', {
      ...CLOSED_PROJECT,
      evaluatedAt: '2026-01-15T00:00:00.000z',
    }),
    invalid('noncanonical closedAt without padding', {
      ...CLOSED_PROJECT,
      closedAt: '2026-1-01T00:00:00.000Z',
    }),
    invalid('noncanonical evaluatedAt with space separator', {
      ...CLOSED_PROJECT,
      evaluatedAt: '2026-01-15 00:00:00.000Z',
    }),
    invalid('noncanonical closedAt with extra fractional digits', {
      ...CLOSED_PROJECT,
      closedAt: '2026-01-01T00:00:00.000000Z',
    }),
    invalid('invalid twenty-four hour timestamp', {
      ...CLOSED_PROJECT,
      closedAt: '2026-01-01T24:00:00.000Z',
    }),
    invalid('unsupported leap-second timestamp', {
      ...CLOSED_PROJECT,
      evaluatedAt: '2026-06-30T23:59:60.000Z',
    }),
    invalid('non-string evaluatedAt', { ...CLOSED_PROJECT, evaluatedAt: 0 }),
    invalid('canonical input with deleteAt overflow', {
      ...CLOSED_PROJECT,
      closedAt: '9999-12-31T23:59:59.999Z',
      evaluatedAt: '9999-12-31T23:59:59.999Z',
    }),
    sensitiveUnknown('accountId', 'account-sensitive-marker', ['account-sensitive-marker']),
    sensitiveUnknown('claimToken', 'claim-sensitive-marker', ['claim-sensitive-marker']),
    sensitiveUnknown('requesterIdentity', 'requester-sensitive-marker', [
      'requester-sensitive-marker',
    ]),
    sensitiveUnknown('requestId', 'request-id-sensitive-marker', ['request-id-sensitive-marker']),
    sensitiveUnknown('idempotencyKey', 'idempotency-sensitive-marker', [
      'idempotency-sensitive-marker',
    ]),
    sensitiveUnknown('name', 'name-sensitive-marker', ['name-sensitive-marker']),
    sensitiveUnknown('email', 'private@example.invalid', ['private@example.invalid']),
    sensitiveUnknown('phone', 'phone-sensitive-marker', ['phone-sensitive-marker']),
    sensitiveUnknown('contact', { email: 'contact-private@example.invalid' }, [
      'contact-private@example.invalid',
    ]),
    sensitiveUnknown('requestText', 'request-text-sensitive-marker', [
      'request-text-sensitive-marker',
    ]),
    sensitiveUnknown('filename', 'filename-sensitive-marker.stl', [
      'filename-sensitive-marker.stl',
    ]),
    sensitiveUnknown('attachmentKey', 'attachment-key-sensitive-marker', [
      'attachment-key-sensitive-marker',
    ]),
    sensitiveUnknown('consentCopy', 'consent-copy-sensitive-marker', [
      'consent-copy-sensitive-marker',
    ]),
    sensitiveUnknown('controllerIdentity', 'controller-sensitive-marker', [
      'controller-sensitive-marker',
    ]),
    sensitiveUnknown('providerData', 'provider-sensitive-marker', ['provider-sensitive-marker']),
    sensitiveUnknown('customerAccountId', 'customer-account-sensitive-marker', [
      'customer-account-sensitive-marker',
    ]),
    sensitiveUnknown('passwordlessToken', 'passwordless-sensitive-marker', [
      'passwordless-sensitive-marker',
    ]),
  ] satisfies readonly ProjectRequestLifecycleTestVector[],
} as const;
