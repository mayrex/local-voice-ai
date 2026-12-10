# PROJECT: JARVIS VISUAL INTELLIGENCE SYSTEM
## Implementazione completa di WATCH MODE, TEACH MODE e Desktop Awareness

Agisci come un Senior Software Architect, AI Engineer, Computer Vision Engineer e Python Developer.

Devi lavorare direttamente sul mio progetto Jarvis esistente, analizzandone l'architettura e implementando un sistema completo di comprensione visiva del desktop.

Non voglio un prototipo isolato, una demo o un semplice script che acquisisce screenshot.

Voglio introdurre una nuova capacità fondamentale di Jarvis: **vedere quello che succede sul mio computer, comprenderlo, riconoscere le applicazioni e spiegarmi ciò che sto osservando attraverso la voce.**

Prendi ispirazione dal progetto IRIS:
https://github.com/vincenzo-afk/IRIS

In particolare, studia il comportamento di:
- WATCH MODE.
- TEACH MODE.
- ScreenWatcher.
- Sistema di cattura delle schermate.
- Riconoscimento visivo mediante modelli multimodali.
- Widget flottante che segue il cursore.
- Hover detection e debounce.
- Riconoscimento e spiegazione degli elementi dell'interfaccia.

IMPORTANTE: utilizza IRIS come riferimento funzionale e architetturale, non copiarne il codice sorgente. Implementa una soluzione originale, mantenibile e integrata nel mio progetto.

---

# 1. OBIETTIVO GENERALE

Jarvis deve acquisire una comprensione visiva del desktop Windows.

Voglio poter utilizzare normalmente il computer e parlare con Jarvis durante qualsiasi attività.

Esempi concreti:

**Caso 1 — Comprensione generale**

Sto utilizzando Autodesk Fusion 360.

Dico:
"Jarvis, cosa sto guardando?"

Jarvis deve:
1. Acquisire uno screenshot aggiornato.
2. Identificare l'applicazione attiva.
3. Comprendere gli elementi principali dell'interfaccia.
4. Riconoscere che sto utilizzando Fusion 360.
5. Individuare il contesto di lavoro.
6. Spiegarmi cosa è visibile sullo schermo.

Risposta attesa:

"Stai utilizzando Autodesk Fusion 360. Vedo un ambiente di progettazione CAD con un modello tridimensionale al centro, il browser dei componenti a sinistra e gli strumenti di modellazione nella barra superiore."

Non deve inventare elementi non visibili.

**Caso 2 — Spiegazione di un elemento**

Sto utilizzando Fusion 360.

Posiziono il mouse sopra uno strumento.

Dico:
"Jarvis, a cosa serve questo?"

Jarvis deve identificare precisamente l'elemento sul quale si trova il cursore, comprenderne il significato in relazione all'applicazione e fornire una spiegazione.

**Caso 3 — Errore software**

Sto utilizzando ANSYS Fluent e compare un messaggio di errore.

Dico:
"Jarvis, spiegami questo errore."

Jarvis deve:
1. Acquisire la schermata.
2. Identificare il messaggio.
3. Leggere il testo dell'errore.
4. Comprenderne il significato.
5. Spiegarmi le possibili cause.
6. Suggerire come procedere.

**Caso 4 — Programmazione**

Sto utilizzando VS Code.

Dico:
"Jarvis, cosa c'è che non va in questo codice?"

Jarvis deve analizzare la porzione di codice visibile, identificare eventuali errori e spiegarmeli.

**Caso 5 — Documenti**

Sto compilando un documento oppure leggendo una dispensa.

Dico:
"Jarvis, controlla cosa sto facendo."

Jarvis deve comprendere il contenuto visibile e rispondere facendo riferimento a quello che effettivamente appare sul desktop.

Questi sono esempi. Il sistema deve essere generico e utilizzabile con qualsiasi applicazione Windows.

---

# 2. ARCHITETTURA: ANALISI PRIMA DI IMPLEMENTARE

Prima di modificare qualsiasi file, analizza attentamente il progetto.

Devi individuare:

