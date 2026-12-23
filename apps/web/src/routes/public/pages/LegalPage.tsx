import { siteContact } from '../navigation';
import { PageLayout } from './PageLayout';

/** Working text based on what this site technically does. Andrea must have it checked before launch. */
export function LegalPage() {
  return (
    <PageLayout heading="Privacy e informazioni legali" closing={false}>
      <div className="prose">
        <h2>Titolare del trattamento</h2>
        <p>
          Andrea Scalia, NoLimits3D, {siteContact.addressLines.join(', ')}. Email{' '}
          <a href={`mailto:${siteContact.email}`}>{siteContact.email}</a>, telefono{' '}
          <a href={siteContact.phoneHref}>{siteContact.phone}</a>.
        </p>
        <h2>Quali dati tratta questo sito</h2>
        <p>
          Il sito non ha account, non salva i dati scritti nella richiesta di preventivo e non usa
          strumenti di statistica o pubblicità. La richiesta viene composta nel tuo browser e parte
          solo se la invii tu con WhatsApp o email.
        </p>
        <p>
          Come ogni sito, il servizio che lo ospita può registrare dati tecnici di connessione, per
          esempio l’indirizzo IP, per motivi di sicurezza.
        </p>
        <h2>Quando mi scrivi</h2>
        <p>
          Uso nome, recapiti, descrizione, foto e file che mi mandi per rispondere, preparare il
          preventivo e realizzare il lavoro. La base giuridica è l’esecuzione di misure
          precontrattuali o del contratto. I documenti fiscali sono conservati per il tempo previsto
          dalla legge. WhatsApp e il servizio email trattano i messaggi secondo le proprie
          condizioni.
        </p>
        <h2>I tuoi file</h2>
        <p>
          I file restano tuoi. Non li condivido e non li rivendo. Puoi chiedermi di cancellarli a
          lavoro finito.
        </p>
        <h2>I tuoi diritti</h2>
        <p>
          Puoi chiedere accesso, rettifica, cancellazione, limitazione, portabilità dei dati e
          opporti al trattamento scrivendo ai recapiti qui sopra. Puoi anche presentare reclamo al
          Garante per la protezione dei dati personali.
        </p>
        <h2>Cookie</h2>
        <p>Questo sito non usa cookie di profilazione né cookie di terze parti.</p>
      </div>
    </PageLayout>
  );
}
