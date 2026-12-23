// The album on the table, in the order the photos land. Captions are Domenico's own words (they
// were the file names): keep them as they are.
export interface AlbumItem {
  id: string;
  caption: string;
  /** What the picture shows, for screen readers. */
  alt: string;
  w: number;
  h: number;
  /** `<id>.mp4` with sound, `<id>-loop.mp4` small and silent, `<id>.jpg` as still. */
  video?: boolean;
}

export const ALBUM_DIR = '/experience/photos/album';

export const ALBUM: AlbumItem[] = [
  {
    id: '01',
    caption:
      'la prima fota insieme (non lo sai ma prima di chiedertela mi feci 400 giri mentali per capire quanto fosse cringe però vabbè dettagli)',
    alt: 'Il vostro primo selfie insieme, con le mascherine, sotto un albero spoglio.',
    w: 416,
    h: 790,
  },
  {
    id: '02',
    caption: 'ciao (holy haircut)',
    alt: 'In classe con la mascherina rosa, saluta con la mano.',
    w: 720,
    h: 1280,
  },
  {
    id: '03',
    caption: '67 before balloween (aura)',
    alt: 'Voi due con le maglie 6 e 7 in una stanza, con un canestro alla parete.',
    w: 576,
    h: 1024,
    video: true,
  },
  {
    id: '04',
    caption: '7 in informatica',
    alt: 'In laboratorio con la maglietta blu, con la scritta «7 in informatica».',
    w: 960,
    h: 1280,
  },
  {
    id: '05',
    caption: 'ke bellini fota di gruppo',
    alt: 'Foto di gruppo in fiera, con cappelli a forma di animale e cappello da cowboy.',
    w: 1280,
    h: 960,
  },
  {
    id: '06',
    caption:
      'questa foto ce la fece damian e niente mi fa ridere (era geloso perchè yappavo con te ig)',
    alt: 'Voi due seduti ai banchi in palestra, con un cuore rosso disegnato sopra.',
    w: 488,
    h: 809,
  },
  {
    id: '07',
    caption: 'scusami tantissimo',
    alt: 'Primissimo piano dal basso, con gli occhiali tondi.',
    w: 960,
    h: 1280,
  },
  {
    id: '08',
    caption: 'Il potere di ALLAH ha bloccato il video',
    alt: 'Di profilo in auto, di notte.',
    w: 720,
    h: 1280,
    video: true,
  },
  {
    id: '09',
    caption: 'Larp in library',
    alt: 'Voi due al tavolo della biblioteca, con un quaderno aperto.',
    w: 960,
    h: 1280,
  },
  {
    id: '10',
    caption:
      'Non so se lo sai ma questa foto sta nel mio portafoglio. Penso la mia preferita proprio calma',
    alt: 'Una polaroid di voi due abbracciati che fate il segno della pace.',
    w: 558,
    h: 869,
  },
  {
    id: '11',
    caption: 'GENERALE! A SUA DISPOSIZIONE!',
    alt: 'Ritratto in bianco e nero in uniforme da generale, con la scritta «Avanti!».',
    w: 960,
    h: 1280,
  },
  {
    id: '12',
    caption: 'prima volta con la car (dovevo andare in palestra)',
    alt: 'Selfie di voi due in auto.',
    w: 960,
    h: 1280,
  },
  {
    id: '13',
    caption: 'scusami era troppo divertente...',
    alt: 'Di spalle in cucina, poi gli altri che giocano davanti alla televisione.',
    w: 720,
    h: 1280,
    video: true,
  },
  {
    id: '14',
    caption: 'dont kill me',
    alt: 'Sguardo in alto sopra gli occhiali, appoggiata al banco.',
    w: 960,
    h: 1280,
  },
  {
    id: '15',
    caption: "I tempi d'oro (almeno non era codino dai...)",
    alt: 'Schermata di un profilo social con due note: «si.» e «Do u want me?».',
    w: 632,
    h: 768,
  },
  {
    id: '16',
    caption: 'altra foto di gruppo oh yes',
    alt: 'Foto di gruppo in mezzo alla gente, tutti sorridenti.',
    w: 1280,
    h: 960,
  },
  {
    id: '17',
    caption: 'Immagina dormire',
    alt: 'Voi due in pullman, uno dei due dorme con il cappuccio.',
    w: 960,
    h: 1280,
  },
  {
    id: '18',
    caption: "era il mio compleanno. E' tra le mie foto preferite",
    alt: 'Selfie di compleanno in tre, in una stanza.',
    w: 1280,
    h: 720,
  },
  {
    id: '19',
    caption: "67 after halloween (l'opposition ci ha battut)",
    alt: 'Voi due con le maglie 6 e 7 davanti a una portafinestra.',
    w: 720,
    h: 1280,
    video: true,
  },
  {
    id: '20',
    caption: 'EEEEEEE C PIAC I BER EEEEEE C PIAAAAC',
    alt: 'Voi due in un locale con le luci rosse, con un bicchiere in mano.',
    w: 960,
    h: 1280,
  },
  {
    id: '21',
    caption: 'Il multiverso esiste...',
    alt: 'In metropolitana con un cappello giallo dalle orecchie lunghe; altezze disegnate a mano.',
    w: 960,
    h: 1280,
  },
  {
    id: '22',
    caption: 'nicola',
    alt: 'Disegno di un robot con la maglia gialla e la scritta «Nicola».',
    w: 933,
    h: 814,
  },
  {
    id: '23',
    caption: 'Mi mancano un po gli openday daddy',
    alt: 'Voi due davanti allo schermo di un open day a scuola.',
    w: 960,
    h: 1280,
  },
  {
    id: '24',
    caption: 'questa è la prova che mi picchi sempre male male',
    alt: 'Una mano con delle scritte sulle dita, per strada.',
    w: 576,
    h: 1024,
    video: true,
  },
  {
    id: '25',
    caption: 'bo è carina la foto (ti ho moggato)',
    alt: 'Selfie di voi due sotto il cielo azzurro, con cappellino e bandana.',
    w: 960,
    h: 1280,
  },
  {
    id: '26',
    caption: 'generale cosa cazzo ci fa con un cuscino in testa',
    alt: 'Sotto un cuscino, con la maglia viola.',
    w: 960,
    h: 1280,
  },
  {
    id: '27',
    caption: 'Preservativo',
    alt: "Con l'impermeabile rosso e il cappuccio, vista dall'alto.",
    w: 960,
    h: 1280,
  },
  {
    id: '28',
    caption: 'Fabio mele nel 2023 era crazy',
    alt: 'Voi due ridete davanti alla fotocamera, con la mano a cornetta.',
    w: 480,
    h: 848,
    video: true,
  },
  {
    id: '29',
    caption: 'SIMONE MAGGITELLI MENZIONATO PER CASO',
    alt: 'Voi due di sera in strada, guardate in alto.',
    w: 960,
    h: 1280,
  },
  {
    id: '30',
    caption: 'one day ce lo faremo',
    alt: 'Due avambracci vicini con due carpe tatuate.',
    w: 736,
    h: 736,
  },
  {
    id: '31',
    caption: 'LA LESBICA DEL CAMBRIDGE (mi pare del cambridge forse mi sbaglio non mi ricordo)',
    alt: 'Schermata di un profilo sfocato, con una foto tonda al centro.',
    w: 576,
    h: 1280,
  },
  {
    id: '32',
    caption: 'questa invece è la prova che sei omosessuale mi dispiace',
    alt: 'Sorride per strada, con la maglietta nera.',
    w: 720,
    h: 1280,
    video: true,
  },
  {
    id: '33',
    caption: 'we tryina ignore it (poi abbiamo fatto aura zitti tutti porco dio)',
    alt: 'Voi due di spalle in palestra, davanti a uno schermo.',
    w: 960,
    h: 1280,
  },
  {
    id: '34',
    caption: 'Immagina essere bianca frate',
    alt: 'Le vostre braccia vicine, una molto chiara con gli anelli e una abbronzata con l’orologio nero.',
    w: 861,
    h: 642,
  },
  {
    id: '35',
    caption:
      'quando dovevo fare il video per il tuo compleanno, volevo fotografare le mie condizioni',
    alt: 'Selfie con gli occhiali e la faccia stanca, davanti a una parete gialla.',
    w: 361,
    h: 499,
  },
  {
    id: '36',
    caption: 'video self-esplicativo',
    alt: 'Di spalle per strada con lo zaino colorato, con la scritta «pov: la tua amica bassa cammina di fronte a te».',
    w: 478,
    h: 850,
    video: true,
  },
];
