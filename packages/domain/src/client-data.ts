export const CLIENT_DATA_STATUS = {
  MISSING: 'missing',
  PLACEHOLDER: 'placeholder',
  PROVIDED_PENDING_APPROVAL: 'provided_pending_approval',
  APPROVED: 'approved',
} as const;

export const CLIENT_DATA_STATUS_VALUES = [
  CLIENT_DATA_STATUS.MISSING,
  CLIENT_DATA_STATUS.PLACEHOLDER,
  CLIENT_DATA_STATUS.PROVIDED_PENDING_APPROVAL,
  CLIENT_DATA_STATUS.APPROVED,
] as const;

export type ClientDataStatus = (typeof CLIENT_DATA_STATUS_VALUES)[number];

export interface GovernedFieldDefinition {
  readonly id: string;
  readonly categoryId: string;
  readonly label: string;
  readonly required: boolean;
  readonly isSecret?: boolean;
}

export const GOVERNED_CLIENT_DATA_FIELDS = [
  // business-identity (5 required)
  {
    id: 'business.legalName',
    categoryId: 'business-identity',
    label: 'Legal/trading name',
    required: true,
  },
  {
    id: 'business.address',
    categoryId: 'business-identity',
    label: 'Physical address / service area',
    required: true,
  },
  {
    id: 'business.hours',
    categoryId: 'business-identity',
    label: 'Business hours',
    required: true,
  },
  {
    id: 'business.contactChannels',
    categoryId: 'business-identity',
    label: 'Active contact channels (phone/email/social)',
    required: true,
  },
  {
    id: 'business.vatId',
    categoryId: 'business-identity',
    label: 'VAT / tax identification number',
    required: true,
  },

  // commerce-catalog (4 required, 1 optional)
  {
    id: 'catalog.products',
    categoryId: 'commerce-catalog',
    label: 'Product/service/configurable/event/quote-only entries',
    required: true,
  },
  {
    id: 'catalog.prices',
    categoryId: 'commerce-catalog',
    label: 'Prices and tax rules',
    required: true,
  },
  {
    id: 'catalog.availability',
    categoryId: 'commerce-catalog',
    label: 'Availability and fulfillment rules',
    required: true,
  },
  {
    id: 'catalog.commercialModes',
    categoryId: 'commerce-catalog',
    label: 'Commercial mode per item (instant checkout / admin-confirmed / quote-only)',
    required: true,
  },
  {
    id: 'catalog.paymentMethods',
    categoryId: 'commerce-catalog',
    label: 'Real payment method configuration (card/wallet activation)',
    required: false,
  },

  // content-media (5 required, 1 optional)
  {
    id: 'media.configuratorModels',
    categoryId: 'content-media',
    label: 'Real lantern configurator models/materials/dimensions/electrical specs',
    required: true,
  },
  {
    id: 'media.portfolioAssets',
    categoryId: 'content-media',
    label: 'Portfolio project photos/media',
    required: true,
  },
  {
    id: 'media.eventData',
    categoryId: 'content-media',
    label: 'Real event listings',
    required: true,
  },
  {
    id: 'media.rightsProvenance',
    categoryId: 'content-media',
    label: 'Rights/provenance approval per media asset',
    required: true,
  },
  {
    id: 'media.altText',
    categoryId: 'content-media',
    label: 'Accessible alt text per media asset',
    required: true,
  },
  {
    id: 'media.seo',
    categoryId: 'content-media',
    label: 'Per-page SEO metadata (real business framing)',
    required: false,
  },

  // testimonials-claims (1 required, 1 optional)
  {
    id: 'testimonials.entries',
    categoryId: 'testimonials-claims',
    label: 'Real customer testimonials',
    required: false,
  },
  {
    id: 'testimonials.approvalEvidence',
    categoryId: 'testimonials-claims',
    label: 'Documented consent/approval per testimonial',
    required: true,
  },

  // legal-commercial-copy (7 required)
  {
    id: 'legal.privacyPolicy',
    categoryId: 'legal-commercial-copy',
    label: 'Privacy policy copy',
    required: true,
  },
  {
    id: 'legal.cookiePolicy',
    categoryId: 'legal-commercial-copy',
    label: 'Cookie policy copy',
    required: true,
  },
  {
    id: 'legal.termsAndConditions',
    categoryId: 'legal-commercial-copy',
    label: 'Terms and conditions copy',
    required: true,
  },
  {
    id: 'legal.returnsWarranty',
    categoryId: 'legal-commercial-copy',
    label: 'Returns/warranty policy copy',
    required: true,
  },
  {
    id: 'legal.deliveryPolicy',
    categoryId: 'legal-commercial-copy',
    label: 'Delivery policy copy',
    required: true,
  },
  {
    id: 'legal.dataRetention',
    categoryId: 'legal-commercial-copy',
    label: 'Data retention policy copy',
    required: true,
  },
  {
    id: 'legal.consentCopy',
    categoryId: 'legal-commercial-copy',
    label: 'Consent capture copy (forms, cookie banner)',
    required: true,
  },

  // provider-credentials (4 required)
  {
    id: 'provider.vercelProject',
    categoryId: 'provider-credentials',
    label: 'Production Vercel project link',
    required: true,
  },
  {
    id: 'provider.supabaseProject',
    categoryId: 'provider-credentials',
    label: 'Production Supabase project identifiers',
    required: true,
  },
  {
    id: 'provider.domain',
    categoryId: 'provider-credentials',
    label: 'nolimits3d.store domain configuration',
    required: true,
  },
  {
    id: 'provider.secrets',
    categoryId: 'provider-credentials',
    label: 'Production secrets via approved secret paths (never in repo files/channels)',
    required: true,
    isSecret: true,
  },
] as const satisfies readonly GovernedFieldDefinition[];

