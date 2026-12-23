import { guides } from '../src/content/blog';
import { indexablePaths } from '../src/routes/public/navigation';

export const SITE_ORIGIN = 'https://nolimits3d.store';

/** Every page offered to search engines: no redirects, private areas or Coming Soon pages. */
export function getSitemapPaths(): readonly string[] {
  return [...indexablePaths(), ...guides.map((guide) => `/blog/${guide.slug}`)].sort();
}

export function buildSitemapXml(): string {
  const urls = getSitemapPaths()
    .map((path) => `  <url><loc>${SITE_ORIGIN}${path}</loc></url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}
