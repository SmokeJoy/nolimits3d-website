import {
  PROJECT_REQUEST_KIND_VALUES,
  PROJECT_REQUEST_LIMITS,
  type ProjectRequestKind,
} from './project-request-contract.ts';

export const PROJECT_REQUEST_FOLLOW_UP_MODE = 'human_email_or_phone' as const;

export const PROJECT_REQUEST_LIFECYCLE_STATE_VALUES = [
  'open',
  'closed_unconverted',
  'converted_to_order',
] as const;

export type ProjectRequestLifecycleState = (typeof PROJECT_REQUEST_LIFECYCLE_STATE_VALUES)[number];

interface ProjectRequestLifecycleBaseInput {
  readonly kind: ProjectRequestKind;
  readonly attachmentCount?: number;
  readonly evaluatedAt: string;
}

export type ProjectRequestLifecycleInput =
  | (ProjectRequestLifecycleBaseInput & {
      readonly state: 'open';
      readonly closedAt?: never;
    })
  | (ProjectRequestLifecycleBaseInput & {
      readonly state: 'closed_unconverted';
      readonly closedAt: string;
    })
  | (ProjectRequestLifecycleBaseInput & {
      readonly state: 'converted_to_order';
      readonly closedAt?: never;
    });

export type ProjectRequestLifecycleDecision =
  | { readonly decision: 'retain'; readonly reason: 'REQUEST_OPEN' }
  | {
      readonly decision: 'retain_until';
      readonly reason: 'CLOSED_UNCONVERTED_WINDOW';
      readonly deleteAt: string;
    }
  | { readonly decision: 'delete_due'; readonly reason: 'CLOSED_UNCONVERTED_30_DAYS' }
  | { readonly decision: 'separate_schedule_required'; readonly reason: 'CONVERTED_ORDER' }
  | { readonly decision: 'invalid'; readonly reason: 'INVALID_INPUT' };

type UnknownObject = Record<string, unknown>;

type ParsedInput =
  | { readonly state: 'open'; readonly evaluatedAtMilliseconds: number }
  | { readonly state: 'converted_to_order'; readonly evaluatedAtMilliseconds: number }
  | {
      readonly state: 'closed_unconverted';
      readonly evaluatedAtMilliseconds: number;
      readonly closedAtMilliseconds: number;
    };

const BASE_KEYS = new Set(['kind', 'attachmentCount', 'state', 'evaluatedAt']);
const CANONICAL_UTC_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const CLOSED_UNCONVERTED_RETENTION_MILLISECONDS = 30 * 24 * 60 * 60 * 1000;

function isObject(value: unknown): value is UnknownObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isKind(value: unknown): value is ProjectRequestKind {
  return (
    typeof value === 'string' && (PROJECT_REQUEST_KIND_VALUES as readonly string[]).includes(value)
  );
}

function isState(value: unknown): value is ProjectRequestLifecycleState {
  return (
    typeof value === 'string' &&
    (PROJECT_REQUEST_LIFECYCLE_STATE_VALUES as readonly string[]).includes(value)
  );
}

function parseCanonicalUtcMilliseconds(value: unknown): number | null {
  if (typeof value !== 'string' || !CANONICAL_UTC_PATTERN.test(value)) return null;

  const milliseconds = Date.parse(value);
  if (!Number.isFinite(milliseconds)) return null;
  return new Date(milliseconds).toISOString() === value ? milliseconds : null;
}

function formatCanonicalUtcMilliseconds(milliseconds: number): string | null {
  if (!Number.isSafeInteger(milliseconds)) return null;

  const value = new Date(milliseconds).toISOString();
  return CANONICAL_UTC_PATTERN.test(value) ? value : null;
}

function parseInput(input: unknown): ParsedInput | null {
  if (!isObject(input)) return null;

  const state = input['state'];
  if (!isState(state)) return null;

  for (const key of Object.keys(input)) {
    if (!BASE_KEYS.has(key) && !(state === 'closed_unconverted' && key === 'closedAt')) {
      return null;
    }
  }
  if (
    !Object.hasOwn(input, 'kind') ||
    !Object.hasOwn(input, 'state') ||
    !Object.hasOwn(input, 'evaluatedAt') ||
    (state === 'closed_unconverted' && !Object.hasOwn(input, 'closedAt'))
  ) {
    return null;
  }

  if (!isKind(input['kind'])) return null;

  if (Object.hasOwn(input, 'attachmentCount')) {
    const attachmentCount = input['attachmentCount'];
    if (
      typeof attachmentCount !== 'number' ||
      !Number.isFinite(attachmentCount) ||
      !Number.isInteger(attachmentCount) ||
      attachmentCount < 0 ||
      attachmentCount > PROJECT_REQUEST_LIMITS.attachmentCountMaximum
    ) {
      return null;
    }
  }

  const evaluatedAtMilliseconds = parseCanonicalUtcMilliseconds(input['evaluatedAt']);
  if (evaluatedAtMilliseconds === null) return null;

  if (state === 'closed_unconverted') {
    const closedAtMilliseconds = parseCanonicalUtcMilliseconds(input['closedAt']);
    if (closedAtMilliseconds === null) return null;
    return { state, evaluatedAtMilliseconds, closedAtMilliseconds };
  }

  return { state, evaluatedAtMilliseconds };
}

function invalid(): ProjectRequestLifecycleDecision {
  return { decision: 'invalid', reason: 'INVALID_INPUT' };
}

/** Pure lifecycle arithmetic only; it never deletes data or accesses external state. */
export function evaluateProjectRequestLifecycle(input: unknown): ProjectRequestLifecycleDecision {
  try {
    const parsed = parseInput(input);
    if (parsed === null) return invalid();

    switch (parsed.state) {
      case 'open':
        return { decision: 'retain', reason: 'REQUEST_OPEN' };
      case 'converted_to_order':
        return { decision: 'separate_schedule_required', reason: 'CONVERTED_ORDER' };
      case 'closed_unconverted': {
        const deleteAtMilliseconds =
          parsed.closedAtMilliseconds + CLOSED_UNCONVERTED_RETENTION_MILLISECONDS;
        const deleteAt = formatCanonicalUtcMilliseconds(deleteAtMilliseconds);
        if (deleteAt === null) return invalid();

        if (parsed.evaluatedAtMilliseconds >= deleteAtMilliseconds) {
          return { decision: 'delete_due', reason: 'CLOSED_UNCONVERTED_30_DAYS' };
        }
        return {
          decision: 'retain_until',
          reason: 'CLOSED_UNCONVERTED_WINDOW',
          deleteAt,
        };
      }
    }
  } catch {
    return invalid();
  }
}
