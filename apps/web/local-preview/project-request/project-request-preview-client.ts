/**
 * Offline preview client for the accepted loopback-only project-request
 * handler. Synthetic data only. The sole permitted destination is the fixed
 * loopback endpoint below; responses are reduced to a stable value-free
 * schema and are never rendered raw. Attachment entries carry metadata only
 * (`id`, filename, declared MIME, size): file bytes are never read,
 * serialized, logged or sent.
 */

export const PROJECT_REQUEST_PREVIEW_ENDPOINT =
  'http://127.0.0.1:4511/__atlas-local/project-requests';
export const PREVIEW_NOTICE_VERSION = 'synthetic-local-preview-v1';
export const PREVIEW_SUBMIT_TIMEOUT_MS = 8000;
export const PREVIEW_ATTACHMENT_ACCEPT = '.stl,.step,.stp,.pdf,.png,.jpg,.jpeg,.webp';

/* Mirrors the frozen contract limits (supabase/functions/_shared/
   project-request-contract.ts) so obvious mistakes are caught before the
   loopback call. The handler remains the only authority; these checks are
   technical validation, never commercial or legal approval. */
const LIMITS = {
  nameCharacters: 120,
  emailCharacters: 254,
  phoneCharacters: 40,
  descriptionCharacters: 6000,
  intendedUseCharacters: 2000,
  materialPreferenceCharacters: 200,
  quantityMaximum: 100000,
  attachmentCountMaximum: 5,
  attachmentSizeMaximumBytes: 10 * 1024 * 1024,
  attachmentTotalMaximumBytes: 40 * 1024 * 1024,
  filenameCharacters: 255,
} as const;

const MIME_BY_EXTENSION: Readonly<Record<string, readonly string[]>> = {
  stl: ['model/stl', 'application/sla', 'application/octet-stream', ''],
  step: ['model/step', 'application/step', 'application/octet-stream', ''],
  stp: ['model/step', 'application/step', 'application/octet-stream', ''],
  pdf: ['application/pdf'],
  png: ['image/png'],
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  webp: ['image/webp'],
};

export type PreviewFieldKey =
  | 'kind'
  | 'name'
  | 'email'
  | 'phone'
  | 'description'
  | 'intendedUse'
  | 'quantity'
  | 'neededBy'
  | 'materialPreference'
  | 'consent'
  | 'attachments';

export type PreviewFieldErrors = Partial<Record<PreviewFieldKey, string>>;

export interface PreviewAttachmentMeta {
  readonly id: string;
  readonly filename: string;
  readonly declaredMime: string;
  readonly sizeBytes: number;
}

export interface PreviewFormValues {
  readonly kind: 'project' | 'print_quote';
  readonly name: string;
  readonly email: string;
  readonly phone: string;
  readonly description: string;
  readonly intendedUse: string;
  readonly quantity: string;
  readonly neededBy: string;
  readonly materialPreference: string;
  readonly consentAccepted: boolean;
  readonly attachments: readonly PreviewAttachmentMeta[];
}

export interface PreviewRequestPayload {
  readonly kind: 'project' | 'print_quote';
  readonly idempotencyKey: string;
  readonly contact: { readonly name: string; readonly email: string; readonly phone?: string };
  readonly description: string;
  readonly intendedUse: string;
  readonly quantity?: number;
  readonly neededBy?: string;
  readonly materialPreference?: string;
  readonly consent: { readonly accepted: true; readonly noticeVersion: string };
  readonly attachments: readonly PreviewAttachmentMeta[];
}

export type PreviewSubmitResult =
  | {
      readonly type: 'success';
      readonly disposition: 'created' | 'replayed';
      readonly requestId: string;
      readonly state: 'taken_in_charge_simulated';
      readonly followUp: 'human_email_or_phone';
    }
  | { readonly type: 'validation'; readonly fieldErrors: PreviewFieldErrors }
  | { readonly type: 'conflict' }
  | {
      readonly type: 'failure';
      readonly reason: 'unavailable' | 'timeout' | 'malformed' | 'unexpected';
    };

export type PreparePreviewResult =
  | { readonly ok: true; readonly payload: PreviewRequestPayload }
  | { readonly ok: false; readonly fieldErrors: PreviewFieldErrors };

