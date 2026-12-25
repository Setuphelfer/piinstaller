# App-Design: Farb-Tokens

Status: umgesetzt in 1.9.19.6. Getestet im Browser (Chromium), **nicht getestet** in der Tauri-App und auf echter Raspberry-Pi-Hardware.

## Idee

Farben, Schrift und Kartenform folgen setuphelfer.de: ruhige helle Flächen, Petrol und Blau als Akzent, Grün für „in Ordnung“, Schrift Inter (liegt lokal bei, kein Abruf aus dem Netz).

Die Seiten verwenden weiter die gewohnten Tailwind-Klassen. Welche Farbe dahintersteht, entscheidet `frontend/theme-tokens.cjs`:

| Thema | Verhalten |
|-------|-----------|
| `html.light` | `bg-slate-600…950` werden helle Flächen, `text-slate-50…400` dunkle Schrift. Farbige Töne (`bg-amber-950`, `text-sky-300` …) ebenso. |
| `html.dark` | wie geschrieben, mit Marken-Blau/-Grün und leicht blauem Grundton |
| ohne Klasse | ursprüngliche Tailwind-Farben (Dev-Cockpit) |

Die Rescue-Stick-Oberfläche hat eigenes CSS (`src/rescue/rescue-shell.css`) und ist nicht betroffen.

## Regeln für neue Oberflächen

- Flächen: `.card` oder `bg-slate-800`. Keine festen Hex-Farben, keine `dark:`-Doppelung nötig.
- `text-white` heißt „stärkste Schrift auf dieser Fläche“: dunkel auf hellen Karten, weiß auf gefüllten Knöpfen (`bg-sky-600` u. a.).
- Eine Hauptaktion pro Bereich in `bg-sky-600`, alles andere `bg-slate-700`.
- Hülle (Seitenleiste, Kopfzeile, Karten): CSS-Variablen `--app-*` in `src/index.css`.
- Seitenkopf: `components/layout/PageHeader.tsx`.

## Prüfung

`src/lib/theme/themeTokens.test.ts` stellt sicher, dass Schrift auf den App-Flächen in beiden Themen mindestens 4,5:1 Kontrast hat.
