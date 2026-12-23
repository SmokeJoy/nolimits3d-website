import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';

import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormField,
  Input,
  Select,
  StatusIndicator,
  Textarea,
} from '@atlas/ui';

import {
  PREVIEW_ATTACHMENT_ACCEPT,
  PREVIEW_NOTICE_VERSION,
  mapFileToAttachmentMeta,
  preparePreviewSubmission,
  submitPreviewRequest,
  type PreviewFieldErrors,
  type PreviewFieldKey,
  type PreviewFormValues,
} from './project-request-preview-client';

const FIELD_IDS: Record<PreviewFieldKey, string> = {
  kind: 'field-kind',
  name: 'field-name',
  email: 'field-email',
  phone: 'field-phone',
  description: 'field-description',
  intendedUse: 'field-intended-use',
  quantity: 'field-quantity',
  neededBy: 'field-needed-by',
  materialPreference: 'field-material',
  consent: 'field-consent',
  attachments: 'field-attachments',
};

const FIELD_LABELS: Record<PreviewFieldKey, string> = {
  kind: 'Tipo di richiesta',
  name: 'Nome e cognome',
  email: 'Email',
  phone: 'Telefono',
  description: 'Descrizione',
  intendedUse: 'Uso previsto',
  quantity: 'Quantità',
  neededBy: 'Data di consegna',
  materialPreference: 'Materiale preferito',
  consent: 'Consenso',
  attachments: 'Allegati',
};

const INITIAL_VALUES: PreviewFormValues = {
  kind: 'project',
  name: '',
  email: '',
  phone: '',
  description: '',
  intendedUse: '',
  quantity: '',
  neededBy: '',
  materialPreference: '',
  consentAccepted: false,
  attachments: [],
};

interface PreviewResult {
  readonly requestId: string;
  readonly state: 'taken_in_charge_simulated';
  readonly followUp: 'human_email_or_phone';
  readonly disposition: 'created' | 'replayed';
}

interface PreviewErrorSummary {
  readonly kind: 'validation' | 'conflict' | 'failure';
  readonly reason?: 'unavailable' | 'timeout' | 'malformed' | 'unexpected';
}

function focusField(key: PreviewFieldKey): void {
  document.getElementById(FIELD_IDS[key])?.focus();
}

/**
 * Standalone synthetic local preview. One stable idempotency key per form
 * session (never rendered), native form submission to the loopback client,
 * focus moved to the result region on success and to an error summary on
 * failure. No production route, no real staff operation, no real request.
 */
