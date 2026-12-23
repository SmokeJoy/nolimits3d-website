import { fireEvent, render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { describe, expect, it, vi } from 'vitest';

import { FormField } from '../src/components/form-field';
import { Textarea } from '../src/components/textarea';

describe('Textarea', () => {
  it('accepts typed text via a native textarea', () => {
    render(<Textarea aria-label="Descrizione" />);

    const textarea = screen.getByRole('textbox', { name: 'Descrizione' });
    expect(textarea.tagName).toBe('TEXTAREA');
    fireEvent.change(textarea, { target: { value: 'Descrizione sintetica' } });

    expect(textarea).toHaveValue('Descrizione sintetica');
  });

  it('honours the disabled state', () => {
    const onChange = vi.fn();
    render(<Textarea aria-label="Descrizione" disabled onChange={onChange} />);

    const textarea = screen.getByRole('textbox', { name: 'Descrizione' });
    expect(textarea).toBeDisabled();
    expect(textarea).toHaveClass('disabled:pointer-events-none', 'disabled:opacity-50');
  });

  it('marks the error state with a visible border class and aria-invalid', () => {
    render(<Textarea aria-label="Descrizione" error />);

    const textarea = screen.getByRole('textbox', { name: 'Descrizione' });
    expect(textarea).toHaveAttribute('aria-invalid', 'true');
    expect(textarea).toHaveClass('border-status-error');
  });

  it('does not mark aria-invalid when error is not set', () => {
    render(<Textarea aria-label="Descrizione" />);

    expect(screen.getByRole('textbox', { name: 'Descrizione' })).not.toHaveAttribute(
      'aria-invalid',
    );
  });

  it('keeps a 44px minimum target and 16px text to avoid iOS zoom', () => {
    render(<Textarea aria-label="Descrizione" />);

    const textarea = screen.getByRole('textbox', { name: 'Descrizione' });
    expect(textarea).toHaveClass('min-h-11');
    expect(textarea).toHaveClass('text-body');
  });

  it('exposes the token-only focus ring and reduced-motion-safe transition', () => {
    render(<Textarea aria-label="Descrizione" />);

    const textarea = screen.getByRole('textbox', { name: 'Descrizione' });
    expect(textarea).toHaveClass(
      'focus-visible:outline-2',
      'focus-visible:outline-offset-2',
      'focus-visible:outline-focus-ring',
      'motion-reduce:transition-none',
    );
  });

  it('contains no raw color values in its class contract', () => {
    render(<Textarea aria-label="Descrizione" error />);

    const className = screen.getByRole('textbox', { name: 'Descrizione' }).className;
    expect(className).not.toMatch(/#[0-9a-fA-F]{3,8}\b/u);
    expect(className).not.toMatch(/\brgba?\(/u);
  });

  it('wires label, description and error through FormField', () => {
    render(
      <FormField
        id="description"
        label="Descrizione"
        description="Testo di supporto"
        error="Campo obbligatorio"
      >
        <Textarea />
      </FormField>,
    );

    const textarea = screen.getByRole('textbox', { name: 'Descrizione' });
    expect(textarea).toHaveAttribute('id', 'description');
    expect(textarea).toHaveAttribute(
      'aria-describedby',
      'description-description description-error',
    );
    expect(textarea).toHaveAttribute('aria-invalid', 'true');
    expect(textarea).toHaveClass('border-status-error');
    expect(screen.getByText('Testo di supporto')).toHaveAttribute('id', 'description-description');
    expect(screen.getByRole('alert')).toHaveAttribute('id', 'description-error');
    expect(screen.getByRole('alert')).toHaveTextContent('Campo obbligatorio');
  });

  it('wires description without error through FormField', () => {
    render(
      <FormField id="intended-use" label="Uso previsto" description="Solo testo sintetico">
        <Textarea />
      </FormField>,
    );

    const textarea = screen.getByRole('textbox', { name: 'Uso previsto' });
    expect(textarea).toHaveAttribute('aria-describedby', 'intended-use-description');
    expect(textarea).not.toHaveAttribute('aria-invalid');
  });

  it('has no axe violations in default, error and disabled states', async () => {
    const { container } = render(
      <div>
        <FormField id="a" label="Descrizione">
          <Textarea />
        </FormField>
        <FormField id="b" label="Uso previsto" error="Errore sintetico">
          <Textarea />
        </FormField>
        <Textarea aria-label="Disabilitato" disabled />
      </div>,
    );

    const results = await axe.run(container, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});