/** Metadata-only mapping: reads `name`/`type`/`size` properties, never bytes. */
export function mapFileToAttachmentMeta(file: {
  readonly name: string;
  readonly type: string;
  readonly size: number;
}): PreviewAttachmentMeta {
  return {
    id: crypto.randomUUID(),
    filename: file.name,
    declaredMime: file.type.trim().toLowerCase(),
    sizeBytes: file.size,
  };
}

function characterLength(value: string): number {
  return Array.from(value).length;
}

const EMAIL_LOCAL_PATTERN = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/;
const EMAIL_DOMAIN_LABEL_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;

function isValidEmail(value: string): boolean {
  const email = value.trim();
  const atIndex = email.lastIndexOf('@');
  const local = atIndex >= 0 ? email.slice(0, atIndex) : '';
  const domain = atIndex >= 0 ? email.slice(atIndex + 1) : '';
  const domainLabels = domain.split('.');
  return (
    email.length > 0 &&
    email.length <= LIMITS.emailCharacters &&
    atIndex > 0 &&
    atIndex === email.indexOf('@') &&
    local.length <= 64 &&
    !local.startsWith('.') &&
    !local.endsWith('.') &&
    !local.includes('..') &&
    EMAIL_LOCAL_PATTERN.test(local) &&
    domainLabels.length >= 2 &&
    domainLabels.every((label) => label.length > 0 && EMAIL_DOMAIN_LABEL_PATTERN.test(label))
  );
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function isActualCalendarDate(value: string): boolean {
  const match = DATE_PATTERN.exec(value);
  if (match === null) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const isLeapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysByMonth = [31, isLeapYear ? 29 : 28, 31, 30, 31, 30, 31, 30, 31, 30, 31];
  return day <= (daysByMonth[month - 1] ?? 0);
}

const FILENAME_FORBIDDEN_PATTERN =
  /[/\\:\u0000-\u001F\u007F-\u009F\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/u;

function validateAttachments(attachments: readonly PreviewAttachmentMeta[]): string | undefined {
  if (attachments.length > LIMITS.attachmentCountMaximum) {
    return `Puoi allegare al massimo ${LIMITS.attachmentCountMaximum} file.`;
  }
  let totalBytes = 0;
  for (const attachment of attachments) {
    const filename = attachment.filename.normalize('NFC');
    if (
      characterLength(filename) < 1 ||
      characterLength(filename) > LIMITS.filenameCharacters ||
      filename.trim().length === 0 ||
      FILENAME_FORBIDDEN_PATTERN.test(filename)
    ) {
      return 'Uno dei file ha un nome non valido.';
    }
    if (
      !Number.isInteger(attachment.sizeBytes) ||
      attachment.sizeBytes < 1 ||
      attachment.sizeBytes > LIMITS.attachmentSizeMaximumBytes
    ) {
      return `Ogni file deve avere una dimensione tra 1 byte e ${LIMITS.attachmentSizeMaximumBytes / (1024 * 1024)} MB.`;
    }
    const dotIndex = filename.lastIndexOf('.');
    const extension = dotIndex > 0 ? filename.slice(dotIndex + 1).toLowerCase() : '';
    const allowedMimes = Object.hasOwn(MIME_BY_EXTENSION, extension)
      ? MIME_BY_EXTENSION[extension]
      : undefined;
    if (allowedMimes === undefined) {
      return `Il tipo di file .${extension || 'sconosciuto'} non è supportato.`;
    }
    if (!allowedMimes.includes(attachment.declaredMime)) {
      return `Il tipo dichiarato di ${filename} non corrisponde all'estensione.`;
    }
    totalBytes += attachment.sizeBytes;
  }
  if (totalBytes > LIMITS.attachmentTotalMaximumBytes) {
    return 'La dimensione totale degli allegati supera 40 MB.';
  }
  return undefined;
}

/** Validates form values and builds the exact loopback JSON payload. */
export function preparePreviewSubmission(
  values: PreviewFormValues,
  idempotencyKey: string,
): PreparePreviewResult {
  const fieldErrors: PreviewFieldErrors = {};
  const name = values.name.trim();
  const email = values.email.trim();
  const phone = values.phone.trim();
  const description = values.description.trim();
  const intendedUse = values.intendedUse.trim();
  const materialPreference = values.materialPreference.trim();

  if (values.kind !== 'project' && values.kind !== 'print_quote') {
    fieldErrors.kind = 'Seleziona il tipo di richiesta.';
  }
  if (characterLength(name) < 1 || characterLength(name) > LIMITS.nameCharacters) {
    fieldErrors.name = `Inserisci il nome (massimo ${LIMITS.nameCharacters} caratteri).`;
  }
  if (!isValidEmail(email)) {
    fieldErrors.email = 'Inserisci un indirizzo email valido.';
  }
  if (phone.length > 0 && characterLength(phone) > LIMITS.phoneCharacters) {
    fieldErrors.phone = `Il telefono non può superare ${LIMITS.phoneCharacters} caratteri.`;
  }
  if (
    characterLength(description) < 1 ||
    characterLength(description) > LIMITS.descriptionCharacters
  ) {
    fieldErrors.description = `Inserisci una descrizione (massimo ${LIMITS.descriptionCharacters} caratteri).`;
  }
  if (
    characterLength(intendedUse) < 1 ||
    characterLength(intendedUse) > LIMITS.intendedUseCharacters
  ) {
    fieldErrors.intendedUse = `Inserisci l'uso previsto (massimo ${LIMITS.intendedUseCharacters} caratteri).`;
  }

  let quantity: number | undefined;
  if (values.quantity.trim().length > 0) {
    quantity = Number(values.quantity.trim());
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > LIMITS.quantityMaximum) {
      fieldErrors.quantity = `Inserisci una quantità intera tra 1 e ${LIMITS.quantityMaximum}.`;
    }
  }

  if (values.neededBy.length > 0 && !isActualCalendarDate(values.neededBy)) {
    fieldErrors.neededBy = 'Inserisci una data valida nel formato AAAA-MM-GG.';
  }
  if (
    materialPreference.length > 0 &&
    characterLength(materialPreference) > LIMITS.materialPreferenceCharacters
  ) {
    fieldErrors.materialPreference = `Massimo ${LIMITS.materialPreferenceCharacters} caratteri.`;
  }
  if (values.consentAccepted !== true) {
    fieldErrors.consent = "Devi accettare l'informativa dell'anteprima per continuare.";
  }
  const attachmentError = validateAttachments(values.attachments);
  if (attachmentError !== undefined) {
    fieldErrors.attachments = attachmentError;
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors };
  }

  return {
    ok: true,
    payload: {
      kind: values.kind,
      idempotencyKey,
      contact: {
        name,
        email,
        ...(phone.length > 0 ? { phone } : {}),
      },
      description,
      intendedUse,
      ...(quantity === undefined ? {} : { quantity }),
      ...(values.neededBy.length > 0 ? { neededBy: values.neededBy } : {}),
      ...(materialPreference.length > 0 ? { materialPreference } : {}),
      consent: { accepted: true, noticeVersion: PREVIEW_NOTICE_VERSION },
      attachments: values.attachments.map((attachment) => ({
        id: attachment.id,
        filename: attachment.filename,
        declaredMime: attachment.declaredMime,
        sizeBytes: attachment.sizeBytes,
      })),
    },
  };
}