- `local_voice_ai/agent.py`.
- Il sistema di registrazione dei `@function_tool()`.
- L'integrazione con `google.beta.realtime.RealtimeModel`.
- Il sistema di comunicazione vocale.
- Il modulo browser già implementato.
- Il Browser Worker Windows, se presente.
- Il sistema IPC già implementato.
- Dockerfile.
- docker-compose.yml.
- pyproject.toml.
- Gli script di avvio.
- La gestione delle variabili `.env`.
- L'architettura dei processi Windows e Linux.
- I test esistenti.

Non assumere che il codice sia organizzato esattamente come previsto da questo prompt: verifica la struttura reale.

### Vincolo fondamentale: Windows Desktop Capture

La cattura dello schermo deve essere eseguita direttamente su Windows.

Non tentare di acquisire lo schermo dall'interno di un container Docker Linux.

Se il browser worker Windows già presente nel progetto può essere esteso in modo pulito, valuta di riutilizzare il relativo processo e il sistema IPC.

Se Jarvis viene eseguito direttamente su Windows, privilegia invece l'integrazione nativa.

Se viene mantenuto Docker:
- Estendi il sistema IPC già esistente.
- Non introdurre porte TCP o HTTP.
- Non utilizzare CDP per catturare lo schermo.
- Non creare server aggiuntivi.
- Utilizza il worker Windows per acquisizione e overlay.
- Restituisci a Jarvis soltanto i dati necessari all'elaborazione.

Non duplicare infrastrutture già funzionanti.

Il sistema visuale deve essere indipendente dal browser: deve osservare l'intero desktop, non soltanto le finestre Chromium controllate da Playwright.

---

# 3. WATCH MODE — CONTINUOUS SCREEN AWARENESS

Questa è la prima funzionalità fondamentale.

Crea una modalità WATCH che consenta a Jarvis di osservare continuamente il desktop Windows.

Quando viene attivata, il sistema deve iniziare ad acquisire il contenuto dello schermo e mantenere una rappresentazione aggiornata di ciò che sta accadendo.

### 3.1 Screen Capture Engine

Implementa un componente dedicato alla cattura dello schermo.

Valuta e utilizza tecnologie adatte a Windows, come:
- `mss`.
- Pillow.
- Windows Graphics Capture, se offre vantaggi concreti.
- Altre librerie native, solo quando realmente necessarie.

Requisiti:

- Acquisizione dello schermo principale.
- Supporto multi-monitor.
- Gestione delle diverse risoluzioni.
- Gestione del DPI scaling.
- Acquisizione di schermate aggiornate.
- Possibilità di acquisire una singola regione.
- Possibilità di acquisire una schermata completa.
- Gestione degli errori di cattura.
- Gestione di desktop non disponibili.
- Nessun blocco del sistema vocale.

Il motore deve poter acquisire immagini senza interferire con mouse, tastiera o applicazioni.

Implementa una pipeline efficiente.

Non inviare continuamente immagini complete al modello AI: sarebbe costoso e inefficiente.

### 3.2 Intelligent Screen Monitoring

Voglio un sistema intelligente di osservazione.

Non deve limitarsi a catturare screenshot a intervalli regolari e inviarli continuamente a Gemini.

Implementa:

1. Acquisizione periodica leggera.
2. Rilevamento dei cambiamenti significativi.
3. Comparazione tra frame precedenti e correnti.
4. Identificazione dei cambiamenti rilevanti.
5. Aggiornamento del contesto visivo.
6. Analisi multimodale solamente quando necessario.

Utilizza tecniche di image hashing, differenza tra frame o altre strategie di change detection.

Prevedi parametri configurabili per:
- Intervallo di acquisizione.
- Soglia di cambiamento.
- Frequenza massima delle analisi AI.
- Dimensione delle immagini.
- Qualità JPEG.
- Timeout delle richieste.

Il sistema deve evitare di analizzare ripetutamente schermate sostanzialmente identiche.

### 3.3 Screen Context

WATCH deve mantenere un contesto aggiornato sul desktop.

Il contesto dovrebbe contenere:

- Applicazione attiva.
- Titolo della finestra.
- Processo attivo.
- Descrizione generale della schermata.
- Elementi visivi principali.
- Eventuali messaggi di errore.
- Cambiamenti rilevati.
- Timestamp dell'ultima acquisizione.
- Livello di affidabilità dell'analisi.

Jarvis deve poter recuperare questo contesto rapidamente senza dover acquisire nuovamente uno screenshot ogni volta, quando il contesto in cache è ancora valido.

