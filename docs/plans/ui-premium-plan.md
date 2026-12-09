# GTO Libre: premium UI plan

Status: 2026-12-09, built. The owner approved concept D (`sandbox/open-gto-ui-samples/d-private-room/`)
on 2026-12-08 and the look is now in the app on local branch `v1/private-room` (from `v1/B23`, not
pushed): theme, grid, table, cards, shell, then Landing, Learn, Practise, Explore, About and the
Quick guide, one commit each. Typecheck, lint, 339 unit tests, build and the Playwright suite
(63 passed, 11 skipped by project) pass. Known departures from the concept, all kept for the e2e
specs or accuracy: at 1280px and below a hand on Learn opens in a dialog, not a side panel; the
Learn headline sentence is screen-reader text inside the h2; raise sizes read 2bb/2.5bb/3bb on
screen; the landing closer button says "Start a drill"; Practise has no blind chips or seat captions.
Base: local branch `v1/B23`.
Screenshots of the current state were taken from the `v1/B23` dev build at 1600x1000 and 390x844.

## Direction: "Private Room"

The app should feel like a members-only card room crossed with a precision instrument:
warm graphite, champagne metal, real felt and leather, numbers set like a watch dial.
Reference products for the *feel* (not to copy): Linear and Raycast (shell, command
palette, restraint), Apple Fitness and Stocks (big confident numerals, motion), Leica and
Rolex sites (champagne used as metal, not as paint), Things 3 (calm density).

Everything already decided stays: Graphite & Champagne, the two-colour chart (red raise,
dark fold, no gold or yellow in the grid), the grid as the page's main focus with big
cells, the PokerScope-style drill layout, six and nine seats, plain copy with no dashes.

## Why it reads as open source today

1. **One flat box style everywhere.** Every surface is the same 1px solid border and radius,
   often nested (Explore has boxes in boxes). No elevation, no light, no depth.
2. **IBM Plex Sans plus decorative mono.** Plex is the IBM Carbon and dev-tool signature;
   mono used for "3% of their hands", "no chart", the tagline and the pot reads as a terminal.
3. **Form-default controls.** Thick 3:1 outlines on every button; "6 players / 9 players"
   and the raise sizes are separate bordered buttons, not one segmented control.
4. **Wireframe table.** Flat green ellipse, brown stroke, dashed seat boxes, struck-through
   labels for folded seats, a grey rectangle for blinds.
5. **Spreadsheet grid.** Full outlines on every cell, white labels with text shadow, the
   s and o suffix at full weight, hard-edged partial fills, no hover life.
6. **Beta banner on every screen.** The large yellow-brown warning box dominates each page.
7. **Docs layout in the drill.** The grading legend is a permanent right column of dashed
   chips and paragraphs; the table sits left of centre with dead space around it.
8. **Underlined links and an AGPL footer** as the most visible chrome on several screens.
9. **No motion language.** States snap; cards do not deal; numbers do not count.

## 1. Foundations (largest lift for the effort)

### Surfaces and elevation
Depth comes from tone steps, a 1px top highlight and soft shadow, not from outlines.

| Token | Now | New |
| --- | --- | --- |
| `--bg-canvas` | #111110 | #0E0E0D plus a champagne spotlight (`radial-gradient(1200px 600px at 50% -10%, rgb(214 188 139 / .07), transparent 60%)`) and 3% SVG noise grain |
| `--bg-surface` | #191816 | #161513 |
| `--bg-raised` | #23211D | #1D1C19 |
| `--bg-overlay` | (none) | #24221F for popovers, palette, sheets |
| `--border-hairline` | #2E2B26 solid | `rgb(243 239 230 / .07)` |
| `--border-strong` | #575044 | `rgb(243 239 230 / .14)` |
| `--edge-highlight` | (none) | `inset 0 1px 0 rgb(255 255 255 / .04)` on every raised surface |
| `--shadow-1..3` | (none) | three layered shadows, e.g. `0 1px 2px rgb(0 0 0/.4), 0 12px 32px -12px rgb(0 0 0/.6)` |

Rule: no box inside a box. Inner groups are separated by hairlines and spacing.

### Champagne as metal
Primary button and active states use a brushed gradient, not a flat fill:
`linear-gradient(180deg, #EAD9B5 0%, #D6BC8B 55%, #C3A572 100%)`, inner top highlight
`rgb(255 255 255/.35)`, and a faint champagne under-glow `0 8px 24px -8px rgb(214 188 139/.35)`.
One champagne primary per view. Champagne also marks the active nav item, the selected
cell ring and the focus ring. Nowhere inside the hand chart's fills.

