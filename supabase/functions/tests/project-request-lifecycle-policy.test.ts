import {
  PROJECT_REQUEST_KIND_VALUES,
  PROJECT_REQUEST_LIMITS,
} from '../_shared/project-request-contract.ts';
import {
  evaluateProjectRequestLifecycle,
  PROJECT_REQUEST_FOLLOW_UP_MODE,
  PROJECT_REQUEST_LIFECYCLE_STATE_VALUES,
  type ProjectRequestLifecycleDecision,
} from '../_shared/project-request-lifecycle-policy.ts';
import {
  PROJECT_REQUEST_LIFECYCLE_POLICY_TEST_VECTORS,
  type ProjectRequestLifecycleTestVector,
} from '../_shared/project-request-lifecycle-policy.test-vectors.ts';

const POLICY_SOURCE = Deno.readTextFileSync(
  new URL('../_shared/project-request-lifecycle-policy.ts', import.meta.url),
);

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

function exercise(vector: ProjectRequestLifecycleTestVector): ProjectRequestLifecycleDecision {
  const before = structuredClone(vector.input);
  deepFreeze(vector.input);

  const first = evaluateProjectRequestLifecycle(vector.input);
  const second = evaluateProjectRequestLifecycle(vector.input);

  assertEquals(first, vector.expected);
  assertEquals(second, vector.expected);
  assertEquals(first, second);
  assertEquals(vector.input, before);

  const expectedKeys =
    first.decision === 'retain_until' ? ['decision', 'deleteAt', 'reason'] : ['decision', 'reason'];
  assertEquals(Object.keys(first).sort(), expectedKeys);

  const serialized = JSON.stringify(first);
  for (const marker of vector.forbidden ?? []) {
    assert(!serialized.includes(marker), 'Sensitive input value leaked in a decision');
  }
  return first;
}

for (const vector of PROJECT_REQUEST_LIFECYCLE_POLICY_TEST_VECTORS.valid) {
  Deno.test(`valid: ${vector.name}`, () => {
    exercise(vector);
  });
}

for (const vector of PROJECT_REQUEST_LIFECYCLE_POLICY_TEST_VECTORS.invalid) {
  Deno.test(`invalid: ${vector.name}`, () => {
    exercise(vector);
  });
}

Deno.test('policy constants preserve the accepted intake and follow-up boundary', () => {
  assertEquals(PROJECT_REQUEST_KIND_VALUES, ['project', 'print_quote']);
  assertEquals(PROJECT_REQUEST_LIFECYCLE_STATE_VALUES, [
    'open',
    'closed_unconverted',
    'converted_to_order',
  ]);
  assertEquals(PROJECT_REQUEST_FOLLOW_UP_MODE, 'human_email_or_phone');
  assertEquals(PROJECT_REQUEST_LIMITS.attachmentCountMaximum, 5);
});

Deno.test('static imports are limited to the accepted request contract', () => {
  const imports = Array.from(POLICY_SOURCE.matchAll(/^import\s+[\s\S]*?\s+from\s+'([^']+)';$/gm));
  assertEquals(
    imports.map((match) => match[1]),
    ['./project-request-contract.ts'],
  );
  assertEquals(imports.length, 1);
  assertEquals(
    imports[0]?.[0].replace(/\s+/g, ' ').trim(),
    "import { PROJECT_REQUEST_KIND_VALUES, PROJECT_REQUEST_LIMITS, type ProjectRequestKind, } from './project-request-contract.ts';",
  );
});

const forbiddenRuntimePatterns = [
  ['Deno capability', /\bDeno\s*\./],
  ['dynamic import', /\bimport\s*\(/],
  ['network fetch', /\bfetch\s*\(/],
  ['web socket', /\bWebSocket\b/],
  ['HTTP request API', /\bXMLHttpRequest\b/],
  ['event source', /\bEventSource\b/],
  ['Node runtime', /\bprocess\s*\./],
  ['Bun runtime', /\bBun\s*\./],
  ['Node import', /\bnode:/],
  ['browser window', /\bwindow\s*\./],
  ['browser document', /\bdocument\s*\./],
  ['browser navigator', /\bnavigator\s*\./],
  ['browser storage', /\b(?:localStorage|sessionStorage|indexedDB)\b/],
  ['wall clock', /\bDate\s*\.\s*now\s*\(/],
  ['implicit date clock', /\bnew\s+Date\s*\(\s*\)/],
  ['random source', /\bMath\s*\.\s*random\s*\(/],
  ['crypto capability', /\bcrypto\s*\./],
  ['performance clock', /\bperformance\s*\./],
  ['timer capability', /\b(?:setTimeout|setInterval)\s*\(/],
  ['worker capability', /\b(?:SharedWorker|Worker)\s*\(/],
] as const;

for (const [name, pattern] of forbiddenRuntimePatterns) {
  Deno.test(`runtime boundary: no ${name}`, () => {
    assert(!pattern.test(POLICY_SOURCE), `Forbidden runtime capability: ${name}`);
  });
}

Deno.test('fail closed when an input proxy throws during inspection', () => {
  const input = new Proxy(
    {},
    {
      ownKeys() {
        throw new Error('inspection failure');
      },
    },
  );
  assertEquals(evaluateProjectRequestLifecycle(input), {
    decision: 'invalid',
    reason: 'INVALID_INPUT',
  });
});
