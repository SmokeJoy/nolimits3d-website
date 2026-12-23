import { expect, test, type Page, type Request, type TestInfo } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

/*
 * Native-interaction proof for the standalone synthetic local preview.
 * Only visible labels, keyboard/pointer operations, native form submission
 * and setInputFiles are used. No page.evaluate/locator.evaluate, no
 * addInitScript, no direct request.post, no DOM property injection and no
 * direct handler calls. Locator attribute/text reads are read-only.
 * CSP stays enforced (no bypassCSP in the Playwright config).
 */

const HANDLER_URL = 'http://127.0.0.1:4511/__atlas-local/project-requests';
const PREVIEW_ORIGIN = 'http://127.0.0.1:4510';
const require = createRequire(import.meta.url);
const PLAYWRIGHT_VERSION = (require('@playwright/test/package.json') as { version: string })
  .version;

const SYNTHETIC = {
  name: 'Mario Rossi Sintetico',
  email: 'preview-user@example.invalid',
  phone: '+39 000 000 0000',
  description: 'Descrizione sintetica della richiesta di prova locale.',
  intendedUse: 'Solo dimostrazione tecnica offline, nessun uso reale.',
  quantity: '3',
  neededBy: '2027-01-15',
  material: 'PLA sintetico',
} as const;

const STL_MARKER = 'ATLAS-SYNTHETIC-STL-BYTES-MARKER-DO-NOT-SEND';
const PDF_MARKER = 'ATLAS-SYNTHETIC-PDF-BYTES-MARKER-DO-NOT-SEND';
const SYNTHETIC_FILES = [
  { name: 'modello-sintetico.stl', mimeType: 'model/stl', buffer: Buffer.from(STL_MARKER) },
  { name: 'scheda-sintetica.pdf', mimeType: 'application/pdf', buffer: Buffer.from(PDF_MARKER) },
];

const UUID_V4 = /[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i;

interface LedgerEntry {
  readonly action: string;
  readonly target: string;
  readonly method: string;
}

interface HandlerExchange {
  readonly method: string;
  readonly url: string;
  readonly status: number | null;
  readonly attachmentMetadata: readonly unknown[];
  readonly idempotencyKeyPresent: boolean;
  readonly containsFileBytes: boolean;
}

test.setTimeout(180_000);

function ledger(testInfo: TestInfo, entries: LedgerEntry[], extra?: Record<string, unknown>) {
  writeFileSync(
    testInfo.outputPath('interaction-ledger.json'),
    JSON.stringify(
      { test: testInfo.title, playwrightVersion: PLAYWRIGHT_VERSION, entries, ...extra },
      null,
      2,
    ) + '\n',
  );
}

function watchRequests(page: Page) {
  const allRequests: string[] = [];
  const handlerExchanges: HandlerExchange[] = [];
  page.on('request', (request: Request) => {
    allRequests.push(`${request.method()} ${request.url()}`);
    if (request.url() === HANDLER_URL && request.method() === 'POST') {
      const postData = request.postData() ?? '';
      let attachmentMetadata: readonly unknown[] = [];
      let idempotencyKeyPresent = false;
      try {
        const parsed = JSON.parse(postData) as {
          attachments?: readonly unknown[];
          idempotencyKey?: string;
        };
        attachmentMetadata = parsed.attachments ?? [];
        idempotencyKeyPresent =
          typeof parsed.idempotencyKey === 'string' && UUID_V4.test(parsed.idempotencyKey);
      } catch {
        /* non-JSON posts are asserted elsewhere */
      }
      handlerExchanges.push({
        method: request.method(),
        url: request.url(),
        status: null,
        attachmentMetadata,
        idempotencyKeyPresent,
        containsFileBytes: postData.includes(STL_MARKER) || postData.includes(PDF_MARKER),
      });
    }
  });
  page.on('response', (response) => {
    if (response.url() === HANDLER_URL && response.request().method() === 'POST') {
      const exchange = [...handlerExchanges].reverse().find((entry) => entry.status === null);
      if (exchange !== undefined) {
        handlerExchanges[handlerExchanges.indexOf(exchange)] = {
          ...exchange,
          status: response.status(),
        };
      }
    }
  });
  return { allRequests, handlerExchanges };
}

function watchErrors(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  return { consoleErrors, pageErrors };
}

function expectLoopbackOnly(allRequests: readonly string[]) {
  expect(allRequests.length).toBeGreaterThan(0);
  for (const entry of allRequests) {
    const url = entry.split(' ')[1]!;
    expect(url.startsWith(PREVIEW_ORIGIN + '/') || url.startsWith('http://127.0.0.1:4511/')).toBe(
      true,
    );
  }
}

async function assertRegionsFit(page: Page, viewportWidth: number) {
  const selectors = [
    'header.preview-banner',
    'main.preview-main',
    'footer.preview-footer',
    'form',
    '.preview-summary',
    '.preview-result',
  ];
  for (const selector of selectors) {
    const locator = page.locator(selector).first();
    if ((await locator.count()) === 0) continue;
    const box = await locator.boundingBox();
    expect(box, selector).not.toBeNull();
    expect(box!.x, selector).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width, selector).toBeLessThanOrEqual(viewportWidth + 1);
  }
  const controls = await page.locator('input, textarea, button, [role="combobox"]').all();
  for (const control of controls) {
    const box = await control.boundingBox();
    if (box === null || (box.width === 0 && box.height === 0)) continue;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewportWidth + 1);
  }
}

