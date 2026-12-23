import { Link } from 'react-router-dom';

import { footerSections, siteContact } from './navigation';

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="site-footer__grid">
        <div>
          <p className="site-footer__payoff">Le tue idee prendono forma.</p>
          <address>
            <a href={siteContact.phoneHref}>{siteContact.phone}</a>
            <a href={`mailto:${siteContact.email}`}>{siteContact.email}</a>
            {siteContact.addressLines.map((line) => (
              <span key={line}>{line}</span>
            ))}
          </address>
        </div>
        {footerSections.map((section) => (
          <nav key={section.heading} aria-label={section.heading}>
            <h2>{section.heading}</h2>
            <ul>
              {section.links.map((link) => (
                <li key={link.to}>
                  <Link to={link.to}>{link.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
        <nav aria-label="Social">
          <h2>Seguici</h2>
          <ul>
            <li>
              <a href={siteContact.instagram} rel="noreferrer">
                Instagram
              </a>
            </li>
            <li>
              <a href={siteContact.facebook} rel="noreferrer">
                Facebook
              </a>
            </li>
          </ul>
        </nav>
      </div>
      <div className="site-footer__bottom">
        <p>© {new Date().getFullYear()} NoLimits3D</p>
        <p>PrintFlow: Coming Soon</p>
        <Link to="/legal">Privacy e informazioni legali</Link>
      </div>
    </footer>
  );
}
