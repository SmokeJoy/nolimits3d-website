import { validateClientDataManifest, type ValidationResult } from '@atlas/domain';

export const CLIENT_DATA_API_OPERATIONS = {
  VALIDATE: 'validate',
  STAGE: 'stage',
} as const;

export const CLIENT_DATA_API_OPERATION_VALUES = [
  CLIENT_DATA_API_OPERATIONS.VALIDATE,
  CLIENT_DATA_API_OPERATIONS.STAGE,
] as const;

export type ClientDataApiOperation = (typeof CLIENT_DATA_API_OPERATION_VALUES)[number];

export const CLIENT_DATA_CAPABILITY = {
  WRITE: 'client-data.write',
  READ: 'client-data.read',
} as const;

export const CLIENT_DATA_CAPABILITY_VALUES = [
  CLIENT_DATA_CAPABILITY.WRITE,
  CLIENT_DATA_CAPABILITY.READ,
] as const;

export type ClientDataCapability = (typeof CLIENT_DATA_CAPABILITY_VALUES)[number];

export interface ClientDataServerContext {
  actorId: string;
  requestTimestamp: string;
  capabilities: readonly string[];
}

export interface ClientDataCommandInput {
  operation?: unknown;
  idempotencyKey?: unknown;
  manifest?: unknown;
  [key: string]: unknown;
}

export type ApiIssueSeverity = 'error' | 'warning';

export interface ClientDataApiIssue {
  code: string;
  message: string;
  fieldId?: string;
  categoryId?: string;
  severity: ApiIssueSeverity;
}

export interface ClientDataApiResponseEnvelope {
  ok: boolean;
  operation: string;
  idempotencyKey?: string;
  stageEligible: boolean;
  isProductionReady: boolean;
  domainValid: boolean;
  issues: ClientDataApiIssue[];
  details?: {
    totalGovernedFields: number;
    approvedRequiredCount: number;
    approvedOptionalCount: number;
    missingRequiredCount: number;
  };
}

const ALLOWED_COMMAND_KEYS = new Set(['operation', 'idempotencyKey', 'manifest']);

const ISO_TIMESTAMP_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:\d{2})$/;

function isIsoTimestamp(val: string): boolean {
  const match = ISO_TIMESTAMP_PATTERN.exec(val);
  if (!match) return false;

  const [, year, month, day, hour, minute, second, , offset] = match;
  if (
    Number(month) < 1 ||
    Number(month) > 12 ||
    Number(day) < 1 ||
    Number(hour) > 23 ||
    Number(minute) > 59 ||
    Number(second) > 59
  ) {
    return false;
  }

  const daysInMonth = new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate();
  if (Number(day) > daysInMonth) return false;

  if (offset === undefined) return false;

  if (offset !== 'Z') {
    const offsetHour = Number(offset.slice(1, 3));
    const offsetMinute = Number(offset.slice(4, 6));
    if (offsetHour > 23 || offsetMinute > 59) return false;
  }

  return !Number.isNaN(Date.parse(val));
}

