import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';

import { primaryNavSections, requestLink } from './navigation';

export function GlobalNav() {
  const { pathname } = useLocation();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const open = openPath === pathname;

  useEffect(() => {
    if (!open) return undefined;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenPath(null);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  return (
    <header className="site-header">
      <Link to="/" className="site-header__brand">
        NoLimits<span>3D</span>
      </Link>
      <button
        type="button"
        className="site-header__toggle"
        aria-expanded={open}
        aria-controls="site-menu"
        onClick={() => {
          setOpenPath(open ? null : pathname);
        }}
      >
        {open ? 'Chiudi' : 'Menu'}
      </button>
      <nav
        id="site-menu"
        aria-label="Navigazione principale"
        className="site-nav"
        data-open={open ? 'true' : 'false'}
      >
        <ul>
          {primaryNavSections.map((link) => (
            <li key={link.to}>
              <NavLink to={link.to}>{link.label}</NavLink>
            </li>
          ))}
        </ul>
        <Link to={requestLink.to} className="cta-link cta-link--primary cta-link--small">
          {requestLink.label}
        </Link>
      </nav>
    </header>
  );
}
