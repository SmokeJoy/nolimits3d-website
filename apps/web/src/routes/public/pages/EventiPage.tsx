import { events } from '../../../content/site';
import { siteContact } from '../navigation';
import { PageLayout } from './PageLayout';

const dateFormat = new Intl.DateTimeFormat('it-IT', { dateStyle: 'long', timeZone: 'Europe/Rome' });

export function EventiPage() {
  return (
    <PageLayout
      heading="Incontriamoci dal vivo"
      lede="Il laboratorio è privato, ma alle fiere puoi toccare i pezzi con mano."
    >
      {events.length > 0 ? (
        <ul className="contact-list">
          {events.map((event) => (
            <li key={`${event.name}-${event.date}`}>
              <span>{dateFormat.format(new Date(event.date))}</span>
              <strong>
                {event.name}, {event.place}
              </strong>
            </li>
          ))}
        </ul>
      ) : (
        <p>
          In questo momento non ci sono date in programma. Le prossime le annuncio su{' '}
          <a href={siteContact.instagram} rel="noreferrer" className="text-link">
            Instagram
          </a>
          .
        </p>
      )}
    </PageLayout>
  );
}
