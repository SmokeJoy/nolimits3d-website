import { Link } from 'react-router-dom';

import { whatsappUrl } from '../../../content/request-message';
import { requestLink, siteContact } from '../navigation';
import { PageLayout } from './PageLayout';

export function ContattiPage() {
  return (
    <PageLayout
      heading="Parla con Andrea"
      lede="Scegli il modo che preferisci. Se hai una foto o un file del progetto, WhatsApp è il più comodo."
      closing={false}
    >
      <ul className="contact-list">
        <li>
          <span>WhatsApp</span>
          <a
            href={whatsappUrl(
              siteContact.phoneHref,
              'Ciao Andrea, ho visto il sito e vorrei chiederti…',
            )}
            rel="noreferrer"
          >
            Scrivi un messaggio
          </a>
        </li>
        <li>
          <span>Telefono</span>
          <a href={siteContact.phoneHref}>{siteContact.phone}</a>
        </li>
        <li>
          <span>Email</span>
          <a href={`mailto:${siteContact.email}`}>{siteContact.email}</a>
        </li>
      </ul>
      <p className="note">
        <strong>Laboratorio privato.</strong> {siteContact.addressLines.join(', ')}. Non è aperto al
        pubblico: per ritiri e consegne ci accordiamo prima.
      </p>
      <p>
        Vuoi spiegare bene il progetto?{' '}
        <Link to={requestLink.to} className="text-link">
          Usa la richiesta guidata
        </Link>
      </p>
    </PageLayout>
  );
}
