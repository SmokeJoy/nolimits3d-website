import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import { createServer, type Plugin } from 'vite';

import { getSitemapPaths, SITE_ORIGIN } from './generate-sitemap';

type Entry = typeof import('../src/entry-prerender');

const escapeHtml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

function redirectHtml(target: string): string {
  return `<!doctype html>
<html lang="it"><head><meta charset="UTF-8" /><title>NoLimits3D</title>
<meta name="robots" content="noindex" /><link rel="canonical" href="${SITE_ORIGIN}${target}" />
<meta http-equiv="refresh" content="0; url=${target}" /></head>
<body><a href="${target}">La pagina si è spostata</a></body></html>
`;
}

/**
 * Writes a real HTML file for every public page, old address and the 404, so
 * the site works on static hosting and is readable without JavaScript.
 */
export function prerenderPlugin(): Plugin {
  let dist = '';
  let root = '';

  const write = (path: string, html: string) => {
    // `/servizi` is both a page and a folder: hosts differ on which one wins, so write both.
    for (const file of path === '/' ? ['index.html'] : [`${path}.html`, `${path}/index.html`]) {
      const target = resolve(dist, file.replace(/^\//u, ''));
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, html, 'utf-8');
    }
  };

  return {
    name: 'atlas-prerender',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      dist = resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      const template = readFileSync(resolve(dist, 'index.html'), 'utf-8');
      const server = await createServer({
        root,
        appType: 'custom',
        logLevel: 'error',
        server: { middlewareMode: true, hmr: false, ws: false },
        optimizeDeps: { noDiscovery: true, include: [] },
      });

      try {
        const entry = (await server.ssrLoadModule('/src/entry-prerender.tsx')) as Entry;

        const page = async (path: string, marker = path) => {
          const { html, title, description } = await entry.render(path);
          const url = `${SITE_ORIGIN}${path}`;
          const head = [
            `<title>${escapeHtml(title)}</title>`,
            `<meta name="description" content="${escapeHtml(description)}" />`,
            ...(marker === path
              ? [
                  `<link rel="canonical" href="${url}" />`,
                  `<meta property="og:url" content="${url}" />`,
                ]
              : ['<meta name="robots" content="noindex" />']),
            `<meta property="og:title" content="${escapeHtml(title)}" />`,
            `<meta property="og:description" content="${escapeHtml(description)}" />`,
          ].join('\n    ');

          return template
            .replace(/<title>[^<]*<\/title>/u, () => head)
            .replace(
              '<div id="root"></div>',
              () => `<div id="root" data-path="${marker}">${html}</div>`,
            );
        };

        for (const path of getSitemapPaths()) write(path, await page(path));
        writeFileSync(resolve(dist, '404.html'), await page('/404', 'not-found'), 'utf-8');
        for (const [from, to] of Object.entries(entry.redirects)) write(from, redirectHtml(to));
      } finally {
        await server.close();
      }
    },
  };
}