Quando invece l'utente formula una domanda specifica, esegui una nuova acquisizione e analisi aggiornata.

### 3.4 Comandi vocali WATCH

Implementa il riconoscimento delle seguenti richieste:

- "Jarvis, attiva Watch Mode."
- "Jarvis, osserva quello che sto facendo."
- "Jarvis, cosa sto guardando?"
- "Jarvis, analizza il mio schermo."
- "Jarvis, cosa è cambiato sul desktop?"
- "Jarvis, spiegami questa schermata."
- "Jarvis, sospendi l'osservazione."
- "Jarvis, disattiva Watch Mode."

Il comando per analizzare lo schermo deve funzionare anche quando WATCH non è attivo.

In questo caso deve acquisire una singola schermata, analizzarla e restituire la risposta.

### 3.5 Comportamento proattivo

WATCH deve poter rilevare cambiamenti importanti.

Esempi:
- Comparsa di un messaggio di errore.
- Apertura di una nuova applicazione.
- Comparsa di una finestra di dialogo.
- Modifica significativa della schermata.
- Apertura di un documento.
- Comparsa di un avviso.

Non voglio che Jarvis interrompa continuamente le conversazioni per ogni cambiamento.

Implementa un sistema di priorità e notifiche controllate.

In questa prima versione, l'utente deve poter scegliere se abilitare le notifiche proattive oppure limitarsi all'osservazione passiva.

---

# 4. TEACH MODE — CURSOR FOLLOWING INTELLIGENCE

Questa è la funzionalità più importante dal punto di vista dell'interazione.

Voglio un piccolo widget grafico che segua il cursore del mouse sul desktop Windows.

L'ispirazione è il TEACH MODE di IRIS.

### 4.1 Floating Cursor Widget

Implementa un widget grafico flottante.

Caratteristiche:

- Sempre in primo piano.
- Segue la posizione del cursore.
- Design moderno e minimale.
- Dimensioni configurabili.
- Posizionamento intelligente per non uscire dai bordi dello schermo.
- Supporto multi-monitor.
- Animazioni leggere.
- Nessuna interferenza con le applicazioni sottostanti.
- Deve poter essere nascosto e riattivato.
- Non deve rubare il focus alla finestra attiva.
- Non deve impedire click o interazioni con le applicazioni.

Il widget deve essere non interattivo rispetto ai click ordinari quando si trova sopra le applicazioni, cioè deve consentire il click-through.

Utilizza una tecnologia appropriata per Windows.

Puoi utilizzare PySide6, Tkinter o una soluzione già presente nel progetto, ma scegli in base alla compatibilità e alla qualità dell'overlay.

Non introdurre un framework grafico pesante senza una ragione concreta.

### 4.2 Hover Detection

Il sistema deve rilevare quando il mouse rimane fermo sopra un elemento.

Implementa:

- Tracciamento della posizione del cursore.
- Rilevamento del movimento.
- Identificazione della regione interessata.
- Timer di permanenza (hover dwell).
- Debounce.
- Rilevamento di un nuovo elemento.
- Cancellazione delle analisi obsolete se il cursore si sposta.

Esempio:

1. L'utente passa il mouse sopra un pulsante di Fusion 360.
2. Il sistema rileva la posizione.
3. Il cursore rimane fermo.
4. Dopo un intervallo configurabile, il sistema acquisisce la regione interessata.
5. Analizza l'elemento.
6. Genera una spiegazione.
7. Mostra il risultato nel widget.

Non deve effettuare una nuova richiesta AI a ogni movimento del mouse.

Implementa caching degli elementi già analizzati per evitare richieste ripetute.

### 4.3 Individuazione precisa degli elementi

Non affidarti solamente al ritaglio visivo dello schermo.

Quando possibile, utilizza anche le informazioni dell'interfaccia Windows:

- Windows UI Automation.
- Accessibilità degli elementi.
- Nome del controllo.
- Tipo del controllo.
- Automation ID.
- Bounding rectangle.
- Finestra proprietaria.
- Titolo dell'applicazione.

Puoi valutare librerie come `pywinauto` o altre soluzioni compatibili.

Usa queste informazioni per migliorare la comprensione visiva.

