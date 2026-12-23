import { getSitemapPaths } from '../../scripts/generate-sitemap';
import { pageMeta } from '../../src/routes/public/navigation';

/** Every page a visitor can open, including the ones left out of the sitemap. */
export function allPublicRoutes(): readonly string[] {
  return [...new Set([...getSitemapPaths(), ...Object.keys(pageMeta)])];
}