const ISSUE_PATH_TO_FIELD: Readonly<Record<string, PreviewFieldKey>> = {
  '$.kind': 'kind',
  '$.contact.name': 'name',
  '$.contact.email': 'email',
  '$.contact.phone': 'phone',
  '$.description': 'description',
  '$.intendedUse': 'intendedUse',
  '$.quantity': 'quantity',
  '$.neededBy': 'neededBy',
  '$.materialPreference': 'materialPreference',
  '$.consent': 'consent',
  '$.consent.accepted': 'consent',
  '$.consent.noticeVersion': 'consent',
};

const ISSUE_CODE_TO_MESSAGE: Readonly<Record<string, string>> = {
  INVALID_NAME: 'Nome non valido.',
  INVALID_EMAIL: 'Indirizzo email non valido.',
  INVALID_PHONE: 'Telefono non valido.',
  INVALID_DESCRIPTION: 'Descrizione non valida.',
  INVALID_INTENDED_USE: 'Uso previsto non valido.',
  INVALID_QUANTITY: 'Quantità non valida.',
  INVALID_NEEDED_BY: 'Data non valida.',
  CONSENT_REQUIRED: "Devi accettare l'informativa dell'anteprima.",
  TOO_MANY_ATTACHMENTS: 'Puoi allegare al massimo 5 file.',
  UNSUPPORTED_EXTENSION: 'Tipo di file non supportato.',
  MIME_EXTENSION_MISMATCH: "Il tipo dichiarato non corrisponde all'estensione.",
  INVALID_FILE_SIZE: 'Dimensione file non valida.',
  TOTAL_SIZE_EXCEEDED: 'La dimensione totale degli allegati supera 40 MB.',
};

