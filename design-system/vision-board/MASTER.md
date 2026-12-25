# Vision Board — Design System (`MASTER.md`)

> Grounded in `ui-ux-pro-max` searches (`product`, `style`, `typography`, `icons`, `ux`, `react`, `html-tailwind`) and reconciled with the user's explicit warm off-white & soft-pastel physical-collage direction.
>
> **Why not the raw `--design-system` default?** The generator returned a generic blue SaaS palette (`#0369A1`) and `Hero + Features + CTA` landing layout. Per skill verification rules, those were discarded in favor of the matched **Drawing & Sketching Canvas** product pattern, **Anti-Polish / Raw Aesthetic** craft cues, **Handwritten Charm** (`Caveat`) + **Fraunces** + clean sans typography, and a WCAG-verified warm pastel token set.

---

## 1. Visual Tokens & Verified Contrast

Every foreground/background pairing is computed with the WCAG 2.x relative luminance formula.

### Surfaces & Ink
| Token | Hex / Value | Usage | Verified Contrast |
| :--- | :--- | :--- | :--- |
| `--color-canvas` | `#FBF8F3` | Warm off-white board background | — |
| `--color-dot-grid` | `#DCD3C6` | Decorative dotted grid pattern (non-text) | `1.40:1` (subtle decorative) |
| `--color-paper` | `#FFFDF9` | Floating pills, popovers, modals, Polaroid matte | — |
| `--color-glass-panel` | `rgba(255, 253, 249, 0.88)` | Floating controls (`backdrop-filter: blur(12px)`) | — |
| `--color-border` | `#E7DFD3` | Hairline borders on floating panels & dividers | decorative |
| `--color-border-strong` | `#8E8277` | Input borders, interactive outlines | `3.53:1` on canvas |
| `--color-ink` | `#2E2A26` | Primary text, headings, primary button fill | `13.44:1` on canvas, `14.01:1` on paper |
| `--color-ink-muted` | `#625951` | Secondary labels on paper surfaces | `6.74:1` on paper |
| `--color-ink-subtle` | `#746A62` | Captions, metadata, helper text (never `#9C9187`!) | `5.19:1` on paper |
| `--color-canvas-muted` | `#6E655D` | Empty-state hint directly on canvas | `5.38:1` on canvas |
| `--color-on-ink` | `#FFFDF9` | Label text on primary dark-ink CTAs | `14.01:1` |

### Pastel Collage Palette (Notes, Tape, Cutouts, Accents)
| Token | Soft Fill | Ink on Fill Contrast | Strong Accent / Button Fill | White on Accent Contrast |
| :--- | :--- | :--- | :--- | :--- |
| `blush` | `#F1D2D3` | `10.10:1` | `#9E5861` | `5.22:1` |
| `lavender` | `#E1D7EE` | `10.27:1` | `#6A5488` | `6.49:1` |
| `butter` | `#F8EBB8` | `11.91:1` | `#8B7020` *(deepened for borders/icons)* | — |
| `sage` | `#D3E1D3` | `10.49:1` | `#4D6B52` | `5.93:1` |
| `cream` | `#F7F1E5` | `12.65:1` | `#8E8277` | — |
| `mist` | `#DAE5EC` | `11.12:1` | `#506D80` | — |

### Semantic State & Selection Tokens
| Token | Hex | Usage | Contrast |
| :--- | :--- | :--- | :--- |
| `--color-selection` | `#8C6268` | Selection frame, focus ring (`2px` + `2px` offset) | `4.88:1` on canvas |
| `--color-error` | `#B43E3E` | Destructive buttons, validation errors (always paired with icon + text) | `5.68:1` with white |
| `--color-saved` | `#4D6B52` | Autosave "Saved" dot + icon (paired with text label) | `5.93:1` with white |
| `--color-saving` | `#8B7020` | Syncing indicator (paired with text label) | — |
| `--color-offline` | `#8C6268` | Offline / queued changes banner pill | `4.88:1` on canvas |
| `--color-polaroid-ink` | `#3E3833` | Handwritten captions on `#FEFCF8` Polaroid chin | `11.27:1` |

*(No bare raw hex values inside React components — reference semantic CSS variables exclusively.)*

---

## 2. Typography Scale (Self-Hosted via `@fontsource`)

Matched from `ui-ux-pro-max` (`Handwritten Charm` pairing + `Fraunces` editorial serif + `Quicksand` / `DM Sans` clean sans).

