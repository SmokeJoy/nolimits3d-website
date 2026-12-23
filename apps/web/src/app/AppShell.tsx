import { Outlet, ScrollRestoration } from 'react-router-dom';

import { Footer } from '../routes/public/Footer';
import { GlobalNav } from '../routes/public/GlobalNav';
import '../routes/public/public-layout.css';
import { useDocumentTitle } from '../routes/public/useDocumentTitle';

/** Shared frame of every page. `tabIndex={-1}` lets the skip link move keyboard focus to `<main>`. */
export function AppShell() {
  useDocumentTitle();

  return (
    <div data-testid="app-shell">
      <a href="#main-content" className="skip-link">
        Vai al contenuto principale
      </a>
      <GlobalNav />
      <main id="main-content" tabIndex={-1}>
        <Outlet />
      </main>
      <Footer />
      <ScrollRestoration />
    </div>
  );
}
