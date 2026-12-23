import { materials } from '../../../content/site';
import { PageLayout } from './PageLayout';

export function MaterialiPage() {
  return (
    <PageLayout
      heading="Quale materiale serve al tuo pezzo?"
      lede="Conta dove finirà l’oggetto: al sole, in auto, in mano a un bambino o su una mensola. Se hai dubbi, lo scegliamo insieme."
    >
      <div className="table-scroll" role="region" aria-label="Confronto fra materiali" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th scope="col">Materiale</th>
              <th scope="col">Punto forte</th>
              <th scope="col">Adatto a</th>
              <th scope="col">Meglio evitarlo per</th>
            </tr>
          </thead>
          <tbody>
            {materials.map((material) => (
              <tr key={material.name}>
                <th scope="row">{material.name}</th>
                <td data-label="Punto forte">{material.quality}</td>
                <td data-label="Adatto a">{material.goodFor}</td>
                <td data-label="Meglio evitarlo per">{material.avoid}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </PageLayout>
  );
}