Quando l'accessibility tree non è disponibile o non restituisce informazioni sufficienti, utilizza computer vision e screenshot.

Deve esserci un meccanismo di fallback affidabile.

### 4.4 Area di analisi

Non inviare sempre uno screenshot completo.

Acquisisci una regione intorno al cursore, includendo il contesto necessario a identificare l'elemento.

La regione deve essere sufficientemente ampia da comprendere:
- L'elemento selezionato.
- Eventuali icone.
- Testi associati.
- Tooltip già presenti.
- Elementi circostanti necessari a comprenderne la funzione.

Prevedi la possibilità di analizzare l'intera schermata quando il contesto locale non basta.

### 4.5 Widget di spiegazione

Il widget deve avere almeno questi stati:

- IDLE.
- DETECTING.
- ANALYZING.
- EXPLAINING.
- ERROR.

Esempio grafico:

IDLE:
Una piccola icona Jarvis che segue il cursore.

DETECTING:
Indicatore discreto di rilevamento.

ANALYZING:
Animazione di caricamento.

EXPLAINING:
Una scheda con il nome dell'elemento e una spiegazione breve.

ERROR:
Indicazione che l'elemento non è stato riconosciuto.

La spiegazione deve essere leggibile e non deve coprire l'elemento che l'utente sta osservando.

### 4.6 Comandi vocali TEACH

Implementa:

- "Jarvis, attiva Teach Mode."
- "Jarvis, disattiva Teach Mode."
- "Jarvis, cosa fa questo pulsante?"
- "Jarvis, spiegami questo strumento."
- "Jarvis, cosa succede se clicco qui?"
- "Jarvis, dimmi a cosa serve questo elemento."
- "Jarvis, spiegami questo menu."
- "Jarvis, approfondisci."

Quando l'utente pone una domanda, utilizza come riferimento l'ultima posizione stabile del cursore, l'elemento riconosciuto e una nuova acquisizione aggiornata.

Non rispondere basandoti su un elemento precedentemente analizzato se il mouse si è già spostato altrove.

### 4.7 Modalità spiegazione automatica e manuale

Prevedi due modalità configurabili:

AUTO:
Il sistema spiega automaticamente gli elementi quando il cursore rimane fermo per il tempo configurato.

MANUAL:
Il sistema segue il cursore e identifica l'elemento, ma mostra la spiegazione soltanto quando l'utente la richiede vocalmente.

Entrambe devono essere utilizzabili.

---

# 5. APPLICATION AWARENESS — RICONOSCIMENTO AUTOMATICO DEL SOFTWARE

Questa è una delle funzionalità che voglio sviluppare con maggiore attenzione.

Jarvis non deve osservare soltanto pixel: deve capire quale applicazione sto utilizzando e adattare la propria comprensione.

Implementa un componente Application Awareness.

### 5.1 Riconoscimento delle applicazioni

Identifica l'applicazione attiva utilizzando, quando disponibili:

- Processo Windows.
- Executable name.
- Titolo della finestra.
- Finestra attiva.
- UI Automation.
- Contenuto visivo.

Il riconoscimento deve essere robusto e avere un livello di confidenza.

### 5.2 Profili applicativi iniziali

Crea profili specifici almeno per:

**Autodesk Fusion 360**
- Modellazione 3D.
- Sketch.
- Feature.
- Timeline.
- Browser dei componenti.
- Strumenti di modifica.
- Ambienti di lavoro.
- Comandi CAD.

**ANSYS Workbench / Fluent**
- Setup delle simulazioni.
- Geometry.
- Mesh.
- Boundary Conditions.
- Solver.
- Residuals.
- Convergence.
- Errori e warning.
- Risultati CFD.

**Visual Studio Code**
- Editor.
- Terminale.
- Explorer.
- Debugger.
- Errori.
- Estensioni.
- Codice sorgente.

**Google Chrome / Microsoft Edge**
- Schede.
- Navigazione.
- Moduli.
- Contenuti web.

**Microsoft Excel**
- Celle.
- Formule.
- Grafici.
- Tabelle.
- Errori.

**Visualizzatori PDF**
- Pagine.
- Testo.
- Tabelle.
- Formule.
- Contenuti documentali.

Prevedi anche un profilo GENERAL che funzioni con applicazioni non riconosciute.

