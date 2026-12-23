import {
  canonicalizeProjectRequest,
  validateProjectRequest,
} from '../_shared/project-request-contract.ts';
import { ProjectRequestInMemoryRepository } from '../_shared/project-request-in-memory-repository.ts';
import {
  createProjectRequestLocalHandler,
  PROJECT_REQUEST_LOCAL_BODY_LIMIT_BYTES,
  PROJECT_REQUEST_LOCAL_PATH,
} from '../_shared/project-request-local-handler.ts';
import {
  authorizeProjectRequest,
  type ProjectRequestSecurityDecision,
} from '../_shared/project-request-security-policy.ts';
import {
  PROJECT_REQUEST_LOCAL_TEST_HOST,
  PROJECT_REQUEST_LOCAL_TEST_INSTANT,
  PROJECT_REQUEST_LOCAL_TEST_ORIGIN,
  PROJECT_REQUEST_LOCAL_TEST_PORT,
} from './project-request-local-server.ts';

const ORIGIN = PROJECT_REQUEST_LOCAL_TEST_ORIGIN;
const ENDPOINT = `http://${PROJECT_REQUEST_LOCAL_TEST_HOST}:${PROJECT_REQUEST_LOCAL_TEST_PORT}${PROJECT_REQUEST_LOCAL_PATH}`;
const REPOSITORY_SOURCE = Deno.readTextFileSync(
  new URL('../_shared/project-request-in-memory-repository.ts', import.meta.url),
);
const HANDLER_SOURCE = Deno.readTextFileSync(
  new URL('../_shared/project-request-local-handler.ts', import.meta.url),
);
const SERVER_SOURCE = Deno.readTextFileSync(
  new URL('./project-request-local-server.ts', import.meta.url),
);

type Handler = ReturnType<typeof createProjectRequestLocalHandler>;

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function assertEquals(actual: unknown, expected: unknown): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error('Value-free deep equality assertion failed');
  }
}

function validInput(): Record<string, unknown> {
  return {
    kind: 'project',
    idempotencyKey: '123e4567-e89b-42d3-a456-426614174000',
    contact: {
      name: 'Atlas Synthetic Requester',
      email: 'requester@example.invalid',
      phone: '+00 000 0000',
    },
    description: 'Synthetic local request description marker.',
    intendedUse: 'Synthetic offline validation only.',
    quantity: 1,
    materialPreference: 'Synthetic material',
    consent: { accepted: true, noticeVersion: 'synthetic-notice-v1' },
    attachments: [],
  };
}

function makeHandler(): Handler {
  return createProjectRequestLocalHandler({
    origin: ORIGIN,
    evaluatedAt: PROJECT_REQUEST_LOCAL_TEST_INSTANT,
  });
}

function makeRequest(
  body?: string,
  options: {
    method?: string;
    path?: string;
    origin?: string | null;
    contentType?: string | null;
    headers?: Record<string, string>;
  } = {},
): Request {
  const method = options.method ?? 'POST';
  const headers = new Headers(options.headers);
  const origin = options.origin === undefined ? ORIGIN : options.origin;
  const contentType = options.contentType === undefined ? 'application/json' : options.contentType;
  if (origin !== null) headers.set('origin', origin);
  if (contentType !== null) headers.set('content-type', contentType);
  return new Request(`${ENDPOINT}${options.path ?? ''}`, {
    method,
    headers,
    ...(body === undefined || method === 'GET' || method === 'HEAD' ? {} : { body }),
  });
}

function postJson(handler: Handler, input: unknown = validInput()): Promise<Response> {
  return handler(makeRequest(JSON.stringify(input)));
}

async function responseJson(response: Response): Promise<unknown> {
  return (await response.json()) as unknown;
}

function assertNoSensitiveEcho(serialized: string): void {
  const markers = [
    '123e4567-e89b-42d3-a456-426614174000',
    'Atlas Synthetic Requester',
    'requester@example.invalid',
    '+00 000 0000',
    'Synthetic local request description marker.',
    'Synthetic offline validation only.',
    'Synthetic material',
    'synthetic-notice-v1',
  ];
  for (const marker of markers) assert(!serialized.includes(marker), 'Sensitive echo detected');
}

