/** Supported intake request kinds. */
export const PROJECT_REQUEST_KIND_VALUES = ['project', 'print_quote'] as const;

export type ProjectRequestKind = (typeof PROJECT_REQUEST_KIND_VALUES)[number];

/** Technical validation limits; these are not commercial or legal approvals. */
export const PROJECT_REQUEST_LIMITS = {
  nameCharacters: 120,
  emailCharacters: 254,
  phoneCharacters: 40,
  descriptionCharacters: 6000,
  intendedUseCharacters: 2000,
  materialPreferenceCharacters: 200,
  noticeVersionCharacters: 80,
  quantityMaximum: 100000,
  attachmentCountMaximum: 5,
  attachmentSizeMaximumBytes: 10 * 1024 * 1024,
  attachmentTotalMaximumBytes: 40 * 1024 * 1024,
  filenameCharacters: 255,
} as const;

export interface ProjectRequestContact {
  readonly name: string;
  readonly email: string;
  readonly phone?: string;
}

export interface ProjectRequestConsent {
  readonly accepted: true;
  readonly noticeVersion: string;
}

export interface CreateProjectRequestAttachment {
  readonly id: string;
  readonly filename: string;
  readonly declaredMime: string;
  readonly sizeBytes: number;
}

/** Validated and normalized create-intake data. */
export interface CreateProjectRequest {
  readonly kind: ProjectRequestKind;
  readonly idempotencyKey: string;
  readonly contact: ProjectRequestContact;
  readonly description: string;
  readonly intendedUse: string;
  readonly quantity?: number;
  readonly neededBy?: string;
  readonly materialPreference?: string;
  readonly consent: ProjectRequestConsent;
  readonly attachments: readonly CreateProjectRequestAttachment[];
}

/** Stable, value-free validation finding. */
export interface ProjectRequestIssue {
  readonly path: string;
  readonly code: string;
}

export type ProjectRequestValidationResult =
  | { readonly ok: true; readonly data: CreateProjectRequest }
  | { readonly ok: false; readonly issues: readonly ProjectRequestIssue[] };

type UnknownObject = Record<string, unknown>;