### Typography (updated 2026-12-08: owner rejected the serif)
**Geist** for everything, set large, semibold and tight (-0.03 to -0.05em) for titles and big
numbers; **Geist Mono** only for numbers that need to align. Instrument Serif was tried in
concept D and the owner did not like it on titles and hand names, so there is no serif. All three are SIL OFL and available as `@fontsource` packages,
so they stay self-hosted (no font CDN calls).

- Display (landing hero, screen titles, big stats): Instrument Serif, 400, -0.02em.
  Hero 80 to 96px. The serif headline is the single biggest "not open source" signal.
- UI: Geist 400 and 500; 600 only for emphasis. Today almost everything is 600 or 700.
- Scale (1.25): 12, 13, 14, 16, 20, 25, 31, 39, 49, 61, 76, 96.
- Eyebrow labels ("Table size", "Your seat"): 11px, 500, uppercase, +0.08em, `--ink-faint`.
  Replaces mono-as-decoration.
- All numbers `tabular-nums`; big percentages get -0.03em tracking.
- Logo wordmark stays as supplied (mono capitals).

### Spacing, radius, icons
- 4px grid; section gaps 32, 48, 64.
- Radius scale 6, 10, 14, 20, 28; nested radius = outer minus padding.
- Lucide icons at `strokeWidth={1.5}`, sizes 16 and 20 only.

### Motion tokens
- Durations 120, 200, 320, 500ms. Easing `cubic-bezier(.2,.8,.2,1)` for moves,
  `cubic-bezier(.3,1.4,.5,1)` (light overshoot) for presses and pops.
- Press: scale .98. Hover: background step plus 1px lift on cards.
- Every animation already falls under the existing `prefers-reduced-motion` rule.

### Detail layer
Double focus ring (2px canvas gap, 2px champagne), `::selection` in champagne soft,
thin styled scrollbars, `theme-color` meta, a proper app icon, PWA manifest so it installs
like an app, OG image for link previews, skeleton shimmer instead of blank loading states.
In-app links lose the permanent underline and gain a hover underline.

## 2. Signature components

### Hand grid (the crown jewel)
- Tray: #121110, 3px gaps, cells radius 6px. Drop full cell outlines.
- Fold cell: tone-on-tone #1B1A17 with a 1px inner top highlight; label in `--ink-faint`.
- Raise cell: same red family, given body: vertical gradient #CF4A3F to #B93A31 and an inner
  highlight. Label in white, no text shadow.
- Mixed cell: keep the left-to-right share (already decided), add a 1px soft seam where red
  meets dark so the split reads as intentional.
- Label: ranks in Geist 600, the s or o suffix at 70% size and 60% opacity. Sized with
  container query units so labels scale with the bigger cells.
- Hover: the row and column headers light up and a faint crosshair runs across the row and
  column (instrument feel). The cell lifts 1px with a shadow. Tooltip after 300ms with the
  exact share.
- Selected: 2px champagne ring plus soft outer glow.
- Above the grid: the seat's overall raise share as a big display numeral that counts to
  the new value on seat or size change (the fill already slides; the number should too).
- Keep the wave fill from AA; ease it with the new move curve.

