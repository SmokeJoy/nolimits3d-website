import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router-dom';

import { appRoutes } from './app/routes';
import { findPost } from './content/blog';
import { pageMeta, redirects } from './routes/public/navigation';
import { titleFor } from './routes/public/useDocumentTitle';

export { redirects };

export interface RenderedPage {
  readonly html: string;
  readonly title: string;
  readonly description: string;
}

/** Renders one path to HTML at build time. Never shipped to the browser. */
export async function render(path: string): Promise<RenderedPage> {
  const handler = createStaticHandler(appRoutes);
  const context = await handler.query(new Request(`http://localhost${path}`));
  if (context instanceof Response) throw new Error(`Unexpected redirect while rendering ${path}`);
  const router = createStaticRouter(handler.dataRoutes, context);

  return {
    html: renderToString(
      <StrictMode>
        <StaticRouterProvider router={router} context={context} hydrate={false} />
      </StrictMode>,
    ),
    title: titleFor(path),
    description: pageMeta[path]?.description ?? findPost(path.replace('/blog/', ''))?.summary ?? '',
  };
}
