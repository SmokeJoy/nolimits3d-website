import { faqs, founder, steps } from '../../../content/site';
import { PageLayout } from './PageLayout';

export function ChiSiamoPage() {
  return (
    <PageLayout
      heading="Un laboratorio, una persona"
      lede="Sono Andrea, e NoLimits3D è il mio laboratorio di stampa 3D a Frosinone. Quando mi contatti parli direttamente con me."
    >
      {founder.photo ? (
        <img className="founder-photo" src={founder.photo.src} alt={founder.photo.alt} />
      ) : null}
      {founder.story.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
      <section aria-labelledby="about-method">
        <h2 id="about-method">Come lavoro</h2>
        <ol className="steps">
          {steps.map((step) => (
            <li key={step.title}>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </section>
      <section aria-labelledby="about-faq">
        <h2 id="about-faq">Domande frequenti</h2>
        <div className="faq">
          {faqs.map((faq) => (
            <details key={faq.question}>
              <summary>{faq.question}</summary>
              <p>{faq.answer}</p>
            </details>
          ))}
        </div>
      </section>
    </PageLayout>
  );
}
