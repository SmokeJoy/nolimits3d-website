import { describe, expect, it } from 'vitest';

import {
  canonicalizeProjectRequest,
  validateProjectRequest,
  type CreateProjectRequest,
} from '../../../../supabase/functions/_shared/project-request-contract';
import { PROJECT_REQUEST_CONTRACT_TEST_VECTORS } from '../../../../supabase/functions/_shared/project-request-contract.test-vectors';

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

function validated(input: unknown): CreateProjectRequest {
  const result = validateProjectRequest(input);
  if (!result.ok) throw new Error('Expected valid canonical test input');
  return result.data;
}

describe('project request shared validation vectors', () => {
  for (const vector of PROJECT_REQUEST_CONTRACT_TEST_VECTORS.validation) {
    it(vector.name, () => {
      const before = structuredClone(vector.input);
      deepFreeze(vector.input);

      const actual = validateProjectRequest(vector.input);

      expect(actual).toEqual(vector.expected);
      expect(vector.input).toEqual(before);
      if (!actual.ok) {
        for (const issue of actual.issues) {
          expect(Object.keys(issue).sort()).toEqual(['code', 'path']);
        }
        if ('forbidden' in vector) {
          const serialized = JSON.stringify(actual.issues);
          for (const value of vector.forbidden) {
            expect(serialized).not.toContain(value);
          }
        }
      }
    });
  }
});

describe('project request canonical serialization', () => {
  for (const vector of PROJECT_REQUEST_CONTRACT_TEST_VECTORS.canonicalExact) {
    it(vector.name, () => {
      expect(canonicalizeProjectRequest(validated(vector.input))).toBe(vector.expected);
    });
  }

  for (const vector of PROJECT_REQUEST_CONTRACT_TEST_VECTORS.canonicalEquivalence) {
    it(vector.name, () => {
      const first = canonicalizeProjectRequest(validated(vector.first));
      const second = canonicalizeProjectRequest(validated(vector.second));
      if (vector.equivalent) {
        expect(first).toBe(second);
      } else {
        expect(first).not.toBe(second);
      }
    });
  }
});
