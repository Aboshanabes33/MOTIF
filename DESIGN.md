# MOTIF Design System

Source of truth for the full redesign (target: 0.1.1). It replaces the Liquid Glass / teal spec. Sources: the live site styles, `src/styles/motif.css`, and the "Motif Onboarding" design canvas. Items marked **(new)** are proposals that do not exist in the code yet.

## 1. Principles

1. Dark, calm surfaces. One loud color: yellow.
2. Motion explains what changed. It never delays the user.
3. The user's Brand colors appear only inside Brand previews, never in app chrome.
4. Arabic and English are equal. Design RTL first, then check LTR.
5. Never show fake progress, fake data or dead buttons.

## 2. Color

| Token                | Value                   | Use                                        |
| -------------------- | ----------------------- | ------------------------------------------ |
| `--accent`           | `#ffe600`               | Primary action, selection, progress, focus |
| `--accent-hover`     | `#fff27a`               | Hover on accent and links                  |
| `--accent-soft`      | `rgba(255,230,0,.12)`   | Chips, selected tint                       |
| `--accent-line`      | `rgba(255,230,0,.40)`   | Selected and featured borders              |
| `--on-accent`        | `#0e0e11`               | Text and icons on accent                   |
| `--bg`               | `#0a1718`               | Window base                                |
| `--bg-top`           | `#212123`               | Top of the page gradient                   |
| `--surface-1`        | `#1e1e20`               | Cards, inputs                              |
| `--surface-2`        | `#262628`               | Raised or hovered surface                  |
| `--surface-selected` | `#2e2b14`               | Selected card fill                         |
| `--ink`              | `#f4f8f6`               | Primary text                               |
| `--ink-2`            | `#c3d3ce`               | Secondary text                             |
| `--ink-3`            | `#9a9a94`               | Hints, on `--bg` and `--surface-1` only    |
| `--line`              | `rgba(255,255,255,.10)` | Default borders                            |

Window background: `radial-gradient(ellipse at 85% -12%, #464648 0, transparent 38%), linear-gradient(180deg, #212123 0, #0a1718 580px), #0a1718`

Rules: yellow is never used for paragraph text. One primary button per view. Selection is never shown by color alone: add a filled dot, check or `aria-pressed`.

## 3. Type

- UI: `Inter, "Noto Sans Arabic", system-ui, sans-serif`
- Headings: `Georgia, "Noto Sans Arabic", serif` (Arabic falls back to Noto Sans Arabic)
- Mono: `ui-monospace, SFMono-Regular, Consolas, monospace` (file names, code)
- The app bundles Inter and Noto Sans Arabic from `public/fonts`. Do not load fonts from the network in the app.

| Role              | Size / line | Weight |
| ----------------- | ----------- | ------ |
| Hero (onboarding) | 44 / 1.35   | 700    |
| View title        | 34 / 1.3    | 600    |
| Section title     | 20 / 1.4    | 600    |
| Body              | 16 / 1.7    | 400    |
| Control           | 15–17       | 600    |
| Caption           | 13 / 1.6    | 400    |

No letter-spacing on Arabic. The wordmark `MOTIF` is Latin, serif, `.18em`.

## 4. Space, shape, depth

- Spacing: 4, 8, 12, 16, 24, 32, 48.
- Radius: chip 999, control 12, button 14, card 18, panel 22.
- Borders over shadows. Shadow only on dialogs and floating panels: `0 24px 60px rgba(0,0,0,.45)`.
- Minimum target 44px. Primary buttons 52px.

## 5. Components

- **Primary button:** accent fill, `--on-accent` text.
- **Secondary button:** transparent, 1px `--line`, `--ink` text.
- **Option card:** 60px+, `--surface-1`; selected = accent border + `--surface-selected` + filled dot.
- **Input:** 48–52px, `--surface-1`, 1px `#3a3a3a`, visible label above.
- **Progress bar:** 4px, accent fill, fills from the reading start.
- **Brand preview card:** uses Brand colors; pick black or white text by luminance.
- **Motion style card** (new): looping preview + name + short description.
- **Assistant tile:** logo on a white 32px square + product name.
- **Empty state:** one sentence and one action.
- **Toast and errors:** say what happened and what to do next.

## 6. Motion (new)

| Token        | Value                       | Use          |
| ------------ | --------------------------- | ------------ |
| `--dur-fast` | 180ms                       | Hover, press |
| `--dur`      | 450ms                       | Entrances    |
| `--dur-slow` | 700ms                       | Reveals      |
| `--ease`     | `cubic-bezier(.22,1,.36,1)` | Default      |

- Enter: fade + rise 22px. Stagger 60ms, at most 6 items.
- Hover lifts 2px. Press scales to .97.
- Reveal: pop from .7 scale with a small overshoot.
- Brand motion styles: `calm` soft fade-up, `fast` snap from the side, `cinematic` wipe, `playful` bounce.
- Loops only in previews. Honor `prefers-reduced-motion`: no loops, no movement.
- Animate `transform`, `opacity`, `clip-path` only.

## 7. Layout

- Window: custom title bar 44px, sidebar 216px (64px rail under 900px), content, inspector 300px (stacks under 900px).
- Onboarding: full window, top bar (wordmark, progress, Back), one centered question, max width 920px.
- Use logical properties (`inset-inline`, `margin-inline`) so RTL and LTR both work.

## 8. Icons and logos

- UI icons: `lucide-react` (already used).
- Product logos: ready SVGs only (`@lobehub/icons-static-svg`, `devicon`, `simple-icons`, or SVG Repo). Never draw or edit one. Record source and license. Trademarks belong to their owners; do not imply endorsement.

## 9. Accessibility

- Text contrast 4.5:1 (3:1 at 24px+).
- Focus: 2px accent outline, 3px offset. Never removed.
- Every input has a label; icon-only buttons have `aria-label`.

## 10. Redesign order

1. Tokens in `src/styles/motif.css`: replace the glass tokens.
2. Shared components: buttons, inputs, cards, dialogs.
3. Shell: title bar, sidebar, status bar.
4. Views: Today, Brands, Voice note, Search, MCP Agent, Video Agent, Releases, Settings.
5. Onboarding (see the 0.1.1 brief).

Redesign changes appearance only. Keep behavior, shortcuts, API calls and stored data as they are. Stop after each step with screenshots in Arabic and English.
