import { works } from '../../../content/site';
import { siteContact } from '../navigation';
import { WorkFigure } from '../WorkFigure';
import { PageLayout } from './PageLayout';

export function RealizzazioniPage() {
  return (
    <PageLayout
      heading="Realizzazioni"
      lede="Dal regalo al pezzo tecnico: qualche esempio di cosa si può fare con la stampa 3D."
    >
      <ul className="work-grid">
        {works.map((work) => (
          <li key={work.title}>
            <WorkFigure work={work} />
          </li>
        ))}
      </ul>
      <p>
        Altri lavori sono su{' '}
        <a href={siteContact.instagram} rel="noreferrer" className="text-link">
          Instagram
        </a>
        .
      </p>
    </PageLayout>
  );
}
