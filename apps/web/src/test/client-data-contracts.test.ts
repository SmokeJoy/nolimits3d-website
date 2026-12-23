import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  CLIENT_DATA_STATUS,
  CLIENT_DATA_STATUS_VALUES,
  GOVERNED_CLIENT_DATA_FIELDS,
  isProductionReadyClientData,
  validateClientDataManifest,
  type ClientDataManifestInput,
  type GovernedFieldId,
} from '@atlas/domain';

interface TestFieldInput {
  id: string;
  label?: string;
  required?: unknown;
  status: string;
  providedValue?: unknown;
  approvalSignature?: unknown;
  secretPathApproved?: unknown;
  responsibleParty?: string;
  intakeInstruction?: string;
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

describe('WPR-M2 Client Data Contracts & Validation (@atlas/domain)', () => {
  it('defines the exact 29 governed fields and 26/3 classification with literal ID union', () => {
    expect(GOVERNED_CLIENT_DATA_FIELDS).toHaveLength(29);

    const requiredFields = GOVERNED_CLIENT_DATA_FIELDS.filter((f) => f.required);
    const optionalFields = GOVERNED_CLIENT_DATA_FIELDS.filter((f) => !f.required);

    expect(requiredFields).toHaveLength(26);
    expect(optionalFields).toHaveLength(3);

    const optionalIds = optionalFields.map((f) => f.id).sort();
    expect(optionalIds).toEqual(['catalog.paymentMethods', 'media.seo', 'testimonials.entries']);

    expect(CLIENT_DATA_STATUS_VALUES).toEqual([
      'missing',
      'placeholder',
      'provided_pending_approval',
      'approved',
    ]);

    // Type-level assertion: GovernedFieldId must be a literal union, not general string
    expectTypeOf<'business.legalName'>().toMatchTypeOf<GovernedFieldId>();
    expectTypeOf<'provider.secrets'>().toMatchTypeOf<GovernedFieldId>();
    expectTypeOf<string>().not.toMatchTypeOf<GovernedFieldId>();
  });

  it('validates a complete approved synthetic fixture as valid and production-ready', () => {
    const fixture = buildSyntheticApprovedManifest();
    const result = validateClientDataManifest(fixture);

    expect(result.valid).toBe(true);
    expect(result.isProductionReady).toBe(true);
    expect(result.totalGovernedFields).toBe(29);
    expect(result.approvedRequiredCount).toBe(26);
    expect(result.approvedOptionalCount).toBe(3);
    expect(result.missingRequiredCount).toBe(0);
    expect(result.issues).toHaveLength(0);
    expect(isProductionReadyClientData(fixture)).toBe(true);
  });

  it('fails closed on synthetic missing fixture with exactly 26 missing required fields', () => {
    const fixture = buildSyntheticMissingManifest();
    const result = validateClientDataManifest(fixture);

    expect(result.valid).toBe(false);
    expect(result.isProductionReady).toBe(false);
    expect(result.missingRequiredCount).toBe(26);
    expect(result.approvedRequiredCount).toBe(0);
    expect(isProductionReadyClientData(fixture)).toBe(false);

    const requiredIssues = result.issues.filter((i) => i.code === 'REQUIRED_FIELD_NOT_APPROVED');
    expect(requiredIssues).toHaveLength(26);
  });

  it('validates the real CLIENT_DATA_MANIFEST.json as structurally sound and missing-only', () => {
    const manifestPath = resolve(
      __dirname,
      '../../../../Project_Atlas_Team_Workspace/04_Planning/CLIENT_DATA_MANIFEST.json',
    );
    const rawContent = readFileSync(manifestPath, 'utf8');
    const realManifest: unknown = JSON.parse(rawContent);

    const result = validateClientDataManifest(realManifest);

    expect(result.valid).toBe(false);
    expect(result.isProductionReady).toBe(false);
    expect(result.totalGovernedFields).toBe(29);
    expect(result.approvedRequiredCount).toBe(0);
    expect(result.missingRequiredCount).toBe(26);

    // Structural integrity: exactly 26 issues, all REQUIRED_FIELD_NOT_APPROVED
    expect(result.issues).toHaveLength(26);
    const nonStatusIssues = result.issues.filter((i) => i.code !== 'REQUIRED_FIELD_NOT_APPROVED');
    expect(nonStatusIssues).toHaveLength(0);
  });

  describe('Envelope and structure failure modes', () => {
    it('handles null, undefined, primitive and array envelopes without throwing', () => {
      const inputs: unknown[] = [null, undefined, 'not-an-object', 12345, true, []];
      for (const input of inputs) {
        const result = validateClientDataManifest(input);
        expect(result.valid).toBe(false);
        expect(result.isProductionReady).toBe(false);
        expect(result.issues.some((i) => i.code === 'INVALID_ENVELOPE')).toBe(true);
      }
    });

    it('rejects envelope without categories or with non-array categories', () => {
      const result1 = validateClientDataManifest({});
      expect(result1.valid).toBe(false);
      expect(result1.issues.some((i) => i.code === 'INVALID_CATEGORIES')).toBe(true);

      const result2 = validateClientDataManifest({ categories: 'not-an-array' });
      expect(result2.valid).toBe(false);
      expect(result2.issues.some((i) => i.code === 'INVALID_CATEGORIES')).toBe(true);
    });

    it('flags malformed category objects and non-array category fields', () => {
      const malformed: unknown = {
        categories: [null, 'invalid', { id: 'cat-1', fields: 'not-an-array' }],
      };
      const result = validateClientDataManifest(malformed);
      expect(result.valid).toBe(false);
      expect(result.issues.some((i) => i.code === 'MALFORMED_CATEGORY')).toBe(true);
      expect(result.issues.some((i) => i.code === 'MALFORMED_CATEGORY_FIELDS')).toBe(true);
    });

    it('flags malformed field objects and invalid field ids', () => {
      const malformed: unknown = {
        categories: [
          {
            id: 'business-identity',
            fields: [null, 42, { id: '' }, { id: '   ' }],
          },
        ],
      };
      const result = validateClientDataManifest(malformed);
      expect(result.valid).toBe(false);
      expect(result.issues.some((i) => i.code === 'MALFORMED_FIELD')).toBe(true);
      expect(result.issues.some((i) => i.code === 'INVALID_FIELD_ID')).toBe(true);
    });
  });

  describe('Governed field ID integrity', () => {
    it('detects unknown field IDs', () => {
      const fixture = buildSyntheticApprovedManifest();
      const firstCat = fixture.categories[0];
      if (firstCat) {
        firstCat.fields.push({
          id: 'synthetic.unknownFieldId',
          label: 'Unknown',
          required: true,
          status: 'approved',
          providedValue: 'test',
          approvalSignature: 'auditor',
        });
      }

      const result = validateClientDataManifest(fixture);
      expect(result.valid).toBe(false);
      expect(
        result.issues.some(
          (i) => i.code === 'UNKNOWN_FIELD_ID' && i.fieldId === 'synthetic.unknownFieldId',
        ),
      ).toBe(true);
    });

    it('detects duplicate field IDs', () => {
      const fixture = buildSyntheticApprovedManifest();
      const firstCat = fixture.categories[0];
      if (firstCat) {
        const firstField = firstCat.fields[0];
        if (firstField) {
          firstCat.fields.push({ ...firstField });
        }
      }

      const result = validateClientDataManifest(fixture);
      expect(result.valid).toBe(false);
      expect(
        result.issues.some(
          (i) => i.code === 'DUPLICATE_FIELD_ID' && i.fieldId === 'business.legalName',
        ),
      ).toBe(true);
    });

    it('detects missing governed fields', () => {
      const fixture = buildSyntheticApprovedManifest();
      const firstCat = fixture.categories[0];
      if (firstCat) {
        firstCat.fields = firstCat.fields.filter((f) => f.id !== 'business.vatId');
      }

      const result = validateClientDataManifest(fixture);
      expect(result.valid).toBe(false);
      expect(result.isProductionReady).toBe(false);
      expect(
        result.issues.some(
          (i) => i.code === 'MISSING_GOVERNED_FIELD' && i.fieldId === 'business.vatId',
        ),
      ).toBe(true);
    });
  });

  describe('Classification drift and required flag enforcement', () => {
    it('detects boolean required-flag drift', () => {
      const fixture = buildSyntheticApprovedManifest();
      const firstCat = fixture.categories[0];
      const field = firstCat?.fields.find((f) => f.id === 'business.legalName');
      if (field) {
        field.required = false;
      }

      const result = validateClientDataManifest(fixture);
      expect(result.valid).toBe(false);
      expect(
        result.issues.some(
          (i) => i.code === 'REQUIRED_CLASSIFICATION_DRIFT' && i.fieldId === 'business.legalName',
        ),
      ).toBe(true);
    });

    it('detects missing or non-boolean required flag as classification drift', () => {
      const fixture1 = buildSyntheticApprovedManifest();
      const firstCat1 = fixture1.categories[0];
      const field1 = firstCat1?.fields.find((f) => f.id === 'business.legalName');
      if (field1) {
        delete field1.required;
      }

      const result1 = validateClientDataManifest(fixture1);
      expect(result1.valid).toBe(false);
      expect(
        result1.issues.some(
          (i) => i.code === 'REQUIRED_CLASSIFICATION_DRIFT' && i.fieldId === 'business.legalName',
        ),
      ).toBe(true);

      const fixture2 = buildSyntheticApprovedManifest();
      const firstCat2 = fixture2.categories[0];
      const field2 = firstCat2?.fields.find((f) => f.id === 'business.address');
      if (field2) {
        field2.required = 'true-as-string';
      }

      const result2 = validateClientDataManifest(fixture2);
      expect(result2.valid).toBe(false);
      expect(
        result2.issues.some(
          (i) => i.code === 'REQUIRED_CLASSIFICATION_DRIFT' && i.fieldId === 'business.address',
        ),
      ).toBe(true);
    });

    it('detects invalid status values', () => {
      const fixture = buildSyntheticApprovedManifest();
      const firstCat = fixture.categories[0];
      const field = firstCat?.fields.find((f) => f.id === 'business.address');
      if (field) {
        field.status = 'invented_or_unknown_status';
      }

      const result = validateClientDataManifest(fixture);
      expect(result.valid).toBe(false);
      expect(
        result.issues.some((i) => i.code === 'INVALID_STATUS' && i.fieldId === 'business.address'),
      ).toBe(true);
    });
  });

  describe('Value integrity, placeholders and approval signatures', () => {
    it('rejects approved non-secret field with null, empty or whitespace providedValue', () => {
      const invalidValues: unknown[] = [null, undefined, '', '   ', '\t\n'];

      for (const val of invalidValues) {
        const fixture = buildSyntheticApprovedManifest();
        const firstCat = fixture.categories[0];
        const field = firstCat?.fields.find((f) => f.id === 'business.hours');
        if (field) {
          field.providedValue = val;
        }

        const result = validateClientDataManifest(fixture);
        expect(result.valid).toBe(false);
        expect(
          result.issues.some(
            (i) =>
              i.code === 'APPROVED_FIELD_VALUE_EMPTY_OR_PLACEHOLDER' &&
              i.fieldId === 'business.hours',
          ),
        ).toBe(true);
      }
    });

    it('rejects explicit placeholder markers in approved fields', () => {
      const placeholders = [
        'TBD',
        'tbd',
        'TODO',
        'PLACEHOLDER',
        '[placeholder] client phone',
        'coming_soon',
        'coming-soon',
        'change_me',
        'dummy',
        'mock',
      ];

      for (const ph of placeholders) {
        const fixture = buildSyntheticApprovedManifest();
        const firstCat = fixture.categories[0];
        const field = firstCat?.fields.find((f) => f.id === 'business.contactChannels');
        if (field) {
          field.providedValue = ph;
        }

        const result = validateClientDataManifest(fixture);
        expect(result.valid).toBe(false);
        expect(
          result.issues.some(
            (i) =>
              i.code === 'APPROVED_FIELD_VALUE_EMPTY_OR_PLACEHOLDER' &&
              i.fieldId === 'business.contactChannels',
          ),
        ).toBe(true);
      }
    });

    it('rejects approved fields without approvalSignature', () => {
      const fixture = buildSyntheticApprovedManifest();
      const firstCat = fixture.categories[0];
      const field = firstCat?.fields.find((f) => f.id === 'business.legalName');
      if (field) {
        delete field.approvalSignature;
      }

      const result = validateClientDataManifest(fixture);
      expect(result.valid).toBe(false);
      expect(
        result.issues.some(
          (i) =>
            i.code === 'APPROVED_FIELD_MISSING_APPROVAL_REFERENCE' &&
            i.fieldId === 'business.legalName',
        ),
      ).toBe(true);
    });
  });

  describe('Provider secrets fail-closed security controls', () => {
    it('rejects provider.secrets containing any non-null providedValue (numbers, booleans, arrays, strings)', () => {
      const forbiddenValues: unknown[] = [
        'sk_live_synthetic_token',
        123,
        0,
        true,
        false,
        '',
        '   ',
        [],
        ['secret'],
        {},
        { key: 'val' },
      ];

      for (const val of forbiddenValues) {
        const fixture = buildSyntheticApprovedManifest();
        const providerCat = fixture.categories.find((c) => c.id === 'provider-credentials');
        const secretField = providerCat?.fields.find((f) => f.id === 'provider.secrets');
        if (secretField) {
          secretField.providedValue = val;
        }

        const result = validateClientDataManifest(fixture);
        expect(result.valid).toBe(false);
        expect(
          result.issues.some(
            (i) => i.code === 'RAW_SECRET_FORBIDDEN' && i.fieldId === 'provider.secrets',
          ),
        ).toBe(true);
      }
    });

    it('requires nonempty secretPathApproved and approvalSignature for approved provider.secrets', () => {
      const fixture1 = buildSyntheticApprovedManifest();
      const providerCat1 = fixture1.categories.find((c) => c.id === 'provider-credentials');
      const secretField1 = providerCat1?.fields.find((f) => f.id === 'provider.secrets');
      if (secretField1) {
        delete secretField1.secretPathApproved;
      }

      const result1 = validateClientDataManifest(fixture1);
      expect(result1.valid).toBe(false);
      expect(
        result1.issues.some(
          (i) =>
            i.code === 'APPROVED_SECRET_MISSING_PATH_REFERENCE' && i.fieldId === 'provider.secrets',
        ),
      ).toBe(true);

      const fixture2 = buildSyntheticApprovedManifest();
      const providerCat2 = fixture2.categories.find((c) => c.id === 'provider-credentials');
      const secretField2 = providerCat2?.fields.find((f) => f.id === 'provider.secrets');
      if (secretField2) {
        delete secretField2.approvalSignature;
      }

      const result2 = validateClientDataManifest(fixture2);
      expect(result2.valid).toBe(false);
      expect(
        result2.issues.some(
          (i) =>
            i.code === 'APPROVED_FIELD_MISSING_APPROVAL_REFERENCE' &&
            i.fieldId === 'provider.secrets',
        ),
      ).toBe(true);
    });
  });

  describe('Immutability guarantee', () => {
    it('does not mutate caller input data', () => {
      const fixture = buildSyntheticApprovedManifest();
      const cloneBefore = JSON.parse(JSON.stringify(fixture)) as ClientDataManifestInput;

      const result = validateClientDataManifest(fixture);
      expect(result.valid).toBe(true);
      expect(fixture).toEqual(cloneBefore);
    });
  });
});