### 5.3 Context-aware prompts

L'analisi dello schermo deve cambiare in relazione all'applicazione.

Esempio:

Se Jarvis rileva Fusion 360, deve adottare una prospettiva da assistente CAD.

Se rileva VS Code, deve adottare una prospettiva da programmatore.

Se rileva ANSYS, deve interpretare i pannelli in relazione alla simulazione ingegneristica.

Non basta cambiare il nome dell'applicazione nel prompt: implementa un sistema modulare di istruzioni applicative.

I profili devono poter essere modificati e ampliati senza riscrivere il motore centrale.

Non inventare funzioni o nomi dei pulsanti quando l'immagine non consente di identificarli con sicurezza.

### 5.4 Context Switching

Quando passo da Fusion 360 a VS Code, Jarvis deve aggiornare automaticamente il proprio contesto.

Quando ritorno a Fusion 360, deve riconoscere nuovamente l'applicazione.

Non deve confondere elementi appartenenti ad applicazioni diverse.

---

# 6. MULTIMODAL VISION ENGINE

Devi implementare un vero motore multimodale dedicato alla comprensione delle immagini.

Non utilizzare un semplice OCR come sostituto della computer vision.

L'OCR e la UI Automation sono strumenti complementari, non il motore principale della comprensione.

### 6.1 Vision Provider

Analizza gli SDK già installati nel progetto.

L'agente vocale utilizza già `google.beta.realtime.RealtimeModel`.

Non dare per scontato che l'interfaccia Realtime attuale supporti direttamente qualsiasi modalità di allegato immagini o richieste multimodali.

Verifica la documentazione e le API effettivamente disponibili nella versione installata.

Se possibile, riutilizza le infrastrutture Google già presenti.

Altrimenti, implementa un adapter separato per l'analisi visiva, utilizzando un modello Gemini effettivamente supportato.

Non modificare inutilmente il modello utilizzato per la comunicazione vocale.

Non inventare identificativi dei modelli.

Mantieni il provider configurabile.

### 6.2 Vision Architecture

Crea un'interfaccia astratta che consenta di utilizzare differenti provider.

Per esempio:

- Gemini Vision.
- Eventuale modello vision locale.
- Altri provider compatibili in futuro.

L'obiettivo è non legare tutto il sistema a un unico modello.

### 6.3 Structured Vision Results

Le risposte del motore visivo devono essere strutturate.

Prevedi una struttura dati coerente contenente:

- Application name.
- Window title.
- Screen description.
- Visible elements.
- Detected text.
- Cursor target.
- Element type.
- Element function.
- Error messages.
- Relevant context.
- Suggested explanations.
- Confidence.
- Uncertainties.

Utilizza modelli Pydantic o dataclass se coerenti con il progetto.

Il modello deve distinguere tra ciò che vede realmente e ciò che sta deducendo.

### 6.4 Prompt engineering

Crea prompt dedicati per:

- Analisi generale della schermata.
- Analisi di una regione.
- Identificazione di un pulsante.
- Spiegazione di un elemento.
- Interpretazione di messaggi di errore.
- Comprensione del contesto applicativo.
- Analisi del codice visibile.
- Analisi di documenti.

Le risposte devono essere concise quando si tratta di semplici domande e approfondite quando richiesto.

---

# 7. INTEGRAZIONE CON IL JARVIS VOCALE

Questa parte è fondamentale.

WATCH e TEACH non devono funzionare come programmi indipendenti.

Voglio comandarli direttamente attraverso la voce, utilizzando l'infrastruttura vocale già presente.

Integra le nuove funzioni con i `@function_tool()` in `local_voice_ai/agent.py`.

Crea tool semanticamente chiari, ad esempio:

- `get_screen_context`
- `analyze_current_screen`
- `explain_cursor_target`
- `get_active_application`
- `get_cursor_context`
- `enable_screen_watch`
- `disable_screen_watch`
- `enable_teach_mode`
- `disable_teach_mode`
- `get_visual_system_status`

Adatta i nomi all'architettura effettiva.

Non registrare funzioni duplicate.

### Comportamento richiesto

Utente:
"Jarvis, cosa sto guardando?"

Jarvis:
Richiama `analyze_current_screen`, riceve l'analisi e risponde vocalmente.

