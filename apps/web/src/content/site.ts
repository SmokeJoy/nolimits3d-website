/**
 * Every fact about the business that the public site shows, in one place.
 *
 * Empty lists and `null` values are not placeholders shown to visitors: the
 * section that would use them stays hidden until Andrea supplies the data.
 */

export interface Work {
  readonly title: string;
  readonly description: string;
  readonly image: string;
  readonly width: number;
  readonly height: number;
  readonly alt: string;
}

export interface EventEntry {
  readonly name: string;
  readonly place: string;
  /** ISO date, e.g. `2027-03-14`. */
  readonly date: string;
}

export interface Review {
  readonly author: string;
  readonly text: string;
}

export const founder: {
  readonly photo: { readonly src: string; readonly alt: string } | null;
  readonly story: readonly string[];
} = {
  photo: null,
  story: [],
};

export const events: readonly EventEntry[] = [];

export const reviews: readonly Review[] = [];

export const works: readonly Work[] = [
  {
    title: 'Torre per dadi',
    description: 'Un oggetto da gioco che funziona: il dado entra in alto ed esce dalla porta.',
    image: '/media/torre-dadi.webp',
    width: 960,
    height: 960,
    alt: 'Due viste di una torre per dadi grigia stampata in 3D, con merli e porta ad arco',
  },
  {
    title: 'Torre Eiffel',
    description: 'Struttura a traliccio sottile, dove si vede quanto è pulito il dettaglio.',
    image: '/media/torre-eiffel.webp',
    width: 960,
    height: 1275,
    alt: 'Modellino grigio scuro della Torre Eiffel stampato in 3D',
  },
  {
    title: 'Elefanti con cuore',
    description: 'Un incastro decorativo a più pezzi e più colori, pensato come regalo.',
    image: '/media/elefante-cuore.webp',
    width: 960,
    height: 960,
    alt: 'Coppia di elefanti stilizzati a incastro con un cuore rosso al centro',
  },
  {
    title: 'Barchetta di prova',
    description: 'La stampa che mette alla prova sporgenze, curve e precisione di una macchina.',
    image: '/media/benchy.webp',
    width: 960,
    height: 960,
    alt: 'Barchetta di calibrazione stampata in 3D in grigio, nero e rosso',
  },
];

export interface Material {
  readonly name: string;
  readonly quality: string;
  readonly goodFor: string;
  readonly avoid: string;
}

export const materials: readonly Material[] = [
  {
    name: 'PLA',
    quality: 'Dettaglio pulito, tanti colori',
    goodFor: 'Modellini, decorazioni, prototipi da mostrare',
    avoid: 'Auto al sole e fonti di calore: si deforma',
  },
  {
    name: 'PETG',
    quality: 'Robusto e poco sensibile all’umidità',
    goodFor: 'Ricambi, supporti, contenitori tecnici',
    avoid: 'Dettagli finissimi',
  },
  {
    name: 'ABS',
    quality: 'Regge urti e calore',
    goodFor: 'Parti meccaniche e involucri',
    avoid: 'Esposizione continua al sole',
  },
  {
    name: 'ASA',
    quality: 'Resiste a sole e intemperie',
    goodFor: 'Pezzi da esterno, giardino, auto',
    avoid: 'Progetti dove conta solo il costo',
  },
  {
    name: 'TPU',
    quality: 'Flessibile come la gomma',
    goodFor: 'Guarnizioni, protezioni, piedini antivibrazione',
    avoid: 'Pezzi che devono restare rigidi',
  },
];

export interface Service {
  readonly path: string;
  readonly title: string;
  /** How a visitor would say it, used on the homepage. */
  readonly need: string;
  readonly summary: string;
  readonly intro: string;
  readonly fits: readonly string[];
  readonly bring: readonly string[];
  readonly good: string;
}

