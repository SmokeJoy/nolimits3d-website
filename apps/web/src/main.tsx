import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';

// `@atlas/ui`'s package entry (`packages/ui/src/index.ts`) is bundled by
// Vite's library build into `dist/index.js`, which does NOT itself import
// the compiled stylesheet -- Vite library mode emits CSS as a separate
// `dist/styles.css` asset and leaves consumers to opt in explicitly (hence
// the dedicated `"./styles.css"` package export). Without this import, every
// `@atlas/ui` component still renders (correct DOM, correct roles/hrefs) but
// with none of its intended styling -- confirmed by inspecting network
// requests in a real browser, where no request for the stylesheet was ever
// made before this line was added (M-003 Sprint 1, TSK-M003-WEB-D1).
import '@atlas/ui/styles.css';
import '@fontsource-variable/archivo/wdth.css';

import { appRoutes } from './app/routes';

const container = document.getElementById('root');

if (container === null) {
  throw new Error('Root container "#root" not found');
}

// Static hosts may add a trailing slash to addresses that are also folders.
const path = window.location.pathname.replace(/(?<=.)\/+$/u, '');
if (path !== window.location.pathname) {
  window.history.replaceState(null, '', path + window.location.search + window.location.hash);
}

const root = container;
const router = createBrowserRouter(appRoutes);
const app = (
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>
);

function start() {
  // Prerendered pages are taken over in place; anything else is drawn from scratch.
  if (root.dataset['path'] === path) hydrateRoot(root, app);
  else createRoot(root).render(app);
}

// The page's own chunk must be ready first, or the prerendered content would flash away.
if (router.state.initialized) start();
else {
  const stop = router.subscribe((state) => {
    if (!state.initialized) return;
    stop();
    start();
  });
}
