import {
  canonicalizeProjectRequest,
  validateProjectRequest,
  type ProjectRequestIssue,
} from './project-request-contract.ts';
import { ProjectRequestInMemoryRepository } from './project-request-in-memory-repository.ts';
import { evaluateProjectRequestLifecycle } from './project-request-lifecycle-policy.ts';
import {
  authorizeProjectRequest,
  type ProjectRequestSecurityDecision,
} from './project-request-security-policy.ts';

export const PROJECT_REQUEST_LOCAL_PATH = '/__atlas-local/project-requests';
export const PROJECT_REQUEST_LOCAL_BODY_LIMIT_BYTES = 64 * 1024;

const JSON_CONTENT_TYPE = 'application/json';
const SUCCESS_AUDIT_REASONS = [
  'PUBLIC_SUBMIT_AUTHORIZED',
  'REQUEST_OPEN',
  'STAFF_TRANSITION_AUTHORIZED',
] as const;

interface ProjectRequestLocalHandlerOptions {
  readonly origin: string;
  readonly evaluatedAt: string;
  readonly repository?: ProjectRequestInMemoryRepository;
  readonly authorize?: (input: unknown) => ProjectRequestSecurityDecision;
}

interface ErrorBody {
  readonly error: {
    readonly code: string;
    readonly issues?: readonly ProjectRequestIssue[];
  };
}

function commonHeaders(origin: string | null): Headers {
  const headers = new Headers({
    'Cache-Control': 'no-store',
    'Content-Type': JSON_CONTENT_TYPE,
    Vary: 'Origin',
    'X-Content-Type-Options': 'nosniff',
  });
  if (origin !== null) headers.set('Access-Control-Allow-Origin', origin);
  return headers;
}

function jsonResponse(
  allowedOrigin: string,
  requestOrigin: string,
  status: number,
  body: unknown,
  additionalHeaders?: Readonly<Record<string, string>>,
): Response {
  const headers = commonHeaders(requestOrigin === allowedOrigin ? requestOrigin : null);
  if (additionalHeaders !== undefined) {
    for (const [name, value] of Object.entries(additionalHeaders)) headers.set(name, value);
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function errorResponse(
  allowedOrigin: string,
  requestOrigin: string,
  status: number,
  code: string,
  additionalHeaders?: Readonly<Record<string, string>>,
  issues?: readonly ProjectRequestIssue[],
): Response {
  const body: ErrorBody = { error: { code, ...(issues === undefined ? {} : { issues }) } };
  return jsonResponse(allowedOrigin, requestOrigin, status, body, additionalHeaders);
}

async function readBoundedJson(request: Request): Promise<
  | { readonly ok: true; readonly value: unknown }
  | {
      readonly ok: false;
      readonly code: 'BODY_TOO_LARGE' | 'INVALID_CONTENT_LENGTH' | 'INVALID_JSON';
    }
> {
  const contentLength = request.headers.get('content-length');
  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength)) return { ok: false, code: 'INVALID_CONTENT_LENGTH' };
    if (Number(contentLength) > PROJECT_REQUEST_LOCAL_BODY_LIMIT_BYTES) {
      if (request.body !== null) await request.body.cancel().catch(() => undefined);
      return { ok: false, code: 'BODY_TOO_LARGE' };
    }
  }

  if (request.body === null) return { ok: false, code: 'INVALID_JSON' };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      totalBytes += chunk.value.byteLength;
      if (totalBytes > PROJECT_REQUEST_LOCAL_BODY_LIMIT_BYTES) {
        await reader.cancel().catch(() => undefined);
        return { ok: false, code: 'BODY_TOO_LARGE' };
      }
      chunks.push(chunk.value);
    }
  } catch {
    return { ok: false, code: 'INVALID_JSON' };
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, code: 'INVALID_JSON' };
  }
}

function isExactPreflight(request: Request): boolean {
  const requestedHeaders = request.headers.get('access-control-request-headers');
  return (
    request.headers.get('access-control-request-method') === 'POST' &&
    requestedHeaders !== null &&
    requestedHeaders
      .split(',')
      .map((header) => header.trim().toLowerCase())
      .join(',') === 'content-type'
  );
}