export const services: readonly Service[] = [
  {
    path: '/servizi/ricambi-personalizzati',
    title: 'Ricambi personalizzati',
    need: 'Si è rotto un pezzo',
    summary: 'Rifaccio il ricambio che non si trova più.',
    intro:
      'Una manopola, un gancio, un ingranaggio in plastica. Se il pezzo non è più in vendita, spesso si può misurare, ridisegnare e stampare.',
    fits: [
      'Manopole, cerniere, clip e coperchi',
      'Adattatori fra parti che non combaciano',
      'Piccoli ingranaggi e supporti in plastica',
    ],
    bring: [
      'Il pezzo rotto, anche in più parti',
      'Foto da più lati con un righello accanto',
      'Dove va montato e che sforzo deve reggere',
    ],
    good: 'Non produco ricambi da cui dipende la sicurezza delle persone, come parti di freni o dispositivi di protezione.',
  },
  {
    path: '/servizi/stampa-3d',
    title: 'Stampa 3D',
    need: 'Ho già un file',
    summary: 'Mandami STL, OBJ o 3MF: lo controllo e lo stampo.',
    intro:
      'Hai già il modello? Lo controllo prima di stamparlo. Se una parete è troppo sottile o un incastro non può funzionare, te lo dico prima.',
    fits: [
      'Modelli scaricati, con licenza che ne permetta la stampa',
      'File disegnati da te o dal tuo studio',
      'Pezzi a un colore o multicolore',
    ],
    bring: [
      'Il file STL, OBJ o 3MF',
      'La misura finale che ti serve',
      'Colore, quantità e uso del pezzo',
    ],
    good: 'Gli strati della stampa sono visibili da vicino: è normale. Se ti serve una superficie liscia, valutiamo insieme la finitura.',
  },
  {
    path: '/servizi/progettazione-3d',
    title: 'Progettazione 3D',
    need: 'Ho solo un’idea',
    summary: 'Da uno schizzo o una foto arriviamo al modello.',
    intro:
      'Non serve saper disegnare. Bastano uno schizzo, due misure e la spiegazione di cosa deve fare l’oggetto. Il modello nasce da lì.',
    fits: [
      'Oggetti che non esistono in commercio',
      'Modifiche a un modello che hai già',
      'Supporti e contenitori su misura',
    ],
    bring: [
      'Uno schizzo, anche fatto a mano',
      'Le misure che non possono cambiare',
      'Esempi di cose che ti piacciono',
    ],
    good: 'Prima di stampare vedi il modello e lo confermi.',
  },
  {
    path: '/servizi/prototipazione',
    title: 'Prototipazione',
    need: 'Devo provare un prodotto',
    summary: 'Un pezzo in mano vale più di dieci disegni.',
    intro:
      'Un prototipo serve a scoprire gli errori quando costano poco. Si stampa, si prova, si corregge e si ristampa.',
    fits: [
      'Verifica di ingombri e incastri',
      'Modelli da presentare a clienti o soci',
      'Versioni successive dello stesso pezzo',
    ],
    bring: [
      'Il modello o il disegno tecnico',
      'Cosa vuoi verificare con questa prova',
      'La data in cui ti serve',
    ],
    good: 'Un prototipo stampato aiuta a decidere, ma non sostituisce le prove richieste per un prodotto certificato.',
  },
  {
    path: '/servizi/piccole-serie',
    title: 'Piccole serie',
    need: 'Me ne servono diversi uguali',
    summary: 'Più copie, senza pagare uno stampo.',
    intro:
      'Quando i pezzi sono troppi per farli a mano e troppo pochi per uno stampo industriale, la stampa 3D è spesso la strada giusta.',
    fits: [
      'Gadget per eventi, scuole e associazioni',
      'Componenti per piccole produzioni',
      'Articoli con nome o numero diverso su ogni pezzo',
    ],
    bring: [
      'Quanti pezzi e per quando',
      'Il file o un campione',
      'Se serve personalizzare ogni copia',
    ],
    good: 'Prima della serie conviene approvare un campione.',
  },
];

export interface Step {
  readonly title: string;
  readonly text: string;
}

export const steps: readonly Step[] = [
  { title: 'Idea', text: 'Mi racconti cosa ti serve, con parole, foto o un file.' },
  { title: 'Analisi', text: 'Guardo misure, uso e materiale. Se non è fattibile te lo dico.' },
  { title: 'Progettazione', text: 'Preparo o correggo il modello e te lo mostro.' },
  { title: 'Realizzazione', text: 'Stampo il pezzo con le impostazioni adatte al suo uso.' },
  { title: 'Controllo', text: 'Verifico misure, tenuta e finitura prima di consegnare.' },
  { title: 'Consegna', text: 'Ci accordiamo su ritiro, consegna o spedizione.' },
];

export interface Faq {
  readonly question: string;
  readonly answer: string;
}

export const faqs: readonly Faq[] = [
  {
    question: 'Quanto costa una stampa 3D?',
    answer:
      'Dipende da materiale usato, ore di stampa, lavoro sul modello e finitura. Per questo il prezzo arriva dopo aver visto il progetto. Il preventivo è gratuito e non ti impegna.',
  },
  {
    question: 'Non ho un file 3D. Posso chiedere lo stesso?',
    answer:
      'Sì. Bastano una foto, uno schizzo e le misure principali. Il modello si può disegnare.',
  },
  {
    question: 'Quanto può essere grande il pezzo?',
    answer:
      'Un pezzo unico arriva a circa 25 × 25 × 25 cm. Per oggetti più grandi si può dividere il modello e assemblarlo.',
  },
  {
    question: 'Un oggetto stampato può stare a contatto con il cibo?',
    answer:
      'Non darlo per scontato: gli strati trattengono residui e non tutti i materiali sono idonei. Se ti serve per alimenti, scrivilo nella richiesta e ne parliamo prima.',
  },
  {
    question: 'Posso venire in laboratorio?',
    answer:
      'Il laboratorio è privato e non è aperto al pubblico. Ci si accorda per telefono o messaggio.',
  },
];
