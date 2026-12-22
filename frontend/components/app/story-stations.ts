// Which step of the story is showing ('intro' | 'album' | 'wrapped'), so a refresh doesn't send her
// back to the splash. sessionStorage: reopening the app later starts from the beginning.
export const STORY_PHASE_KEY = 'jarvis:story-phase';
// The current Wrapped slide survives a refresh too.
export const WRAPPED_SCENE_KEY = 'jarvis:wrapped-scene';

/** Makes the next visit to the story start from `phase`, or from "Ciao, Annalisa.". */
export function restartStory(phase?: 'album' | 'wrapped') {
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
  },
  {
    id: 2,
    title: 'Le connessioni',
    text: 'Abbiamo conosciuto tante persone, tra cui il nostro fantastico gruppo di amici.',
    photo: '/experience/photos/photo_2_2026-12-13_10-16-43.jpg',
    alt: 'Per strada al sole: occhiali tondi, mascherina rosa e telefono in mano.',
  },
  {
    id: 3,
    title: 'I progetti',
    text: 'Negli anni abbiamo fatto tante cose. Siamo i più forti afammock.',
    photo: '/experience/photos/photo_3_2026-12-13_10-16-43.jpg',
    alt: 'Selfie di voi due dal basso, con mascherine, occhiali e il segno della pace.',
  },
  {
    id: 4,
    title: 'Il futuro',
    text: 'In futuro saremo ingegneri che lavoreranno in F1 (te aerodinamica io struttura) CALMA.',
    photo: '/experience/photos/photo_4_2026-12-13_10-16-43.jpg',
    alt: 'Selfie di voi due sotto un albero spoglio, con mascherine e il segno della pace.',
  },
];
