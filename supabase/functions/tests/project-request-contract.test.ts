import {
  canonicalizeProjectRequest,
  validateProjectRequest,
  type CreateProjectRequest,
} from '../_shared/project-request-contract.ts';
import { PROJECT_REQUEST_CONTRACT_TEST_VECTORS } from '../_shared/project-request-contract.test-vectors.ts';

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

function validated(input: unknown): CreateProjectRequest {
  const result = validateProjectRequest(input);
  if (!result.ok) throw new Error('Expected valid canonical test input');
  return result.data;
}

for (const vector of PROJECT_REQUEST_CONTRACT_TEST_VECTORS.validation) {
  Deno.test(`validation: ${vector.name}`, () => {
    const before = structuredClone(vector.input);
    deepFreeze(vector.input);

    const actual = validateProjectRequest(vector.input);

    assertEquals(actual, vector.expected);
    assertEquals(vector.input, before);
    if (!actual.ok) {
      for (const issue of actual.issues) {
        assertEquals(Object.keys(issue).sort(), ['code', 'path']);
      }
      if ('forbidden' in vector) {
        const serialized = JSON.stringify(actual.issues);
        for (const value of vector.forbidden) {
          assert(!serialized.includes(value), `Sensitive value leaked: ${value}`);
        }
      }
    }
  });
}

for (const vector of PROJECT_REQUEST_CONTRACT_TEST_VECTORS.canonicalExact) {
  Deno.test(`canonical exact: ${vector.name}`, () => {
    assertEquals(canonicalizeProjectRequest(validated(vector.input)), vector.expected);
  });
}

for (const vector of PROJECT_REQUEST_CONTRACT_TEST_VECTORS.canonicalEquivalence) {
  Deno.test(`canonical equivalence: ${vector.name}`, () => {
    const first = canonicalizeProjectRequest(validated(vector.first));
    const second = canonicalizeProjectRequest(validated(vector.second));
    assertEquals(first === second, vector.equivalent);
  });
}