Deno.test(
  'success performs two server-side authorizations and returns a minimal receipt',
  async () => {
    const authorizationInputs: unknown[] = [];
    const handler = createProjectRequestLocalHandler({
      origin: ORIGIN,
      evaluatedAt: PROJECT_REQUEST_LOCAL_TEST_INSTANT,
      authorize: (input: unknown): ProjectRequestSecurityDecision => {
        authorizationInputs.push(input);
        return authorizeProjectRequest(input);
      },
    });
    const response = await postJson(handler);
    const body = await responseJson(response);

    assertEquals(response.status, 201);
    assertEquals(response.headers.get('access-control-allow-origin'), ORIGIN);
    assertEquals(response.headers.get('cache-control'), 'no-store');
    assertEquals(body, {
      requestId: 'local_request_000001',
      state: 'taken_in_charge_simulated',
      followUp: 'human_email_or_phone',
      idempotencyDisposition: 'created',
      auditReasons: ['PUBLIC_SUBMIT_AUTHORIZED', 'REQUEST_OPEN', 'STAFF_TRANSITION_AUTHORIZED'],
    });
    assertEquals(authorizationInputs, [
      { action: 'submit_intake', boundary: 'edge_function', identity: { kind: 'public' } },
      {
        action: 'transition_intake',
        boundary: 'edge_function',
        identity: {
          kind: 'staff',
          subject: 'atlas-local-simulated-staff',
          capabilities: ['transition_intake'],
        },
      },
    ]);
    assertNoSensitiveEcho(JSON.stringify(body));
  },
);

Deno.test('same canonical request returns the same receipt with replay disposition', async () => {
  const handler = makeHandler();
  const first = await postJson(handler);
  const replay = await handler(
    makeRequest(`  ${JSON.stringify(validInput())}\n`, {
      headers: { 'content-type': 'application/json' },
    }),
  );
  const firstBody = await responseJson(first);
  const replayBody = await responseJson(replay);
  assertEquals(first.status, 201);
  assertEquals(replay.status, 200);
  assertEquals(replayBody, {
    requestId: 'local_request_000001',
    state: 'taken_in_charge_simulated',
    followUp: 'human_email_or_phone',
    idempotencyDisposition: 'replayed',
    auditReasons: ['PUBLIC_SUBMIT_AUTHORIZED', 'REQUEST_OPEN', 'STAFF_TRANSITION_AUTHORIZED'],
  });
  assertEquals(
    (firstBody as { requestId: string }).requestId,
    (replayBody as { requestId: string }).requestId,
  );
});

Deno.test('normalization makes semantically identical requests idempotent', async () => {
  const handler = makeHandler();
  await postJson(handler);
  const normalizedVariant = validInput();
  normalizedVariant['idempotencyKey'] = '123E4567-E89B-42D3-A456-426614174000';
  normalizedVariant['contact'] = {
    name: '  Atlas Synthetic Requester  ',
    email: 'requester@EXAMPLE.INVALID',
    phone: '  +00 000 0000  ',
  };
  const replay = await postJson(handler, normalizedVariant);
  assertEquals(replay.status, 200);
  assertEquals(
    ((await responseJson(replay)) as { requestId: string }).requestId,
    'local_request_000001',
  );
});

Deno.test(
  'same key and changed canonical request returns a stable value-free conflict',
  async () => {
    const handler = makeHandler();
    await postJson(handler);
    const changed = validInput();
    changed['description'] = 'Changed synthetic description marker.';
    const conflict = await postJson(handler, changed);
    const body = await responseJson(conflict);
    assertEquals(conflict.status, 409);
    assertEquals(body, { error: { code: 'IDEMPOTENCY_CONFLICT' } });
    const serialized = JSON.stringify(body);
    assertNoSensitiveEcho(serialized);
    assert(!serialized.includes('Changed synthetic'), 'Changed payload echoed in conflict');
  },
);

Deno.test(
  'IDs and insertion sequence are deterministic and repository instances are isolated',
  async () => {
    const handler = makeHandler();
    const secondInput = validInput();
    secondInput['idempotencyKey'] = '223e4567-e89b-42d3-a456-426614174000';
    await postJson(handler);
    const second = await postJson(handler, secondInput);
    assertEquals(
      ((await responseJson(second)) as { requestId: string }).requestId,
      'local_request_000002',
    );

    const isolated = makeHandler();
    const isolatedFirst = await postJson(isolated, secondInput);
    assertEquals(
      ((await responseJson(isolatedFirst)) as { requestId: string }).requestId,
      'local_request_000001',
    );
  },
);

Deno.test('malformed JSON and validation failures are stable and value-free', async () => {
  const handler = makeHandler();
  const malformed = await handler(makeRequest('{'));
  assertEquals(malformed.status, 400);
  assertEquals(await responseJson(malformed), { error: { code: 'INVALID_JSON' } });

  const invalid = validInput();
  invalid['identity'] = { kind: 'staff', capabilities: ['transition_intake'] };
  invalid['contact'] = { name: '', email: 'not-an-email' };
  const denied = await postJson(handler, invalid);
  const body = await responseJson(denied);
  assertEquals(denied.status, 422);
  assertEquals((body as { error: { code: string } }).error.code, 'VALIDATION_FAILED');
  const serialized = JSON.stringify(body);
  assert(!serialized.includes('not-an-email'), 'Invalid contact value echoed');
  assert(!serialized.includes('transition_intake'), 'Browser capability echoed');
});

