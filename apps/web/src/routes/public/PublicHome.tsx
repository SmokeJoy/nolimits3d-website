import { Link } from 'react-router-dom';

import { events, materials, reviews, services, steps, works } from '../../content/site';
import { LayeredObject } from './LayeredObject';
import { WorkFigure } from './WorkFigure';

/** Homepage, following the narrative order of `DOC-UX-003`. */
export function PublicHome() {
  return (
    <div data-testid="route-boundary-public">
      <section className="hero" aria-labelledby="home-hero-heading" data-testid="home-section-hero">
        <div className="hero__copy">
          <h1 id="home-hero-heading">
            Hai un’idea? <br />
            Diamo forma ai tuoi progetti.
          </h1>
          <p className="lede">
            Stampa 3D, progettazione, prototipi e ricambi su misura. A Frosinone e online, parlando
            direttamente con chi realizza il pezzo.
          </p>
          <div className="cta-row">
            <Link to="/realizza/richiedi-progetto" className="cta-link cta-link--primary">
              Inizia il tuo progetto
            </Link>
            <Link to="/realizzazioni" className="cta-link cta-link--secondary">
              Scopri cosa possiamo realizzare
            </Link>
          </div>
        </div>
        <LayeredObject />
      </section>

      <section
        className="band"
        aria-labelledby="home-needs-heading"
        data-testid="home-section-needs"
      >
        <h2 id="home-needs-heading">Cosa vuoi realizzare oggi?</h2>
        <ul className="need-list">
          {services.map((service) => (
            <li key={service.path}>
              <Link to={service.path}>
                <span className="need-list__need">{service.need}</span>
                <span className="need-list__answer">{service.summary}</span>
              </Link>
            </li>
          ))}
          <li>
            <Link to="/realizza/richiedi-progetto">
              <span className="need-list__need">Cerco un regalo unico</span>
              <span className="need-list__answer">Raccontami per chi è, partiamo da lì.</span>
            </Link>
          </li>
        </ul>
      </section>

      <section
        className="band"
        aria-labelledby="home-proof-heading"
        data-testid="home-section-proof"
      >
        <h2 id="home-proof-heading">Alcune realizzazioni</h2>
        <ul className="work-strip">
          {works.slice(0, 3).map((work) => (
            <li key={work.title}>
              <WorkFigure work={work} />
            </li>
          ))}
        </ul>
        <Link to="/realizzazioni" className="text-link">
          Guarda tutte le realizzazioni
        </Link>
      </section>

      <section
        className="band"
        aria-labelledby="home-timeline-heading"
        data-testid="home-section-timeline"
      >
        <h2 id="home-timeline-heading">Come nasce il tuo progetto</h2>
        <ol className="steps">
          {steps.map((step) => (
            <li key={step.title}>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section
        className="band band--split"
        aria-labelledby="home-materials-heading"
        data-testid="home-section-materials"
      >
        <div>
          <h2 id="home-materials-heading">Il materiale giusto cambia tutto</h2>
          <p className="lede">
            Un pezzo bello ma sbagliato si rompe al primo uso. Scegliamo il materiale in base a dove
            finirà.
          </p>
          <Link to="/materiali" className="text-link">
            Confronta i materiali
          </Link>
        </div>
        <dl className="material-list">
          {materials.map((material) => (
            <div key={material.name}>
              <dt>{material.name}</dt>
              <dd>{material.quality}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section
        className="band"
        aria-labelledby="home-trust-heading"
        data-testid="home-section-trust"
      >
        <h2 id="home-trust-heading">Parli con Andrea, non con un centralino</h2>
        <p className="lede">
          Analizzo personalmente ogni richiesta e controllo ogni pezzo prima della consegna. Se la
          stampa 3D non è la soluzione giusta per te, te lo dico subito.
        </p>
        {reviews.length > 0 ? (
          <ul className="review-list">
            {reviews.map((review) => (
              <li key={review.author}>
                <blockquote>{review.text}</blockquote>
                <p>{review.author}</p>
              </li>
            ))}
          </ul>
        ) : null}
        <Link to="/nolimits3d/chi-siamo" className="text-link">
          Conosci NoLimits3D
        </Link>
      </section>

      {events.length > 0 ? (
        <section
          className="band"
          aria-labelledby="home-events-heading"
          data-testid="home-section-events"
        >
          <h2 id="home-events-heading">Incontriamoci dal vivo</h2>
          <Link to="/eventi" className="text-link">
            Vedi i prossimi eventi
          </Link>
        </section>
      ) : null}

      <section
        className="closing"
        aria-labelledby="home-closing-heading"
        data-testid="home-section-closing"
      >
        <h2 id="home-closing-heading">Qual è il progetto che hai in mente?</h2>
        <div className="cta-row">
          <Link to="/realizza/richiedi-progetto" className="cta-link cta-link--primary">
            Iniziamo insieme
          </Link>
          <Link to="/nolimits3d/contatti" className="cta-link cta-link--secondary">
            Parliamone
          </Link>
        </div>
      </section>
    </div>
  );
}
