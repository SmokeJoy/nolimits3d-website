import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import axe from 'axe-core';
import { build } from 'vite';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ProjectRequestPreviewApp } from '../../local-preview/project-request/ProjectRequestPreviewApp';
import {
  PREVIEW_NOTICE_VERSION,
  PROJECT_REQUEST_PREVIEW_ENDPOINT,
  mapFileToAttachmentMeta,
  preparePreviewSubmission,
  submitPreviewRequest,
  type PreviewAttachmentMeta,
  type PreviewFormValues,
  type PreviewRequestPayload,
} from '../../local-preview/project-request/project-request-preview-client';

const SESSION_KEY = '123e4567-e89b-42d3-a456-426614174000';

const VALID_VALUES: PreviewFormValues = {
  kind: 'project',
  name: 'Mario Rossi Sintetico',
  email: 'preview-user@example.invalid',
  phone: '',
  description: 'Descrizione sintetica della richiesta di prova.',
  intendedUse: 'Solo dimostrazione tecnica locale.',
  quantity: '',
  neededBy: '',
  materialPreference: '',
  consentAccepted: true,
  attachments: [],
};

function meta(filename: string, declaredMime: string, sizeBytes: number): PreviewAttachmentMeta {
  return { id: crypto.randomUUID(), filename, declaredMime, sizeBytes };
}

const SUCCESS_BODY = {
  requestId: 'local_request_000001',
  state: 'taken_in_charge_simulated',
  followUp: 'human_email_or_phone',
  idempotencyDisposition: 'created',
  auditReasons: ['PUBLIC_SUBMIT_AUTHORIZED', 'REQUEST_OPEN', 'STAFF_TRANSITION_AUTHORIZED'],
} as const;

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function preparedPayload(): PreviewRequestPayload {
  const prepared = preparePreviewSubmission(VALID_VALUES, SESSION_KEY);
  if (!prepared.ok) throw new Error('valid values must prepare');
  return prepared.payload;
}

