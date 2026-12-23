import { Link } from 'react-router-dom';

export function NotFound() {
  return (
    <section className="page" data-testid="route-not-found">
      <h1>Pagina non trovata</h1>
      <p className="lede">Forse l’indirizzo è cambiato con il nuovo sito.</p>
      <Link to="/" className="cta-link cta-link--primary">
        Torna alla home
      </Link>
    </section>
  );
}
