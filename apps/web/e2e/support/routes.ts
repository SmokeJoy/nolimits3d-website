import { getSitemapPaths } from '../../scripts/generate-sitemap';

/** Every sitemap page, plus PrintFlow, which is reachable but only as Coming Soon. */
export function allPublicRoutes(): readonly string[] {
  return [...getSitemapPaths(), '/printflow'];
}
