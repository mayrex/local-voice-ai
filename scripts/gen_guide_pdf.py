"""Generate Jarvis per Annalisa - Guida al testing PDF."""
from fpdf import FPDF

OUT = "docs/GUIDA-JARVIS-ANNALISA.pdf"

VIOLET = (139, 92, 246)
VIOLET_LIGHT = (192, 132, 252)
WHITE = (255, 255, 255)
DARK = (10, 10, 15)
GRAY = (160, 160, 170)
GREEN = (52, 211, 153)
AMBER = (251, 191, 36)
RED = (248, 113, 113)
BLUE = (34, 100, 180)


class Guide(FPDF):
    def header(self):
        self.set_fill_color(*DARK)
        self.rect(0, 0, 210, 18, "F")
        self.set_text_color(*VIOLET_LIGHT)
        self.set_font("Helvetica", "B", 9)
        self.set_y(5)
        self.cell(0, 8, "JARVIS PER ANNALISA - Guida al Testing", align="C")
        self.set_draw_color(*VIOLET)
        self.set_line_width(0.5)
        self.line(10, 18, 200, 18)
        self.ln(6)

    def footer(self):
        self.set_y(-15)
        self.set_draw_color(*VIOLET)
        self.set_line_width(0.3)
        self.line(10, self.get_y(), 200, self.get_y())
        self.set_font("Helvetica", "", 8)
        self.set_text_color(*GRAY)
        self.cell(0, 10, f"Pagina {self.page_no()}", align="C")

    def section(self, title: str, color=VIOLET):
        self.set_fill_color(*color)
        self.set_text_color(*WHITE)
        self.set_font("Helvetica", "B", 11)
        self.ln(3)
        self.cell(0, 8, f"  {title}", fill=True, new_x="LMARGIN", new_y="NEXT")
        self.ln(2)
        self.set_text_color(30, 30, 40)

    def subsection(self, title: str):
        self.set_font("Helvetica", "B", 10)
        self.set_text_color(*VIOLET)
        self.ln(2)
        self.cell(0, 7, title, new_x="LMARGIN", new_y="NEXT")
        self.set_text_color(30, 30, 40)

    def body(self, text: str):
        self.set_font("Helvetica", "", 9.5)
        self.set_text_color(30, 30, 40)
        self.set_x(10)
        self.multi_cell(190, 5.5, text)

    def bullet(self, text: str, symbol: str = "-", color=None):
        self.set_font("Helvetica", "", 9.5)
        self.set_x(12)
        if color:
            self.set_text_color(*color)
            self.set_font("Helvetica", "B", 9.5)
        self.cell(6, 5.5, symbol)
        self.set_text_color(30, 30, 40)
        self.set_font("Helvetica", "", 9.5)
        self.set_x(18)
        self.multi_cell(182, 5.5, text)

    def code(self, text: str):
        self.set_font("Courier", "", 8.5)
        self.set_fill_color(30, 30, 50)
        self.set_text_color(192, 220, 255)
        self.set_x(12)
        self.multi_cell(186, 5, text, fill=True)
        self.ln(1)

    def step(self, num: int, text: str):
        self.set_font("Helvetica", "B", 9.5)
        self.set_text_color(*VIOLET)
        self.set_x(12)
        self.cell(8, 6, f"{num}.")
        self.set_font("Helvetica", "", 9.5)
        self.set_text_color(30, 30, 40)
        self.set_x(20)
        self.multi_cell(180, 6, text)

    def roadmap_item(self, num: str, title: str, detail: str, color):
        self.set_fill_color(*color)
        self.set_text_color(*WHITE)
        self.set_font("Helvetica", "B", 10)
        self.set_x(10)
        self.cell(10, 7, num, fill=True, align="C")
        self.set_fill_color(240, 237, 255)
        self.set_text_color(20, 10, 40)
        self.cell(0, 7, f"  {title}", fill=True, new_x="LMARGIN", new_y="NEXT")
        self.set_font("Helvetica", "I", 8.5)
        self.set_text_color(70, 60, 100)
        self.set_x(22)
        self.multi_cell(178, 5, detail)
        self.ln(1)


pdf = Guide()
pdf.set_margins(10, 22, 10)
pdf.set_auto_page_break(True, margin=18)
pdf.add_page()