function fillRequiredFields(): void {
  fireEvent.change(screen.getByLabelText('Nome e cognome'), {
    target: { value: VALID_VALUES.name },
  });
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: VALID_VALUES.email } });
  fireEvent.change(screen.getByLabelText('Descrizione'), {
    target: { value: VALID_VALUES.description },
  });
  fireEvent.change(screen.getByLabelText('Uso previsto'), {
    target: { value: VALID_VALUES.intendedUse },
  });
  fireEvent.click(screen.getByRole('checkbox', { name: /Accetto l'informativa/u }));
}

function submitForm(): void {
  fireEvent.click(screen.getByRole('button', { name: 'Invia la richiesta sintetica' }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('preparePreviewSubmission', () => {
  it('builds the exact payload with the fixed notice version', () => {
    const prepared = preparePreviewSubmission(VALID_VALUES, SESSION_KEY);
    expect(prepared).toEqual({
      ok: true,
      payload: {
        kind: 'project',
        idempotencyKey: SESSION_KEY,
        contact: { name: VALID_VALUES.name, email: VALID_VALUES.email },
        description: VALID_VALUES.description,
        intendedUse: VALID_VALUES.intendedUse,
        consent: { accepted: true, noticeVersion: PREVIEW_NOTICE_VERSION },
        attachments: [],
      },
    });
  });

  it('includes optional fields only when present', () => {
    const prepared = preparePreviewSubmission(
      {
        ...VALID_VALUES,
        kind: 'print_quote',
        phone: '+39 000 000 0000',
        quantity: '3',
        neededBy: '2027-01-15',
        materialPreference: 'PLA sintetico',
      },
      SESSION_KEY,
    );
    if (!prepared.ok) throw new Error('expected ok');
    expect(prepared.payload.kind).toBe('print_quote');
    expect(prepared.payload.contact.phone).toBe('+39 000 000 0000');
    expect(prepared.payload.quantity).toBe(3);
    expect(prepared.payload.neededBy).toBe('2027-01-15');
    expect(prepared.payload.materialPreference).toBe('PLA sintetico');
  });

  it('rejects empty required fields and missing consent', () => {
    const prepared = preparePreviewSubmission(
      {
        ...VALID_VALUES,
        name: '',
        email: '',
        description: '',
        intendedUse: '',
        consentAccepted: false,
      },
      SESSION_KEY,
    );
    if (prepared.ok) throw new Error('expected failure');
    expect(Object.keys(prepared.fieldErrors).sort()).toEqual([
      'consent',
      'description',
      'email',
      'intendedUse',
      'name',
    ]);
  });

  it.each(['', 'mario', 'mario@', 'mario@dominio', 'mario rossi@dominio.it', 'mario@dominio..it'])(
    'rejects invalid email %j',
    (email) => {
      const prepared = preparePreviewSubmission({ ...VALID_VALUES, email }, SESSION_KEY);
      if (prepared.ok) throw new Error('expected failure');
      expect(prepared.fieldErrors.email).toBeDefined();
    },
  );

  it.each(['2026-02-30', '2026-13-01', '2027-02-29', 'not-a-date'])(
    'rejects invalid date %j',
    (neededBy) => {
      const prepared = preparePreviewSubmission({ ...VALID_VALUES, neededBy }, SESSION_KEY);
      if (prepared.ok) throw new Error('expected failure');
      expect(prepared.fieldErrors.neededBy).toBeDefined();
    },
  );

  it.each(['2028-02-29', '2027-01-15'])('accepts valid date %j', (neededBy) => {
    const prepared = preparePreviewSubmission({ ...VALID_VALUES, neededBy }, SESSION_KEY);
    expect(prepared.ok).toBe(true);
  });

  it.each(['0', '1.5', '100001', 'abc', '-3'])('rejects invalid quantity %j', (quantity) => {
    const prepared = preparePreviewSubmission({ ...VALID_VALUES, quantity }, SESSION_KEY);
    if (prepared.ok) throw new Error('expected failure');
    expect(prepared.fieldErrors.quantity).toBeDefined();
  });

  it('rejects more than five attachments', () => {
    const attachments = Array.from({ length: 6 }, (_, index) =>
      meta(`modello-${index}.stl`, 'model/stl', 128),
    );
    const prepared = preparePreviewSubmission({ ...VALID_VALUES, attachments }, SESSION_KEY);
    if (prepared.ok) throw new Error('expected failure');
    expect(prepared.fieldErrors.attachments).toBeDefined();
  });

  it('rejects empty, oversized and unsupported attachments', () => {
    for (const attachments of [
      [meta('vuoto.stl', 'model/stl', 0)],
      [meta('grande.stl', 'model/stl', 10 * 1024 * 1024 + 1)],
      [meta('programma.exe', 'application/octet-stream', 64)],
      [meta('documento.pdf', 'image/png', 64)],
      [meta('modello.stl', 'application/pdf', 64)],
    ]) {
      const prepared = preparePreviewSubmission({ ...VALID_VALUES, attachments }, SESSION_KEY);
      if (prepared.ok) throw new Error('expected failure');
      expect(prepared.fieldErrors.attachments).toBeDefined();
    }
  });

  it('rejects attachments whose total size exceeds 40 MB', () => {
    const attachments = Array.from({ length: 5 }, (_, index) =>
      meta(`modello-${index}.stl`, 'model/stl', 9 * 1024 * 1024),
    );
    const prepared = preparePreviewSubmission({ ...VALID_VALUES, attachments }, SESSION_KEY);
    if (prepared.ok) throw new Error('expected failure');
    expect(prepared.fieldErrors.attachments).toBeDefined();
  });

  it('accepts metadata-only attachments and serializes no file bytes', () => {
    const attachments = [
      meta('modello-sintetico.stl', 'model/stl', 64),
      meta('scheda-sintetica.pdf', 'application/pdf', 128),
    ];
    const prepared = preparePreviewSubmission({ ...VALID_VALUES, attachments }, SESSION_KEY);
    if (!prepared.ok) throw new Error('expected ok');
    const serialized = JSON.stringify(prepared.payload);
    expect(serialized).toContain('modello-sintetico.stl');
    expect(serialized).toContain('"sizeBytes":64');
    expect(serialized).toContain('"declaredMime":"application/pdf"');
    expect(serialized).not.toContain('ATLAS-SYNTHETIC-CONTENT-MARKER');
  });
});

describe('mapFileToAttachmentMeta', () => {
  it('maps only metadata and never reads file bytes', () => {
    const spies = ['arrayBuffer', 'text', 'slice', 'stream']
      .filter((method) => typeof (File.prototype as Record<string, unknown>)[method] === 'function')
      .map((method) => vi.spyOn(File.prototype, method as 'arrayBuffer'));
    const file = new File(['ATLAS-SYNTHETIC-CONTENT-MARKER'], 'modello-sintetico.stl', {
      type: 'model/stl',
    });

    const mapped = mapFileToAttachmentMeta(file);

    expect(mapped.filename).toBe('modello-sintetico.stl');
    expect(mapped.declaredMime).toBe('model/stl');
    expect(mapped.sizeBytes).toBe(file.size);
    expect(mapped.id).toMatch(/^[0-9a-f-]{36}$/u);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});

describe('submitPreviewRequest', () => {
  it('posts to the exact loopback endpoint and maps created', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(201, SUCCESS_BODY));
    vi.stubGlobal('fetch', fetchMock);
    const payload = preparedPayload();

    const result = await submitPreviewRequest(payload);

    expect(result).toEqual({
      type: 'success',
      disposition: 'created',
      requestId: 'local_request_000001',
      state: 'taken_in_charge_simulated',
      followUp: 'human_email_or_phone',
    });
    expect(result).not.toHaveProperty('auditReasons');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(PROJECT_REQUEST_PREVIEW_ENDPOINT);
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'content-type': 'application/json' });
    expect(JSON.parse(init.body)).toEqual(payload);
  });

  it('maps replayed on 200', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse(200, { ...SUCCESS_BODY, idempotencyDisposition: 'replayed' }),
        ),
    );
    const result = await submitPreviewRequest(preparedPayload());
    expect(result).toMatchObject({ type: 'success', disposition: 'replayed' });
  });

  it('maps idempotency conflict', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse(409, { error: { code: 'IDEMPOTENCY_CONFLICT' } })),
    );
    const result = await submitPreviewRequest(preparedPayload());
    expect(result).toEqual({ type: 'conflict' });
  });

  it('maps handler validation issues to fields and ignores unknown paths', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(422, {
          error: {
            code: 'VALIDATION_FAILED',
            issues: [
              { path: '$.contact.email', code: 'INVALID_EMAIL' },
              { path: '$.attachments[0].sizeBytes', code: 'INVALID_FILE_SIZE' },
              { path: '$.unknown', code: 'UNKNOWN_KEY' },
            ],
          },
        }),
      ),
    );
    const result = await submitPreviewRequest(preparedPayload());
    expect(result).toEqual({
      type: 'validation',
      fieldErrors: {
        email: 'Indirizzo email non valido.',
        attachments: 'Dimensione file non valida.',
      },
    });
  });

  it.each([
    ['missing fields', jsonResponse(200, { requestId: 'local_request_000001' })],
    ['bad request id', jsonResponse(201, { ...SUCCESS_BODY, requestId: 'other-id' })],
    [
      'status/disposition mismatch',
      jsonResponse(200, { ...SUCCESS_BODY, idempotencyDisposition: 'created' }),
    ],
    ['unexpected key', jsonResponse(201, { ...SUCCESS_BODY, extra: true })],
    ['wrong state', jsonResponse(201, { ...SUCCESS_BODY, state: 'received' })],
  ])('fails closed on malformed success: %s', async (_label, response) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
    const result = await submitPreviewRequest(preparedPayload());
    expect(result).toEqual({ type: 'failure', reason: 'malformed' });
  });

  it('fails closed on non-JSON success bodies', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('not json', { status: 201 })));
    const result = await submitPreviewRequest(preparedPayload());
    expect(result).toEqual({ type: 'failure', reason: 'malformed' });
  });

  it('fails closed on unexpected status codes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse(500, { error: { code: 'SIMULATION_FAILED' } })),
    );
    const result = await submitPreviewRequest(preparedPayload());
    expect(result).toEqual({ type: 'failure', reason: 'unexpected' });
  });

  it('fails closed on network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    const result = await submitPreviewRequest(preparedPayload());
    expect(result).toEqual({ type: 'failure', reason: 'unavailable' });
  });

  it('aborts after the timeout and fails closed', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(
      (_url: string, init: { signal: AbortSignal }) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const promise = submitPreviewRequest(preparedPayload());
    await vi.advanceTimersByTimeAsync(8001);
    await expect(promise).resolves.toEqual({ type: 'failure', reason: 'timeout' });
  });
});