Deno.test(
  'public and simulated staff authorization failures are denied without details',
  async () => {
    const publicDeniedHandler = createProjectRequestLocalHandler({
      origin: ORIGIN,
      evaluatedAt: PROJECT_REQUEST_LOCAL_TEST_INSTANT,
      authorize: (): ProjectRequestSecurityDecision => ({
        decision: 'deny',
        reason: 'BOUNDARY_DENIED',
      }),
    });
    const publicDenied = await postJson(publicDeniedHandler);
    assertEquals(publicDenied.status, 403);
    assertEquals(await responseJson(publicDenied), { error: { code: 'AUTHORIZATION_DENIED' } });

    let callCount = 0;
    const staffDeniedHandler = createProjectRequestLocalHandler({
      origin: ORIGIN,
      evaluatedAt: PROJECT_REQUEST_LOCAL_TEST_INSTANT,
      authorize: (input: unknown): ProjectRequestSecurityDecision => {
        callCount += 1;
        return callCount === 1
          ? authorizeProjectRequest(input)
          : { decision: 'deny', reason: 'CAPABILITY_DENIED' };
      },
    });
    const staffDenied = await postJson(staffDeniedHandler);
    assertEquals(staffDenied.status, 403);
    assertEquals(await responseJson(staffDenied), { error: { code: 'AUTHORIZATION_DENIED' } });
  },
);

Deno.test(
  'lifecycle requires the injected canonical instant and open retain decision',
  async () => {
    const handler = createProjectRequestLocalHandler({ origin: ORIGIN, evaluatedAt: 'invalid' });
    const response = await postJson(handler);
    assertEquals(response.status, 422);
    assertEquals(await responseJson(response), { error: { code: 'LIFECYCLE_DENIED' } });
  },
);

Deno.test('wrong method, path, origin and content type are rejected', async () => {
  const handler = makeHandler();
  const wrongMethod = await handler(makeRequest(undefined, { method: 'GET' }));
  assertEquals(wrongMethod.status, 405);
  assertEquals(wrongMethod.headers.get('allow'), 'POST, OPTIONS');
  assertEquals(await responseJson(wrongMethod), { error: { code: 'METHOD_NOT_ALLOWED' } });

  const wrongPath = await handler(
    makeRequest(JSON.stringify(validInput()), { path: '/transition' }),
  );
  assertEquals(wrongPath.status, 404);
  assertEquals(await responseJson(wrongPath), { error: { code: 'PATH_NOT_FOUND' } });

  const wrongOrigin = await handler(
    makeRequest(JSON.stringify(validInput()), { origin: 'http://127.0.0.1:9999' }),
  );
  assertEquals(wrongOrigin.status, 403);
  assertEquals(wrongOrigin.headers.get('access-control-allow-origin'), null);
  assertEquals(await responseJson(wrongOrigin), { error: { code: 'ORIGIN_DENIED' } });

  const missingOrigin = await handler(makeRequest(JSON.stringify(validInput()), { origin: null }));
  assertEquals(missingOrigin.status, 403);

  for (const contentType of ['application/json; charset=utf-8', 'text/plain', null]) {
    const wrongContentType = await handler(
      makeRequest(JSON.stringify(validInput()), { contentType }),
    );
    assertEquals(wrongContentType.status, 415);
    assertEquals(await responseJson(wrongContentType), {
      error: { code: 'UNSUPPORTED_MEDIA_TYPE' },
    });
  }
});

Deno.test(
  'CORS preflight allows only the exact origin, method and content-type header',
  async () => {
    const handler = makeHandler();
    const allowed = await handler(
      makeRequest(undefined, {
        method: 'OPTIONS',
        contentType: null,
        headers: {
          'access-control-request-method': 'POST',
          'access-control-request-headers': 'Content-Type',
        },
      }),
    );
    assertEquals(allowed.status, 204);
    assertEquals(allowed.headers.get('access-control-allow-origin'), ORIGIN);
    assertEquals(allowed.headers.get('access-control-allow-methods'), 'POST');
    assertEquals(allowed.headers.get('access-control-allow-headers'), 'content-type');

    for (const headers of [
      { 'access-control-request-method': 'GET', 'access-control-request-headers': 'content-type' },
      {
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'authorization',
      },
      {
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type, authorization',
      },
    ]) {
      const denied = await handler(
        makeRequest(undefined, { method: 'OPTIONS', contentType: null, headers }),
      );
      assertEquals(denied.status, 403);
      assertEquals(await responseJson(denied), { error: { code: 'PREFLIGHT_DENIED' } });
    }
  },
);

