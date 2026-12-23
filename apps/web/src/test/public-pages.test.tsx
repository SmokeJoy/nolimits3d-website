import { render, screen, waitFor, within } from '@testing-library/react';
import axe from 'axe-core';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { buildSitemapXml, getSitemapPaths, SITE_ORIGIN } from '../../scripts/generate-sitemap';
import { appRoutes } from '../app/routes';
import { guides } from '../content/blog';
import { redirects } from '../routes/public/navigation';
import { titleFor } from '../routes/public/useDocumentTitle';

async function renderAt(path: string) {
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  const view = render(<RouterProvider router={router} />);
  await waitFor(() => expect(router.state.initialized).toBe(true));
  await screen.findByRole('heading', { level: 1 });
  return { ...view, router };
}

const publicPaths = [...getSitemapPaths(), '/printflow'];

describe('every public page', () => {
  it.each(publicPaths)('%s is finished, titled and accessible', async (path) => {
    const { container } = await renderAt(path);

    expect(screen.queryByTestId('route-not-found')).not.toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(container.textContent).not.toMatch(/placeholder|da confermare|lorem ipsum/iu);
    expect(titleFor(path)).toMatch(/NoLimits3D/u);
    expect(titleFor(path)).not.toBe('NoLimits3D');
    await waitFor(() => expect(document.title).toBe(titleFor(path)));

    // jsdom computes no layout, so contrast is checked in the browser suite.
    const results = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(results.violations).toEqual([]);
  });

  it.each(publicPaths)('%s only links to pages that exist', async (path) => {
    const { container } = await renderAt(path);
    const known = new Set([...publicPaths, ...Object.keys(redirects)]);
    const internal = [...container.querySelectorAll('a')]
      .map((link) => link.getAttribute('href') ?? '')
      .filter((href) => href.startsWith('/'));

    expect(internal.filter((href) => !known.has(href))).toEqual([]);
  });
});

describe('redirects', () => {
  it.each(Object.entries(redirects))('%s leads to %s', async (from, to) => {
    const { router } = await renderAt(from);
    await waitFor(() => expect(router.state.location.pathname).toBe(to));
    expect(getSitemapPaths()).toContain(to);
  });
});

describe('homepage', () => {
  it('states the promise and offers both ways forward', async () => {
    await renderAt('/');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Hai un’idea? Diamo forma ai tuoi progetti.',
    );
    for (const name of [
      'Inizia il tuo progetto',
      'Scopri cosa possiamo realizzare',
      'Iniziamo insieme',
      'Parliamone',
    ]) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument();
    }
  });

  it('keeps PrintFlow as Coming Soon', async () => {
    await renderAt('/');
    expect(
      within(screen.getByRole('contentinfo')).getByText('PrintFlow: Coming Soon'),
    ).toBeInTheDocument();
  });
});

describe('unknown addresses', () => {
  it.each(['/percorso-inesistente', '/servizi/inesistente'])(
    '%s shows the 404 page',
    async (path) => {
      await renderAt(path);
      expect(screen.getByTestId('route-not-found')).toBeInTheDocument();
    },
  );

  it('does not show an empty guide', async () => {
    const router = createMemoryRouter(appRoutes, { initialEntries: ['/blog/inesistente'] });
    render(<RouterProvider router={router} />);
    await waitFor(() => expect(router.state.initialized).toBe(true));
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });
});

describe('sitemap', () => {
  it('lists each public page once and nothing private', () => {
    const paths = getSitemapPaths();
    expect(new Set(paths).size).toBe(paths.length);
    for (const guide of guides) expect(paths).toContain(`/blog/${guide.slug}`);
    for (const hidden of ['/account', '/command', '/printflow', ...Object.keys(redirects)]) {
      expect(paths).not.toContain(hidden);
    }
    expect(buildSitemapXml()).toContain(`<loc>${SITE_ORIGIN}/servizi</loc>`);
  });
});