export type GovernedFieldId = (typeof GOVERNED_CLIENT_DATA_FIELDS)[number]['id'];

export interface ClientDataFieldInput {
  id?: unknown;
  label?: unknown;
  required?: unknown;
  status?: unknown;
  providedValue?: unknown;
  approvalSignature?: unknown;
  secretPathApproved?: unknown;
  responsibleParty?: unknown;
  intakeInstruction?: unknown;
  notes?: unknown;
  [key: string]: unknown;
}

export interface ClientDataCategoryInput {
  id?: unknown;
  label?: unknown;
  sourceRef?: unknown;
  relatedRoutes?: unknown;
  fields?: unknown;
  [key: string]: unknown;
}

export interface ClientDataManifestInput {
  $schemaVersion?: unknown;
  purpose?: unknown;
  generatedBy?: unknown;
  statusValues?: unknown;
  categories?: unknown;
  [key: string]: unknown;
}

export type ValidationIssueSeverity = 'error' | 'warning';

export interface ValidationIssue {
  code: string;
  fieldId?: string;
  categoryId?: string;
  message: string;
  severity: ValidationIssueSeverity;
}

export interface ValidationResult {
  valid: boolean;
  isProductionReady: boolean;
  totalGovernedFields: number;
  approvedRequiredCount: number;
  approvedOptionalCount: number;
  missingRequiredCount: number;
  issues: ValidationIssue[];
}

const PLACEHOLDER_PATTERN =
  /^(tbd|todo|placeholder|coming[_-]?soon|change[_-]?me|dummy|mock|null|undefined)$/i;

function isExplicitPlaceholder(val: unknown): boolean {
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed.length === 0) {
      return true;
    }
    if (PLACEHOLDER_PATTERN.test(trimmed)) {
      return true;
    }
    if (trimmed.toLowerCase().includes('[placeholder]')) {
      return true;
    }
    return false;
  }
  if (val === null || val === undefined) {
    return true;
  }
  if (Array.isArray(val) && val.length === 0) {
    return true;
  }
  if (typeof val === 'object' && Object.keys(val).length === 0) {
    return true;
  }
  return false;
}

const DEFINITIONS_BY_ID = new Map<string, GovernedFieldDefinition>(
  GOVERNED_CLIENT_DATA_FIELDS.map((f) => [f.id, f]),
);

function formatValueForLog(val: unknown): string {
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return String(val);
  }
  if (val === null) {
    return 'null';
  }
  if (val === undefined) {
    return 'undefined';
  }
  return JSON.stringify(val);
}

