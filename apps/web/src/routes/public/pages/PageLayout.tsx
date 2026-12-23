import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';

import { requestLink } from '../navigation';

interface PageLayoutProps {
  readonly heading: string;
  readonly lede?: string;
  /** Hides the closing invitation on pages that already are the contact step. */
  readonly closing?: boolean;
  readonly children: ReactNode;
}

export function PageLayout({ heading, lede, closing = true, children }: PageLayoutProps) {
  const { pathname } = useLocation();

  return (
    <div className="page" data-testid={`content-page${pathname.replaceAll('/', '-')}`}>
      <header className="page__header">
        <h1>{heading}</h1>
        {lede ? <p className="lede">{lede}</p> : null}
      </header>
      {children}
      {closing ? (
        <aside className="page__closing" aria-label="Prossimo passo">
          <p>Hai un progetto in mente? Il preventivo è gratuito.</p>
          <Link to={requestLink.to} className="cta-link cta-link--primary">
            {requestLink.label}
          </Link>
        </aside>
      ) : null}
    </div>
  );
}