Utente:
"Jarvis, attiva Watch Mode."

Jarvis:
Attiva il sistema e conferma.

Utente:
"Jarvis, spiegami questo pulsante."

Jarvis:
Richiama `explain_cursor_target` utilizzando il contesto corrente del cursore.

Utente:
"Jarvis, disattiva Teach Mode."

Jarvis:
Disattiva il widget e il sistema di hover.

### Gestione delle chiamate

Il sistema visuale non deve bloccare il loop realtime dell'agente.

Le acquisizioni, le elaborazioni di immagini e le richieste ai provider devono avvenire in modo asincrono o in worker dedicati, secondo le API effettivamente supportate.

Implementa:
- Timeout.
- Cancellation.
- Gestione degli errori.
- Evitamento delle richieste duplicate.
- Gestione delle richieste concorrenti.
- Protezione contro risultati obsoleti.

Un'analisi visiva richiesta dall'utente deve avere priorità rispetto a un'analisi automatica di WATCH.

Quando un'analisi precedente è ancora in corso e l'utente cambia target, non mostrare una spiegazione relativa a un elemento precedente come se fosse quello corrente.

### Personalità e comunicazione

Jarvis deve parlare sempre in italiano.

Deve essere naturale, diretto e contestuale.

Non deve dire di aver osservato o analizzato qualcosa se l'operazione non è riuscita.

---

# 8. INTERFACCIA E CONTROLLI

Implementa un sistema grafico minimale per gestire le nuove modalità.

Voglio almeno:

- Indicatore WATCH attivo/disattivo.
- Indicatore TEACH attivo/disattivo.
- Widget flottante.
- Stato dell'ultima analisi.
- Stato del provider AI.
- Possibilità di sospendere l'osservazione.
- Possibilità di riattivarla.
- Possibilità di chiudere il widget.

Prevedi scorciatoie da tastiera configurabili.

Il sistema deve avere un comportamento grafico discreto, moderno e non invasivo.

Non creare una seconda applicazione completa se il progetto possiede già una GUI o un sistema di gestione dell'interfaccia.

Integra le nuove funzionalità nell'interfaccia esistente, se tecnicamente possibile.

---

# 9. PRESTAZIONI E OTTIMIZZAZIONE

La comprensione continua dello schermo può essere onerosa.

Devi progettare un sistema efficiente.

Requisiti:

- Non saturare CPU e RAM.
- Evitare richieste AI inutili.
- Ridimensionare immagini prima dell'invio.
- Utilizzare JPEG quando appropriato.
- Implementare caching.
- Implementare deduplicazione.
- Separare cattura e inferenza.
- Utilizzare code con dimensioni limitate.
- Scartare frame ormai obsoleti.
- Non accumulare screenshot in memoria indefinitamente.
- Gestire correttamente lo shutdown.

Prevedi configurazioni quali:

`JARVIS_WATCH_ENABLED`
`JARVIS_WATCH_INTERVAL`
`JARVIS_WATCH_CHANGE_THRESHOLD`
`JARVIS_WATCH_ANALYSIS_COOLDOWN`
`JARVIS_TEACH_ENABLED`
`JARVIS_TEACH_DWELL_MS`
`JARVIS_TEACH_REGION_SIZE`
`JARVIS_VISION_PROVIDER`
`JARVIS_VISION_MODEL`
`JARVIS_VISION_TIMEOUT`
`JARVIS_SCREEN_IMAGE_QUALITY`

Puoi modificare i nomi se esiste già una convenzione nel progetto.

Non aggiungere segreti o API key direttamente nei file sorgente.

Non rendere obbligatorie nuove API key se è possibile utilizzare in sicurezza le credenziali già configurate.

---

# 10. PRIVACY E SICUREZZA

Il sistema osserva contenuti personali sul desktop: la privacy deve essere progettata fin dall'inizio.

Implementa:

- WATCH disattivato per impostazione iniziale, salvo scelta esplicita dell'utente.
- Indicatore visibile quando la cattura è attiva.
- Possibilità di arrestare immediatamente ogni acquisizione.
- Nessuna registrazione permanente degli screenshot per impostazione predefinita.
- Nessun salvataggio automatico delle immagini personali nei log.
- Log tecnici privi del contenuto sensibile delle schermate.
- Nessuna acquisizione durante la schermata di blocco.
- Nessun tentativo di accedere alla Secure Desktop o bypassare UAC.
- Esclusione o redazione, dove possibile, di password e campi sensibili.
- Evitare l'invio di contenuti sensibili al provider AI.
- Nessuna lettura automatica degli appunti in questa milestone.