Deno.test('declared and streamed bodies are bounded', async () => {
  const handler = makeHandler();
  const declaredOversize = await handler(
    makeRequest('{}', {
      headers: { 'content-length': `${PROJECT_REQUEST_LOCAL_BODY_LIMIT_BYTES + 1}` },
    }),
  );
  assertEquals(declaredOversize.status, 413);
  assertEquals(await responseJson(declaredOversize), { error: { code: 'BODY_TOO_LARGE' } });

  const streamedOversize = await handler(
    makeRequest('x'.repeat(PROJECT_REQUEST_LOCAL_BODY_LIMIT_BYTES + 1), {
      headers: { 'content-length': '1' },
    }),
  );
  assertEquals(streamedOversize.status, 413);
  assertEquals(await responseJson(streamedOversize), { error: { code: 'BODY_TOO_LARGE' } });

  const invalidLength = await handler(
    makeRequest('{}', { headers: { 'content-length': 'invalid' } }),
  );
  assertEquals(invalidLength.status, 400);
  assertEquals(await responseJson(invalidLength), { error: { code: 'INVALID_CONTENT_LENGTH' } });
});

Deno.test('repository conflict and transition results expose no request payload', () => {
  const repository = new ProjectRequestInMemoryRepository();
  const validated = validateProjectRequest(validInput());
  assert(validated.ok, 'Synthetic fixture must validate');
  if (!validated.ok) return;
  const canonical = canonicalizeProjectRequest(validated.data);
  const created = repository.createOrReturn(validated.data, canonical);
  assertEquals(created, {
    disposition: 'created',
    record: { requestId: 'local_request_000001', state: 'received' },
  });
  if (created.disposition === 'conflict') throw new Error('Create unexpectedly conflicted');
  assertEquals(repository.takeInChargeSimulated(created.record.requestId), {
    requestId: 'local_request_000001',
    state: 'taken_in_charge_simulated',
  });

  const changed = validInput();
  changed['description'] = 'Repository changed synthetic marker.';
  const changedValidated = validateProjectRequest(changed);
  assert(changedValidated.ok, 'Changed synthetic fixture must validate');
  if (!changedValidated.ok) return;
  const conflict = repository.createOrReturn(
    changedValidated.data,
    canonicalizeProjectRequest(changedValidated.data),
  );
  assertEquals(conflict, { disposition: 'conflict' });
  assertNoSensitiveEcho(JSON.stringify(conflict));
  assertEquals(repository.takeInChargeSimulated('local_request_999999'), null);
  assert(!('list' in repository), 'Repository must not expose list-all');
  assert(!('delete' in repository), 'Repository must not expose delete');
  assert(!('searchByContact' in repository), 'Repository must not expose contact search');
});

Deno.test('browser cannot invoke a staff transition path', async () => {
  const handler = makeHandler();
  const transition = await handler(
    makeRequest(JSON.stringify({ capabilities: ['transition_intake'] }), {
      path: '/take-in-charge',
    }),
  );
  assertEquals(transition.status, 404);
  assertEquals(await responseJson(transition), { error: { code: 'PATH_NOT_FOUND' } });
});

Deno.test(
  'local runtime sources exclude persistence, external access, clocks and value logging',
  () => {
    const forbidden = [
      /\bDeno\s*\./,
      /\bprocess\s*\./,
      /\bfetch\s*\(/,
      /\bconsole\s*\./,
      /\blocalStorage\b/,
      /\bsessionStorage\b/,
      /\bindexedDB\b/,
      /\bDate\s*\.\s*now\s*\(/,
      /\bnew\s+Date\s*\(\s*\)/,
      /\bMath\s*\.\s*random\s*\(/,
      /\bcrypto\s*\./,
      /\bnode:/,
    ];
    for (const source of [REPOSITORY_SOURCE, HANDLER_SOURCE]) {
      for (const pattern of forbidden)
        assert(!pattern.test(source), 'Forbidden runtime capability');
    }
    assert(
      !REPOSITORY_SOURCE.includes('canonicalRequest: string;\n  readonly'),
      'Unexpected public payload surface',
    );
    assert(
      SERVER_SOURCE.includes('hostname: PROJECT_REQUEST_LOCAL_TEST_HOST'),
      'Loopback binding missing',
    );
    assert(!SERVER_SOURCE.includes('Deno.env'), 'Server environment access is forbidden');
  },
);

Deno.test('test server constants pin loopback, fixed ports and the injected instant', () => {
  assertEquals(PROJECT_REQUEST_LOCAL_TEST_HOST, '127.0.0.1');
  assertEquals(PROJECT_REQUEST_LOCAL_TEST_PORT, 4511);
  assertEquals(PROJECT_REQUEST_LOCAL_TEST_ORIGIN, 'http://127.0.0.1:4510');
  assertEquals(PROJECT_REQUEST_LOCAL_TEST_INSTANT, '2026-11-25T00:00:00.000Z');
});
