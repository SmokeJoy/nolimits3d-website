import { Link } from 'react-router-dom';

import { guides } from '../../../content/blog';
import { PageLayout } from './PageLayout';

export function BlogPage() {
  return (
    <PageLayout
      heading="Guide"
      lede="Quello che conviene sapere prima di stampare, spiegato con calma."
    >
      <ul className="need-list">
        {guides.map((guide) => (
          <li key={guide.slug}>
            <Link to={`/blog/${guide.slug}`}>
              <span className="need-list__need">{guide.title}</span>
              <span className="need-list__answer">{guide.summary}</span>
            </Link>
          </li>
        ))}
      </ul>
    </PageLayout>
  );
}