export function validateClientDataManifest(input: unknown): ValidationResult {
  const issues: ValidationIssue[] = [];

  let approvedRequiredCount = 0;
  let approvedOptionalCount = 0;
  let missingRequiredCount = 0;

  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    issues.push({
      code: 'INVALID_ENVELOPE',
      message: 'Manifest input must be a non-null object envelope',
      severity: 'error',
    });
    return {
      valid: false,
      isProductionReady: false,
      totalGovernedFields: GOVERNED_CLIENT_DATA_FIELDS.length,
      approvedRequiredCount: 0,
      approvedOptionalCount: 0,
      missingRequiredCount: 26,
      issues,
    };
  }

  const manifest = input as Record<string, unknown>;
  const categoriesRaw: unknown = manifest['categories'];

  if (!Array.isArray(categoriesRaw)) {
    issues.push({
      code: 'INVALID_CATEGORIES',
      message: 'Manifest envelope must contain a categories array',
      severity: 'error',
    });
    return {
      valid: false,
      isProductionReady: false,
      totalGovernedFields: GOVERNED_CLIENT_DATA_FIELDS.length,
      approvedRequiredCount: 0,
      approvedOptionalCount: 0,
      missingRequiredCount: 26,
      issues,
    };
  }

  const encounteredFieldIds = new Set<string>();
  const encounteredDefinitions = new Set<string>();

  for (let cIdx = 0; cIdx < categoriesRaw.length; cIdx += 1) {
    const cat: unknown = categoriesRaw[cIdx];
    if (cat === null || typeof cat !== 'object' || Array.isArray(cat)) {
      issues.push({
        code: 'MALFORMED_CATEGORY',
        message: `Category at index ${cIdx} is not a valid object`,
        severity: 'error',
      });
      continue;
    }

    const catObj = cat as Record<string, unknown>;
    const categoryId = typeof catObj['id'] === 'string' ? catObj['id'] : `index-${cIdx}`;
    const fieldsRaw: unknown = catObj['fields'];

    if (!Array.isArray(fieldsRaw)) {
      issues.push({
        code: 'MALFORMED_CATEGORY_FIELDS',
        categoryId,
        message: `Category '${categoryId}' does not contain a fields array`,
        severity: 'error',
      });
      continue;
    }

    for (let fIdx = 0; fIdx < fieldsRaw.length; fIdx += 1) {
      const field: unknown = fieldsRaw[fIdx];
      if (field === null || typeof field !== 'object' || Array.isArray(field)) {
        issues.push({
          code: 'MALFORMED_FIELD',
          categoryId,
          message: `Field at index ${fIdx} in category '${categoryId}' is not a valid object`,
          severity: 'error',
        });
        continue;
      }

      const fieldObj = field as Record<string, unknown>;
      const fieldIdRaw = fieldObj['id'];

      if (typeof fieldIdRaw !== 'string' || fieldIdRaw.trim().length === 0) {
        issues.push({
          code: 'INVALID_FIELD_ID',
          categoryId,
          message: `Field at index ${fIdx} in category '${categoryId}' has a missing or non-string id`,
          severity: 'error',
        });
        continue;
      }

      const fieldId = fieldIdRaw.trim();

      // Duplicate check
      if (encounteredFieldIds.has(fieldId)) {
        issues.push({
          code: 'DUPLICATE_FIELD_ID',
          fieldId,
          categoryId,
          message: `Duplicate field id '${fieldId}' encountered in manifest`,
          severity: 'error',
        });
      } else {
        encounteredFieldIds.add(fieldId);
      }

      const definition = DEFINITIONS_BY_ID.get(fieldId);
      if (!definition) {
        issues.push({
          code: 'UNKNOWN_FIELD_ID',
          fieldId,
          categoryId,
          message: `Unknown field id '${fieldId}' in category '${categoryId}'`,
          severity: 'error',
        });
        continue;
      }

      encounteredDefinitions.add(fieldId);

      // Category matching check
      if (definition.categoryId !== categoryId) {
        issues.push({
          code: 'CATEGORY_MISMATCH',
          fieldId,
          categoryId,
          message: `Field '${fieldId}' belongs to category '${definition.categoryId}', but was placed under '${categoryId}'`,
          severity: 'error',
        });
      }

      // Required classification drift check: must be boolean and must match definition.required
      const requiredRaw = fieldObj['required'];
      if (typeof requiredRaw !== 'boolean') {
        issues.push({
          code: 'REQUIRED_CLASSIFICATION_DRIFT',
          fieldId,
          categoryId,
          message: `Field '${fieldId}' required flag must be boolean (expected ${definition.required}, found ${formatValueForLog(requiredRaw)})`,
          severity: 'error',
        });
      } else if (requiredRaw !== definition.required) {
        issues.push({
          code: 'REQUIRED_CLASSIFICATION_DRIFT',
          fieldId,
          categoryId,
          message: `Field '${fieldId}' required flag drift: manifest has '${String(requiredRaw)}', contract specifies '${definition.required}'`,
          severity: 'error',
        });
      }

      // Status validity check
      const statusRaw = fieldObj['status'];
      const statusValid =
        typeof statusRaw === 'string' &&
        CLIENT_DATA_STATUS_VALUES.includes(statusRaw as ClientDataStatus);

      if (!statusValid) {
        issues.push({
          code: 'INVALID_STATUS',
          fieldId,
          categoryId,
          message: `Field '${fieldId}' has invalid status '${formatValueForLog(statusRaw)}'`,
          severity: 'error',
        });
      }

      const isApproved = statusRaw === CLIENT_DATA_STATUS.APPROVED;

      if (definition.required) {
        if (isApproved) {
          approvedRequiredCount += 1;
        } else {
          missingRequiredCount += 1;
          issues.push({
            code: 'REQUIRED_FIELD_NOT_APPROVED',
            fieldId,
            categoryId,
            message: `Required field '${fieldId}' has status '${formatValueForLog(statusRaw)}', must be 'approved' for production readiness`,
            severity: 'error',
          });
        }
      } else {
        if (isApproved) {
          approvedOptionalCount += 1;
        }
      }

      // Secret specifics (provider.secrets)
      if (definition.isSecret || fieldId === 'provider.secrets') {
        const providedVal = fieldObj['providedValue'];
        if (providedVal !== undefined && providedVal !== null) {
          issues.push({
            code: 'RAW_SECRET_FORBIDDEN',
            fieldId,
            categoryId,
            message:
              'provider.secrets must never contain any providedValue (must be null or undefined); use secretPathApproved instead',
            severity: 'error',
          });
        }

        if (isApproved) {
          const secretPathRaw = fieldObj['secretPathApproved'];
          const hasSecretPath =
            typeof secretPathRaw === 'string' && secretPathRaw.trim().length > 0;
          if (!hasSecretPath) {
            issues.push({
              code: 'APPROVED_SECRET_MISSING_PATH_REFERENCE',
              fieldId,
              categoryId,
              message:
                'Approved provider.secrets must provide a nonempty secretPathApproved reference',
              severity: 'error',
            });
          }

          const approvalSigRaw = fieldObj['approvalSignature'];
          const hasApprovalSig =
            typeof approvalSigRaw === 'string' && approvalSigRaw.trim().length > 0;
          if (!hasApprovalSig) {
            issues.push({
              code: 'APPROVED_FIELD_MISSING_APPROVAL_REFERENCE',
              fieldId,
              categoryId,
              message: 'Approved provider.secrets must provide a nonempty approvalSignature',
              severity: 'error',
            });
          }
        }
      } else {
        // Non-secret fields when approved
        if (isApproved) {
          const providedVal = fieldObj['providedValue'];
          if (isExplicitPlaceholder(providedVal)) {
            issues.push({
              code: 'APPROVED_FIELD_VALUE_EMPTY_OR_PLACEHOLDER',
              fieldId,
              categoryId,
              message: `Approved field '${fieldId}' must have a real non-empty, non-placeholder providedValue`,
              severity: 'error',
            });
          }

          const approvalSigRaw = fieldObj['approvalSignature'];
          const hasApprovalSig =
            typeof approvalSigRaw === 'string' && approvalSigRaw.trim().length > 0;
          if (!hasApprovalSig) {
            issues.push({
              code: 'APPROVED_FIELD_MISSING_APPROVAL_REFERENCE',
              fieldId,
              categoryId,
              message: `Approved field '${fieldId}' must provide a nonempty approvalSignature`,
              severity: 'error',
            });
          }
        }
      }
    }
  }

  // Check for any missing governed fields from the manifest
  for (const def of GOVERNED_CLIENT_DATA_FIELDS) {
    if (!encounteredDefinitions.has(def.id)) {
      issues.push({
        code: 'MISSING_GOVERNED_FIELD',
        fieldId: def.id,
        categoryId: def.categoryId,
        message: `Governed field '${def.id}' is missing from the manifest`,
        severity: 'error',
      });
      if (def.required) {
        missingRequiredCount += 1;
      }
    }
  }

  const valid = issues.length === 0;
  const isProductionReady = valid && approvedRequiredCount === 26 && missingRequiredCount === 0;

  return {
    valid,
    isProductionReady,
    totalGovernedFields: GOVERNED_CLIENT_DATA_FIELDS.length,
    approvedRequiredCount,
    approvedOptionalCount,
    missingRequiredCount,
    issues,
  };
}

export function isProductionReadyClientData(input: unknown): boolean {
  const result = validateClientDataManifest(input);
  return result.valid && result.isProductionReady;
}