- **UI / Controls (`--font-ui`)**: `Quicksand` or `Plus Jakarta Sans` (recommend `Plus Jakarta Sans` for crisp compact toolbar legibility at 13–14px, with `Quicksand` option considered; body inputs **≥ 16px on mobile** to prevent iOS Safari auto-zoom).
- **Handwritten Notes & Polaroid Captions (`--font-hand`)**: `Caveat` (`400`, `500`, `600`, `700`).
- **Editorial Serif Text & Magazine Cutout Mix (`--font-serif`)**: `Fraunces` (`400`–`800`, variable `SOFT`/`WONK` axes add authentic handmade character!).
- **Cutout Geometric Bold (`--font-display`)**: `DM Sans` (`700`/`800`) mixed with `Fraunces` and `Playfair Display` italic for the `"Vision board"` magazine cutout heading only.
- **Line-height**: `1.5` body / dialogs, `1.2` handwritten note lines, `1.35` Polaroid captions.
- **Tabular numerals**: `font-variant-numeric: tabular-nums` on zoom percentage (`100%`), file size previews, and collaborator count badges.
- **Font loading**: `font-display: swap` on self-hosted woff2 bundles so exports match screen typography identically with zero FOIT or CORS issues.

---

## 3. Icon System (`@phosphor-icons/react`)

Per `ui-ux-pro-max` icon guidelines — use **one single icon family** across the entire UI (no emoji as icons, no mixed Lucide/Heroicons/Phosphor strokes):
- Library: **`@phosphor-icons/react`**, `weight="regular"` (active tool switches to `weight="duotone"` or `"fill"` for unmistakable selected state, never color alone!).
- Size: `20px` in tool dock & floating pills, `16px` in compact contextual actions, `24px` in empty-state spots.
- Accessibility:
  - Decorative icon beside visible text → `aria-hidden="true"`
  - Icon-only button → explicit `aria-label` (e.g., `aria-label="Add torn-paper note"`) + `aria-pressed` for toggles / `aria-expanded` for popovers.
  - Native `<button>` elements only (never clickable `<div>`s).

---

## 4. Layout, Floating Chrome & Breakpoint Architecture

Systematic breakpoints from `ui-ux-pro-max`: **`375px` / `768px` / `1024px` / `1440px`**. Root viewport uses **`100dvh`** (never `100vh`) with `overflow: hidden` on the canvas shell so mobile browser bars never clip controls or induce horizontal scroll.

### Z-Index Scale
| Layer | `z-index` | Contents |
| :--- | :--- | :--- |
| Canvas background | `0` | Dotted grid (`pointer-events: none`, scales smoothly with pan/zoom) |
| Board items | `1–9999` *(relative stacking context)* | World-space collage pieces ordered by fractional `z_index` |
| Selection overlay | `100` | Bounding box, resize/rotate handles, collaborator "editing" halos |
| Remote cursors | `150` | Live collaborator pointers + name chips (`pointer-events: none`) |
| Floating chrome | `200` | Board chip, left/bottom tool dock, undo/redo/zoom, autosave, presence |
| Contextual toolbar | `250` | Selected piece action bar (auto-clamped away from edges & dock) |
| Popovers | `300` | Photo upload/link, doodle picker, board switcher, export menu |
| Modals / Dialogs | `400` | Share & permissions, Sign-in / Sign-up, Revoked access notice |
| Toasts / Status alerts | `500` | Transient errors / undo recovery messages |

### Elevation Scale (Consistent Physical Depth)
- `--shadow-piece`: `0 2px 6px rgba(46, 42, 38, 0.08), 0 8px 20px rgba(46, 42, 38, 0.06)` *(resting paper)*
- `--shadow-piece-drag`: `0 12px 28px rgba(46, 42, 38, 0.14), 0 24px 48px rgba(46, 42, 38, 0.09)` *(lifted while dragging)*
- `--shadow-torn`: `drop-shadow(0 2px 4px rgba(46, 42, 38, 0.10)) drop-shadow(0 10px 18px rgba(46, 42, 38, 0.07))` *(applied to wrapper so shadows hug the torn SVG/clip contour)*
- `--shadow-chrome`: `0 4px 16px rgba(46, 42, 38, 0.08), 0 1px 2px rgba(46, 42, 38, 0.05)` *(floating pills & docks)*
- `--shadow-modal`: `0 20px 60px rgba(46, 42, 38, 0.18)`

### Breakpoint Rules
- **Desktop & landscape tablet (`≥ 768px`, verified at `1024px` & `1440px`)**:
  - Compact vertical floating tool dock anchored `16px` from left edge, vertically centered.
  - Top-left: board switcher pill (`min-w-0 max-w-[260px]`, `whitespace-nowrap truncate` on title with chevron `shrink-0` and full name disclosed in popover/title).
  - Top-right: viewer avatars cluster + Share + Export + account chip.
  - Bottom-left: Undo / Redo / Zoom controls / Autosave pill (`role="status"` `aria-atomic="true"`).
