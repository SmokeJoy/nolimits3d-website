/** Operations covered by this policy; intake upload and fulfilment are outside its scope. */
export const PROJECT_REQUEST_SECURITY_ACTION_VALUES = [
  'submit_intake',
  'read_intake',
  'transition_intake',
] as const;

export type ProjectRequestSecurityAction = (typeof PROJECT_REQUEST_SECURITY_ACTION_VALUES)[number];

export const PROJECT_REQUEST_SECURITY_IDENTITY_VALUES = [
  'public',
  'customer',
  'staff',
  'service',
] as const;

export type ProjectRequestSecurityIdentityKind =
  (typeof PROJECT_REQUEST_SECURITY_IDENTITY_VALUES)[number];

export type ProjectRequestSecurityBoundary = 'edge_function' | 'direct_browser_database';

export type ProjectRequestSecurityIdentity =
  | { readonly kind: 'public' }
  | { readonly kind: 'customer'; readonly subject: string }
  | {
      readonly kind: 'staff';
      readonly subject: string;
      readonly capabilities: readonly string[];
    }
  | { readonly kind: 'service'; readonly capability: string };

/** Server-derived authorization facts only; request content and credentials are not accepted. */
export interface ProjectRequestSecurityInput {
  readonly action: ProjectRequestSecurityAction;
  readonly boundary: ProjectRequestSecurityBoundary;
  readonly identity: ProjectRequestSecurityIdentity;
  readonly ownerSubject?: string | null;
}

export type ProjectRequestSecurityDenialReason =
  | 'INVALID_INPUT'
  | 'BOUNDARY_DENIED'
  | 'ACTION_DENIED'
  | 'OWNER_REQUIRED'
  | 'OWNER_MISMATCH'
  | 'CAPABILITY_DENIED';

export type ProjectRequestSecurityDecision =
  | { readonly decision: 'allow'; readonly reason: 'AUTHORIZED' }
  | { readonly decision: 'deny'; readonly reason: ProjectRequestSecurityDenialReason };

type UnknownObject = Record<string, unknown>;

const ROOT_KEYS = new Set(['action', 'boundary', 'identity', 'ownerSubject']);

function isObject(value: unknown): value is UnknownObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasExactKeys(value: UnknownObject, expected: readonly string[]): boolean {
  const actual = Object.keys(value).sort();
  const sortedExpected = [...expected].sort();
  return (
    actual.length === sortedExpected.length &&
    actual.every((key, index) => key === sortedExpected[index])
  );
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isAction(value: unknown): value is ProjectRequestSecurityAction {
  return (
    typeof value === 'string' &&
    (PROJECT_REQUEST_SECURITY_ACTION_VALUES as readonly string[]).includes(value)
  );
}

function isBoundary(value: unknown): value is ProjectRequestSecurityBoundary {
  return value === 'edge_function' || value === 'direct_browser_database';
}

function parseCapabilities(value: unknown): readonly string[] | null {
  if (!Array.isArray(value)) return null;
  const capabilities: string[] = [];
  for (const capability of value) {
    if (!isNonEmptyString(capability)) return null;
    capabilities.push(capability);
  }
  return capabilities;
}

function parseIdentity(value: unknown): ProjectRequestSecurityIdentity | null {
  if (!isObject(value) || !Object.hasOwn(value, 'kind')) return null;

  switch (value['kind']) {
    case 'public':
      return hasExactKeys(value, ['kind']) ? { kind: 'public' } : null;
    case 'customer': {
      if (!hasExactKeys(value, ['kind', 'subject'])) return null;
      const subject = value['subject'];
      return isNonEmptyString(subject) ? { kind: 'customer', subject } : null;
    }
    case 'staff': {
      if (!hasExactKeys(value, ['kind', 'subject', 'capabilities'])) return null;
      const subject = value['subject'];
      const capabilities = parseCapabilities(value['capabilities']);
      return isNonEmptyString(subject) && capabilities !== null
        ? { kind: 'staff', subject, capabilities }
        : null;
    }
    case 'service': {
      if (!hasExactKeys(value, ['kind', 'capability'])) return null;
      const capability = value['capability'];
      return isNonEmptyString(capability) ? { kind: 'service', capability } : null;
    }
    default:
      return null;
  }
}

interface ParsedInput {
  readonly action: ProjectRequestSecurityAction;
  readonly boundary: ProjectRequestSecurityBoundary;
  readonly identity: ProjectRequestSecurityIdentity;
  readonly ownerSubject: string | null;
}

function parseInput(input: unknown): ParsedInput | null {
  if (!isObject(input)) return null;
  for (const key of Object.keys(input)) {
    if (!ROOT_KEYS.has(key)) return null;
  }
  if (
    !Object.hasOwn(input, 'action') ||
    !Object.hasOwn(input, 'boundary') ||
    !Object.hasOwn(input, 'identity')
  ) {
    return null;
  }

  const action = input['action'];
  const boundary = input['boundary'];
  const identity = parseIdentity(input['identity']);
  if (!isAction(action) || !isBoundary(boundary) || identity === null) return null;

  let ownerSubject: string | null = null;
  if (Object.hasOwn(input, 'ownerSubject')) {
    const candidate = input['ownerSubject'];
    if (candidate !== null && !isNonEmptyString(candidate)) return null;
    ownerSubject = candidate;
  }

  return { action, boundary, identity, ownerSubject };
}

function allow(): ProjectRequestSecurityDecision {
  return { decision: 'allow', reason: 'AUTHORIZED' };
}

function deny(reason: ProjectRequestSecurityDenialReason): ProjectRequestSecurityDecision {
  return { decision: 'deny', reason };
}

function evaluateParsedInput(input: ParsedInput): ProjectRequestSecurityDecision {
  if (input.boundary !== 'edge_function') return deny('BOUNDARY_DENIED');

  const { action, identity, ownerSubject } = input;
  switch (identity.kind) {
    case 'public':
      return action === 'submit_intake' ? allow() : deny('ACTION_DENIED');
    case 'customer':
      if (action === 'submit_intake') return allow();
      if (action !== 'read_intake') return deny('ACTION_DENIED');
      if (ownerSubject === null) return deny('OWNER_REQUIRED');
      return identity.subject === ownerSubject ? allow() : deny('OWNER_MISMATCH');
    case 'staff':
      if (action === 'submit_intake') return deny('ACTION_DENIED');
      return identity.capabilities.includes(action) ? allow() : deny('CAPABILITY_DENIED');
    case 'service':
      return identity.capability === action ? allow() : deny('CAPABILITY_DENIED');
    default:
      return deny('INVALID_INPUT');
  }
}

/** Evaluates server-supplied facts deterministically without mutating them or exposing values. */
export function authorizeProjectRequest(input: unknown): ProjectRequestSecurityDecision {
  try {
    const parsed = parseInput(input);
    return parsed === null ? deny('INVALID_INPUT') : evaluateParsedInput(parsed);
  } catch {
    return deny('INVALID_INPUT');
  }
}
