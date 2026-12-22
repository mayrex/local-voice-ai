// Copy shared by several pages, so they say the same thing.

// Things to ask Jarvis: shown on /voice, where she talks, and in Impostazioni.
export const JARVIS_EXAMPLES = [
  'Metti su YouTube la nostra canzone.',
  'Ricordati che il 12 marzo abbiamo l’esame.',
  'Cosa vedi sul mio schermo?',
];

// The one recovery advice after a failure to reach Jarvis (next to a Riprova button).
export const IF_IT_PERSISTS = 'Se dura, chiudi e riapri l’app.';

/** Why the microphone did not start, and what to do. */
export function describeMicError(e: unknown): string {
  const name = e instanceof Error ? e.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    // The desktop app allows the microphone by itself: a refusal comes from Windows.
    return 'Il microfono è bloccato. Apri le Impostazioni di Windows, poi Privacy e sicurezza, Microfono, e consenti l’accesso alle app desktop. Poi riprova.';
  }
  return 'Non trovo un microfono che funzioni. Collegane uno (o chiudi le app che lo stanno usando) e riprova.';
}