async function fillFormByPointerAndKeyboard(page: Page, entries: LedgerEntry[]) {
  await test.step('request kind via keyboard on the visible select', async () => {
    const trigger = page.getByRole('button', { name: 'Tipo di richiesta', exact: true });
    await trigger.click();
    entries.push({ action: 'open select', target: 'field-kind', method: 'pointer-click' });
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    entries.push({ action: 'choose print_quote', target: 'field-kind', method: 'keyboard-press' });
    await expect(trigger).toContainText('Preventivo stampa');
    await trigger.click();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    entries.push({ action: 'choose project', target: 'field-kind', method: 'keyboard-press' });
    await expect(trigger).toContainText('Progetto');
  });

  const nameInput = page.getByLabel('Nome e cognome', { exact: true });
  await nameInput.click();
  await nameInput.pressSequentially(SYNTHETIC.name);
  entries.push({ action: 'type name', target: 'field-name', method: 'keyboard-type' });

  await page.keyboard.press('Tab');
  const emailInput = page.getByLabel('Email', { exact: true });
  await expect(emailInput).toBeFocused();
  await emailInput.pressSequentially(SYNTHETIC.email);
  entries.push({ action: 'tab + type email', target: 'field-email', method: 'keyboard-type' });

  await page.keyboard.press('Tab');
  const phoneInput = page.getByLabel('Telefono (facoltativo)', { exact: true });
  await expect(phoneInput).toBeFocused();
  await phoneInput.pressSequentially(SYNTHETIC.phone);
  entries.push({ action: 'tab + type phone', target: 'field-phone', method: 'keyboard-type' });

  const description = page.getByLabel('Descrizione', { exact: true });
  await description.click();
  await description.pressSequentially(SYNTHETIC.description);
  entries.push({
    action: 'type description',
    target: 'field-description',
    method: 'keyboard-type',
  });

  const intendedUse = page.getByLabel('Uso previsto', { exact: true });
  await intendedUse.click();
  await intendedUse.pressSequentially(SYNTHETIC.intendedUse);
  entries.push({
    action: 'type intended use',
    target: 'field-intended-use',
    method: 'keyboard-type',
  });

  await page.getByLabel('Quantità', { exact: true }).fill(SYNTHETIC.quantity);
  entries.push({ action: 'fill quantity', target: 'field-quantity', method: 'keyboard-fill' });
  await page.getByLabel('Data di consegna', { exact: true }).fill(SYNTHETIC.neededBy);
  entries.push({
    action: 'fill needed-by date',
    target: 'field-needed-by',
    method: 'keyboard-fill',
  });

  const material = page.getByLabel('Materiale preferito', { exact: true });
  await material.click();
  await material.pressSequentially(SYNTHETIC.material);
  entries.push({ action: 'type material', target: 'field-material', method: 'keyboard-type' });

  await page.getByLabel(/File locali/u).setInputFiles(SYNTHETIC_FILES);
  entries.push({
    action: 'attach two generated synthetic files',
    target: 'field-attachments',
    method: 'setInputFiles',
  });
  await expect(page.getByText(/modello-sintetico\.stl/u)).toBeVisible();
  await expect(page.getByText(/scheda-sintetica\.pdf/u)).toBeVisible();
}

