import { Link } from 'react-router-dom';

import { services } from '../../../content/site';
import { PageLayout } from './PageLayout';

export function ServiziPage() {
  return (
    <PageLayout
      heading="Da dove partiamo?"
      lede="Scegli la situazione più vicina alla tua. Se non la trovi, scrivimi lo stesso."
    >
      <ul className="need-list">
        {services.map((service) => (
          <li key={service.path}>
            <Link to={service.path}>
              <span className="need-list__need">{service.title}</span>
              <span className="need-list__answer">{service.summary}</span>
            </Link>
          </li>
        ))}
      </ul>
    </PageLayout>
  );
}