function mapIssues(issues: unknown): PreviewFieldErrors {
  const fieldErrors: PreviewFieldErrors = {};
  if (!Array.isArray(issues)) return fieldErrors;
  for (const issue of issues) {
    if (issue === null || typeof issue !== 'object') continue;
    const path = (issue as { path?: unknown }).path;
    const code = (issue as { code?: unknown }).code;
    if (typeof path !== 'string' || typeof code !== 'string') continue;
    const field =
      ISSUE_PATH_TO_FIELD[path] ?? (path.startsWith('$.attachments') ? 'attachments' : undefined);
    if (field === undefined) continue;
    fieldErrors[field] = ISSUE_CODE_TO_MESSAGE[code] ?? 'Valore non valido.';
  }
  return fieldErrors;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

const REQUEST_ID_PATTERN = /^local_request_\d{6}$/;
const SUCCESS_KEYS = new Set([
  'requestId',
  'state',
  'followUp',
  'idempotencyDisposition',
  'auditReasons',
]);

async function readJson(response: Response): Promise<unknown> {
  return (await response.json()) as unknown;
}

function parseSuccess(value: unknown, status: number): PreviewSubmitResult {
  if (!isRecord(value)) return { type: 'failure', reason: 'malformed' };
  for (const key of Object.keys(value)) {
    if (!SUCCESS_KEYS.has(key)) return { type: 'failure', reason: 'malformed' };
  }
  const auditReasons = value['auditReasons'];
  if (
    auditReasons !== undefined &&
    (!Array.isArray(auditReasons) || auditReasons.some((entry) => typeof entry !== 'string'))
  ) {
    return { type: 'failure', reason: 'malformed' };
  }
  const disposition = value['idempotencyDisposition'];
  if (
    typeof value['requestId'] !== 'string' ||
    !REQUEST_ID_PATTERN.test(value['requestId']) ||
    value['state'] !== 'taken_in_charge_simulated' ||
    value['followUp'] !== 'human_email_or_phone' ||
    (disposition !== 'created' && disposition !== 'replayed') ||
    (status === 201 && disposition !== 'created') ||
    (status === 200 && disposition !== 'replayed')
  ) {
    return { type: 'failure', reason: 'malformed' };
  }
  /* auditReasons is accepted but deliberately dropped: only the opaque id,
     simulated state, follow-up channel and created/replayed disposition are
     ever surfaced. Raw bodies never leave this function. */
  return {
    type: 'success',
    disposition,
    requestId: value['requestId'],
    state: 'taken_in_charge_simulated',
    followUp: 'human_email_or_phone',
  };
}

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === 'AbortError') ||
    (error instanceof Error && error.name === 'AbortError')
  );
}

/** POSTs to the fixed loopback endpoint and fails closed on any deviation. */
export async function submitPreviewRequest(
  payload: PreviewRequestPayload,
): Promise<PreviewSubmitResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, PREVIEW_SUBMIT_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(PROJECT_REQUEST_PREVIEW_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (error) {
    return { type: 'failure', reason: isAbortError(error) ? 'timeout' : 'unavailable' };
  } finally {
    clearTimeout(timer);
  }

  let body: unknown;
  try {
    body = await readJson(response);
  } catch {
    return { type: 'failure', reason: 'malformed' };
  }

  if (response.status === 200 || response.status === 201) {
    return parseSuccess(body, response.status);
  }
  if (response.status === 409) {
    return isRecord(body) &&
      isRecord(body['error']) &&
      body['error']['code'] === 'IDEMPOTENCY_CONFLICT'
      ? { type: 'conflict' }
      : { type: 'failure', reason: 'unexpected' };
  }
  if (response.status === 422) {
    return isRecord(body) &&
      isRecord(body['error']) &&
      body['error']['code'] === 'VALIDATION_FAILED'
      ? { type: 'validation', fieldErrors: mapIssues(body['error']['issues']) }
      : { type: 'failure', reason: 'unexpected' };
  }
  return { type: 'failure', reason: 'unexpected' };
}