export function ProjectRequestPreviewApp() {
  const [values, setValues] = useState<PreviewFormValues>(INITIAL_VALUES);
  const [sessionKey, setSessionKey] = useState(() => crypto.randomUUID());
  const [fieldErrors, setFieldErrors] = useState<PreviewFieldErrors>({});
  const [errorSummary, setErrorSummary] = useState<PreviewErrorSummary | null>(null);
  const [result, setResult] = useState<PreviewResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const summaryRef = useRef<HTMLElement>(null);
  const resultRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (errorSummary !== null) summaryRef.current?.focus();
  }, [errorSummary]);

  useEffect(() => {
    if (result !== null) resultRef.current?.focus();
  }, [result]);

  function clearError(key: PreviewFieldKey): void {
    setFieldErrors((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function updateValue<K extends keyof PreviewFormValues>(
    key: K,
    value: PreviewFormValues[K],
  ): void {
    setValues((current) => ({ ...current, [key]: value }));
    clearError(key === 'consentAccepted' ? 'consent' : (key as PreviewFieldKey));
    setErrorSummary((current) => (current?.kind === 'validation' ? null : current));
  }

  function handleFiles(event: ChangeEvent<HTMLInputElement>): void {
    const files = Array.from(event.target.files ?? []);
    updateValue('attachments', files.map(mapFileToAttachmentMeta));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (submitting) return;

    setResult(null);
    setErrorSummary(null);
    const prepared = preparePreviewSubmission(values, sessionKey);
    if (!prepared.ok) {
      setFieldErrors(prepared.fieldErrors);
      setErrorSummary({ kind: 'validation' });
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    const outcome = await submitPreviewRequest(prepared.payload);
    setSubmitting(false);

    switch (outcome.type) {
      case 'success':
        setResult({
          requestId: outcome.requestId,
          state: outcome.state,
          followUp: outcome.followUp,
          disposition: outcome.disposition,
        });
        break;
      case 'validation':
        setFieldErrors(outcome.fieldErrors);
        setErrorSummary({ kind: 'validation' });
        break;
      case 'conflict':
        setErrorSummary({ kind: 'conflict' });
        break;
      case 'failure':
        setErrorSummary({ kind: 'failure', reason: outcome.reason });
        break;
    }
  }

  function handleNewSession(): void {
    setSessionKey(crypto.randomUUID());
    setResult(null);
    setErrorSummary(null);
    setFieldErrors({});
    document.getElementById('preview-submit')?.focus();
  }

  const consentDescribedBy = [
    'field-consent-description',
    fieldErrors.consent === undefined ? null : 'field-consent-error',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="preview-shell">
      <header className="preview-banner">
        <div className="preview-banner-inner">
          <StatusIndicator status="info" label="Anteprima locale sintetica" />
          <p>
            <strong>Nessuna richiesta reale viene inviata.</strong> Questa pagina dimostra solo il
            flusso tecnico del modulo con dati sintetici: non inserire dati personali reali.
          </p>
          <p>
            Le richieste restano nella memoria del processo locale e vengono eliminate quando il
            server locale si arresta.
          </p>
        </div>
      </header>

      <main className="preview-main">
        <h1>Richiesta progetto — anteprima locale</h1>
        <p className="preview-muted">
          Compila il modulo e invia: il gestore locale registra la richiesta sintetica in memoria e
          simula la presa in carico dello staff. Nessun endpoint pubblico, nessuna produzione.
        </p>

        {errorSummary !== null ? (
          <section
            ref={summaryRef}
            tabIndex={-1}
            aria-labelledby="preview-summary-title"
            className="preview-summary"
          >
            <h2 id="preview-summary-title">
              {errorSummary.kind === 'validation'
                ? 'Controlla i dati inseriti'
                : errorSummary.kind === 'conflict'
                  ? 'Richiesta già inviata in questa sessione'
                  : 'Invio non riuscito'}
            </h2>
            {errorSummary.kind === 'validation' ? (
              <>
                <p>Alcuni campi richiedono attenzione. Attiva un collegamento per correggerli.</p>
                <ul>
                  {(Object.keys(fieldErrors) as PreviewFieldKey[]).map((key) => (
                    <li key={key}>
                      <a
                        href={`#${FIELD_IDS[key]}`}
                        onClick={(event) => {
                          event.preventDefault();
                          focusField(key);
                        }}
                      >
                        {FIELD_LABELS[key]}: {fieldErrors[key]}
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            {errorSummary.kind === 'conflict' ? (
              <>
                <p>
                  Hai già inviato una richiesta diversa in questa sessione. Per evitare duplicati,
                  il contenuto modificato non è stato registrato. Per continuare avvia una nuova
                  richiesta: il modulo manterrà i dati inseriti.
                </p>
                <div className="preview-actions">
                  <Button type="button" variant="secondary" onClick={handleNewSession}>
                    Avvia una nuova richiesta
                  </Button>
                </div>
              </>
            ) : null}
            {errorSummary.kind === 'failure' ? (
              <p>
                {errorSummary.reason === 'timeout'
                  ? 'Il gestore locale non ha risposto in tempo.'
                  : errorSummary.reason === 'malformed'
                    ? 'Il gestore locale ha restituito una risposta non valida.'
                    : 'Il servizio locale di anteprima non è raggiungibile.'}{' '}
                Verifica che il gestore locale sia avviato su 127.0.0.1:4511 e riprova. I dati
                inseriti sono stati conservati e non sono stati inviati altrove.
              </p>
            ) : null}
          </section>
        ) : null}

        <section aria-labelledby="preview-form-title">
          <h2 id="preview-form-title" className="preview-section-title">
            Dati della richiesta
          </h2>
          <form
            aria-label="Modulo di richiesta progetto (anteprima locale sintetica)"
            noValidate
            onSubmit={handleSubmit}
          >
            <Card>
              <CardHeader>
                <CardTitle>Richiesta sintetica</CardTitle>
                <CardDescription>
                  Tutti i dati inseriti devono essere fittizi. Nessun contenuto viene salvato fuori
                  dalla memoria del processo locale.
                </CardDescription>
              </CardHeader>
              <CardContent className="preview-stack">
                <fieldset className="preview-group">
                  <legend>Tipo di richiesta</legend>
                  <div className="preview-field">
                    <span id="field-kind-label" className="preview-label">
                      Tipo di richiesta
                    </span>
                    <Select
                      id={FIELD_IDS.kind}
                      aria-labelledby="field-kind-label"
                      aria-describedby="field-kind-description"
                      options={[
                        { value: 'project', label: 'Progetto' },
                        { value: 'print_quote', label: 'Preventivo stampa' },
                      ]}
                      value={values.kind}
                      onValueChange={(next) => {
                        if (next === 'project' || next === 'print_quote') {
                          updateValue('kind', next);
                        }
                      }}
                    />
                    <p id="field-kind-description" className="preview-help">
                      Progetto oppure preventivo di stampa, solo a scopo dimostrativo.
                    </p>
                  </div>
                </fieldset>

                <fieldset className="preview-group">
                  <legend>Contatti</legend>
                  <div className="preview-grid preview-grid--two">
                    <FormField id={FIELD_IDS.name} label="Nome e cognome" error={fieldErrors.name}>
                      <Input
                        name="name"
                        autoComplete="off"
                        required
                        maxLength={120}
                        value={values.name}
                        onChange={(event) => updateValue('name', event.target.value)}
                      />
                    </FormField>
                    <FormField id={FIELD_IDS.email} label="Email" error={fieldErrors.email}>
                      <Input
                        name="email"
                        type="email"
                        autoComplete="off"
                        required
                        maxLength={254}
                        value={values.email}
                        onChange={(event) => updateValue('email', event.target.value)}
                      />
                    </FormField>
                  </div>
                  <FormField
                    id={FIELD_IDS.phone}
                    label="Telefono (facoltativo)"
                    error={fieldErrors.phone}
                  >
                    <Input
                      name="phone"
                      type="tel"
                      autoComplete="off"
                      maxLength={40}
                      value={values.phone}
                      onChange={(event) => updateValue('phone', event.target.value)}
                    />
                  </FormField>
                </fieldset>

                <fieldset className="preview-group">
                  <legend>Dettagli della richiesta</legend>
                  <FormField
                    id={FIELD_IDS.description}
                    label="Descrizione"
                    description="Massimo 6000 caratteri."
                    error={fieldErrors.description}
                  >
                    <Textarea
                      name="description"
                      required
                      rows={5}
                      maxLength={6000}
                      value={values.description}
                      onChange={(event) => updateValue('description', event.target.value)}
                    />
                  </FormField>
                  <FormField
                    id={FIELD_IDS.intendedUse}
                    label="Uso previsto"
                    description="Massimo 2000 caratteri."
                    error={fieldErrors.intendedUse}
                  >
                    <Textarea
                      name="intendedUse"
                      required
                      rows={3}
                      maxLength={2000}
                      value={values.intendedUse}
                      onChange={(event) => updateValue('intendedUse', event.target.value)}
                    />
                  </FormField>
                </fieldset>

                <fieldset className="preview-group">
                  <legend>Opzioni (facoltative)</legend>
                  <div className="preview-grid preview-grid--two">
                    <FormField
                      id={FIELD_IDS.quantity}
                      label="Quantità"
                      description="Intero tra 1 e 100000."
                      error={fieldErrors.quantity}
                    >
                      <Input
                        name="quantity"
                        type="number"
                        min={1}
                        max={100000}
                        step={1}
                        inputMode="numeric"
                        value={values.quantity}
                        onChange={(event) => updateValue('quantity', event.target.value)}
                      />
                    </FormField>
                    <FormField
                      id={FIELD_IDS.neededBy}
                      label="Data di consegna"
                      error={fieldErrors.neededBy}
                    >
                      <Input
                        name="neededBy"
                        type="date"
                        value={values.neededBy}
                        onChange={(event) => updateValue('neededBy', event.target.value)}
                      />
                    </FormField>
                  </div>
                  <FormField
                    id={FIELD_IDS.materialPreference}
                    label="Materiale preferito"
                    error={fieldErrors.materialPreference}
                  >
                    <Input
                      name="materialPreference"
                      autoComplete="off"
                      maxLength={200}
                      value={values.materialPreference}
                      onChange={(event) => updateValue('materialPreference', event.target.value)}
                    />
                  </FormField>
                </fieldset>

                <fieldset className="preview-group">
                  <legend>Allegati sintetici</legend>
                  <FormField
                    id={FIELD_IDS.attachments}
                    label="File locali (facoltativi, massimo 5)"
                    description="Formati: .stl, .step, .stp, .pdf, .png, .jpg, .jpeg, .webp. Vengono inviati solo i metadati (nome, tipo, dimensione): il contenuto dei file non viene mai letto."
                    error={fieldErrors.attachments}
                  >
                    <Input
                      name="attachments"
                      type="file"
                      multiple
                      accept={PREVIEW_ATTACHMENT_ACCEPT}
                      onChange={handleFiles}
                    />
                  </FormField>
                  {values.attachments.length > 0 ? (
                    <ul className="preview-file-list" aria-label="File selezionati">
                      {values.attachments.map((attachment) => (
                        <li key={attachment.id}>
                          {attachment.filename} — {attachment.sizeBytes} byte (
                          {attachment.declaredMime || 'tipo non dichiarato'})
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </fieldset>

                <fieldset className="preview-group">
                  <legend>Consenso</legend>
                  <div className="preview-field">
                    <div className="preview-consent-row">
                      <input
                        id={FIELD_IDS.consent}
                        name="consent"
                        type="checkbox"
                        required
                        checked={values.consentAccepted}
                        aria-describedby={consentDescribedBy}
                        aria-invalid={fieldErrors.consent === undefined ? undefined : true}
                        onChange={(event) => updateValue('consentAccepted', event.target.checked)}
                      />
                      <label htmlFor={FIELD_IDS.consent}>
                        Accetto l'informativa dell'anteprima sintetica (versione{' '}
                        {PREVIEW_NOTICE_VERSION}).
                      </label>
                    </div>
                    <p id="field-consent-description" className="preview-help">
                      Il consenso vale solo per questa dimostrazione locale: nessun dato reale,
                      nessuna trasmissione esterna.
                    </p>
                    {fieldErrors.consent !== undefined ? (
                      <p id="field-consent-error" role="alert" className="preview-error">
                        {fieldErrors.consent}
                      </p>
                    ) : null}
                  </div>
                </fieldset>

                <div className="preview-actions">
                  <Button id="preview-submit" type="submit" isLoading={submitting}>
                    Invia la richiesta sintetica
                  </Button>
                  {submitting ? (
                    <StatusIndicator status="info" label="Invio in corso al gestore locale…" />
                  ) : null}
                </div>
              </CardContent>
            </Card>
          </form>
        </section>

        {result !== null ? (
          <section
            ref={resultRef}
            tabIndex={-1}
            aria-labelledby="preview-result-title"
            className="preview-result"
          >
            <h2 id="preview-result-title">Richiesta registrata nella simulazione locale</h2>
            <dl>
              <div>
                <dt>ID richiesta</dt>
                <dd>{result.requestId}</dd>
              </div>
              <div>
                <dt>Stato</dt>
                <dd>{result.state}</dd>
              </div>
              <div>
                <dt>Seguito</dt>
                <dd>{result.followUp}</dd>
              </div>
              <div>
                <dt>Esito invio</dt>
                <dd>
                  {result.disposition === 'created'
                    ? 'Nuova richiesta creata'
                    : 'Invio ripetuto (replay): richiesta già presente'}
                </dd>
              </div>
            </dl>
            <p>
              La presa in carico dello staff è simulata: nessun operatore reale riceve la richiesta
              e nessuna email o telefonata viene inviata.
            </p>
          </section>
        ) : null}
      </main>

      <footer className="preview-footer">
        <p>Anteprima tecnica locale · dati sintetici · nessuna connessione esterna.</p>
      </footer>
    </div>
  );
}
