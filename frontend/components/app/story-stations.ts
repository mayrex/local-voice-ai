// Which step of the story is showing ('intro' | 'album' | 'wrapped' | 'letter'), so a refresh doesn't send her
// back to the splash. sessionStorage: reopening the app later starts from the beginning.
export const STORY_PHASE_KEY = 'jarvis:story-phase';
// The current Wrapped slide survives a refresh too.
export const WRAPPED_SCENE_KEY = 'jarvis:wrapped-scene';

/** Makes the next visit to the story start from `phase`, or from "Ciao, Annalisa.". */
export function restartStory(phase?: 'album' | 'wrapped' | 'letter') {
  try {
    window.sessionStorage.removeItem(STORY_PHASE_KEY);
    window.sessionStorage.removeItem(WRAPPED_SCENE_KEY);
    if (phase) window.sessionStorage.setItem(STORY_PHASE_KEY, phase);
  } catch {
    /* private mode */
  }
}

// The four stops of the home story (alt describes each photo for screen readers). Also the inner orbit of the Universo dei Ricordi.
export const STATIONS = [
  {
    id: 1,
    title: 'I ricordi',
    text: 'Quando ci siamo conosciuti eravamo molto shy baka…',
    photo: '/experience/photos/photo_1_2026-12-13_10-16-43.jpg',
    alt: 'Selfie di voi due con mascherine e occhiali, con il segno della pace.',
    ratio: 4 / 5, // width / height of the frame
  },
  {
    id: 2,
    title: 'Le connessioni',
    text: 'Abbiamo conosciuto tante persone, tra cui il nostro fantastico gruppo di amici. Tutti con gli occhi chiusi manc e chen.',
    photo: '/experience/photos/tappa_2.jpg',
    alt: 'Selfie di gruppo sotto il Partenone, al sole.',
    ratio: 1164 / 872,
  },
  {
    id: 3,
    title: 'I progetti',
    text: 'Negli anni abbiamo fatto tante cose. Siamo i più forti afammock.',
    photo: '/experience/photos/tappa_3.jpg',
    alt: 'Voi con gli amici e il premio della gara di robot.',
    ratio: 1156 / 871,
  },
  {
    id: 4,
    title: 'Il futuro',
    text: 'In futuro saremo ingegneri che lavoreranno in F1 (te aerodinamica io struttura) CALMA. (AI SLOP però mi faceva ridere l’idea scusami)',
    photo: '/experience/photos/tappa_4.jpg',
    alt: 'Voi due con la polo rossa della Ferrari nel box di Formula 1.',
    ratio: 1672 / 941,
  },
];
