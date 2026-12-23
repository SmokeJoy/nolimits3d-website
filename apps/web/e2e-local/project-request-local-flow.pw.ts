import { expect, test, type Page } from '@playwright/test';

const HANDLER_URL = 'http://127.0.0.1:4511/__atlas-local/project-requests';

const syntheticRequest = {
  kind: 'project',
  idempotencyKey: '123e4567-e89b-42d3-a456-426614174000',
  contact: {
    name: 'Atlas Synthetic Browser Requester',
    email: 'browser-requester@example.invalid',
  },
  description: 'Synthetic browser local request description marker.',
  intendedUse: 'Synthetic real-Chromium offline proof only.',
  quantity: 1,
  consent: { accepted: true, noticeVersion: 'synthetic-browser-notice-v1' },
  attachments: [],
} as const;

interface BrowserResponse {
  readonly status: number;
  readonly body: unknown;
}

async function postJson(page: Page, payload: unknown): Promise<BrowserResponse> {
  return page.evaluate(
    async ({ endpoint, body }) => {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      return { status: response.status, body: (await response.json()) as unknown };
    },
    { endpoint: HANDLER_URL, body: payload },
  );
}

test('existing request page to loopback handler and simulated staff handoff', async ({ page }) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto('/realizza/richiedi-progetto');
  await expect(
    page.getByText('La richiesta di un nuovo progetto online non è ancora disponibile online.'),
  ).toBeVisible();
  await expect(page.locator('form')).toHaveCount(0);
  await expect(page.locator('input, textarea, select, button[type="submit"]')).toHaveCount(0);
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute(
    'content',
    /connect-src 'self'/,
  );

  const created = await postJson(page, syntheticRequest);
  expect(created).toEqual({
    status: 201,
    body: {
      requestId: 'local_request_000001',
      state: 'taken_in_charge_simulated',
      followUp: 'human_email_or_phone',
      idempotencyDisposition: 'created',
      auditReasons: ['PUBLIC_SUBMIT_AUTHORIZED', 'REQUEST_OPEN', 'STAFF_TRANSITION_AUTHORIZED'],
    },
  });

  const replayed = await postJson(page, syntheticRequest);
  expect(replayed).toEqual({
    status: 200,
    body: {
      requestId: 'local_request_000001',
      state: 'taken_in_charge_simulated',
      followUp: 'human_email_or_phone',
      idempotencyDisposition: 'replayed',
      auditReasons: ['PUBLIC_SUBMIT_AUTHORIZED', 'REQUEST_OPEN', 'STAFF_TRANSITION_AUTHORIZED'],
    },
  });

  const changedPayload = {
    ...syntheticRequest,
    description: 'Changed synthetic browser description marker.',
  };
  const conflict = await postJson(page, changedPayload);
  expect(conflict).toEqual({ status: 409, body: { error: { code: 'IDEMPOTENCY_CONFLICT' } } });

  const malformed = await page.evaluate(async (endpoint) => {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{',
    });
    return { status: response.status, body: (await response.json()) as unknown };
  }, HANDLER_URL);
  expect(malformed).toEqual({ status: 400, body: { error: { code: 'INVALID_JSON' } } });

  const browserStaffAttempt = await postJson(page, {
    ...syntheticRequest,
    identity: { kind: 'staff', capabilities: ['transition_intake'] },
  });
  expect(browserStaffAttempt.status).toBe(422);
  expect(browserStaffAttempt.body).toEqual({
    error: {
      code: 'VALIDATION_FAILED',
      issues: [{ path: '$', code: 'UNKNOWN_KEY' }],
    },
  });

  const directTransition = await page.evaluate(async (endpoint) => {
    const response = await fetch(`${endpoint}/take-in-charge`, {
      method: 'POST',
      // A simple request avoids a preflight so the browser can prove the actual 404.
      headers: { 'content-type': 'text/plain' },
      body: '{}',
    });
    return { status: response.status, body: (await response.json()) as unknown };
  }, HANDLER_URL);
  expect(directTransition).toEqual({ status: 404, body: { error: { code: 'PATH_NOT_FOUND' } } });

  const responseBodies = JSON.stringify([
    created.body,
    replayed.body,
    conflict.body,
    malformed.body,
    browserStaffAttempt.body,
    directTransition.body,
  ]);
  for (const sensitiveValue of [
    syntheticRequest.idempotencyKey,
    syntheticRequest.contact.name,
    syntheticRequest.contact.email,
    syntheticRequest.description,
    syntheticRequest.intendedUse,
    syntheticRequest.consent.noticeVersion,
    changedPayload.description,
    'transition_intake',
  ]) {
    expect(responseBodies).not.toContain(sensitiveValue);
  }
  // Chromium reports each intentional non-2xx fetch as a resource diagnostic.
  // Assert the complete set so no unexpected console error is silently accepted.
  expect(consoleErrors).toEqual([
    'Failed to load resource: the server responded with a status of 409 (Conflict)',
    'Failed to load resource: the server responded with a status of 400 (Bad Request)',
    'Failed to load resource: the server responded with a status of 422 (Unprocessable Entity)',
    'Failed to load resource: the server responded with a status of 404 (Not Found)',
  ]);
  expect(pageErrors).toEqual([]);
});
