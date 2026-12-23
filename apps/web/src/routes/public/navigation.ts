import { services } from '../../content/site';

/** Navigation, contact details, page metadata and redirects of the public site. */

export interface NavLink {
  readonly label: string;
  readonly to: string;
}

export const primaryNavSections: readonly NavLink[] = [
  { label: 'Servizi', to: '/servizi' },
  { label: 'Realizzazioni', to: '/realizzazioni' },
  { label: 'Materiali', to: '/materiali' },
  { label: 'Guide', to: '/blog' },
  { label: 'Chi siamo', to: '/nolimits3d/chi-siamo' },
  { label: 'Contatti', to: '/nolimits3d/contatti' },
];

export const requestLink: NavLink = {
  label: 'Chiedi un preventivo',
  to: '/realizza/richiedi-progetto',
};

export const footerSections: readonly { heading: string; links: readonly NavLink[] }[] = [
  {
    heading: 'Servizi',
    links: services.map((service) => ({ label: service.title, to: service.path })),
  },
  {
    heading: 'NoLimits3D',
    links: [
      { label: 'Realizzazioni', to: '/realizzazioni' },
      { label: 'Materiali', to: '/materiali' },
      { label: 'Guide', to: '/blog' },
      { label: 'Eventi', to: '/eventi' },
      { label: 'Chi siamo', to: '/nolimits3d/chi-siamo' },
    ],
  },
];

export const siteContact = {
  email: 'nolimits.3d.print@gmail.com',
  phone: '+39 377 091 8590',
  phoneHref: 'tel:+393770918590',
  addressLines: ['Via Dante Alighieri', '03100 Frosinone (FR)'],
  instagram: 'https://www.instagram.com/nolimits_3d_print',
  facebook: 'https://www.facebook.com/profile.php?id=61570487165349',
} as const;

export interface PageMeta {
  readonly title: string;
  readonly description: string;
}

export const pageMeta: Readonly<Record<string, PageMeta>> = {
  '/': {
    title: 'NoLimits3D · Stampa 3D su misura a Frosinone',
    description:
      'Stampa 3D, progettazione, prototipi e ricambi su misura a Frosinone e online. Racconta la tua idea e ricevi un preventivo gratuito.',
  },
  '/servizi': {
    title: 'Servizi di stampa 3D',
    description:
      'Ricambi, stampa da file, progettazione, prototipi e piccole serie: scegli da dove partire.',
  },
  ...Object.fromEntries(
    services.map((service) => [
      service.path,
      { title: service.title, description: `${service.summary} ${service.intro}` },
    ]),
  ),
  '/realizzazioni': {
    title: 'Realizzazioni',
    description: 'Esempi di oggetti stampati in 3D: regali, modelli e pezzi funzionali.',
  },
  '/materiali': {
    title: 'Materiali per la stampa 3D',
    description: 'PLA, PETG, ABS, ASA e TPU a confronto: a cosa servono e quando evitarli.',
  },
  '/blog': {
    title: 'Guide alla stampa 3D',
    description:
      'Guide pratiche su materiali, progettazione, costi, finitura e problemi di stampa.',
  },
  '/eventi': {
    title: 'Eventi',
    description: 'Fiere ed eventi dove incontrare NoLimits3D dal vivo.',
  },
  '/nolimits3d/chi-siamo': {
    title: 'Chi siamo',
    description:
      'NoLimits3D è il laboratorio di stampa 3D di Andrea a Frosinone. Ecco come lavora, dall’idea alla consegna.',
  },
  '/nolimits3d/contatti': {
    title: 'Contatti',
    description: 'Parla direttamente con Andrea via WhatsApp, telefono o email.',
  },
  '/realizza/richiedi-progetto': {
    title: 'Chiedi un preventivo',
    description:
      'Racconta cosa ti serve e invia la richiesta su WhatsApp o per email. Gratis e senza impegno.',
  },
  '/legal': {
    title: 'Informazioni legali',
    description: 'Privacy, cookie e condizioni del servizio NoLimits3D.',
  },
  '/printflow': {
    title: 'PrintFlow (Coming Soon)',
    description: 'PrintFlow è Coming Soon.',
  },
};

/** Old and secondary addresses, kept working so existing links and search results do not break. */
export const redirects: Readonly<Record<string, string>> = {
  '/galleria': '/realizzazioni',
  '/gallery': '/realizzazioni',
  '/esplora': '/realizzazioni',
  '/esplora/catalogo': '/realizzazioni',
  '/esplora/ispirati': '/realizzazioni',
  '/esplora/arte-in-stampa-3d': '/realizzazioni',
  '/esplora/hueforge': '/realizzazioni',
  '/chi-siamo': '/nolimits3d/chi-siamo',
  '/about': '/nolimits3d/chi-siamo',
  '/nolimits3d': '/nolimits3d/chi-siamo',
  '/nolimits3d/metodo': '/nolimits3d/chi-siamo',
  '/nolimits3d/qualita': '/nolimits3d/chi-siamo',
  '/contatti': '/nolimits3d/contatti',
  '/contact': '/nolimits3d/contatti',
  '/preventivatore': '/realizza/richiedi-progetto',
  '/realizza': '/realizza/richiedi-progetto',
  '/realizza/preventivo-stampa-3d': '/realizza/richiedi-progetto',
  '/realizza/configuratore-lanterne': '/realizza/richiedi-progetto',
  '/realizza/assistenza-stampanti-3d': '/realizza/richiedi-progetto',
  '/stampa-3d-cassino': '/servizi/stampa-3d',
  '/stampa-3d-latina': '/servizi/stampa-3d',
};

/** `/printflow` is reachable but stays Coming Soon, so it is not offered to search engines. */
const UNLISTED = new Set(['/printflow']);

export function indexablePaths(): readonly string[] {
  return Object.keys(pageMeta).filter((path) => !UNLISTED.has(path));
}