export function validateClientDataCommand(
  command: unknown,
  context: unknown,
): ClientDataApiResponseEnvelope {
  const issues: ClientDataApiIssue[] = [];

  // Validate server context (trusted envelope)
  let actorIdValid = false;
  let capabilitiesList: readonly string[] = [];

  if (context === null || typeof context !== 'object' || Array.isArray(context)) {
    issues.push({
      code: 'INVALID_SERVER_CONTEXT',
      message: 'Server context must be a non-null object',
      severity: 'error',
    });
  } else {
    const ctxObj = context as Record<string, unknown>;
    const actorIdRaw = ctxObj['actorId'];
    if (typeof actorIdRaw !== 'string' || actorIdRaw.trim().length === 0) {
      issues.push({
        code: 'INVALID_CONTEXT_ACTOR_ID',
        message: 'Server context must contain a non-empty actorId string',
        severity: 'error',
      });
    } else {
      actorIdValid = true;
    }

    const timestampRaw = ctxObj['requestTimestamp'];
    if (typeof timestampRaw !== 'string' || !isIsoTimestamp(timestampRaw)) {
      issues.push({
        code: 'INVALID_CONTEXT_TIMESTAMP',
        message: 'Server context must contain a valid ISO requestTimestamp string',
        severity: 'error',
      });
    }

    const capabilitiesRaw = ctxObj['capabilities'];
    if (!Array.isArray(capabilitiesRaw)) {
      issues.push({
        code: 'INVALID_CONTEXT_CAPABILITIES',
        message: 'Server context capabilities must be an array of strings',
        severity: 'error',
      });
    } else {
      // Correction #2: Reject the complete server context when any capability
      // member is not a string. Do not filter malformed members and continue.
      const allStrings = capabilitiesRaw.every((c): c is string => typeof c === 'string');
      if (!allStrings) {
        issues.push({
          code: 'INVALID_CONTEXT_CAPABILITIES',
          message:
            'Server context capabilities must contain only string members; non-string member found',
          severity: 'error',
        });
      } else {
        capabilitiesList = capabilitiesRaw;
      }
    }
  }

  // Validate command envelope (untrusted client payload)
  if (command === null || typeof command !== 'object' || Array.isArray(command)) {
    issues.push({
      code: 'INVALID_COMMAND_ENVELOPE',
      message: 'Command envelope must be a non-null object',
      severity: 'error',
    });
    return {
      ok: false,
      operation: 'unknown',
      stageEligible: false,
      isProductionReady: false,
      domainValid: false,
      issues,
    };
  }

  const cmdObj = command as Record<string, unknown>;

  // Check for forbidden caller identity or unauthorized keys in command
  for (const key of Object.keys(cmdObj)) {
    if (!ALLOWED_COMMAND_KEYS.has(key)) {
      issues.push({
        code: 'FORBIDDEN_COMMAND_PROPERTY',
        message: `Command envelope contains unauthorized or forbidden property: '${key}'`,
        severity: 'error',
      });
    }
  }

  // Operation check
  const operationRaw = cmdObj['operation'];
  const isOperationValid =
    typeof operationRaw === 'string' &&
    CLIENT_DATA_API_OPERATION_VALUES.includes(operationRaw as ClientDataApiOperation);

  const operation: string = isOperationValid
    ? operationRaw
    : typeof operationRaw === 'string' && operationRaw.length > 0
      ? operationRaw
      : 'unknown';

  if (!isOperationValid) {
    issues.push({
      code: 'INVALID_OPERATION',
      message: `Invalid command operation '${String(operationRaw)}'; must be 'validate' or 'stage'`,
      severity: 'error',
    });
  }

  // Idempotency key check
  const idempotencyKeyRaw = cmdObj['idempotencyKey'];
  let idempotencyKey: string | undefined;

  if (typeof idempotencyKeyRaw !== 'string') {
    issues.push({
      code: 'INVALID_IDEMPOTENCY_KEY',
      message: 'Command envelope must contain a string idempotencyKey',
      severity: 'error',
    });
  } else {
    const trimmed = idempotencyKeyRaw.trim();
    if (trimmed.length === 0 || trimmed.length > 128) {
      issues.push({
        code: 'INVALID_IDEMPOTENCY_KEY',
        message: `Idempotency key length must be between 1 and 128 characters; got ${trimmed.length}`,
        severity: 'error',
      });
    } else {
      idempotencyKey = trimmed;
    }
  }

  // Domain manifest validation
  const manifestRaw = cmdObj['manifest'];
  const domainResult: ValidationResult = validateClientDataManifest(manifestRaw);

  // Propagate domain issues
  for (const issue of domainResult.issues) {
    const apiIssue: ClientDataApiIssue = {
      code: issue.code,
      message: issue.message,
      severity: issue.severity,
    };
    if (issue.fieldId) apiIssue.fieldId = issue.fieldId;
    if (issue.categoryId) apiIssue.categoryId = issue.categoryId;
    issues.push(apiIssue);
  }

  // Correction #1: stageEligible replaces staged.
  // It describes validation eligibility only and must never claim persistence
  // or completion. It may be true only for a valid stage operation with a valid
  // trusted actor and timestamp, an entirely string-valued capability list
  // containing client-data.write, a production-ready domain manifest and no
  // error issue. It is false for validation operations and every failure path.
  let stageEligible = false;

  if (operation === CLIENT_DATA_API_OPERATIONS.STAGE) {
    const hasWriteCapability = capabilitiesList.includes(CLIENT_DATA_CAPABILITY.WRITE);

    if (!hasWriteCapability) {
      issues.push({
        code: 'UNAUTHORIZED_STAGE_CAPABILITY',
        message: `Stage operation requires capability '${CLIENT_DATA_CAPABILITY.WRITE}'`,
        severity: 'error',
      });
    }

    if (!domainResult.isProductionReady) {
      issues.push({
        code: 'STAGE_MANIFEST_NOT_PRODUCTION_READY',
        message: 'Stage operation requires a fully production-ready client data manifest',
        severity: 'error',
      });
    }

    // stageEligible is true only if completely valid, production-ready,
    // write-capable and actor authenticated
    if (
      actorIdValid &&
      hasWriteCapability &&
      domainResult.isProductionReady &&
      issues.filter((i) => i.severity === 'error').length === 0
    ) {
      stageEligible = true;
    }
  }

  const ok = issues.filter((i) => i.severity === 'error').length === 0;

  const response: ClientDataApiResponseEnvelope = {
    ok,
    operation,
    stageEligible,
    isProductionReady: domainResult.isProductionReady,
    domainValid: domainResult.valid,
    issues,
    details: {
      totalGovernedFields: domainResult.totalGovernedFields,
      approvedRequiredCount: domainResult.approvedRequiredCount,
      approvedOptionalCount: domainResult.approvedOptionalCount,
      missingRequiredCount: domainResult.missingRequiredCount,
    },
  };

  if (idempotencyKey) {
    response.idempotencyKey = idempotencyKey;
  }

  return response;
}