Quando viene utilizzato un provider cloud, rendi chiaro che le immagini vengono trasmesse al provider per l'analisi.

Non dichiarare una redazione completa e infallibile dei dati sensibili: documenta i limiti delle protezioni adottate.

Il widget deve essere sempre disattivabile.

---

# 11. ORGANIZZAZIONE DEL CODICE

Organizza il nuovo sistema in moduli indipendenti e facilmente estendibili.

Valuta una struttura simile:

`local_voice_ai/desktop/`

- `capture.py`
- `watcher.py`
- `vision.py`
- `vision_provider.py`
- `application_detector.py`
- `cursor_tracker.py`
- `teach_mode.py`
- `overlay.py`
- `context_manager.py`
- `profiles.py`
- `models.py`
- `privacy.py`
- `exceptions.py`

La struttura è indicativa.

Prima verifica dove collocare correttamente i moduli nell'architettura esistente.

Evita un unico file enorme con tutte le funzionalità.

Definisci interfacce chiare tra:
- Desktop capture.
- Application awareness.
- Visual inference.
- Watch engine.
- Teach engine.
- Overlay.
- Agent integration.

Mantieni il codice tipizzato, documentato e testabile.

---

# 12. TEST E VERIFICHE OBBLIGATORIE

Crea test automatici per:

### Desktop Capture
- Acquisizione dello schermo.
- Acquisizione di una regione.
- Supporto multi-monitor.
- Gestione degli errori.
- Screenshot non disponibili.

### WATCH
- Attivazione.
- Disattivazione.
- Pausa.
- Change detection.
- Aggiornamento del contesto.
- Deduplicazione delle analisi.
- Gestione delle richieste concorrenti.

### TEACH
- Rilevamento del cursore.
- Hover dwell.
- Debounce.
- Cambio di elemento.
- Cancellazione delle richieste obsolete.
- Posizionamento del widget.
- Click-through.
- Gestione dei bordi del monitor.

### Application Awareness
- Riconoscimento dell'applicazione.
- Cambio applicazione.
- Fallback GENERAL.
- Profili specifici.

### AI Integration
- Risposte strutturate.
- Errori del provider.
- Timeout.
- Parsing delle risposte.
- Gestione dell'incertezza.
- Corretto funzionamento dei function tools.

Utilizza mock per le richieste AI durante i test automatici.

Aggiungi test manuali reali su Windows per verificare le funzionalità che non possono essere simulate.

Non dichiarare superato un test non eseguito.

---

# 13. SCENARI DI ACCETTAZIONE REALI

Questi scenari devono essere verificati concretamente.

### TEST A — Analisi generale

1. Avvio Jarvis.
2. Apertura di Fusion 360.
3. Comando: "Jarvis, cosa sto guardando?"
4. Acquisizione dello schermo.
5. Identificazione dell'applicazione.
6. Analisi e risposta vocale.

### TEST B — Teach Mode

1. Attivazione di Teach Mode.
2. Comparsa del widget.
3. Movimento del mouse.
4. Permanenza sopra un pulsante.
5. Riconoscimento del pulsante.
6. Visualizzazione della spiegazione.
7. Richiesta vocale di approfondimento.

### TEST C — Analisi ANSYS

1. Apertura di ANSYS Fluent.
2. Comparsa di un messaggio di errore.
3. Comando: "Jarvis, spiegami questo errore."
4. Riconoscimento del testo.
5. Spiegazione contestualizzata.

### TEST D — Context Switching

1. Apertura di Fusion 360.
2. Riconoscimento del profilo CAD.
3. Apertura di VS Code.
4. Passaggio al profilo di programmazione.
5. Richiesta di spiegazione di un elemento.
6. Verifica che il contesto precedente non venga utilizzato erroneamente.

### TEST E — Utilizzo simultaneo

1. Jarvis è in modalità vocale.
2. WATCH è attivo.
3. TEACH è attivo.
4. L'utente continua a utilizzare normalmente il PC.
5. L'utente formula una domanda.
6. Jarvis risponde senza bloccare il sistema audio o le applicazioni.