- **Mobile & narrow portrait (`< 768px`, verified at `375px` / `390px`)**:
  - Tool dock moves to a compact horizontal bottom floating pill with `padding-bottom: max(12px, env(safe-area-inset-bottom))`.
  - Max **5** primary dock items (**Select**, **Photo**, **Note**, **Text**, **Doodle** — obeying bottom-nav `≤ 5` rule), each **`44×44px` minimum hit target** with `8px` (`gap-2`) spacing.
  - Secondary controls (Undo/Redo, Zoom, Autosave) tuck cleanly into a compact top strip or overflow drawer so **nothing wraps awkwardly or clips horizontally**.
  - Contextual selection bar slides immediately above the bottom dock (`overflow-x-auto` with clear visual fade cue) and keeps all action buttons `≥ 44px` tall.

---

## 5. Tactile Craft & Interaction Standards (WCAG 2.2 AA + Polish)

1. **WCAG 2.5.7 Dragging Movements — Non-Drag Alternatives**:
   - Every drag/pinch/rotate canvas gesture has a **single-pointer & keyboard alternative**:
     - Moving items: `Arrow` keys (`Shift` = 10px) + contextual popover nudge / position reset.
     - Reordering: `Bring forward`, `Send backward`, `Front`, `Back` buttons + `[` / `]` shortcuts.
     - Resizing & rotating: `+`/`−` scale and `−15°` / `0°` / `+15°` rotate buttons inside the contextual toolbar / popover (not corner handles alone!).
     - Panning & zooming: explicit `−`, `100%`, `+`, `Fit` buttons + keyboard shortcuts.
2. **Focus Not Obscured (WCAG 2.2 AA)**:
   - Floating docks, top pills, and the contextual selection bar reserve safe viewport padding; tabbing to an item auto-pans it gently into the unobstructed center rectangle, and modals trap focus with `Escape` close + return focus to the trigger.
3. **Touch, Gestures & Thresholds**:
   - `4px` drag movement threshold before a pointer-down enters drag mode (prevents accidental nudges on click/tap).
   - Invisible `44×44px` hit slop centered around delicate `10px` visual resize/rotate handles.
   - `touch-action: none` on the board viewport only (allow normal scroll inside modals/popovers/lists!).
   - `visualViewport` resize tracking shifts active inline text editor above the mobile soft keyboard.
4. **Motion & Reduced Motion**:
   - Animate **`transform` and `opacity` only** (never animate `width`, `height`, `top`, or `left`!).
   - Shared motion tokens: `--dur-press: 120ms`, `--dur-popover: 180ms`, `--dur-settle: 220ms`, `--ease-out: cubic-bezier(0.22, 1, 0.36, 1)` (exit ~65% faster than enter).
   - Gentle piece lift on pick-up / settle on drop — zero gratuitous looping animations.
   - `@media (prefers-reduced-motion: reduce)` disables spring settles, smooth cursor interpolation, and popover scales (instant opacity/state changes remain crisp).
5. **Forms, Image Link Errors & Accessible Auth**:
   - Visible `<label htmlFor>` on every input (never placeholder-only).
   - Validate on `blur` (when non-empty) and `submit` — never on first keystroke.
   - Preserve user input on every failed submit (image URL, email invite, board name — never reset the form on error!).
   - Modals with multi-field validation include a focusable error summary (`role="alert" tabindex="-1"`) linking to invalid fields alongside inline field errors.
   - Auth forms support password managers (`autocomplete="email"`, `autocomplete="current-password"`, `autocomplete="new-password"`) and **never block paste**.
   - Inline autosave pill uses one atomic live region (`<span role="status" aria-atomic="true">Saved</span>`, never bare numbers or competing live regions).
6. **React 19 Canvas Performance**:
   - Isolate active drag/cursor transforms into direct state/ref updates (`translate3d(...) rotate(...)` GPU-composited layers) so dragging one piece or moving a remote cursor never re-renders unrelated collage items.
   - Avoid unnecessary `useEffect` for derived board bounds/selection state; compute directly during render or via Zustand selectors.
   - Always reserve explicit `aspect-ratio` / `width` & `height` on image wrappers to prevent layout shifts (CLS = 0).
   - Keep `backdrop-filter` limited to compact floating chrome (never blur full-canvas layers or individual collage pieces, preserving smooth 60fps pan/zoom on mobile).