describe('ProjectRequestPreviewApp', () => {
  it('shows a persistent synthetic banner and no production claim', () => {
    const { container } = render(<ProjectRequestPreviewApp />);
    expect(screen.getByText('Anteprima locale sintetica')).toBeInTheDocument();
    expect(screen.getByText('Nessuna richiesta reale viene inviata.')).toBeInTheDocument();
    expect(container.textContent).not.toContain('nolimits3d.store');
    expect(screen.getByRole('form')).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
  });

  it('validates required fields, focuses the summary and links errors to controls', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(<ProjectRequestPreviewApp />);

    submitForm();

    const summary = await screen.findByRole('heading', { name: 'Controlla i dati inseriti' });
    await waitFor(() => expect(summary.closest('section')).toHaveFocus());
    expect(fetchMock).not.toHaveBeenCalled();
    const nameInput = screen.getByLabelText('Nome e cognome');
    expect(nameInput).toHaveAttribute('aria-invalid', 'true');
    expect(nameInput.getAttribute('aria-describedby')).toContain('field-name-error');

    fireEvent.click(screen.getByRole('link', { name: /^Nome e cognome:/u }));
    expect(nameInput).toHaveFocus();
  });

  it('submits, locks loading state, moves focus to the value-free result', async () => {
    let resolveFetch: ((response: Response) => void) | undefined;
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolvePromise) => {
          resolveFetch = resolvePromise;
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { container } = render(<ProjectRequestPreviewApp />);
    fillRequiredFields();

    submitForm();

    const submitButton = screen.getByRole('button', { name: 'Invia la richiesta sintetica' });
    await waitFor(() => expect(submitButton).toHaveAttribute('aria-busy', 'true'));
    expect(submitButton).toBeDisabled();
    expect(screen.getByText('Invio in corso al gestore locale…')).toBeInTheDocument();
    submitForm();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    resolveFetch!(jsonResponse(201, SUCCESS_BODY));

    const heading = await screen.findByRole('heading', {
      name: 'Richiesta registrata nella simulazione locale',
    });
    const region = heading.closest('section')!;
    await waitFor(() => expect(region).toHaveFocus());
    expect(region).toHaveTextContent('local_request_000001');
    expect(region).toHaveTextContent('taken_in_charge_simulated');
    expect(region).toHaveTextContent('human_email_or_phone');
    expect(region).toHaveTextContent('Nuova richiesta creata');
    expect(region).toHaveTextContent('presa in carico dello staff è simulata');
    expect(container.textContent).not.toContain('PUBLIC_SUBMIT_AUTHORIZED');
    expect(container.textContent).not.toContain('auditReasons');
    expect(container.textContent).not.toContain(SESSION_KEY);
    expect(region.textContent).not.toContain(VALID_VALUES.email);
    expect(region.textContent).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}/u);
    expect(screen.queryByText('Invio in corso al gestore locale…')).not.toBeInTheDocument();
  });

  it('shows replay on unchanged resubmission', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(201, SUCCESS_BODY))
      .mockResolvedValueOnce(
        jsonResponse(200, { ...SUCCESS_BODY, idempotencyDisposition: 'replayed' }),
      );
    vi.stubGlobal('fetch', fetchMock);
    render(<ProjectRequestPreviewApp />);
    fillRequiredFields();

    submitForm();
    await screen.findByText('Nuova richiesta creata');
    submitForm();

    const replay = await screen.findByText('Invio ripetuto (replay): richiesta già presente');
    expect(replay.closest('section')).toHaveTextContent('local_request_000001');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('shows conflict and recovers through a new session', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(201, SUCCESS_BODY))
      .mockResolvedValueOnce(jsonResponse(409, { error: { code: 'IDEMPOTENCY_CONFLICT' } }))
      .mockResolvedValueOnce(
        jsonResponse(201, { ...SUCCESS_BODY, requestId: 'local_request_000002' }),
      );
    vi.stubGlobal('fetch', fetchMock);
    render(<ProjectRequestPreviewApp />);
    fillRequiredFields();

    submitForm();
    await screen.findByText('Nuova richiesta creata');
    fireEvent.change(screen.getByLabelText('Descrizione'), {
      target: { value: 'Descrizione sintetica modificata.' },
    });
    submitForm();

    const conflict = await screen.findByRole('heading', {
      name: 'Richiesta già inviata in questa sessione',
    });
    await waitFor(() => expect(conflict.closest('section')).toHaveFocus());

    fireEvent.click(screen.getByRole('button', { name: 'Avvia una nuova richiesta' }));
    submitForm();

    await screen.findByText('Nuova richiesta creata');
    expect(screen.getByText('local_request_000002')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(screen.getByLabelText('Descrizione')).toHaveValue('Descrizione sintetica modificata.');
  });

  it('fails closed on network failure, focuses summary and retains values', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    render(<ProjectRequestPreviewApp />);
    fillRequiredFields();

    submitForm();

    const heading = await screen.findByRole('heading', { name: 'Invio non riuscito' });
    await waitFor(() => expect(heading.closest('section')).toHaveFocus());
    expect(heading.closest('section')).toHaveTextContent('non è raggiungibile');
    expect(screen.getByLabelText('Nome e cognome')).toHaveValue(VALID_VALUES.name);
    expect(screen.getByLabelText('Email')).toHaveValue(VALID_VALUES.email);
  });

  it('fails closed on malformed responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, { requestId: 'x' })));
    render(<ProjectRequestPreviewApp />);
    fillRequiredFields();

    submitForm();

    const heading = await screen.findByRole('heading', { name: 'Invio non riuscito' });
    expect(heading.closest('section')).toHaveTextContent('risposta non valida');
  });

  it('maps handler 422 issues to fields and focuses the summary', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(422, {
          error: {
            code: 'VALIDATION_FAILED',
            issues: [{ path: '$.contact.email', code: 'INVALID_EMAIL' }],
          },
        }),
      ),
    );
    render(<ProjectRequestPreviewApp />);
    fillRequiredFields();

    submitForm();

    await screen.findByRole('heading', { name: 'Controlla i dati inseriti' });
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('link', { name: /^Email:/u })).toBeInTheDocument();
  });

  it('sends attachment metadata only, never file bytes', async () => {
    const spies = ['arrayBuffer', 'text', 'slice', 'stream']
      .filter((method) => typeof (File.prototype as Record<string, unknown>)[method] === 'function')
      .map((method) => vi.spyOn(File.prototype, method as 'arrayBuffer'));
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(201, SUCCESS_BODY));
    vi.stubGlobal('fetch', fetchMock);
    const { container } = render(<ProjectRequestPreviewApp />);
    fillRequiredFields();

    const files = [
      new File(['ATLAS-SYNTHETIC-STL-BYTES-MARKER'], 'modello-sintetico.stl', {
        type: 'model/stl',
      }),
      new File(['ATLAS-SYNTHETIC-PDF-BYTES-MARKER'], 'scheda-sintetica.pdf', {
        type: 'application/pdf',
      }),
    ];
    fireEvent.change(screen.getByLabelText(/File locali/u), { target: { files } });

    expect(screen.getByText(/modello-sintetico\.stl/u)).toBeInTheDocument();
    expect(screen.getByText(/scheda-sintetica\.pdf/u)).toBeInTheDocument();
    submitForm();
    await screen.findByText('Nuova richiesta creata');

    const body = fetchMock.mock.calls[0]![1].body as string;
    expect(body).toContain('modello-sintetico.stl');
    expect(body).toContain('scheda-sintetica.pdf');
    expect(body).not.toContain('ATLAS-SYNTHETIC-STL-BYTES-MARKER');
    expect(body).not.toContain('ATLAS-SYNTHETIC-PDF-BYTES-MARKER');
    expect(container.textContent).not.toContain('ATLAS-SYNTHETIC');
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  it('has no axe violations on the initial form', async () => {
    const { container } = render(<ProjectRequestPreviewApp />);
    const results = await axe.run(container, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});

describe('standalone preview static boundaries', () => {
  const webRoot = process.cwd();
  const repoRoot = resolve(webRoot, '../..');

  it.each([
    'src/main.tsx',
    'src/app/routes.tsx',
    'vite.config.ts',
    'src/routes/public/pages/realizza/RichiediProgettoPage.tsx',
  ])('production file %s never references the local preview', (file) => {
    const content = readFileSync(resolve(webRoot, file), 'utf8');
    expect(content).not.toContain('local-preview');
  });

  it('builds the preview in memory with no production app module in its graph', async () => {
    const result = (await build({
      configFile: false,
      root: resolve(webRoot, 'local-preview/project-request'),
      logLevel: 'silent',
      build: {
        write: false,
        emptyOutDir: false,
        target: 'es2022',
        minify: false,
        reportCompressedSize: false,
        lib: { entry: resolve(webRoot, 'local-preview/project-request/main.tsx'), formats: ['es'] },
        rollupOptions: { external: ['react', 'react-dom', 'react/jsx-runtime'] },
      },
    })) as { output: Array<{ type: string; modules?: Record<string, unknown> }> };
    const outputs = Array.isArray(result) ? result : [result];
    const moduleIds = outputs.flatMap((output) =>
      output.output.flatMap((item) => Object.keys(item.modules ?? {})),
    );
    expect(moduleIds.length).toBeGreaterThan(0);
    for (const id of moduleIds) {
      const normalized = id.replaceAll('\\', '/');
      expect(normalized).not.toMatch(/\/apps\/web\/src\//u);
      expect(normalized).not.toMatch(/\/supabase\/functions\//u);
    }
    expect(moduleIds.some((id) => id.includes('ProjectRequestPreviewApp'))).toBe(true);
  }, 60000);

  it('enforces a loopback-only CSP without remote destinations', () => {
    const html = readFileSync(resolve(webRoot, 'local-preview/project-request/index.html'), 'utf8');
    expect(html).toContain('connect-src http://127.0.0.1:4511');
    const destinations = html.match(/https?:\/\/[^\s'"]+/gu) ?? [];
    expect(destinations).toEqual(['http://127.0.0.1:4511']);
    expect(html).toContain("default-src 'none'");
    expect(html).not.toContain('unsafe-inline');
  });

  it('keeps the preview server loopback-only on the release port', () => {
    const config = readFileSync(
      resolve(webRoot, 'vite.local-project-request-preview.config.ts'),
      'utf8',
    );
    expect(config).toContain("host: '127.0.0.1'");
    expect(config).toContain('port: PREVIEW_PORT');
    expect(config).toContain('const PREVIEW_PORT = 4510');
  });

  it('forbids CSP bypass and harness injection in the browser lane', () => {
    const playwrightConfig = readFileSync(
      resolve(webRoot, 'playwright.local-project-request-preview.config.ts'),
      'utf8',
    );
    expect(playwrightConfig).not.toContain('bypassCSP');
    expect(playwrightConfig).toContain('reuseExistingServer: false');
    const e2e = readFileSync(
      resolve(webRoot, 'e2e-local/project-request-local-preview-form.pw.ts'),
      'utf8',
    );
    for (const forbidden of [
      'page.evaluate',
      'locator.evaluate',
      '.evaluate(',
      'addInitScript',
      'request.post',
      'APIRequestContext',
    ]) {
      expect(e2e).not.toContain(forbidden);
    }
  });

  it('keeps the public request page an honest placeholder', () => {
    const page = readFileSync(
      resolve(repoRoot, 'apps/web/src/routes/public/pages/realizza/RichiediProgettoPage.tsx'),
      'utf8',
    );
    expect(page).toContain('FutureFeatureNotice');
    expect(page).not.toContain('<form');
  });
});