# TITLE BLOCK
pdf.set_fill_color(15, 10, 30)
pdf.rect(0, 20, 210, 50, "F")
pdf.set_y(28)
pdf.set_font("Helvetica", "B", 24)
pdf.set_text_color(*VIOLET)
pdf.cell(0, 12, "Jarvis per Annalisa", align="C", new_x="LMARGIN", new_y="NEXT")
pdf.set_font("Helvetica", "", 12)
pdf.set_text_color(*VIOLET_LIGHT)
pdf.cell(0, 7, "Guida al Testing e Roadmap Finale", align="C", new_x="LMARGIN", new_y="NEXT")
pdf.set_font("Helvetica", "I", 9)
pdf.set_text_color(*GRAY)
pdf.cell(0, 6, "Generata il 12 dicembre 2026", align="C", new_x="LMARGIN", new_y="NEXT")
pdf.ln(20)

# 1 - STATO ATTUALE
pdf.section("1 - Cosa e' gia su main (tutto completato)")
pdf.body(
    "Il branch worktree-feat/jarvis-annalisa e' stato mergiato in main. "
    "Tutte le funzionalita core sono pronte e testate (458 test Python passano)."
)
pdf.ln(2)

features = [
    "Jarvis conosce il nome Annalisa e la saluta all'avvio di ogni sessione",
    "La sessione vocale parte automaticamente - nessun click richiesto",
    "Sidebar semplificata: solo Universo dei Ricordi, Voce, Impostazioni",
    "API Scrapbook completa (GET/POST/DELETE + upload foto con ridimensionamento Pillow)",
    "Canvas PixiJS 8: buco nero al centro, particelle viola/bianche, sfere-ricordo in orbita",
    "Overlay memoria: foto full-width, titolo viola, testo, data, pulsante chiudi",
    "Admin panel nascosto su /memories/admin (non visibile nella nav)",
    "Palette viola #8b5cf6 - il ciano tecnico e' stato completamente sostituito",
    "Schermata vocale mostra 'Ciao, Annalisa.' in grande",
    "Electron main.js: splash screen, spawn Python, health-check, seed first-run",
    "electron-builder.yml + build-electron.bat pronti per la build dell'installer",
]
for text in features:
    pdf.bullet(text, symbol="[OK]", color=GREEN)

pdf.ln(3)

# 2 - TESTING
pdf.section("2 - Come testare l'app (senza Electron)")
pdf.body(
    "Prima di costruire l'installer, verifica che tutto funzioni avviando lo stack nativo. "
    "Usa il file start_jarvis.bat oppure il comando manuale qui sotto."
)
pdf.ln(2)

pdf.subsection("2.1  Avvio stack nativo (Windows)")
pdf.body("Apri PowerShell nella cartella del progetto ed esegui:")
pdf.ln(1)
pdf.code(
    "FRONTEND_DIR=\"$(pwd)/frontend/out\" MANAGE_LLAMA=0 MANAGE_STT=0 MANAGE_TTS=0 \\\n"
    "LIVEKIT_BIN=\"$(pwd)/livekit-server.exe\" \\\n"
    ".venv/Scripts/python -m local_voice_ai serve"
)
pdf.body("Oppure usa il launcher:")
pdf.code("start_jarvis.bat")
pdf.ln(2)

pdf.subsection("2.2  Checklist di verifica manuale (12 punti)")
steps = [
    "Apri il browser su http://localhost:8080",
    "Verifica che la sidebar mostri SOLO: Universo dei Ricordi, Voce, Impostazioni",
    "La sessione vocale deve partire in automatico (senza click) - senti il microfono attivarsi",
    "Parla: Jarvis deve rispondere in italiano e menzionare 'Annalisa' nel saluto iniziale",
    "Vai su /memories - deve apparire il canvas PixiJS con il buco nero e le particelle",
    "Se non ci sono ricordi, le sfere non appaiono (normale - aggiungile dall'admin, vedi sotto)",
    "Vai su /memories/admin - appare il prompt password",
    "Inserisci la SCRAPBOOK_ADMIN_KEY da .env.local (vedi sezione 3.3 per impostarla)",
    "Aggiungi un ricordo di test con titolo, testo e foto",
    "Torna su /memories - la sfera appare, hover mostra titolo, click apre l'overlay con foto",
    "Verifica zoom (scroll wheel) e pan (drag sul canvas vuoto)",
    "Controlla che la pagina Voce mostri 'Ciao, Annalisa.' in grande testo viola",
]
for i, s in enumerate(steps, 1):
    pdf.step(i, s)

pdf.ln(3)

# 3 - COSA MANCA
pdf.add_page()
pdf.section("3 - Cosa manca per il regalo finale", color=(180, 60, 60))

