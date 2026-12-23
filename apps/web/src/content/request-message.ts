/** Builds the message a visitor sends to Andrea. Nothing is stored or sent by the site itself. */

export interface ProjectRequest {
  readonly name: string;
  readonly need: string;
  readonly description: string;
  readonly size: string;
  readonly quantity: string;
  readonly deadline: string;
}

export type RequestErrors = Partial<Record<keyof ProjectRequest, string>>;

/** Keeps the encoded link well below the length that mobile browsers and mail apps accept. */
export const MAX_DESCRIPTION_LENGTH = 1200;

export function validateRequest(request: ProjectRequest): RequestErrors {
  const errors: RequestErrors = {};

  if (request.name.trim() === '') {
    errors.name = 'Scrivi il tuo nome, così so a chi rispondo.';
  }
  if (request.description.trim().length < 10) {
    errors.description = 'Aggiungi qualche dettaglio: cosa ti serve e a cosa serve.';
  } else if (request.description.trim().length > MAX_DESCRIPTION_LENGTH) {
    errors.description = `Il testo è troppo lungo: resta sotto i ${String(MAX_DESCRIPTION_LENGTH)} caratteri.`;
  }
  if (request.quantity.trim() !== '' && !/^[1-9]\d{0,5}$/u.test(request.quantity.trim())) {
    errors.quantity = 'Scrivi un numero intero, per esempio 1 o 20.';
  }

  return errors;
}

export function buildMessage(request: ProjectRequest): string {
  const lines = [
    `Ciao Andrea, sono ${request.name.trim()}.`,
    `Cosa mi serve: ${request.need}`,
    '',
    request.description.trim(),
    '',
  ];

  const details: readonly (readonly [string, string])[] = [
    ['Misure', request.size],
    ['Quantità', request.quantity],
    ['Mi serve entro', request.deadline],
  ];
  for (const [label, value] of details) {
    if (value.trim() !== '') lines.push(`${label}: ${value.trim()}`);
  }

  return lines.join('\n').trim();
}

export function whatsappUrl(phoneHref: string, message: string): string {
  return `https://wa.me/${phoneHref.replace(/\D/gu, '')}?text=${encodeURIComponent(message)}`;
}

export function mailtoUrl(email: string, message: string): string {
  return `mailto:${email}?subject=${encodeURIComponent('Richiesta dal sito NoLimits3D')}&body=${encodeURIComponent(message)}`;
}