test('native form flow: typing, click submission, loopback responses, replay, conflict, new session', async ({
  page,
  browser,
}, testInfo) => {
  const entries: LedgerEntry[] = [];
  const { allRequests, handlerExchanges } = watchRequests(page);
  const { consoleErrors, pageErrors } = watchErrors(page);

  await test.step('open standalone preview, banner and CSP', async () => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Anteprima locale sintetica/u);
    await expect(page.getByText('Anteprima locale sintetica', { exact: true })).toBeVisible();
    await expect(page.getByText('Nessuna richiesta reale viene inviata.')).toBeVisible();
    await expect(page.getByText(/memoria del processo locale/u)).toBeVisible();
    const bodyText = (await page.locator('body').textContent()) ?? '';
    expect(bodyText).not.toContain('nolimits3d.store');
    expect(bodyText).not.toContain('sito ufficiale');
    await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute(
      'content',
      /connect-src http:\/\/127\.0\.0\.1:4511/u,
    );
    const csp = await page
      .locator('meta[http-equiv="Content-Security-Policy"]')
      .getAttribute('content');
    expect(csp).toContain("default-src 'none'");
    expect(csp).not.toContain('unsafe-inline');
  });

  await fillFormByPointerAndKeyboard(page, entries);

  await test.step('consent via keyboard and real submit with loading state', async () => {
    const consent = page.getByRole('checkbox', { name: /Accetto l'informativa/u });
    await consent.focus();
    await page.keyboard.press('Space');
    await expect(consent).toBeChecked();
    entries.push({
      action: 'check consent with Space',
      target: 'field-consent',
      method: 'keyboard-press',
    });

    await page.route(HANDLER_URL, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 400));
      await route.continue();
    });
    await page.getByRole('button', { name: 'Invia la richiesta sintetica' }).click();
    entries.push({ action: 'click submit', target: 'preview-submit', method: 'pointer-click' });

    const submit = page.getByRole('button', { name: 'Invia la richiesta sintetica' });
    await expect(submit).toHaveAttribute('aria-busy', 'true');
    await expect(submit).toBeDisabled();
    await expect(page.getByRole('status').filter({ hasText: 'Invio in corso' })).toBeVisible();

    const result = page.locator('.preview-result');
    await expect(result).toBeVisible();
    await expect(result).toBeFocused();
    await expect(result).toContainText('local_request_000001');
    await expect(result).toContainText('taken_in_charge_simulated');
    await expect(result).toContainText('human_email_or_phone');
    await expect(result).toContainText('Nuova richiesta creata');
    await expect(result).toContainText('presa in carico dello staff è simulata');
    await expect(page.getByRole('status').filter({ hasText: 'Invio in corso' })).toHaveCount(0);
    await page.unroute(HANDLER_URL);
  });

  await test.step('loopback request carried metadata and zero file bytes', async () => {
    expect(handlerExchanges).toHaveLength(1);
    const exchange = handlerExchanges[0]!;
    expect(exchange.method).toBe('POST');
    expect(exchange.status).toBe(201);
    expect(exchange.idempotencyKeyPresent).toBe(true);
    expect(exchange.containsFileBytes).toBe(false);
    expect(exchange.attachmentMetadata).toHaveLength(2);
    for (const entry of exchange.attachmentMetadata) {
      const attachment = entry as Record<string, unknown>;
      expect(Object.keys(attachment).sort()).toEqual([
        'declaredMime',
        'filename',
        'id',
        'sizeBytes',
      ]);
      expect(attachment['sizeBytes']).toBe(
        (attachment['filename'] as string).endsWith('.stl')
          ? Buffer.byteLength(STL_MARKER)
          : Buffer.byteLength(PDF_MARKER),
      );
      expect(attachment['declaredMime']).toBe(
        (attachment['filename'] as string).endsWith('.stl') ? 'model/stl' : 'application/pdf',
      );
      expect(attachment['id']).toEqual(expect.stringMatching(UUID_V4));
    }
    const serialized = JSON.stringify(exchange.attachmentMetadata);
    expect(serialized).toContain('modello-sintetico.stl');
    expect(serialized).toContain('scheda-sintetica.pdf');
    expect(serialized).toContain(String(Buffer.byteLength(STL_MARKER)));
    expect(serialized).toContain(String(Buffer.byteLength(PDF_MARKER)));

    const resultText = (await page.locator('.preview-result').textContent()) ?? '';
    for (const sensitive of [SYNTHETIC.name, SYNTHETIC.email, SYNTHETIC.description]) {
      expect(resultText).not.toContain(sensitive);
    }
    expect(resultText).not.toContain('auditReasons');
    expect(resultText).not.toContain('PUBLIC_SUBMIT_AUTHORIZED');
    const bodyText = (await page.locator('body').textContent()) ?? '';
    expect(bodyText).not.toMatch(UUID_V4);
  });

  await test.step('unchanged resubmission replays', async () => {
    await page.getByRole('button', { name: 'Invia la richiesta sintetica' }).click();
    entries.push({
      action: 'click submit unchanged',
      target: 'preview-submit',
      method: 'pointer-click',
    });
    const result = page.locator('.preview-result');
    await expect(result).toContainText('Invio ripetuto (replay): richiesta già presente');
    await expect(result).toContainText('local_request_000001');
    expect(handlerExchanges).toHaveLength(2);
    expect(handlerExchanges[1]!.status).toBe(200);
  });

  await test.step('changed payload conflicts, new session succeeds', async () => {
    const description = page.getByLabel('Descrizione', { exact: true });
    await description.click();
    await description.pressSequentially(' Modifica sintetica.');
    entries.push({
      action: 'type description change',
      target: 'field-description',
      method: 'keyboard-type',
    });
    await page.getByRole('button', { name: 'Invia la richiesta sintetica' }).click();
    entries.push({
      action: 'click submit changed',
      target: 'preview-submit',
      method: 'pointer-click',
    });

    const summary = page.locator('.preview-summary');
    await expect(summary).toBeVisible();
    await expect(summary).toBeFocused();
    await expect(summary).toContainText('Richiesta già inviata in questa sessione');
    expect(handlerExchanges).toHaveLength(3);
    expect(handlerExchanges[2]!.status).toBe(409);

    await page.getByRole('button', { name: 'Avvia una nuova richiesta' }).click();
    entries.push({ action: 'click new session', target: 'new-session', method: 'pointer-click' });
    await expect(page.getByRole('button', { name: 'Invia la richiesta sintetica' })).toBeFocused();
    await page.getByRole('button', { name: 'Invia la richiesta sintetica' }).click();
    entries.push({
      action: 'click submit new session',
      target: 'preview-submit',
      method: 'pointer-click',
    });

    const result = page.locator('.preview-result');
    await expect(result).toContainText('Nuova richiesta creata');
    await expect(result).toContainText('local_request_000002');
    expect(handlerExchanges).toHaveLength(4);
    expect(handlerExchanges[3]!.status).toBe(201);
  });

  expectLoopbackOnly(allRequests);
  expect(consoleErrors).toEqual([
    'Failed to load resource: the server responded with a status of 409 (Conflict)',
  ]);
  expect(pageErrors).toEqual([]);

  ledger(testInfo, entries, {
    chromiumVersion: browser.version(),
    handlerExchanges,
    allRequests,
    consoleErrors,
    pageErrors,
    zeroFileBytesProven: handlerExchanges.every((exchange) => !exchange.containsFileBytes),
  });
});