---

# 14. FUTURE-PROOFING

Questa è la prima milestone di un sistema più ampio.

Non implementare adesso tutte le funzionalità future, ma progetta il codice affinché possa essere ampliato.

In futuro voglio poter introdurre:

- Computer Use basato sulla visione.
- Identificazione degli elementi cliccabili.
- Interazione autonoma con applicazioni.
- Analisi approfondita del codice.
- Assistenza CAD.
- Assistenza CFD.
- Tutor universitario visuale.
- Analisi documentale.
- Memoria visiva delle sessioni.
- Riconoscimento di workflow.
- Sistema di apprendimento delle applicazioni.
- Profili personalizzati per software specifici.

Non implementare queste capacità prematuramente e non introdurre dipendenze inutili.

La base architetturale deve però permetterne l'integrazione.

---

# 15. MODALITÀ DI ESECUZIONE DEL TASK

Procedi autonomamente.

Non fermarti a una spiegazione teorica.

Non chiedermi di scegliere tecnologie o configurazioni che puoi valutare direttamente analizzando il progetto.

Non riscrivere il progetto da zero.

Non eliminare funzionalità esistenti.

Non modificare il sistema browser funzionante, salvo le integrazioni strettamente necessarie.

Prima di intervenire, controlla lo stato Git e conserva tutte le modifiche esistenti.

Procedi in questo ordine:

**FASE 1 — AUDIT**
- Analizza l'architettura.
- Individua i componenti da riutilizzare.
- Definisci il percorso dei dati tra Windows, IPC, Docker e agente vocale.

**FASE 2 — CORE VISUAL ENGINE**
- Implementa screen capture.
- Implementa application detection.
- Implementa vision provider.
- Implementa il contesto visivo.

**FASE 3 — WATCH MODE**
- Implementa osservazione.
- Implementa change detection.
- Implementa analisi intelligente.
- Implementa i comandi vocali.

**FASE 4 — TEACH MODE**
- Implementa cursor tracking.
- Implementa hover detection.
- Implementa overlay.
- Implementa spiegazioni contestuali.

**FASE 5 — APPLICATION AWARENESS**
- Implementa i profili applicativi.
- Implementa il context switching.
- Verifica Fusion 360, ANSYS e VS Code.

**FASE 6 — INTEGRAZIONE VOCALE**
- Registra i function tools.
- Aggiorna il comportamento del modello.
- Verifica le chiamate effettive.
- Testa le risposte vocali.

**FASE 7 — OTTIMIZZAZIONE E TEST**
- Esegui i test.
- Risolvi i problemi.
- Controlla CPU, RAM e latenza.
- Verifica l'assenza di interferenze con il browser e l'agente vocale.

**FASE 8 — DOCUMENTAZIONE**
Aggiorna README, configurazioni e script di avvio.

Al termine, forniscimi:

1. Architettura implementata.
2. Elenco dei file creati.
3. Elenco dei file modificati.
4. Dipendenze aggiunte.
5. Nuove variabili d'ambiente.
6. Test effettivamente superati.
7. Eventuali problemi ancora presenti.
8. Istruzioni precise per avviare e utilizzare WATCH e TEACH.

Se una funzionalità non può essere completata a causa di un limite concreto dell'ambiente, implementa tutto ciò che è possibile e spiega chiaramente il limite.

---

# RISULTATO FINALE ATTESO

Voglio poter accendere il computer, avviare Jarvis, aprire qualsiasi applicazione e parlare con lui.

Voglio che Jarvis possa guardare il mio desktop, capire cosa sto facendo, riconoscere il software utilizzato e spiegarmi gli elementi che vedo.

Voglio un piccolo assistente grafico che segua il mio cursore e possa spiegarmi qualsiasi strumento o elemento dell'interfaccia.

Voglio che tutto questo funzioni insieme alla conversazione vocale già esistente.

**Non sto costruendo un chatbot con accesso agli screenshot. Sto costruendo un assistente AI con percezione visiva del proprio ambiente operativo.**

La qualità dell'integrazione, la stabilità, la latenza e la comprensione contestuale sono più importanti della quantità di funzionalità aggiunte.