/** Creates one offline handler and one process-local repository; no browser facts are trusted. */
export function createProjectRequestLocalHandler(
  options: ProjectRequestLocalHandlerOptions,
): (request: Request) => Promise<Response> {
  const repository = options.repository ?? new ProjectRequestInMemoryRepository();
  const authorize = options.authorize ?? authorizeProjectRequest;

  return async (request: Request): Promise<Response> => {
    const requestOrigin = request.headers.get('origin') ?? '';
    let url: URL;
    try {
      url = new URL(request.url);
    } catch {
      return errorResponse(options.origin, requestOrigin, 404, 'PATH_NOT_FOUND');
    }

    if (url.pathname !== PROJECT_REQUEST_LOCAL_PATH || url.search !== '') {
      return errorResponse(options.origin, requestOrigin, 404, 'PATH_NOT_FOUND');
    }
    if (requestOrigin !== options.origin) {
      return errorResponse(options.origin, requestOrigin, 403, 'ORIGIN_DENIED');
    }

    if (request.method === 'OPTIONS') {
      if (!isExactPreflight(request)) {
        return errorResponse(options.origin, requestOrigin, 403, 'PREFLIGHT_DENIED');
      }
      const headers = commonHeaders(requestOrigin);
      headers.delete('Content-Type');
      headers.set('Access-Control-Allow-Methods', 'POST');
      headers.set('Access-Control-Allow-Headers', 'content-type');
      return new Response(null, { status: 204, headers });
    }
    if (request.method !== 'POST') {
      return errorResponse(options.origin, requestOrigin, 405, 'METHOD_NOT_ALLOWED', {
        Allow: 'POST, OPTIONS',
      });
    }
    if (request.headers.get('content-type') !== JSON_CONTENT_TYPE) {
      return errorResponse(options.origin, requestOrigin, 415, 'UNSUPPORTED_MEDIA_TYPE');
    }

    const parsed = await readBoundedJson(request);
    if (!parsed.ok) {
      const status = parsed.code === 'BODY_TOO_LARGE' ? 413 : 400;
      return errorResponse(options.origin, requestOrigin, status, parsed.code);
    }

    const validated = validateProjectRequest(parsed.value);
    if (!validated.ok) {
      return errorResponse(
        options.origin,
        requestOrigin,
        422,
        'VALIDATION_FAILED',
        undefined,
        validated.issues,
      );
    }
    const canonicalRequest = canonicalizeProjectRequest(validated.data);

    const publicAuthorization = authorize({
      action: 'submit_intake',
      boundary: 'edge_function',
      identity: { kind: 'public' },
    });
    if (publicAuthorization.decision !== 'allow' || publicAuthorization.reason !== 'AUTHORIZED') {
      return errorResponse(options.origin, requestOrigin, 403, 'AUTHORIZATION_DENIED');
    }

    const lifecycle = evaluateProjectRequestLifecycle({
      kind: validated.data.kind,
      attachmentCount: validated.data.attachments.length,
      state: 'open',
      evaluatedAt: options.evaluatedAt,
    });
    if (lifecycle.decision !== 'retain' || lifecycle.reason !== 'REQUEST_OPEN') {
      return errorResponse(options.origin, requestOrigin, 422, 'LIFECYCLE_DENIED');
    }

    const stored = repository.createOrReturn(validated.data, canonicalRequest);
    if (stored.disposition === 'conflict') {
      return errorResponse(options.origin, requestOrigin, 409, 'IDEMPOTENCY_CONFLICT');
    }

    const staffAuthorization = authorize({
      action: 'transition_intake',
      boundary: 'edge_function',
      identity: {
        kind: 'staff',
        subject: 'atlas-local-simulated-staff',
        capabilities: ['transition_intake'],
      },
    });
    if (staffAuthorization.decision !== 'allow' || staffAuthorization.reason !== 'AUTHORIZED') {
      return errorResponse(options.origin, requestOrigin, 403, 'AUTHORIZATION_DENIED');
    }

    const transitioned = repository.takeInChargeSimulated(stored.record.requestId);
    if (transitioned === null || transitioned.state !== 'taken_in_charge_simulated') {
      return errorResponse(options.origin, requestOrigin, 500, 'SIMULATION_FAILED');
    }

    return jsonResponse(
      options.origin,
      requestOrigin,
      stored.disposition === 'created' ? 201 : 200,
      {
        requestId: transitioned.requestId,
        state: transitioned.state,
        followUp: 'human_email_or_phone',
        idempotencyDisposition: stored.disposition === 'created' ? 'created' : 'replayed',
        auditReasons: SUCCESS_AUDIT_REASONS,
      },
    );
  };
}