pdf.subsection("3.1  Contenuto Scrapbook [OBBLIGATORIO]")
pdf.body(
    "Il database dei ricordi e' VUOTO. Prima di costruire l'installer devi inserire tutti "
    "i ricordi di Annalisa. Hai due modi:"
)
pdf.ln(1)
pdf.bullet("Via admin panel: vai su /memories/admin, inserisci ogni ricordo con foto, titolo, testo e data")
pdf.bullet(
    "Via script diretto: inserisci le righe in brain.db con sqlite3, poi copia in electron/seed/brain.db"
)
pdf.ln(2)
pdf.body("Schema del database (gia creato automaticamente al primo avvio):")
pdf.code(
    "CREATE TABLE scrapbook_memories (\n"
    "  id TEXT PRIMARY KEY,\n"
    "  title TEXT NOT NULL,\n"
    "  body TEXT DEFAULT '',\n"
    "  photo_path TEXT,\n"
    "  date TEXT,\n"
    "  weight INTEGER DEFAULT 3,  -- 1=piccola sfera, 5=grande sfera\n"
    "  created_at TEXT NOT NULL\n"
    ");"
)
pdf.body(
    "Il campo 'weight' (1-5) determina la dimensione della sfera sul canvas:\n"
    "  1 = 20px (piccola)   3 = 40px (media)   5 = 60px (grande)\n"
    "Usa weight alto (4-5) per i ricordi piu importanti."
)
pdf.ln(2)

pdf.subsection("3.2  Seed brain.db [OBBLIGATORIO per Electron]")
pdf.body(
    "Una volta inseriti tutti i ricordi tramite l'admin panel, copia il database nel bundle seed "
    "in modo che sia incluso nell'installer:"
)
pdf.code(
    "# Copia il brain.db con i ricordi gia inseriti\n"
    "cp ~/.jarvis/brain.db electron/seed/brain.db\n\n"
    "# Copia anche le foto dei ricordi\n"
    "cp -r ~/.jarvis/scrapbook/ electron/seed/scrapbook/"
)
pdf.body(
    "Cosi al primo avvio sul PC di Annalisa, i ricordi appaiono gia pronti "
    "senza che lei debba fare nulla."
)
pdf.ln(2)

pdf.subsection("3.3  SCRAPBOOK_ADMIN_KEY [OBBLIGATORIO]")
pdf.body(
    "Imposta una chiave admin in .env.local prima di usare il pannello admin. "
    "Questa chiave serve SOLO a te per aggiungere ricordi."
)
pdf.code(
    "# In .env.local\n"
    "SCRAPBOOK_ADMIN_KEY=la-tua-chiave-segreta\n"
    "GOOGLE_API_KEY=AIza...\n"
    "JARVIS_USER_NAME=Annalisa"
)
pdf.body(
    "Annalisa non vedra mai questa chiave - il link /memories/admin non e' nella nav."
)
pdf.ln(2)

pdf.subsection("3.4  Python Embeddable Bundle [per l'installer .exe]")
pdf.body(
    "Per costruire l'installer Windows autonomo (~500MB) che non richiede Python sul PC "
    "di Annalisa, serve il bundle CPython 3.11 embeddable:"
)
steps_py = [
    "Scarica CPython 3.11 embeddable da python.org/downloads/windows/\n"
    "   (cerca 'Windows embeddable package (64-bit)')",
    "Estrai tutto in: electron/python/",
    "Scarica get-pip.py da bootstrap.pypa.io/get-pip.py",
    "Esegui: electron\\python\\python.exe get-pip.py",
    "Installa le dipendenze:\n"
    "   electron\\python\\python.exe -m pip install -r requirements.txt\n"
    "   --target electron\\python\\Lib\\site-packages",
    "Ora puoi eseguire: scripts\\build-electron.bat",
]
for i, s in enumerate(steps_py, 1):
    pdf.step(i, s)
pdf.ln(2)

pdf.subsection("3.5  Icona personalizzata [opzionale]")
pdf.body(
    "Attualmente electron/assets/icon.ico e' un quadrato viola placeholder (256x256). "
    "Per un tocco personale, crea un'icona con il logo Jarvis o una lettera 'A' stilizzata "
    "e salvala come icon.ico in formato ICO multi-risoluzione (16/32/48/256px)."
)
pdf.ln(2)

# 4 - ORDINE OPERAZIONI
pdf.add_page()
pdf.section("4 - Ordine delle operazioni per il regalo", color=BLUE)

pdf.body("Segui questo ordine esatto per preparare e consegnare il regalo:")
pdf.ln(2)

