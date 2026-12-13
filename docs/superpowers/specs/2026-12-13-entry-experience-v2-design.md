# Entry Experience v2 — Design

**Date:** 2026-12-13
**Replaces:** `docs/superpowers/plans/2026-12-13-entry-experience.md` (v1)

---

## Intent e perché

La entry experience è il portale d'ingresso al mondo personale di Annalisa. Deve sentirsi come entrare in un videogioco di esplorazione spaziale, non come un sito web. L'utente esplora 4 "stazioni" attorno al buco nero prima di essere risucchiato dentro e trasportato all'app vera. Il risucchio non è un loading screen — è la transizione narrativa: hai visto l'esterno, ora entri.

---

## Goals

- Stelle sempre vive (twinkling + drift continui, visibili nell'idle e nel risucchio)
- Buco nero con anelli che girano in loop nell'idle
- 4 stazioni foto con zoom in/out scroll-driven, stile holographic display
- Testo per ogni stazione che appare quando la foto è a fuoco
- Dopo tutte e 4: risucchio completo (stelle spiralano, schermo si riempie di viola/nero)
- Overlay finale "Cominciamo dall'inizio" poi naviga a `/knowledge-graph`
- Fix: stelle statiche (causa: `overwrite: 'auto'` al position 0 della scrub timeline)

## Non-goals

- Interazione mouse/hover sulle foto
- Audio
- Animazioni diverse per stazione (tutte usano lo stesso pattern zoom)
- CMS o contenuto dinamico per le foto (hardcoded per ora, 4 foto)

## Anti-goals

- Sentirsi come un sito aziendale o un portfolio
- Loading flash visibile tra sezioni
- Scroll che "salta" (tutto deve essere fluido e scrubbed)

---

## Constraints

- Stack: Next.js 15, React 19, GSAP 3.15, @gsap/react 2.1, TypeScript, `'use client'`
- Nessun nuovo pacchetto npm
- Le foto devono stare in `frontend/public/experience/photos/` (Next.js serve solo `public/`)
- Prettier lint: 3+ import dallo stesso modulo → multi-line
- Build check: `pnpm --dir frontend build`
- Branch: `feat/entry-experience`

---

## Approaches

**Scelta: un ScrollTrigger per sezione (pinned + scrubbed)**

Ogni sezione è un `<div>` separato con il proprio `ScrollTrigger` + `pin: true`. La mini-timeline GSAP di ciascuna sezione è completamente indipendente dalle altre.

Scartato — **timeline unica**: un bug in un punto rompe tutta l'esperienza; impossibile mantenere con 6 fasi diverse.

Scartato — **CSS scroll-driven native** (`animation-timeline: scroll()`): supporto browser parziale; non si integra con il codice GSAP esistente del buco nero.

---

## Struttura scroll

```
[Sezione 0 — Idle]      200vh   buco nero gira + stelle vive
[Sezione 1 — Foto 1]    350vh   zoom in → testo → zoom out
[Sezione 2 — Foto 2]    350vh
[Sezione 3 — Foto 3]    350vh
[Sezione 4 — Foto 4]    350vh
[Sezione 5 — Risucchio] 300vh   stelle spiralano, BH riempie schermo
                                → overlay "Cominciamo dall'inizio"
```

Totale: **1900vh** di scroll container.

---

## Layer DOM e z-index

```
z-index 1  — #black-hole-layer     sempre nel DOM, opacity togglata
z-index 2  — .station-layer        ciascuna sezione foto (4 div)
z-index 100 — #cominciamo-overlay  appare dopo il risucchio
```

Il `#black-hole-layer` contiene: star field SVG, black hole SVG (corona + disk + halo + ring1 + ring2 + core), scroll hint.

Quando l'utente lascia l'idle e entra in una stazione: `gsap.to('#black-hole-layer', { opacity: 0 })`.
Quando il risucchio inizia: `gsap.to('#black-hole-layer', { opacity: 1 })`, poi le stelle spiralano e il buco nero inghiotte lo schermo.

---

## Sezione 0 — Idle (200vh)

**Visivo:** buco nero al centro, stelle che sbiluccicano e derivano. Testo "Ciao, Annalisa." + hint di scroll.

**GSAP idle animations (loop infiniti, non scroll-driven):**
- Stelle: twinkling `opacity` con `repeat: -1, yoyo: true, stagger random` — avvia dopo 1.5s (dopo il mount fade-in)
- Stelle: drift `attr.cx/cy` ±3% con `repeat: -1, yoyo: true, stagger random` — avvia dopo 2s
- Anello primario: `rotation: 360` con `repeat: -1, duration: 8, ease: 'none'`
- Anello secondario: `rotation: -360` con `repeat: -1, duration: 12, ease: 'none'`

**Fix stelle statiche:** le loop animations di twinkling/drift non devono usare `overwrite: 'auto'` sulle proprie ScrollTrigger tweens. Nella v2 non esiste più la scrub-timeline v1 con position 0 che le uccideva.

**ScrollTrigger idle:**
```
trigger: #idle-section
start: 'top top'
end: '+=500'
pin: true
onLeave: gsap.to('#black-hole-layer', { opacity: 0, duration: 0.6 })
onEnterBack: gsap.to('#black-hole-layer', { opacity: 1, duration: 0.6 })
```

---

## Sezione 1-4 — Photo Stations (350vh ciascuna)

**Visivo per ogni stazione:**

```
                     > SCHEDA 01
        ╔══════════════════════════════════╗
        ║                                  ║  ← glow violetto
        ║           [FOTO]                 ║    box-shadow: 0 0 40px #7c3aed
        ║                                  ║
        ╚══════════════════════════════════╝

        I RICORDI                           ← label uppercase monospace
        Testo descrittivo della stazione.   ← paragrafo fade-in
        Colore #94a3b8, monospace.
```

**GSAP per ogni stazione (scrub: 1, pin: true, end: '+=1000'):**
- Fase A (0 → 0.4): foto scala da 0.3 a 1.0, opacity 0→1 + label/testo fade-in con y: 20→0
- Fase B (0.4 → 0.6): fermo (foto a fuoco, testo visibile)
- Fase C (0.6 → 1.0): foto scala da 1.0 a 0.3, opacity 1→0 + testo fade-out

**Background stazione:** `#000000` (nero puro), nessun altro elemento visibile.

**Ref per ogni foto:** `useRef<HTMLDivElement>(null)` × 4, nomi `station1Ref...station4Ref`.

---

## Contenuto 4 stazioni (placeholder)

| # | Label | Titolo | Testo |
|---|-------|--------|-------|
| 1 | `> SCHEDA 01` | I RICORDI | "Ogni momento vissuto è un dato che il tuo universo custodisce. Annalisa, la tua storia è qui." |
| 2 | `> SCHEDA 02` | LE CONNESSIONI | "Le persone che hai incontrato, i legami che hai creato. Jarvis li conosce tutti." |
| 3 | `> SCHEDA 03` | I PROGETTI | "Le idee che stai costruendo prendono forma. Il futuro si pianifica adesso." |
| 4 | `> SCHEDA 04` | IL FUTURO | "Quello che verrà dipende da quello che sai. Sei pronta a esplorare?" |

Foto usate: `photo_1_`, `photo_2_`, `photo_3_`, `photo_4_` (suffisso `2026-12-13_10-16-43.jpg`).

---

## Sezione 5 — Risucchio (300vh)

**onEnter:** `gsap.to('#black-hole-layer', { opacity: 1, duration: 0.3 })`

**GSAP scrub timeline (scrub: 1, pin: true, end: '+=1000'):**
- 0 → 0.3: stelle convergono verso il centro (`attr.cx → '50%', attr.cy → '50%'`)
- 0.3 → 0.6: stelle spiralano e scompaiono (`opacity → 0`, `overwrite: 'auto'`)
- 0.6 → 0.85: anelli e disco spariscono, corona cresce (`corona scale → 15`)
- 0.85 → 1.0: overlay nero (`opacity → 1`), `onComplete`: mostra cominciamo overlay

Nota: `overwrite: 'auto'` sulle tweens stelle del risucchio è sicuro perché le loop animations di idle vengono uccise dal `onLeave` della sezione idle (l'utente ha già scrollato lontano).

---

## Overlay "Cominciamo dall'inizio"

Appare come stato React (`const [showStart, setShowStart] = useState(false)`) impostato a `true` nell'`onComplete` del risucchio.

```
background: #000, position: fixed, inset: 0, z-index: 100
display: flex, flexDirection: column, alignItems: center, justifyContent: center

TESTO GRANDE:  "Cominciamo dall'inizio."  — clamp(3rem, 8vw, 6rem), #a78bfa, monospace
SOTTOTITOLO:   "Il tuo universo ti attende."  — #94a3b8, monospace
CTA:           "[ INIZIA ]"  — border 1px solid #7c3aed, padding 0.75rem 2rem, monospace
               onClick: router.push('/knowledge-graph')
```

L'overlay fa fade-in con `gsap.from('#cominciamo-overlay', { opacity: 0, duration: 1 })` al mount.

---

## File da modificare / creare

| Operazione | File |
|------------|------|
| Modify (riscrittura completa) | `frontend/components/app/entry-experience.tsx` |
| Create (copy photos) | `frontend/public/experience/photos/photo_1_2026-12-13_10-16-43.jpg` (e 2, 3, 4) |
| No change | `frontend/app/(app)/page.tsx` — importa già `EntryExperience` |

**Nota builder:** `entry-experience.tsx` diventa ~500 righe. Tenere tutto in un file (l'esperienza è un'unica sequenza, le refs del buco nero servono sia all'idle che al risucchio — splitthare richiederebbe forwardRef complessi senza benefici reali).

---

## Note builder (risolte qui)

**Overlay animation:** `showStart` è React state → il DOM del overlay non esiste quando `useGSAP` gira. Usare un `useEffect(() => { if (showStart) gsap.from(overlayRef.current, { opacity: 0, y: 20, duration: 1 }); }, [showStart])` separato, con `overlayRef = useRef<HTMLDivElement>(null)`.

**Ref vs ID per onLeave/onEnterBack:** usare `blackHoleLayerRef.current` (chiusura dentro `useGSAP`) invece di `'#black-hole-layer'` come selector GSAP — evita conflitti con React strict mode.

**Container height:** ScrollTrigger con `pinSpacing: true` (default) aggiunge automaticamente lo spazio sotto ogni sezione pinnata. Il wrapper non ha bisogno di `height` esplicita. I valori `end:` sono in pixel (non vh): idle `+=800`, ogni stazione `+=1200`, risucchio `+=1000`.

---

## Ciò che rimane al builder

- Exact pixel values per corner accent SVG sul frame foto (scegliere tra Unicode box chars `╔╗╚╝` inline nel CSS content, o SVG overlay)
- Durata esatta degli idle ring loops (proposta: ring1 8s, ring2 12s)
- Font per il testo game-style: il progetto usa già system fonts; il builder può aggiungere `font-family: 'Courier New', monospace` senza nuove dipendenze
- Stagger exact values per le stelle nel risucchio (mantenere i valori della v1 che funzionavano)
