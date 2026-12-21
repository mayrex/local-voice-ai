// Italian labels for the backend capability catalog (local_voice_ai/brain/capabilities.py).
// The catalog stays English on the server because the agent reads it; the UI translates by id.
// Unknown ids fall back to the server text.

export const CAPABILITY_LABELS: Record<string, [name: string, description: string]> = {
  'voice.realtime': [
    'Voce in tempo reale (Gemini Live)',
    'Conversazione vocale in tempo reale con Gemini Live',
  ],
  'web.search_serper': ['Ricerca web (Serper)', 'Risultati di Google tramite Serper'],
  'web.search_browser': [
    'Ricerca web (browser)',
    'Ricerca sul web con Brave o DuckDuckGo nel browser',
  ],
  'browser.navigate': ['Navigazione', 'Apre indirizzi, naviga le pagine e ne legge il contenuto'],
  'browser.click': ['Clic nel browser', 'Clicca elementi nelle pagine web'],
  'browser.type': ['Scrittura nel browser', 'Scrive testo nei campi dei moduli'],
  'browser.tabs': ['Schede del browser', 'Apre, chiude e passa da una scheda all’altra'],
  'browser.screenshot': ['Screenshot di pagine', 'Cattura schermate delle pagine web'],
  'browser.select': ['Menu a tendina', 'Sceglie opzioni nei menu a tendina'],
  'browser.maps': ['Google Maps', 'Cerca luoghi e calcola percorsi su Google Maps'],
  'browser.youtube': ['YouTube', 'Cerca, riproduce e controlla i video di YouTube'],
  'desktop.mouse_click': ['Clic del mouse', 'Clicca in un punto dello schermo'],
  'desktop.mouse_move': ['Movimento del mouse', 'Sposta il puntatore'],
  'desktop.keyboard': ['Tastiera', 'Scrive testo e preme scorciatoie da tastiera'],
  'desktop.windows': [
    'Gestione finestre',
    'Elenca, porta in primo piano, riduce, ingrandisce e chiude le finestre',
  ],
  'desktop.launch': ['Avvio applicazioni', 'Apre le applicazioni per nome'],
  'desktop.processes': ['Processi', 'Elenca e gestisce i processi in esecuzione'],
  'desktop.filesystem': ['Accesso ai file', 'Legge i file ed elenca le cartelle'],
  'desktop.terminal': ['Comandi di terminale', 'Esegue comandi PowerShell e di sistema'],
  'desktop.hardware': ['Stato dell’hardware', 'Processore, memoria, disco e volume'],
  'desktop.recording': ['Registrazione schermo', 'Registra lo schermo in un video MP4'],
  'desktop.screenshot': ['Screenshot del desktop', 'Cattura una schermata del desktop'],
  'vision.screen_capture': [
    'Visione del desktop (live)',
    'Condivide lo schermo con Gemini in tempo reale',
  ],
  'vision.analyze_screen': ['Analisi dello schermo', 'Analizza con l’IA ciò che è sullo schermo'],
  'vision.cursor_tracking': ['Posizione del cursore', 'Segue il puntatore e ciò che indica'],
  'vision.watch_mode': [
    'Modalità osservazione',
    'Rileva e analizza in background i cambiamenti dello schermo',
  ],
  'vision.teach_mode': ['Modalità spiegazione', 'Spiega l’elemento su cui si ferma il puntatore'],
  'vision.overlay': ['Pannello sullo schermo', 'Piccolo pannello trasparente sopra il desktop'],
  'brain.search': ['Ricerca nella memoria', 'Cerca tra memorie, documenti e conversazioni'],
  'brain.save_memory': ['Salva un ricordo', 'Aggiunge una nuova memoria'],
  'brain.retrieve': ['Recupera un ricordo', 'Ritrova una memoria precisa'],
  'brain.update_memory': ['Aggiorna un ricordo', 'Corregge o aggiorna una memoria esistente'],
  'brain.forget': ['Dimentica un ricordo', 'Elimina una memoria'],
  'brain.search_docs': ['Ricerca nei documenti', 'Cerca nei documenti importati'],
  'brain.search_conversations': [
    'Ricerca nelle conversazioni',
    'Cerca nelle conversazioni archiviate',
  ],
  'brain.stats': ['Statistiche della memoria', 'Quante memorie, documenti e conversazioni ci sono'],
  'brain.capabilities': ['Elenco delle capacità', 'Elenca tutto ciò che Jarvis sa fare'],
  'util.multiply': ['Moltiplicazione', 'Moltiplica due numeri'],
};

export const CATEGORY_LABELS: Record<string, string> = {
  Voice: 'Voce',
  Research: 'Ricerca',
  Browser: 'Browser',
  'Desktop Control': 'Controllo del computer',
  Applications: 'Applicazioni',
  'System Monitoring': 'Monitoraggio di sistema',
  'File System': 'File',
  Terminal: 'Terminale',
  Recording: 'Registrazione',
  'Computer Vision': 'Visione',
  Memory: 'Memoria',
  'Document Intelligence': 'Documenti',
  Automation: 'Automazione',
};

export function localizeCapability<
  T extends { id: string; name: string; description: string; category: string },
>(cap: T): T {
  const label = CAPABILITY_LABELS[cap.id];
  return {
    ...cap,
    name: label?.[0] ?? cap.name,
    description: label?.[1] ?? cap.description,
    category: CATEGORY_LABELS[cap.category] ?? cap.category,
  };
}