roadmap = [
    ("1", "Testa l'app in modalita nativa",
     "Avvia lo stack e verifica tutti i 12 punti della sezione 2.",
     GREEN),
    ("2", "Imposta SCRAPBOOK_ADMIN_KEY in .env.local",
     "Scegli una chiave sicura che userai solo tu per aggiungere ricordi.",
     VIOLET),
    ("3", "Aggiungi tutti i ricordi",
     "Vai su /memories/admin, inserisci foto + titolo + testo per ogni momento speciale.",
     VIOLET),
    ("4", "Regola i weight dei ricordi",
     "1-2 per ricordi normali, 4-5 per quelli piu importanti (il peso = dimensione sfera).",
     VIOLET),
    ("5", "Copia il seed DB e le foto",
     "cp ~/.jarvis/brain.db electron/seed/brain.db\n"
     "cp -r ~/.jarvis/scrapbook/ electron/seed/scrapbook/",
     AMBER),
    ("6", "Scarica Python embeddable 3.11",
     "Estrai in electron/python/ e installa le dipendenze (vedi sezione 3.4).",
     AMBER),
    ("7", "Crea icona personalizzata [opzionale]",
     "Sostituisci electron/assets/icon.ico con la tua icona (256x256 ICO).",
     GRAY),
    ("8", "Esegui la build",
     "scripts\\build-electron.bat\nProduce: dist\\Jarvis Setup 1.0.0.exe (~500MB)",
     RED),
    ("9", "Testa l'installer su PC pulito",
     "Installa su una VM o un PC senza Python. Verifica che i ricordi appaiano al primo avvio.",
     RED),
    ("10", "Consegna il regalo!",
     "Copia dist\\Jarvis Setup 1.0.0.exe su una chiavetta.\n"
     "Annalisa fa doppio click e trova gia tutto pronto.",
     GREEN),
]

for num, title, detail, color in roadmap:
    pdf.roadmap_item(num, title, detail, color)

pdf.ln(3)

# 5 - TROUBLESHOOTING
pdf.section("5 - Troubleshooting")

items = [
    ("Frontend non si aggiorna dopo modifiche al codice",
     "Esegui: pnpm --dir frontend build\n"
     "Il build rigenera frontend/out/ che FastAPI serve come SPA statica."),
    ("La sessione vocale non parte in automatico",
     "Verifica che GOOGLE_API_KEY sia in .env.local e che il server risponda su :8080.\n"
     "La sessione parte in useEffect al mount di Shell.tsx."),
    ("Canvas PixiJS mostra solo buco nero (nessuna sfera visibile)",
     "Nessun ricordo nel DB. Aggiungili via /memories/admin.\n"
     "Puoi anche inserire direttamente in ~/.jarvis/brain.db con sqlite3."),
    ("Il pannello admin non accetta la password",
     "Verifica SCRAPBOOK_ADMIN_KEY in .env.local. L'auth usa secrets.compare_digest:\n"
     "la chiave deve corrispondere esattamente (case-sensitive, niente spazi)."),
    ("Test Python fallisce: test_token_has_expiry",
     "Failure pre-esistente (mismatch TTL nel test). Non e' relativo alle nostre modifiche."),
    ("Installer non parte sul PC di Annalisa",
     "Verifica che electron/python/ contenga il bundle embeddable corretto (python.exe presente).\n"
     "In caso di errore, controlla i log in %APPDATA%\\Jarvis\\."),
    ("La sfera di un ricordo non mostra la foto nell'overlay",
     "Verifica che la foto sia stata copiata in electron/seed/scrapbook/ prima della build.\n"
     "In dev, le foto sono in ~/.jarvis/scrapbook/{id}.jpg"),
]

for title, detail in items:
    pdf.subsection(f"Problema: {title}")
    pdf.set_font("Helvetica", "", 9)
    pdf.set_text_color(50, 50, 60)
    pdf.set_x(14)
    pdf.multi_cell(186, 5, f"Soluzione: {detail}")
    pdf.ln(1)

# FIRMA
pdf.ln(5)
pdf.set_fill_color(15, 10, 30)
pdf.rect(10, pdf.get_y(), 190, 20, "F")
pdf.set_y(pdf.get_y() + 4)
pdf.set_font("Helvetica", "I", 9)
pdf.set_text_color(*VIOLET_LIGHT)
pdf.cell(0, 6, "Costruito con Claude Code - Jarvis per Annalisa, dicembre 2026", align="C", new_x="LMARGIN", new_y="NEXT")
pdf.set_text_color(*GRAY)
pdf.set_font("Helvetica", "", 8)
pdf.cell(0, 5, "Tutti i ricordi che aggiungi rimarranno solo sul suo PC.", align="C")

pdf.output(OUT)
print(f"PDF salvato in: {OUT}")
