"""Application-specific vision profiles for the Jarvis desktop system.

Each profile provides context-aware prompts and vocabulary to help the
vision model give better answers for a specific application.
"""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class AppProfile:
    key: str
    display_name: str
    domain: str                    # e.g. "CAD", "CFD", "IDE", "browser"
    screen_context: str            # Added to full-screen analysis prompts
    element_context: str           # Added to element/cursor prompts
    known_ui_areas: list[str]      # Known panels/toolbars for context
    known_error_patterns: list[str]  # Phrases that indicate errors/warnings
    language_hints: list[str]      # Domain vocabulary


_PROFILES: dict[str, AppProfile] = {
    "general": AppProfile(
        key="general",
        display_name="Applicazione generica",
        domain="general",
        screen_context=(
            "Analizza questa schermata del desktop Windows. "
            "Identifica l'applicazione in primo piano, gli elementi dell'interfaccia visibili "
            "e il contesto di utilizzo corrente."
        ),
        element_context=(
            "Identifica l'elemento dell'interfaccia su cui si trova il cursore. "
            "Descrivi la sua funzione nell'applicazione corrente."
        ),
        known_ui_areas=["barra del titolo", "menu", "barra degli strumenti", "area di lavoro", "barra di stato"],
        known_error_patterns=["error", "errore", "warning", "avviso", "failed", "exception", "crash"],
        language_hints=[],
    ),

    "fusion360": AppProfile(
        key="fusion360",
        display_name="Autodesk Fusion 360",
        domain="CAD/CAM",
        screen_context=(
            "Questa è una schermata di Autodesk Fusion 360, un software di modellazione CAD/CAM 3D. "
            "Identifica: l'ambiente di lavoro attivo (Design, Simulation, CAM, ecc.), "
            "gli oggetti nel viewport 3D, il browser dei componenti a sinistra, "
            "gli strumenti nella toolbar superiore, la timeline in basso, "
            "eventuali sketch, feature o operazioni visibili."
        ),
        element_context=(
            "Questo elemento appartiene ad Autodesk Fusion 360. "
            "Identifica se è: uno strumento di modellazione (extrude, revolve, fillet, chamfer, ecc.), "
            "un'icona di navigazione, un elemento del browser dei componenti, "
            "un controllo della timeline, o un pannello delle proprietà. "
            "Spiega la sua funzione nel contesto CAD/CAM."
        ),
        known_ui_areas=[
            "viewport 3D", "browser dei componenti", "toolbar", "timeline",
            "pannello dei parametri", "sketch", "features", "origine",
            "barra di navigazione", "ViewCube",
        ],
        known_error_patterns=[
            "failed", "error", "warning", "sketch not closed",
            "interference detected", "can't compute", "degenerate",
        ],
        language_hints=[
            "sketch", "extrude", "revolve", "fillet", "chamfer", "loft",
            "sweep", "shell", "mirror", "pattern", "assembly", "joint",
            "simulation", "CAM", "toolpath", "mesh", "surface", "solid",
        ],
    ),

    "ansys": AppProfile(
        key="ansys",
        display_name="ANSYS",
        domain="CFD/FEA",
        screen_context=(
            "Questa è una schermata di ANSYS (Workbench o Fluent), software per simulazioni ingegneristiche "
            "(analisi agli elementi finiti FEA, fluidodinamica CFD). "
            "Identifica: il modulo attivo (Geometry, Mesh, Setup, Solution, Results), "
            "gli alberi di setup visibili, i parametri di simulazione, "
            "i residui o grafici di convergenza, messaggi di errore o warning nel log."
        ),
        element_context=(
            "Questo elemento appartiene ad ANSYS. "
            "Identifica se è: un parametro di boundary condition, un controllo del solver, "
            "un'impostazione della mesh, un controllo del materiale, un risultato post-processing. "
            "Spiega la sua funzione nel contesto della simulazione ingegneristica."
        ),
        known_ui_areas=[
            "outline tree", "detail view", "graphics window", "console",
            "solution information", "residuals monitor", "boundary conditions",
            "mesh statistics", "material properties",
        ],
        known_error_patterns=[
            "error", "warning", "diverged", "failed to converge",
            "negative volume", "floating point exception", "license error",
            "mesh quality", "skewness", "aspect ratio",
        ],
        language_hints=[
            "mesh", "boundary condition", "solver", "residuals", "convergence",
            "Reynolds number", "turbulence", "k-epsilon", "k-omega",
            "inlet", "outlet", "wall", "symmetry", "pressure", "velocity",
            "temperature", "heat transfer", "material", "domain",
        ],
    ),

    "vscode": AppProfile(
        key="vscode",
        display_name="Visual Studio Code",
        domain="IDE",
        screen_context=(
            "Questa è una schermata di un editor di codice (Visual Studio Code o simile). "
            "Identifica: il file aperto e il linguaggio di programmazione, "
            "eventuali errori o warning evidenziati (sottolineature rosse/gialle), "
            "il pannello dei problemi, il terminale integrato se visibile, "
            "l'explorer dei file a sinistra, il debugger se attivo."
        ),
        element_context=(
            "Questo elemento appartiene a un IDE/editor di codice. "
            "Identifica se è: un'icona dell'activity bar, un pulsante della toolbar, "
            "un'impostazione del debugger, un'estensione, o un elemento dell'explorer. "
            "Spiega la sua funzione nello sviluppo software."
        ),
        known_ui_areas=[
            "activity bar", "sidebar", "editor", "panel", "terminal",
            "status bar", "command palette", "problems panel", "debugger",
            "source control", "extensions",
        ],
        known_error_patterns=[
            "error", "warning", "cannot find module", "undefined", "null",
            "syntax error", "type error", "import error", "traceback",
        ],
        language_hints=[
            "function", "class", "variable", "import", "debugger", "breakpoint",
            "lint", "format", "refactor", "commit", "branch", "merge",
        ],
    ),

    "browser": AppProfile(
        key="browser",
        display_name="Browser web",
        domain="browser",
        screen_context=(
            "Questa è una schermata di un browser web. "
            "Identifica: l'URL corrente, il titolo della pagina, "
            "il contenuto principale visibile, eventuali form, pulsanti o link importanti, "
            "messaggi di errore del browser o della pagina web."
        ),
        element_context=(
            "Questo elemento appartiene a un browser web. "
            "Identifica se è: un link, un pulsante, un campo di input, "
            "un'icona della toolbar del browser, o un elemento della pagina web. "
            "Spiega la sua funzione."
        ),
        known_ui_areas=["barra degli indirizzi", "schede", "toolbar", "pagina web", "pannello sviluppatori"],
        known_error_patterns=["404", "403", "500", "error", "not found", "connection refused", "ssl"],
        language_hints=["url", "link", "form", "button", "input", "scroll"],
    ),

    "excel": AppProfile(
        key="excel",
        display_name="Microsoft Excel",
        domain="spreadsheet",
        screen_context=(
            "Questa è una schermata di Microsoft Excel. "
            "Identifica: il foglio attivo, le celle visibili e i loro contenuti, "
            "eventuali formule nella barra della formula, grafici, tabelle, "
            "messaggi di errore come #VALORE!, #RIF!, #DIV/0!, #N/D."
        ),
        element_context=(
            "Questo elemento appartiene a Microsoft Excel. "
            "Identifica se è: una funzione/formula, un pulsante della ribbon, "
            "un filtro, un grafico, o un controllo del foglio. "
            "Spiega la sua funzione nel contesto dei fogli di calcolo."
        ),
        known_ui_areas=["ribbon", "barra della formula", "cella", "foglio", "grafico", "tabella pivot"],
        known_error_patterns=["#VALORE!", "#RIF!", "#DIV/0!", "#N/D", "#NOME?", "#NUM!", "#NULLO!"],
        language_hints=["formula", "cella", "range", "pivot", "VLOOKUP", "CERCA.VERT", "SUM", "IF"],
    ),

    "word": AppProfile(
        key="word",
        display_name="Microsoft Word",
        domain="document",
        screen_context=(
            "Questa è una schermata di Microsoft Word. "
            "Identifica: il documento aperto, il testo visibile, "
            "eventuali commenti, revisioni o correzioni attive, "
            "la sezione o il capitolo corrente."
        ),
        element_context=(
            "Questo elemento appartiene a Microsoft Word. "
            "Identifica il controllo o il comando della ribbon, stile o funzione selezionata."
        ),
        known_ui_areas=["ribbon", "documento", "barra di navigazione", "commenti", "revisioni"],
        known_error_patterns=["errore ortografico", "errore grammaticale"],
        language_hints=["paragrafo", "stile", "sommario", "revisione", "commento", "intestazione"],
    ),

    "pdf": AppProfile(
        key="pdf",
        display_name="Visualizzatore PDF",
        domain="document",
        screen_context=(
            "Questa è una schermata di un visualizzatore PDF. "
            "Identifica: il titolo del documento, il numero di pagina corrente, "
            "il contenuto visibile (testo, tabelle, formule, grafici, immagini), "
            "la struttura del documento se visibile nel pannello laterale."
        ),
        element_context=(
            "Questo elemento appartiene a un visualizzatore PDF. "
            "Identifica se è uno strumento di navigazione, annotazione, ricerca o zoom."
        ),
        known_ui_areas=["pannello pagine", "toolbar", "pagina", "pannello di navigazione"],
        known_error_patterns=["file danneggiato", "encrypted", "password"],
        language_hints=["pagina", "segnalibro", "annotazione", "testo", "tabella", "formula"],
    ),
}


def get_profile(profile_key: str) -> AppProfile:
    """Return the AppProfile for the given key, falling back to 'general'."""
    return _PROFILES.get(profile_key, _PROFILES["general"])


def get_all_profile_keys() -> list[str]:
    return list(_PROFILES.keys())
