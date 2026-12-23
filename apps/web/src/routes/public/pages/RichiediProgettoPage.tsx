import { useRef, useState, type SubmitEvent } from 'react';

import {
  buildMessage,
  mailtoUrl,
  validateRequest,
  whatsappUrl,
  type ProjectRequest,
  type RequestErrors,
} from '../../../content/request-message';
import { services } from '../../../content/site';
import { siteContact } from '../navigation';
import { PageLayout } from './PageLayout';

const needs = [
  ...services.map((service) => service.title),
  'Regalo o oggetto personalizzato',
  'Altro',
];

const emptyRequest: ProjectRequest = {
  name: '',
  need: needs[0] ?? 'Altro',
  description: '',
  size: '',
  quantity: '',
  deadline: '',
};

/**
 * Guided request. The site has no server: it prepares a message and the visitor
 * sends it from their own WhatsApp or email, so nothing typed here is stored.
 */
export function RichiediProgettoPage() {
  const [request, setRequest] = useState(emptyRequest);
  const [errors, setErrors] = useState<RequestErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);

  const update = (field: keyof ProjectRequest, value: string) => {
    setRequest((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const prepare = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const found = validateRequest(request);
    setErrors(found);
    const firstInvalid = Object.keys(found)[0];
    if (firstInvalid) {
      formRef.current?.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus();
      return;
    }
    setMessage(buildMessage(request));
    requestAnimationFrame(() => resultRef.current?.focus());
  };

  const errorProps = (field: keyof ProjectRequest) => ({
    'aria-invalid': errors[field] ? true : undefined,
    'aria-describedby': errors[field] ? `${field}-error` : undefined,
  });
  const errorText = (field: keyof ProjectRequest) =>
    errors[field] ? (
      <span id={`${field}-error`} className="field__error">
        {errors[field]}
      </span>
    ) : null;

  if (message !== null) {
    return (
      <PageLayout heading="Chiedi un preventivo" closing={false}>
        <section className="request-result" aria-labelledby="request-ready">
          <h2 id="request-ready" ref={resultRef} tabIndex={-1}>
            Il messaggio è pronto. Manca solo l’invio.
          </h2>
          <pre>{message}</pre>
          <div className="cta-row">
            <a
              className="cta-link cta-link--primary"
              href={whatsappUrl(siteContact.phoneHref, message)}
              target="_blank"
              rel="noreferrer"
            >
              Invia con WhatsApp
            </a>
            <a
              className="cta-link cta-link--secondary"
              href={mailtoUrl(siteContact.email, message)}
            >
              Invia per email
            </a>
          </div>
          <p>Hai foto o file 3D? Allegali nella chat o nell’email che si apre.</p>
          <button
            type="button"
            className="text-link"
            onClick={() => {
              setMessage(null);
            }}
          >
            Modifica la richiesta
          </button>
        </section>
      </PageLayout>
    );
  }

  return (
    <PageLayout
      heading="Chiedi un preventivo"
      lede="Rispondi a poche domande. Preparo il messaggio e lo invii tu, da WhatsApp o email."
      closing={false}
    >
      <form ref={formRef} className="request-form" onSubmit={prepare} noValidate>
        <label className="field">
          <span>Come ti chiami?</span>
          <input
            name="name"
            autoComplete="name"
            required
            value={request.name}
            onChange={(event) => {
              update('name', event.target.value);
            }}
            {...errorProps('name')}
          />
          {errorText('name')}
        </label>
        <label className="field">
          <span>Cosa ti serve?</span>
          <select
            name="need"
            value={request.need}
            onChange={(event) => {
              update('need', event.target.value);
            }}
          >
            {needs.map((need) => (
              <option key={need}>{need}</option>
            ))}
          </select>
        </label>
        <label className="field field--wide">
          <span>Raccontami il progetto</span>
          <textarea
            name="description"
            rows={6}
            required
            placeholder="Per esempio: si è rotta la manopola del forno, vorrei rifarla uguale."
            value={request.description}
            onChange={(event) => {
              update('description', event.target.value);
            }}
            {...errorProps('description')}
          />
          {errorText('description')}
        </label>
        <label className="field">
          <span>Misure (se le sai)</span>
          <input
            name="size"
            placeholder="10 × 5 × 3 cm"
            value={request.size}
            onChange={(event) => {
              update('size', event.target.value);
            }}
          />
        </label>
        <label className="field">
          <span>Quanti pezzi?</span>
          <input
            name="quantity"
            inputMode="numeric"
            placeholder="1"
            value={request.quantity}
            onChange={(event) => {
              update('quantity', event.target.value);
            }}
            {...errorProps('quantity')}
          />
          {errorText('quantity')}
        </label>
        <label className="field">
          <span>Entro quando?</span>
          <input
            name="deadline"
            placeholder="Fine mese, nessuna fretta…"
            value={request.deadline}
            onChange={(event) => {
              update('deadline', event.target.value);
            }}
          />
        </label>
        <div className="field--wide">
          <button type="submit" className="cta-link cta-link--primary">
            Prepara il messaggio
          </button>
          <p className="request-form__privacy">
            Quello che scrivi resta nel tuo browser finché non invii tu il messaggio.
          </p>
        </div>
      </form>
    </PageLayout>
  );
}