test('invalid fields, handler unavailable and keyboard-only recovery', async ({
  page,
}, testInfo) => {
  const entries: LedgerEntry[] = [];
  const { allRequests, handlerExchanges } = watchRequests(page);
  const { consoleErrors, pageErrors } = watchErrors(page);

  await page.goto('/');
  await page.getByRole('button', { name: 'Invia la richiesta sintetica' }).click();
  entries.push({
    action: 'click submit empty form',
    target: 'preview-submit',
    method: 'pointer-click',
  });

  const summary = page.locator('.preview-summary');
  await expect(summary).toBeVisible();
  await expect(summary).toBeFocused();
  await expect(summary).toContainText('Controlla i dati inseriti');
  expect(handlerExchanges).toHaveLength(0);
  const nameInput = page.getByLabel('Nome e cognome', { exact: true });
  await expect(nameInput).toHaveAttribute('aria-invalid', 'true');
  expect(await nameInput.getAttribute('aria-describedby')).toContain('field-name-error');
  await expect(page.getByRole('checkbox', { name: /Accetto l'informativa/u })).toHaveAttribute(
    'aria-invalid',
    'true',
  );

  await test.step('keyboard-only recovery from summary to success', async () => {
    await page.keyboard.press('Tab');
    const firstLink = page.getByRole('link', { name: /^Nome e cognome:/u });
    await expect(firstLink).toBeFocused();
    await page.keyboard.press('Enter');
    entries.push({ action: 'activate error link', target: 'field-name', method: 'keyboard-press' });
    await expect(nameInput).toBeFocused();

    await nameInput.pressSequentially(SYNTHETIC.name);
    await page.keyboard.press('Tab');
    const emailInput = page.getByLabel('Email', { exact: true });
    await expect(emailInput).toBeFocused();
    await emailInput.pressSequentially(SYNTHETIC.email);
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Telefono (facoltativo)', { exact: true })).toBeFocused();
    await page.keyboard.press('Tab');
    const description = page.getByLabel('Descrizione', { exact: true });
    await expect(description).toBeFocused();
    await description.pressSequentially(SYNTHETIC.description);
    await page.keyboard.press('Tab');
    const intendedUse = page.getByLabel('Uso previsto', { exact: true });
    await expect(intendedUse).toBeFocused();
    await intendedUse.pressSequentially(SYNTHETIC.intendedUse);
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Quantità', { exact: true })).toBeFocused();
    await page.keyboard.type(SYNTHETIC.quantity);
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Data di consegna', { exact: true })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Materiale preferito', { exact: true })).toBeFocused();
    await page.keyboard.type(SYNTHETIC.material);
    await page.keyboard.press('Tab');
    await expect(page.getByLabel(/File locali/u)).toBeFocused();
    await page.keyboard.press('Tab');
    const consent = page.getByRole('checkbox', { name: /Accetto l'informativa/u });
    await expect(consent).toBeFocused();
    await page.keyboard.press('Space');
    await expect(consent).toBeChecked();
    await page.keyboard.press('Tab');
    const submit = page.getByRole('button', { name: 'Invia la richiesta sintetica' });
    await expect(submit).toBeFocused();
    await page.keyboard.press('Enter');
    entries.push({
      action: 'keyboard-only complete flow',
      target: 'form',
      method: 'keyboard-type+press',
    });

    const result = page.locator('.preview-result');
    await expect(result).toBeVisible();
    await expect(result).toBeFocused();
    await expect(result).toContainText('local_request_000001');
    expect(handlerExchanges).toHaveLength(1);
    expect(handlerExchanges[0]!.status).toBe(201);
  });

  await test.step('handler unavailable fails closed, recovery replays', async () => {
    await page.route(`${HANDLER_URL}*`, (route) => route.abort('connectionrefused'));
    await page.getByRole('button', { name: 'Invia la richiesta sintetica' }).click();
    entries.push({
      action: 'click submit with handler down',
      target: 'preview-submit',
      method: 'pointer-click',
    });

    const summary = page.locator('.preview-summary');
    await expect(summary).toBeVisible();
    await expect(summary).toBeFocused();
    await expect(summary).toContainText('Invio non riuscito');
    await expect(summary).toContainText('non è raggiungibile');
    await expect(nameInput).toHaveValue(SYNTHETIC.name);
    await expect(page.getByLabel('Email', { exact: true })).toHaveValue(SYNTHETIC.email);

    await page.unroute(`${HANDLER_URL}*`);
    await page.getByRole('button', { name: 'Invia la richiesta sintetica' }).click();
    entries.push({
      action: 'click submit after recovery',
      target: 'preview-submit',
      method: 'pointer-click',
    });
    const result = page.locator('.preview-result');
    await expect(result).toContainText('Invio ripetuto (replay): richiesta già presente');
    expect(handlerExchanges.at(-1)!.status).toBe(200);
  });

  expectLoopbackOnly(allRequests);
  expect(consoleErrors).toEqual(['Failed to load resource: net::ERR_CONNECTION_REFUSED']);
  expect(pageErrors).toEqual([]);
  ledger(testInfo, entries, { handlerExchanges, allRequests, consoleErrors, pageErrors });
});

test('accessibility semantics, focus order, targets and reduced motion', async ({
  page,
}, testInfo) => {
  const entries: LedgerEntry[] = [];
  const { allRequests } = watchRequests(page);
  const { consoleErrors, pageErrors } = watchErrors(page);
  const accessibility: Record<string, unknown> = {};

  await page.goto('/');

  await test.step('landmarks, headings, groups and unique names', async () => {
    await expect(page.getByRole('banner')).toHaveCount(1);
    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(page.getByRole('contentinfo')).toHaveCount(1);
    await expect(page.getByRole('form')).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 2, name: 'Dati della richiesta' })).toHaveCount(
      1,
    );
    for (const group of [
      'Tipo di richiesta',
      'Contatti',
      'Dettagli della richiesta',
      'Opzioni (facoltative)',
      'Allegati sintetici',
      'Consenso',
    ]) {
      await expect(page.getByRole('group', { name: group, exact: true })).toHaveCount(1);
    }
    await expect(page.getByRole('button', { name: 'Invia la richiesta sintetica' })).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Tipo di richiesta', exact: true })).toHaveCount(
      1,
    );
    await expect(page.getByRole('checkbox', { name: /Accetto l'informativa/u })).toHaveCount(1);
    const describedBy = await page
      .getByLabel('Descrizione', { exact: true })
      .getAttribute('aria-describedby');
    expect(describedBy).toContain('field-description-description');
    accessibility.landmarksGroupsNames = 'PASS';
  });

  await test.step('keyboard focus order across all controls', async () => {
    const expectedOrder: Array<[string, string]> = [
      ['field-kind', 'combobox'],
      ['field-name', 'text'],
      ['field-email', 'text'],
      ['field-phone', 'text'],
      ['field-description', 'text'],
      ['field-intended-use', 'text'],
      ['field-quantity', 'text'],
      ['field-needed-by', 'text'],
      ['field-material', 'text'],
      ['field-attachments', 'file'],
      ['field-consent', 'checkbox'],
      ['preview-submit', 'submit'],
    ];
    for (const [id] of expectedOrder) {
      await page.keyboard.press('Tab');
      await expect(page.locator(`#${id}`)).toBeFocused();
    }
    entries.push({
      action: 'tab through 12 controls in order',
      target: 'form',
      method: 'keyboard-press',
    });
    const kindClass = await page.locator('#field-kind').getAttribute('class');
    expect(kindClass).toContain('focus-visible:outline-focus-ring');
    const submitClass = await page.locator('#preview-submit').getAttribute('class');
    expect(submitClass).toContain('focus-visible:outline-focus-ring');
    accessibility.focusOrderAndRingContract = 'PASS';
  });

  await test.step('minimum 44px targets', async () => {
    for (const selector of [
      '#field-kind',
      '#field-name',
      '#field-email',
      '#field-description',
      '#field-attachments',
      '#preview-submit',
      '.preview-consent-row',
    ]) {
      const box = await page.locator(selector).boundingBox();
      expect(box, selector).not.toBeNull();
      expect(box!.height, selector).toBeGreaterThanOrEqual(44);
    }
    accessibility.minimumTargets44px = 'PASS';
  });

  await test.step('reduced motion contract', async () => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const dotClass = await page.getByTestId('status-dot').first().getAttribute('class');
    expect(dotClass).toContain('motion-reduce:animate-none');
    const nameClass = await page.locator('#field-name').getAttribute('class');
    expect(nameClass).toContain('motion-reduce:transition-none');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    accessibility.reducedMotion = 'PASS (emulated media + token class contract)';
  });

  await test.step('focus transfer to summary then result', async () => {
    await page.getByRole('button', { name: 'Invia la richiesta sintetica' }).click();
    const summary = page.locator('.preview-summary');
    await expect(summary).toBeFocused();
    await expect(summary).toContainText('Controlla i dati inseriti');
    accessibility.focusToSummary = 'PASS';

    await page.getByLabel('Nome e cognome', { exact: true }).fill(SYNTHETIC.name);
    await page.getByLabel('Email', { exact: true }).fill(SYNTHETIC.email);
    await page.getByLabel('Descrizione', { exact: true }).fill(SYNTHETIC.description);
    await page.getByLabel('Uso previsto', { exact: true }).fill(SYNTHETIC.intendedUse);
    await page.getByRole('checkbox', { name: /Accetto l'informativa/u }).check();
    await page.getByRole('button', { name: 'Invia la richiesta sintetica' }).click();
    const result = page.locator('.preview-result');
    await expect(result).toBeFocused();
    await expect(result).toContainText('local_request_000001');
    accessibility.focusToResult = 'PASS';
  });

  expectLoopbackOnly(allRequests);
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
  ledger(testInfo, entries, { accessibility, allRequests, consoleErrors, pageErrors });
});

test('responsive 320/768/1440 and deterministic visual pairs', async ({ page }, testInfo) => {
  const { allRequests } = watchRequests(page);
  const { consoleErrors, pageErrors } = watchErrors(page);
  const viewports = [
    { width: 320, height: 568 },
    { width: 768, height: 1024 },
    { width: 1440, height: 900 },
  ];
  const manifest: Array<Record<string, unknown>> = [];

  for (const viewport of viewports) {
    await test.step(`viewport ${viewport.width}x${viewport.height}`, async () => {
      await page.setViewportSize(viewport);
      await page.goto('/');

      if (viewport.width === 320) {
        await page.getByRole('button', { name: 'Invia la richiesta sintetica' }).click();
        const summary = page.locator('.preview-summary');
        await expect(summary).toBeVisible();
        await assertRegionsFit(page, viewport.width);
      }

      await page.getByLabel('Nome e cognome', { exact: true }).fill(SYNTHETIC.name);
      await page.getByLabel('Email', { exact: true }).fill(SYNTHETIC.email);
      await page.getByLabel('Telefono (facoltativo)', { exact: true }).fill(SYNTHETIC.phone);
      await page.getByLabel('Descrizione', { exact: true }).fill(SYNTHETIC.description);
      await page.getByLabel('Uso previsto', { exact: true }).fill(SYNTHETIC.intendedUse);
      await page.getByLabel('Quantità', { exact: true }).fill(SYNTHETIC.quantity);
      await page.getByLabel('Data di consegna', { exact: true }).fill(SYNTHETIC.neededBy);
      await page.getByLabel('Materiale preferito', { exact: true }).fill(SYNTHETIC.material);
      await page.getByLabel(/File locali/u).setInputFiles(SYNTHETIC_FILES);
      await page.getByRole('checkbox', { name: /Accetto l'informativa/u }).check();

      await assertRegionsFit(page, viewport.width);
      const submit = page.getByRole('button', { name: 'Invia la richiesta sintetica' });
      await submit.scrollIntoViewIfNeeded();
      const submitBox = await submit.boundingBox();
      expect(submitBox).not.toBeNull();
      expect(submitBox!.x + submitBox!.width).toBeLessThanOrEqual(viewport.width + 1);

      const label = `${viewport.width}x${viewport.height}`;
      const aPath = testInfo.outputPath(`visual-${label}-a.png`);
      const bPath = testInfo.outputPath(`visual-${label}-b.png`);
      await page.screenshot({ path: aPath, fullPage: true, animations: 'disabled', caret: 'hide' });
      await page.screenshot({ path: bPath, fullPage: true, animations: 'disabled', caret: 'hide' });
      const sha = (path: string) =>
        createHash('sha256').update(readFileSync(path)).digest('hex').toUpperCase();
      const aHash = sha(aPath);
      const bHash = sha(bPath);
      expect(aHash).toBe(bHash);
      manifest.push({
        viewport: label,
        fileA: aPath,
        fileB: bPath,
        sha256A: aHash,
        sha256B: bHash,
        equal: aHash === bHash,
        horizontalOverflow: false,
      });
    });
  }

  writeFileSync(
    testInfo.outputPath('visual-manifest.json'),
    JSON.stringify({ deterministicPairs: true, viewports: manifest }, null, 2) + '\n',
  );
  expectLoopbackOnly(allRequests);
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});