const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
const TOP_LEVEL_KEYS = new Set([
  'kind',
  'idempotencyKey',
  'contact',
  'description',
  'intendedUse',
  'quantity',
  'neededBy',
  'materialPreference',
  'consent',
  'attachments',
]);
const CONTACT_KEYS = new Set(['name', 'email', 'phone']);
const CONSENT_KEYS = new Set(['accepted', 'noticeVersion']);
const ATTACHMENT_KEYS = new Set(['id', 'filename', 'declaredMime', 'sizeBytes']);
const UUID_V4_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const FILENAME_FORBIDDEN_PATTERN =
  /[/\\:\u0000-\u001F\u007F-\u009F\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/u;
const EMAIL_LOCAL_PATTERN = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/;
const EMAIL_DOMAIN_LABEL_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;

const ATTACHMENT_MIME_BY_EXTENSION: Readonly<Record<string, readonly string[]>> = {
  stl: ['model/stl', 'application/sla', 'application/octet-stream', ''],
  step: ['model/step', 'application/step', 'application/octet-stream', ''],
  stp: ['model/step', 'application/step', 'application/octet-stream', ''],
  pdf: ['application/pdf'],
  png: ['image/png'],
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  webp: ['image/webp'],
};

function isObject(value: unknown): value is UnknownObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function characterLength(value: string): number {
  return Array.from(value).length;
}

function inspectObject(
  value: unknown,
  allowedKeys: ReadonlySet<string>,
  path: string,
  issues: ProjectRequestIssue[],
): UnknownObject | null {
  if (!isObject(value)) {
    issues.push({ path, code: 'INVALID_TYPE' });
    return null;
  }

  for (const key of Object.keys(value).sort()) {
    if (FORBIDDEN_OBJECT_KEYS.has(key)) {
      issues.push({ path, code: 'FORBIDDEN_KEY' });
    } else if (!allowedKeys.has(key)) {
      issues.push({ path, code: 'UNKNOWN_KEY' });
    }
  }

  return value;
}

function normalizedTrimmedString(
  value: unknown,
  maximumCharacters: number,
  path: string,
  code: string,
  issues: ProjectRequestIssue[],
): string | undefined {
  if (typeof value !== 'string') {
    issues.push({ path, code });
    return undefined;
  }

  const normalized = value.trim();
  const length = characterLength(normalized);
  if (length < 1 || length > maximumCharacters) {
    issues.push({ path, code });
    return undefined;
  }
  return normalized;
}

function normalizeUuid(
  value: unknown,
  path: string,
  code: string,
  issues: ProjectRequestIssue[],
): string | undefined {
  if (typeof value !== 'string' || !UUID_V4_PATTERN.test(value)) {
    issues.push({ path, code });
    return undefined;
  }
  return value.toLowerCase();
}

function normalizeEmail(value: unknown, issues: ProjectRequestIssue[]): string | undefined {
  if (typeof value !== 'string') {
    issues.push({ path: '$.contact.email', code: 'INVALID_EMAIL' });
    return undefined;
  }

  const email = value.trim();
  const atIndex = email.lastIndexOf('@');
  const local = atIndex >= 0 ? email.slice(0, atIndex) : '';
  const domain = atIndex >= 0 ? email.slice(atIndex + 1) : '';
  const domainLabels = domain.split('.');
  const valid =
    email.length > 0 &&
    email.length <= PROJECT_REQUEST_LIMITS.emailCharacters &&
    atIndex > 0 &&
    atIndex === email.indexOf('@') &&
    local.length <= 64 &&
    !local.startsWith('.') &&
    !local.endsWith('.') &&
    !local.includes('..') &&
    EMAIL_LOCAL_PATTERN.test(local) &&
    domainLabels.length >= 2 &&
    domainLabels.every((label) => label.length > 0 && EMAIL_DOMAIN_LABEL_PATTERN.test(label));

  if (!valid) {
    issues.push({ path: '$.contact.email', code: 'INVALID_EMAIL' });
    return undefined;
  }
  return `${local}@${domain.toLowerCase()}`;
}

function isActualCalendarDate(value: string): boolean {
  const match = DATE_PATTERN.exec(value);
  if (match === null) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;

  const isLeapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysByMonth = [31, isLeapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= (daysByMonth[month - 1] ?? 0);
}

function normalizeFilename(
  value: unknown,
  path: string,
  issues: ProjectRequestIssue[],
): string | undefined {
  if (typeof value !== 'string') {
    issues.push({ path, code: 'INVALID_FILENAME' });
    return undefined;
  }

  const normalized = value.normalize('NFC');
  const length = characterLength(normalized);
  if (
    length < 1 ||
    length > PROJECT_REQUEST_LIMITS.filenameCharacters ||
    normalized.trim().length === 0 ||
    FILENAME_FORBIDDEN_PATTERN.test(normalized)
  ) {
    issues.push({ path, code: 'INVALID_FILENAME' });
    return undefined;
  }
  return normalized;
}

function normalizeQuantity(value: unknown, issues: ProjectRequestIssue[]): number | undefined {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    !Number.isInteger(value) ||
    value < 1 ||
    value > PROJECT_REQUEST_LIMITS.quantityMaximum
  ) {
    issues.push({ path: '$.quantity', code: 'INVALID_QUANTITY' });
    return undefined;
  }
  return value;
}

function normalizeAttachment(
  value: unknown,
  index: number,
  issues: ProjectRequestIssue[],
): CreateProjectRequestAttachment | null {
  const path = `$.attachments[${index}]`;
  const attachment = inspectObject(value, ATTACHMENT_KEYS, path, issues);
  if (attachment === null) return null;

  const id = normalizeUuid(attachment['id'], `${path}.id`, 'INVALID_ATTACHMENT_ID', issues);
  const filename = normalizeFilename(attachment['filename'], `${path}.filename`, issues);

  let declaredMime: string | undefined;
  if (typeof attachment['declaredMime'] !== 'string') {
    issues.push({ path: `${path}.declaredMime`, code: 'INVALID_MIME' });
  } else {
    declaredMime = (attachment['declaredMime'] as string).trim().toLowerCase();
  }

  const sizeValue = attachment['sizeBytes'];
  let sizeBytes: number | undefined;
  if (
    typeof sizeValue !== 'number' ||
    !Number.isFinite(sizeValue) ||
    !Number.isInteger(sizeValue) ||
    sizeValue < 1 ||
    sizeValue > PROJECT_REQUEST_LIMITS.attachmentSizeMaximumBytes
  ) {
    issues.push({ path: `${path}.sizeBytes`, code: 'INVALID_FILE_SIZE' });
  } else {
    sizeBytes = sizeValue;
  }

  if (filename !== undefined && declaredMime !== undefined) {
    const dotIndex = filename.lastIndexOf('.');
    const extension = dotIndex > 0 ? filename.slice(dotIndex + 1).toLowerCase() : '';
    const allowedMimes = Object.hasOwn(ATTACHMENT_MIME_BY_EXTENSION, extension)
      ? ATTACHMENT_MIME_BY_EXTENSION[extension]
      : undefined;
    if (allowedMimes === undefined) {
      issues.push({ path: `${path}.filename`, code: 'UNSUPPORTED_EXTENSION' });
    } else if (!allowedMimes.includes(declaredMime)) {
      issues.push({ path: `${path}.declaredMime`, code: 'MIME_EXTENSION_MISMATCH' });
    }
  }

  if (
    id === undefined ||
    filename === undefined ||
    declaredMime === undefined ||
    sizeBytes === undefined
  ) {
    return null;
  }
  return { id, filename, declaredMime, sizeBytes };
}

/**
 * Validates and normalizes unknown JSON-like input without throwing or mutating it.
 * Success concerns upload intent only, never file safety, scanning or persistence.
 */
export function validateProjectRequest(input: unknown): ProjectRequestValidationResult {
  const issues: ProjectRequestIssue[] = [];
  const root = inspectObject(input, TOP_LEVEL_KEYS, '$', issues);
  if (root === null) return { ok: false, issues };

  const kindValue = root['kind'];
  const kind =
    typeof kindValue === 'string' &&
    (PROJECT_REQUEST_KIND_VALUES as readonly string[]).includes(kindValue)
      ? (kindValue as ProjectRequestKind)
      : undefined;
  if (kind === undefined) issues.push({ path: '$.kind', code: 'INVALID_KIND' });

  const idempotencyKey = normalizeUuid(
    root['idempotencyKey'],
    '$.idempotencyKey',
    'INVALID_IDEMPOTENCY_KEY',
    issues,
  );

  const contact = inspectObject(root['contact'], CONTACT_KEYS, '$.contact', issues);
  let name: string | undefined;
  let email: string | undefined;
  let phone: string | undefined;
  if (contact !== null) {
    name = normalizedTrimmedString(
      contact['name'],
      PROJECT_REQUEST_LIMITS.nameCharacters,
      '$.contact.name',
      'INVALID_NAME',
      issues,
    );
    email = normalizeEmail(contact['email'], issues);
    if (contact['phone'] !== undefined) {
      phone = normalizedTrimmedString(
        contact['phone'],
        PROJECT_REQUEST_LIMITS.phoneCharacters,
        '$.contact.phone',
        'INVALID_PHONE',
        issues,
      );
    }
  }

  const description = normalizedTrimmedString(
    root['description'],
    PROJECT_REQUEST_LIMITS.descriptionCharacters,
    '$.description',
    'INVALID_DESCRIPTION',
    issues,
  );
  const intendedUse = normalizedTrimmedString(
    root['intendedUse'],
    PROJECT_REQUEST_LIMITS.intendedUseCharacters,
    '$.intendedUse',
    'INVALID_INTENDED_USE',
    issues,
  );

  let quantity: number | undefined;
  if (root['quantity'] !== undefined) quantity = normalizeQuantity(root['quantity'], issues);

  let neededBy: string | undefined;
  if (root['neededBy'] !== undefined) {
    if (typeof root['neededBy'] !== 'string' || !isActualCalendarDate(root['neededBy'])) {
      issues.push({ path: '$.neededBy', code: 'INVALID_NEEDED_BY' });
    } else {
      neededBy = root['neededBy'];
    }
  }

  let materialPreference: string | undefined;
  if (root['materialPreference'] !== undefined) {
    materialPreference = normalizedTrimmedString(
      root['materialPreference'],
      PROJECT_REQUEST_LIMITS.materialPreferenceCharacters,
      '$.materialPreference',
      'INVALID_MATERIAL_PREFERENCE',
      issues,
    );
  }

  const consent = inspectObject(root['consent'], CONSENT_KEYS, '$.consent', issues);
  let noticeVersion: string | undefined;
  if (consent !== null) {
    if (consent['accepted'] !== true) {
      issues.push({ path: '$.consent.accepted', code: 'CONSENT_REQUIRED' });
    }
    noticeVersion = normalizedTrimmedString(
      consent['noticeVersion'],
      PROJECT_REQUEST_LIMITS.noticeVersionCharacters,
      '$.consent.noticeVersion',
      'INVALID_NOTICE_VERSION',
      issues,
    );
  }

  const attachments: CreateProjectRequestAttachment[] = [];
  const attachmentIds = new Set<string>();
  let totalBytes = 0;
  const attachmentsValue = root['attachments'];
  if (!Array.isArray(attachmentsValue)) {
    issues.push({ path: '$.attachments', code: 'INVALID_ATTACHMENTS' });
  } else {
    if (attachmentsValue.length > PROJECT_REQUEST_LIMITS.attachmentCountMaximum) {
      issues.push({ path: '$.attachments', code: 'TOO_MANY_ATTACHMENTS' });
    }

    const entriesToValidate = attachmentsValue.slice(
      0,
      PROJECT_REQUEST_LIMITS.attachmentCountMaximum,
    );
    for (const [index, entry] of entriesToValidate.entries()) {
      const attachment = normalizeAttachment(entry, index, issues);
      if (attachment === null) continue;

      if (attachmentIds.has(attachment.id)) {
        issues.push({
          path: `$.attachments[${index}].id`,
          code: 'DUPLICATE_ATTACHMENT_ID',
        });
      } else {
        attachmentIds.add(attachment.id);
      }
      totalBytes += attachment.sizeBytes;
      attachments.push(attachment);
    }

    if (totalBytes > PROJECT_REQUEST_LIMITS.attachmentTotalMaximumBytes) {
      issues.push({ path: '$.attachments', code: 'TOTAL_SIZE_EXCEEDED' });
    }
  }

  if (issues.length > 0) return { ok: false, issues };

  return {
    ok: true,
    data: {
      kind: kind as ProjectRequestKind,
      idempotencyKey: idempotencyKey as string,
      contact: {
        name: name as string,
        email: email as string,
        ...(phone === undefined ? {} : { phone }),
      },
      description: description as string,
      intendedUse: intendedUse as string,
      ...(quantity === undefined ? {} : { quantity }),
      ...(neededBy === undefined ? {} : { neededBy }),
      ...(materialPreference === undefined ? {} : { materialPreference }),
      consent: { accepted: true, noticeVersion: noticeVersion as string },
      attachments,
    },
  };
}

/** Deterministic JSON for already validated data; not a fingerprint or authorization token. */
export function canonicalizeProjectRequest(data: CreateProjectRequest): string {
  return JSON.stringify({
    kind: data.kind,
    idempotencyKey: data.idempotencyKey,
    contact: {
      name: data.contact.name,
      email: data.contact.email,
      ...(data.contact.phone === undefined ? {} : { phone: data.contact.phone }),
    },
    description: data.description,
    intendedUse: data.intendedUse,
    ...(data.quantity === undefined ? {} : { quantity: data.quantity }),
    ...(data.neededBy === undefined ? {} : { neededBy: data.neededBy }),
    ...(data.materialPreference === undefined
      ? {}
      : { materialPreference: data.materialPreference }),
    consent: {
      accepted: data.consent.accepted,
      noticeVersion: data.consent.noticeVersion,
    },
    attachments: data.attachments.map((attachment) => ({
      id: attachment.id,
      filename: attachment.filename,
      declaredMime: attachment.declaredMime,
      sizeBytes: attachment.sizeBytes,
    })),
  });
}
