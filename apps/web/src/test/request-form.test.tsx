import { fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { appRoutes } from '../app/routes';
import {
  buildMessage,
  mailtoUrl,
  MAX_DESCRIPTION_LENGTH,
  validateRequest,
  whatsappUrl,
} from '../content/request-message';

const request = {
  name: ' Maria ',
  need: 'Stampa 3D',
  description: 'Manopola 50% più grande & rossa',
  size: '',
  quantity: '2',
  deadline: '',
};

describe('request message', () => {
  it('includes only what the visitor filled in', () => {
    expect(buildMessage(request)).toBe(
      'Ciao Andrea, sono Maria.\nCosa mi serve: Stampa 3D\n\nManopola 50% più grande & rossa\n\nQuantità: 2',
    );
  });

  it('survives special characters in both links', () => {
    const message = buildMessage(request);
    const whatsapp = new URL(whatsappUrl('tel:+393770918590', message));
    expect(whatsapp.origin + whatsapp.pathname).toBe('https://wa.me/393770918590');
    expect(whatsapp.searchParams.get('text')).toBe(message);
    expect(new URL(mailtoUrl('a@example.com', message)).searchParams.get('body')).toBe(message);
  });

  it.each(['0', '-1', '1,5', 'tanti'])('rejects the quantity %s', (quantity) => {
    expect(validateRequest({ ...request, quantity }).quantity).toBeTruthy();
  });

  it('rejects text too long for a link', () => {
    const description = 'a'.repeat(MAX_DESCRIPTION_LENGTH + 1);
    expect(validateRequest({ ...request, description }).description).toBeTruthy();
  });
});

describe('request form', () => {
  async function open() {
    const router = createMemoryRouter(appRoutes, {
      initialEntries: ['/realizza/richiedi-progetto'],
    });
    render(<RouterProvider router={router} />);
    return screen.findByRole('button', { name: 'Prepara il messaggio' });
  }

  it('explains what is missing and moves focus there', async () => {
    fireEvent.click(await open());
    const name = screen.getByRole('textbox', { name: /Come ti chiami/u });
    expect(name).toHaveFocus();
    expect(name).toHaveAccessibleDescription(/Scrivi il tuo nome/u);
  });

  it('prepares the message, then keeps the answers when going back', async () => {
    const submit = await open();
    fireEvent.change(screen.getByRole('textbox', { name: /Come ti chiami/u }), {
      target: { value: 'Maria' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: /Raccontami/u }), {
      target: { value: 'Una manopola nuova per il forno' },
    });
    fireEvent.click(submit);

    const link = screen.getByRole('link', { name: 'Invia con WhatsApp' });
    expect(decodeURIComponent(link.getAttribute('href') ?? '')).toContain(
      'Una manopola nuova per il forno',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Modifica la richiesta' }));
    expect(screen.getByRole('textbox', { name: /Come ti chiami/u })).toHaveValue('Maria');
  });
});