### Poker table
- Felt: radial gradient (#2A6553 centre, #1F4D3F, #153A2F edge), 6% noise, inner shadow
  from the rail. Optional thin champagne inlay line 14px inside the rail at 30% opacity.
- Rail: padded leather, dark gradient with a top highlight and a deep shadow onto the canvas.
- Seats: round pods (56px) with the position name, and the percentage or stack under the pod.
  Folded seats fade to 40% instead of dashed boxes and strikethrough. Hero seat and the
  active seat get a champagne ring; the seat to act pulses gently.
- Dealer button: ivory disc with a bevel. Blinds: small chip-stack SVGs with the amount.
- Pot: chip icon plus the number in Geist, not mono.

### Playing cards
Ivory face with faint paper grain, 10px radius, corner index plus a large centre suit,
two-layer shadow. Deal animation: the two cards slide from the dealer and flip, 60ms
stagger, 320ms each. Four-colour deck unchanged.

### Controls
- Segmented control: one track, a sliding thumb (champagne metal for the selected value),
  used for table size, raise size and view toggles. The thumb still meets 3:1 against the
  track through its fill, so the separate outlines can go.
- Secondary button: raised surface, no outline, hairline only on hover.
- Keycap hints (F, R, Space): small raised keycaps with a bottom edge, used consistently.

## 3. Shell

- **Header:** translucent canvas with backdrop blur; hairline appears only after scroll.
  Nav becomes a quiet pill group with a sliding active indicator.
- **Command palette (Ctrl or Cmd K):** jump to a seat chart, start a drill, open a spot in
  Explore, open the guide. The single feature that most signals a premium product.
  "Quick guide" becomes a `?` icon button with a tooltip.
- **Placeholder notice (decision needed):** replace the big banner with a status chip in the
  header ("Preview charts", warning dot) that opens a popover with the full text, plus one
  slim line directly above each chart. Still visible on every screen, never hidden.
  `e2e/placeholder-guard.spec.ts` must be updated with it.
- **Footer:** one quiet line. The source link must stay reachable from every page because the
  app ships AGPL code (the solver), so it moves into that quiet line and the About page
  rather than going away.
- **Mobile:** bottom bar becomes a floating pill dock with blur and the sliding indicator.

## 4. Screens

### Practise (drill)
- Centre the table on a spotlit stage; the answer buttons sit in a fixed dock below it.
- Top HUD: hand 7 of 20, accuracy, current streak, and a 20-segment progress bar where each
  finished segment takes its grade's tone.
- After answering, a result card slides up from the dock: grade, both shares as animated
  bars, the one-line reason, then See the chart and Next.
- The grading legend leaves the page and becomes a "How grading works" popover.
- Grade chips: Best in champagne metal, Fine in champagne outline, Rarely right in muted
  fill, Mistake in red tint. No dashed outlines.
- Optional: subtle card and chip sounds (off by default), haptic tick on phones.
- Summary screen: a big serif score, the grade split as a bar, and the hands missed as
  mini cards that open the chart.

### Learn
- Left column becomes an inspector panel: eyebrow labels, segmented controls, the mini
  table, hairline separators, no boxes.
- Grid stays the main column at full height (already decided).
- Right panel empty state: a ghost cell with a hint, not a plain bordered box. With a hand
  picked: the two cards drawn large, the raise share as a ring, then the reason.

### Landing
- Hero: "Unlimited GTO practice. 100% free." in Instrument Serif at 88 to 96px, "100% free."
  in champagne metal text.
- The grid and table sit in a floating device frame with a slight 3D tilt (rotateX 6deg),
  a soft reflection and the existing seat tour.
- The three promises become icon pills. Underlined "How to read a chart" becomes a quiet link.
- Below the fold: a bento grid (Learn, Practise, Explore, Six and nine seats, Runs in your
  browser) with real product crops, then a three-step "how a drill works" strip.

### Explore
- One inspector panel on the left (spot, line, actions), the canvas on the right; remove
  the nested boxes.
- Strategy bars 12px tall, fully rounded, segment labels inside when wide enough, a single
  legend at the top instead of under every row, hover tooltips.
- Board shown as mini playing cards in the breadcrumb.
- The PREVIEW badge becomes the same status chip pattern as the placeholder notice.

### About
Editorial long read: serif headings, 68ch measure, figures with captions, a contents rail
on wide screens.

## 5. Phases

Each phase is its own commits on a branch from `v1/B23`, local only, nothing pushed.

| Phase | Scope | Gate |
| --- | --- | --- |
| P0 Foundations | Tokens, fonts, elevation, noise, motion tokens, icon stroke, focus ring, link style | `tests/contrast.test.ts` updated and green; typecheck, unit, e2e, build |
| P1 Signature parts | Hand grid, table, cards, segmented control, keycaps | Same, plus `learn-grid`, `seat-geometry`, `nine-seat` tests |
| P2 Shell | Header, status chip, command palette, mobile dock, footer | `navigation`, `placeholder-guard`, `copy-rule` e2e |
| P3 Screens | Practise, Learn, Landing, Explore, About | All drill e2e, `no-sideways-scroll` |
| P4 Polish | View Transitions between routes, number counters, deal animation, PWA, OG image, skeletons, optional sound | Lighthouse: LCP and INP no worse than today; font payload under 150 KB |
| P5 Review | ui-committee rounds (two judges, both 8 or higher), accessibility pass, mobile pass | Owner sign-off |

Before P0, build a static concept of the Learn and Practise screens in
`sandbox/open-gto-ui-samples` for sign-off, as was done for samples A, B and C.
The solver and calibration runs are not touched by any of this.

## 6. Decisions (settled 2026-12-08: owner accepted the recommendations)

1. **Fonts:** switch from IBM Plex (part of the approved sample B) to Geist plus Instrument
   Serif display? Recommended: yes.
2. **Placeholder notice:** header status chip plus a slim line above each chart, instead of
   the large banner? Recommended: yes.
3. **Footer:** move the licence and source links to one quiet line and the About page (they
   cannot be removed)? Recommended: yes.
4. **Chart red:** keep the two-colour chart (red and dark). Settled.
5. **Sound effects** in the drill: deferred to P4, off by default when built.

All five resolved as recommended (fonts yes, status chip yes, quiet footer yes).
