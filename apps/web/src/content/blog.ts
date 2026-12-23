export interface Guide {
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
}

export const guides: readonly Guide[] = [
  {
    slug: 'materiali-stampa-3d',
    title: 'Come scegliere il materiale per la stampa 3D',
    summary: 'PLA, PETG, ABS, ASA e TPU: un metodo per scegliere in base all’uso.',
  },
  {
    slug: 'dfam-design-stampa-3d',
    title: 'Progettare per la stampa 3D',
    summary: 'Orientamento, pareti, sbalzi e incastri per ottenere pezzi che non si rompono.',
  },
  {
    slug: 'problemi-stampa-3d',
    title: 'Problemi di stampa 3D e soluzioni',
    summary: 'Warping, stringing, strati spostati: come riconoscere il difetto e correggerlo.',
  },
  {
    slug: 'post-processing-stampa-3d',
    title: 'Finitura delle stampe 3D',
    summary: 'Supporti, levigatura, verniciatura e inserti filettati, passo per passo.',
  },
  {
    slug: 'manutenzione-klipper-stampante-3d',
    title: 'Manutenzione di una stampante con Klipper',
    summary: 'Controlli periodici e calibrazioni per stampe costanti.',
  },
  {
    slug: 'quanto-costa-stampare-3d',
    title: 'Quanto costa stampare in 3D?',
    summary: 'Le quattro voci che fanno il prezzo e cosa puoi fare per spendere meno.',
  },
  {
    slug: 'prototipazione-stampa-3d-frosinone',
    title: 'Prototipazione 3D a Frosinone',
    summary: 'Come arrivare a un prototipo utile senza stampare più del necessario.',
  },
];

export function findPost(slug: string): Guide | undefined {
  return guides.find((guide) => guide.slug === slug);
}
