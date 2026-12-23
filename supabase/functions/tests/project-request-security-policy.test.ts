import {
  authorizeProjectRequest,
  PROJECT_REQUEST_SECURITY_ACTION_VALUES,
  PROJECT_REQUEST_SECURITY_IDENTITY_VALUES,
  type ProjectRequestSecurityDecision,
} from '../_shared/project-request-security-policy.ts';
import { PROJECT_REQUEST_SECURITY_TEST_VECTORS } from '../_shared/project-request-security-policy.test-vectors.ts';

interface Vector {
  readonly input: unknown;
  readonly expected: ProjectRequestSecurityDecision;
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function assertEquals(actual: unknown, expected: unknown, path = '$'): void {
  if (Object.is(actual, expected)) return;
  if (Array.isArray(actual) || Array.isArray(expected)) {
    assert(Array.isArray(actual) && Array.isArray(expected), `${path}: array mismatch`);
    const actualArray = actual as unknown[];
    const expectedArray = expected as unknown[];
    assert(actualArray.length === expectedArray.length, `${path}: array length mismatch`);
    for (let index = 0; index < actualArray.length; index += 1) {
      assertEquals(actualArray[index], expectedArray[index], `${path}[${index}]`);
    }
    return;
  }
  if (
    actual !== null &&
    expected !== null &&
    typeof actual === 'object' &&
    typeof expected === 'object'
  ) {
    const actualRecord = actual as Record<string, unknown>;
    const expectedRecord = expected as Record<string, unknown>;
    const actualKeys = Object.keys(actualRecord).sort();
    const expectedKeys = Object.keys(expectedRecord).sort();
    assertEquals(actualKeys, expectedKeys, `${path}.keys`);
    for (const key of expectedKeys) {
      assertEquals(actualRecord[key], expectedRecord[key], `${path}.${key}`);
    }
    return;
  }
  throw new Error(`${path}: values differ`);
}

function exercise(vector: Vector): ProjectRequestSecurityDecision {
  const before = structuredClone(vector.input);
  deepFreeze(vector.input);

  const first = authorizeProjectRequest(vector.input);
  const second = authorizeProjectRequest(vector.input);

  assertEquals(first, vector.expected);
  assertEquals(second, vector.expected);
  assertEquals(Object.keys(first).sort(), ['decision', 'reason']);
  assertEquals(vector.input, before);
  return first;
}

for (const vector of PROJECT_REQUEST_SECURITY_TEST_VECTORS.matrix) {
  Deno.test(`matrix: ${vector.name}`, () => {
    exercise(vector);
  });
}

for (const vector of PROJECT_REQUEST_SECURITY_TEST_VECTORS.directBoundary) {
  Deno.test(`boundary: ${vector.name}`, () => {
    exercise(vector);
  });
}

for (const vector of PROJECT_REQUEST_SECURITY_TEST_VECTORS.negative) {
  Deno.test(`negative: ${vector.name}`, () => {
    exercise(vector);
  });
}

for (const vector of PROJECT_REQUEST_SECURITY_TEST_VECTORS.denialInvariance) {
  Deno.test(`denial invariance: ${vector.name}`, () => {
    const decisions = [exercise(vector.base)];
    for (const variant of vector.variants) decisions.push(exercise(variant));

    const serialized = JSON.stringify(decisions);
    for (const marker of vector.forbidden) {
      assert(!serialized.includes(marker), 'Sensitive request metadata leaked in a decision');
    }
  });
}

for (const vector of PROJECT_REQUEST_SECURITY_TEST_VECTORS.sensitive) {
  Deno.test(`sensitive output: ${vector.name}`, () => {
    const decision = exercise(vector);
    const serialized = JSON.stringify(decision);
    for (const marker of vector.forbidden) {
      assert(!serialized.includes(marker), 'Sensitive identity data leaked in a decision');
    }
  });
}

Deno.test('matrix declares every identity/action combination exactly once', () => {
  const expected = PROJECT_REQUEST_SECURITY_IDENTITY_VALUES.flatMap((identity) =>
    PROJECT_REQUEST_SECURITY_ACTION_VALUES.map((action) => `${identity}:${action}`),
  ).sort();
  const actual = PROJECT_REQUEST_SECURITY_TEST_VECTORS.matrix
    .map((vector) => `${vector.identityKind}:${vector.action}`)
    .sort();

  assertEquals(actual, expected);
  assertEquals(new Set(actual).size, expected.length);
});
