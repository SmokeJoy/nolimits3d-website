import { useLocation } from 'react-router-dom';

import { services } from '../../../content/site';
import { NotFound } from '../../NotFound';
import { PageLayout } from './PageLayout';

export function ServicePage() {
  const { pathname } = useLocation();
  const service = services.find((candidate) => candidate.path === pathname);
  if (!service) return <NotFound />;

  return (
    <PageLayout heading={service.title} lede={service.intro}>
      <div className="two-lists">
        <section aria-labelledby="service-fits">
          <h2 id="service-fits">Quando è la scelta giusta</h2>
          <ul>
            {service.fits.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="service-bring">
          <h2 id="service-bring">Cosa mandarmi</h2>
          <ul>
            {service.bring.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      </div>
      <p className="note">
        <strong>Buono a sapersi.</strong> {service.good}
      </p>
    </PageLayout>
  );
}
