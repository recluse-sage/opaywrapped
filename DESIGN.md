# DESIGN.md - OPay Wrapped

## Context (from discovery)

- Artifact type: composite campaign landing page and narrative data experience (upload, processing, story reveal, financial summary, share studio).
- Positioning: creative / design-forward consumer fintech campaign with trustworthy local-first utility.
- Audience: everyday OPay users in Nigeria (students, young professionals, side-hustlers, small business owners). Primary action: turn a downloaded OPay statement into a personal Wrapped.
- Adjectives: **Tactile, Sharp, Celebratory, Local, Trustworthy**.
- Visual word translations:
  - Tactile → physical paper, foil, printed receipts, pre-rendered 3D still-life objects, visible rules and stamps.
  - Sharp → oversized editorial typography, strict grid, asymmetric spreads, nearly square corners, hard offset shadows.
  - Celebratory → Naira gold foil moments, big chapter numbers, satisfying stamp-in motion, warm copy.
  - Local → Naira-first figures, Nigerian merchants and names, culturally fluent lines without slang overload.
  - Trustworthy → visible statement reconciliation, clear metric definitions, calm summary tables, explicit local-only privacy.
- Aesthetic essence (3 words): **Editorial receipt, after-hours.**
- Single-minded proposition: "This feels like a premium magazine issue about my money, and it actually got my numbers right."
- References: Spotify Wrapped (chapter pacing, shareable moments), Shopify (composed product surfaces, type discipline, interaction states), GitHub Wrapped (developer-friendly clarity, contribution heatmap), OPay (mint loop, indigo wordmark, receipt-green app language, statement table vocabulary). Avoid: generic neon fintech, purple gradient dashboards, glassmorphism, stacked rounded feature cards.
- Mode: both modes used as art direction per chapter (paper, indigo night, mint flash), not an inverted theme. Density: airy for campaign, balanced for story, disciplined for summary.
- Constraints: Vite + React + TypeScript; no backend; statement stays in browser memory; accessibility WCAG 2.2 AA; mobile-first; unofficial and clearly labelled.

## Aesthetic

- Direction: bespoke "Editorial receipt, after-hours": a printed annual issue in OPay mint and indigo, with gold foil and object photography lighting.
- Defining trait: every insight is laid out like a keepsake receipt or magazine spread, with one clear number, one honest sentence, and a physical artefact.
- Signature move: **The Receipt Fold** — giant cropped masthead type, 3D OPay objects as still-life subjects, and chapters that fold in like printed sheets (directional wipes, stamping numerals, torn/dashed receipt rules).
- Candidate directions rejected: "Neon night market" (generic crypto gradient), "Bank statement brutalism" (cold, humourless, dashboard-like).

## Typography

- Display: **Bricolage Grotesque Variable** (Fontsource, SIL OFL 1.1). Expressive editorial grotesque; widths 75–100, weights 600–800, optical tracking -0.02 to -0.035em on large sizes only. Short punchy words at max size; long lines set smaller.
- Body/UI: **Instrument Sans Variable** (Fontsource, SIL OFL 1.1). Clear humanist grotesk, tabular numerals for figures.
- Mono/data: **DM Mono** 400/500 (Fontsource, SIL OFL 1.1). Receipt metadata, serials, references, eyebrow labels, small captions.
- Scale: fluid editorial, base 16px, UI ratio 1.25; display steps use `clamp()`.
  | step | size | line-height | use |
  |------|------|-------------|-----|
  | display | clamp(4rem, 12vw, 10.5rem) | 0.86 | cover mastheads |
  | h1 | clamp(2.75rem, 6.5vw, 6.25rem) | 0.94 | chapter headlines |
  | h2 | clamp(2rem, 4vw, 3.75rem) | 0.98 | section headings |
  | h3 | clamp(1.35rem, 2.2vw, 2rem) | 1.08 | subheads |
  | lead | clamp(1.125rem, 1.55vw, 1.375rem) | 1.5 | intros |
  | body | 1rem | 1.6 | running text |
  | small | 0.875rem | 1.5 | labels, captions |
  | micro | 0.75rem | 1.4 | mono metadata only |
- Weights: 400/500/700 body, 700/800 display. Measure 60–70ch. Uppercase reserved for short labels.

## Color

- Strategy: built directly from OPay's current identity (mint loop `#1DCF9F`, indigo wordmark `#210F60`) and pushed into a print palette: deep indigo ink, paper stock, mint foil, Naira gold. It avoids the default indigo-gradient look by using indigo as a flat material and mint/gold as physical accents.
- Distribution: 60% paper/indigo neutral field, 30% OPay brand mint + indigo, 10% gold/support accents.
- Palette (role → OKLCH | hex):
  - bg: oklch(95.7% 0.011 95.2) | `#F3F1E9` (paper)
  - surface: oklch(98.4% 0.007 97.3) | `#FBFAF5` (bright paper)
  - fg: oklch(20% 0.047 287.1) | `#15122A` (ink)
  - muted: oklch(50.3% 0.041 291.9) | `#64607A`
  - border: oklch(86.7% 0.017 91.6) | `#D7D3C7`
  - brand indigo: oklch(26.2% 0.131 282.7) | `#210F60`
  - brand mint: oklch(76.1% 0.150 168.0) | `#1DCF9F`
  - accent gold: oklch(85.3% 0.134 87.5) | `#F4C95D`
  - accent-fg: oklch(18.3% 0.080 285.1) | `#110833` (indigo-950)
  - success: oklch(69.9% 0.139 167.7) | `#16B98D`
  - warning: oklch(77.9% 0.144 84.2) | `#E2AE33`
  - error: oklch(54.1% 0.171 30.0) | `#BE3A2B`
  - data support (charts only, in order): mint `#1DCF9F`, indigo `#210F60`, gold `#F4C95D`, coral `#F36F56`, sky `#62B4F4`, lilac `#A99BF7`, slate `#7C7890`.
- Dark field tokens: bg indigo-950 `#110833` (near-black indigo, never #000), surface `#1A0E4A`, fg `#F6F2E7` (off-white), muted `#B9B2D6`, border `#3A2C72`. Mint is lifted to `#2BE0AE` for text on dark.
- Contrast rules: indigo-950 on mint = 11:1; paper on indigo-900 = 13:1; indigo-900 on gold = 9:1; muted ink only on paper. Never gray text on coloured fields; use same-hue desaturated values.

## Spacing, radius, shadow

- Spacing base: 4px; scale 4, 8, 12, 16, 24, 32, 48, 64, 96, 128, 160.
- Radius: `--radius-xs: 2px` for labels, inputs, buttons and print slips; `--radius-lg: 16px` only for large overlays/device-like stages; circles only for seals, avatars, chart geometry. No pill buttons.
- Shadow approach: defined edges and hard print-offset shadows (`4px 4px 0`), never combined with diffuse elevation. 3D imagery supplies its own photographed light; UI adds none.

## Layout and composition

- Grid: 12-column editorial grid, max width 1360px, gutters `clamp(20px, 4vw, 56px)`.
- Spacing rhythm: tight groups (8–16px), generous section breaks (96–160px desktop, 64–96px mobile). Headings sit closer to the content they introduce.
- Signature layout move: asymmetric magazine cover hero (huge masthead type bleeding off the left, 3D OPay card balanced against a loop sculpture, receipt metadata rail on the edge); story chapters alternate paper/indigo spreads with one dominant object.
- Density: landing airy, story balanced, summary deliberate and table-led. Scanning: Z for landing, single focal point per story chapter.
- Responsive: mobile-first. Breakpoints 350px, 370px, 640px, 720px, 900px, 960px, 1200px. At ≤720px the landing and Wrapped story switch to the dedicated "pocket issue" composition; >720px keeps the original desktop/tablet layout. Mobile story deck fits 100svh with sticky bottom controls; charts simplify but keep labels.

## Components and states

- Buttons: one primary (indigo or mint filled, 2px radius, slight press offset), secondary (1.5px ink outline on paper / paper outline on dark), tertiary text with arrow. States: hover (colour shift + 2px translate), active (translate press), focus-visible (2px mint/gold box-shadow ring + 2px offset), disabled (40% opacity, no pointer), loading (inline label + progress indicator, no layout shift).
- Inputs: file dropzone is a labelled `<input type="file">` with visible instructions, drag-over highlighted state, keyboard activation, error text linked with `aria-describedby`.
- Tables: text left, amounts right, tabular-nums, light row rules, summary strips not zebra stripes.
- Overlays: native `<dialog>` with `showModal()`, labelled by heading, forms close via `method="dialog"`, light dismiss where safe via `closedby="any"` plus fallback, `overscroll-behavior: contain` on dialog and backdrop. Share studio uses a two-column desktop layout, stacked bottom-sheet feel on mobile.
- Empty/loading/error: validation summary "Statement check" card; processing stage list; designed error panel with specific cause and next action; zero-data patterns inside chapters (e.g. no fees) written as real insights, not blanks.
- Focus ring: `box-shadow: 0 0 0 2px var(--ring), 0 0 0 5px var(--ring-offset)`; never removed without replacement.

## Motion

- Duration scale: 140ms fast, 260ms normal, 420ms slow, 560ms story fold; easing `--ease-out: cubic-bezier(0.22, 1, 0.36, 1)`, `--ease-in-out: cubic-bezier(0.65, 0, 0.35, 1)`.
- What animates: transform and opacity only; chart drawing via stroke-dashoffset / scale, counters via rAF updating text (no layout thrash). CSS keyframes for entrance; content visible by default, enhancement classes applied after hydration.
- Reduced motion: `prefers-reduced-motion: reduce` swaps transitions for instant/fade (0.01ms), disables float/counter animation, keeps state changes legible.
- Signature motion: "Receipt Fold" chapter transitions (incoming sheet translates 28px + fades, clipped by the stage; outgoing leaves opposite), stamp-in serial labels, 3D objects float slowly (±8px, 6s) only when motion is allowed.

## Iconography

- Set: custom inline SVG icon set, 24px grid, 1.75px stroke, square caps/joins, 1px corner radius, 20/24px display sizes. Motion/asterisk stamps and category marks drawn on the same grid. No emoji as icons. Social glyphs are simplified official-style marks.

## Imagery and illustration

- Mode: pre-rendered 3D still-life objects + vector system.
- Objects (WebGL/Three.js studio renders, transparent WebP, 2 sizes): OPay Wrapped debit card, curling receipt roll, stacked Naira coins, OPay loop sculpture, thank-you envelope. One lighting set: warm upper-left key, mint rim light, soft contact shadow; mint ceramic/enamel, indigo lacquer, gold foil, paper.
- Vector: dashed receipt rules, perforation edges, serial stamps, custom charts, loop motif. No stock photos, no corporate-Memphis figures, no hand-coded mascots.
- Text-over-image: type never sits on 3D renders; objects have clear space on flat fields.

## Dark mode (in scope as art direction)

- Base bg: oklch(18.3% 0.080 285.1) `#110833`; fg paper `#F6F2E7`; elevation steps via surface `#1A0E4A` and border `#3A2C72`; no glow shadows. Accent mint lifted to `#2BE0AE`, gold to `#F7D06C`.

## Accessibility

- Contrast: all text pairs checked against AA in paper, indigo and mint modes; chart colors always paired with labels and values.
- Focus: visible 2px double ring on all interactive controls, skip link to content, logical DOM order.
- Keyboard: story deck uses Next/Previous buttons, chapter rail, arrow keys; share format/options are native buttons with `aria-pressed`; charts have text equivalents; dialogs are native `<dialog>` with browser focus management.
- Targets: 44px minimum for primary controls, 24px absolute floor for dense chart controls.
- Color independence: direction shown with words + icons, not colour alone. Reduced motion honored. Processing status announced via `aria-live="polite"` and native `<progress>`.

## Tokens (source of truth)

```css
:root {
  --font-display: "Bricolage Grotesque Variable", "Bricolage Grotesque", sans-serif;
  --font-body: "Instrument Sans Variable", "Instrument Sans", sans-serif;
  --font-mono: "DM Mono", ui-monospace, monospace;

  --paper: oklch(95.7% 0.011 95.2);       /* #F3F1E9 */
  --paper-bright: oklch(98.4% 0.007 97.3); /* #FBFAF5 */
  --ink: oklch(20% 0.047 287.1);          /* #15122A */
  --indigo-950: oklch(18.3% 0.080 285.1); /* #110833 */
  --indigo-900: oklch(26.2% 0.131 282.7); /* #210F60 */
  --indigo-800: oklch(31.7% 0.151 283.2); /* #2E1A7A */
  --indigo-700: oklch(40% 0.164 284.4);   /* #43309A */
  --mint-400: oklch(76.1% 0.150 168.0);   /* #1DCF9F */
  --mint-500: oklch(69.9% 0.139 167.7);   /* #16B98D */
  --mint-200: oklch(92.7% 0.062 173.2);   /* #BDF5E3 */
  --mint-100: oklch(95.9% 0.032 172.1);   /* #DDF9EF */
  --gold-400: oklch(85.3% 0.134 87.5);    /* #F4C95D */
  --gold-500: oklch(77.9% 0.144 84.2);    /* #E2AE33 */
  --muted: oklch(50.3% 0.041 291.9);      /* #64607A */
  --border: oklch(86.7% 0.017 91.6);      /* #D7D3C7 */
  --error: oklch(54.1% 0.171 30.0);       /* #BE3A2B */
  --success: oklch(69.9% 0.139 167.7);    /* #16B98D */
  --warning: oklch(77.9% 0.144 84.2);     /* #E2AE33 */

  --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px;
  --space-6: 24px; --space-8: 32px; --space-12: 48px; --space-16: 64px;
  --space-24: 96px; --space-32: 128px;
  --radius-xs: 2px; --radius-lg: 16px; --radius-round: 50%;
  --dur-fast: 140ms; --dur: 260ms; --dur-slow: 420ms; --dur-fold: 560ms;
  --ease-out: cubic-bezier(0.22, 1, 0.36, 1);
  --ease-in-out: cubic-bezier(0.65, 0, 0.35, 1);
  --ring: var(--mint-400); --ring-offset: var(--indigo-950);
}
```

- Adapter: plain CSS custom properties (no Tailwind). Tokens live in `src/styles/tokens.css`; all components reference tokens, no scattered hex except data-viz support colors.

## Cards and surfaces

- Cards/surfaces: defined edge (`1px solid`) or hard print-offset shadow, never both. Radius 2px, 16px only for large output preview stages. Padding at least 20px. No nested cards: receipts sit directly on paper/indigo fields. Story chapters are full-bleed spreads, not cards.

## Author credit and brand

- Display brand: **OPay Wrapped by Selim Abdulsalam**; the workspace folder keeps its original checkout path.
- Every clickable “Selim Abdulsalam” credit resolves to `https://selimabdulsalam.com` via `BRAND.creatorUrl` (`src/lib/brand.ts`): header/footer lockups, validation and error slips, summary footer, recap studio, downloadable card footers and the clickable link annotations inside every page of the recap PDF.
- Clickable author credits show the underlined words **Selim Abdulsalam** (with their prefix, e.g. “by Selim Abdulsalam” or “Built by Selim Abdulsalam”) — the domain is never repeated beside a link that already resolves to `https://selimabdulsalam.com`; the link’s `aria-label` and `title` still name the destination. Canvas/PDF footers keep the printed `selimabdulsalam.com · unofficial` line since canvas text is not clickable. The author’s name is underlined in mint, never boxed, never a third-party logo.
- The author credit is set in the body face at small size with a 1.5px mint underline; it is a signature, not a competing brand mark.

## Share studio

- Native `<dialog>` with three modes: **Share card**, **Recap PDF** and **Recap video** (tabs use compact labels so all three fit a phone row).
- Desktop: dark indigo dotted preview stage on the left (the “after-hours” counterpart to the paper site), paper control panel on the right with a fixed action dock so Download PNG / Share image / platform buttons never scroll out of view. The panel scrolls independently.
- Mobile ≤ 860px: full-screen sheet — preview stage (≈40dvh), scrollable control panel, dock pinned to the bottom safe area.
- Card formats: Portrait 1080×1350 (4:5, feed), Square 1080×1080 (1:1, feed + X), Story 1080×1920 (9:16, Stories + TikTok).
- Privacy switches: “Hide amounts” masks every naira figure as `₦••••••`; “Hide names” swaps people, merchants and the account holder’s first name for placeholders (e.g. *A favourite person*, *A regular spot*) across cards, captions and the PDF.
- The recap PDF is 13 pages (when all 11 chapters are present): every chapter as a 9:16 page plus “The full recap” (KPIs, glance, monthly table) and “The fine print” (categories, recipients, habits, fees, savings, observations, how we counted, statement check and disclaimer).
- Share cards and the recap PDF follow the same editorial-receipt vocabulary as the site: indigo/mint/paper/gold, mono labels, hard offset print shadows, receipt edges and custom barcode rules.
- **Recap video** — ~29 s reel with the selected theme track encoded in: WebCodecs via Mediabunny (MP4 H.264 + AAC at 720×1280 / 1280×720 when supported; otherwise WebM VP9/VP8 + Opus at 540×960 / 960×540, 15 fps). Variable-duration frames: dense intro/outro and slide-in transition frames plus one held still frame per settled chapter, so encoding runs faster than real time (measured fallback ~6.6–9.2 s, ~1.6 MB). Mobile 9:16 scenes are mobile-first centred posters (chapter kicker, centred title, square artwork card, supporting copy); landscape uses copy-left / story-card-right on alternating fields. Privacy switches and the three-mode studio layout apply; dock shows preparing/encoding progress and Cancel; no music selected disables the make-video action with a helper.

## Brand, credit and author link

- Product name in every surface: **OPay Wrapped by Selim Abdulsalam** (the workspace folder keeps its original checkout path; on-screen and exported brand uses "Wrapped").
- Author credit is editorial furniture: masthead lockup (`by Selim Abdulsalam`), receipt footers, story headers, summary footer, Share Studio, recap PDF pages, share-card chrome, captions and PDF metadata (`author: Selim Abdulsalam`). The product name OPay Wrapped by Selim Abdulsalam is the brand.
- Every clickable "Selim Abdulsalam" credit links to `https://selimabdulsalam.com` (`BRAND.creatorUrl`) in a new tab with `rel="noopener noreferrer"`. Exports print `selimabdulsalam.com · unofficial`; recap PDFs add clickable `doc.link()` annotations over footer and header credits on every page.
- Unofficial disclaimer sits beside the credit: "Not affiliated with, endorsed by or connected to OPay or its affiliates."
- Flat colour fields only (OPay indigo family, exact mint `#1DCF9F`, paper, gold); no decorative gradients except the dark dotted Share Studio stage and radial light baked into 3D renders.

## Share Studio layout

- Desktop: sheet `min(1040px, 100vw - 48px)` × `min(900px, 100dvh - 40px)`. Left: dark dotted preview stage. Right: scrollable paper panel (Format → Privacy → Card → Caption) plus a non-scrolling action dock (status, Download PNG / Share image, 4 platform buttons) so export is always visible. Recap video swaps the panel for Frame (Mobile/Laptop) + Privacy and a live canvas/video stage.
- Mobile ≤ 860px: full-screen sheet — header, preview stage (~40%), panel, bottom dock with two side-by-side action buttons and a 4-up platform row.
- Formats: Portrait 1080×1350 (4:5), Square 1080×1080 (1:1), Story 1080×1920 (9:16). Recap PDF: 13 story-format pages (11 chapters + 2 appendix pages with statement check and disclaimer). Recap video: Mobile 9:16 (720×1280 H.264 MP4 target; 540×960 VP9 WebM fallback) and Laptop 16:9 (1280×720 / 960×540), ~29 s, encoded offline via WebCodecs + Mediabunny (not real-time MediaRecorder) with the selected Deezer-preview theme track mixed in; variable-duration frames (dense transitions, one still frame per settled chapter) keep software fallback encoding under ~10 s and files ~1.6–7 MB. Portrait scenes are mobile-first centred posters: chapter kicker + big centred chapter title + centred square artwork card with print shadow + supporting copy, balanced vertically; landscape scenes keep copy-left/card-right.
- Story chapters auto-fit with measured CSS `zoom` when the window is shorter than the chapter. Desktop (>960px) uses a 0.6 floor; mobile (≤720px) has a full-viewport CSS composition with its own compact height tiers (≤760px and ≤640px) and uses zoom only as a safety net for unusually long real-data copy. Between 721px and 960px chapters keep their natural size.

## Story actions, soundtrack & quick share

- **Story header actions:** Full summary pill → soundtrack icon button (framed like the palette/icon buttons) → Colour palette → Exit. The soundtrack button opens a small themed `<dialog>` (**Wrapped soundtrack — “Calm Down” by Rema**) containing a 16:9 `youtube-nocookie.com` embed that loads only when opened; auto-play pauses while the modal is open. An “Open on YouTube” fallback and the internet/privacy note sit under the player.
- **Story footer:** Back/Pause on the left, a centred **share cluster** of four icon buttons (Share Studio, X, WhatsApp, Instagram), and Next/Full summary on the right. X and WhatsApp copy the caption and open intents; Instagram uses native share when available, else saves the portrait card + caption; a paper toast sits above the footer for feedback. ≤720 px keeps the footer on one compact row (labels visually hidden but preserved through aria-label); ≥370 px gives every control a 44px target, and narrower phones trim icon widths so the row stays inside 320px.
- **Finale:** labelled mint **Download full recap** button plus two square outline icon buttons for **Download recap video** and **Share this wrap**.
- **Fixes/polish:** category wheel arcs switch the active slice on hover as well as via the legend; the landing page drops the TOC (flagged), how/privacy/feature kickers, how lead, hero dateline, issue strip, hero lead, print bar, hero foot/scroll row, ticker, chapters section intro, figure labels, feature captions, the first feature’s headline, and the primary header nav (footer nav kept), centers the FAQ, tightens the three step paragraphs, updates the footer line, and calls the demo “sample demo”; the Selim Abdulsalam domain is removed wherever an author link sits beside it; summary check details are flagged off; the statement-check screen puts What we checked full-width before the CTA, removes the rows preview and turns Home/Back to home into matching `.flow__icon-btn` square icon buttons.

## Native theme music, audio & captions

- **Five selectable tracks** (30 s Deezer previews, fetched on demand via JSONP, no audio bundled, nothing fetched until a pick): Calm Down (Rema), Rush (Ayra Starr), Last Last (Burna Boy), Lonely At The Top (Asake), Essence (Wizkid feat. Tems). Picker lives in `MusicModal` + shared `MusicPicker` (also inside the recap-video panel); selection is persisted as `opay-wrapped:theme-music`; a single HTML `<audio>` element plays/loops previews; the story music icon nudges while no track is chosen. The modal explains that previews stream from Deezer and the selected track comes with the recap video.
- **Captions** (`buildCaption`): hook-first, per-slide copy grounded in the analysis (e.g. peak month, top recipient count, top category share, fee total, personality tagline, first observation), masked with `maskCopy` so privacy switches apply, ending with the product credit + URL. Old helper paragraph under the textarea and the redundant studio footer credit were removed.
- **Icons & finale helper:** Wrapped header/footer icon controls are borderless (hover fills + focus rings only, themed for all palettes). The finale video icon carries a small hand-drawn arrow + rotated “save it as a video” label, themed via tokens and non-overlapping at 320–1440 px.

## Mobile Wrapped and landing (≤720px)

- Direction: **pocket issue of the same magazine**. Full-bleed chapter colour fields, poster typography scaled with container-height units, a large outlined folio number per chapter, and all 3D art recomposed rather than removed. Desktop CSS is untouched; mobile rules live in final `max-width: 720px` blocks, with shorter-phone tiers at `max-height: 760px` and `max-height: 640px`.
- Story chrome: 50px header (brand, count, summary, music, palette, exit), 20px segmented progress rail, and a single-row footer (Back, Play, Share Studio, X, WhatsApp, Instagram, Next/Full summary) with 44px targets from 370px upward.
- Story compositions: Cover puts the name in gold, a 3-column receipt meta strip, and the card/ring/stamp below. Overview pairs ledger figures with the transaction slip and coins. Main Character stacks the headline and tilted receipt ticket with the receipt sculpture. Peak Month uses a two-column `DEC` badge header and white chart slip. VIPs pairs the thank-you envelope with the top-recipient panel, then a horizontal swipe deck of runners-up. Categories keeps the full wheel and turns the legend into a swipe row of chips. Busiest Day fits the whole statement calendar into the screen width (with a capped cell size for short statements) above a 2x2 stat grid. Fees shows the coin still-life beside the headline, 2x2 stats, and a four-column fee strip. Personality composes loop + plaque under compact traits. Observations is a horizontally snapping slip deck; cards carry `data-no-swipe`. Finale places the summary slip and floating card side by side with a single-row action bar and the hand-drawn video hint beneath the icon pair.
- Inner decks: VIP list, category legend, and observation slips scroll horizontally with scroll-snap, hidden scrollbars, visible peeks, and `data-no-swipe` guards so dragging a deck never turns the chapter. A fit-to-viewport `zoom` pass (using `offsetHeight` and a post-transition recheck) only steps in when real statement copy runs longer than the demo.
- Landing: hero fits 390x844 above the fold (copy, byline, 3D card, loop, seal, ticket strip, ticker edge); How it works, chapter features, and privacy principles become horizontal snap decks with peeks and swipe cues; the upload desk stays visible with a shorter dropzone; the native upload drawer fits 390x844 and 360x740 without scrolling and keeps inline upload errors inside it.
- Mobile Share Studio keeps its existing sheet, preview stage, scrollable panel, and sticky dock. The post-export prompt clears the dock (`bottom: 158px` + safe area) and stays solid and top-most while open.

## Slop audit

- Date: 2026-12-19 | Result: pass after desktop (1440×960), mobile (390×844) and production-build QA; zero console errors and zero horizontal overflow.
- No purple-blue gradient hero; flat indigo/mint/paper/gold fields. No emoji icons (custom Icon set + typographic marks). No pill soup (2px radius throughout; round shapes only where semantic). No nested cards. Three-role type lock with tabular data. Custom charts (MonthBars, CategoryWheel, CalendarHeatmap, TraitMeters, FlowBars) from real analysis values. Real 3D stills (WebP + small variants, 24–227 KB). Motion purposeful and reduced-motion safe. Copy data-derived (threshold-gated observations, deterministic persona).
- Compromises: desktop chapter fit uses CSS zoom on short viewports >960px; PDF pages are JPEG (0.92) with native metadata/links; export falls back to PNG download + caption when native share is unavailable.

## Motion system (story & site)

- Reference studied: OPayWrap (opaywrap.com) for pacing, not visuals — auto-advancing slides with a live progress meter, hold-anywhere pause, 90 ms stagger on fade-up reveals, easeOutCubic count-ups, delayed bar growth and a 460 ms horizontal slide transition.
- Story auto-play: on by default (`prefers-reduced-motion` users start paused), per-chapter dwell 8.5–12 s, one `requestAnimationFrame` loop drives both the mint progress fill and auto-advance; pause on hold anywhere, hover/focus of controls, open Share Studio, hidden tab, or the Pause button / Space key. Finale never auto-advances.
- Page turns: 460 ms `--ease-out-expo` translate + 1.5 % scale on incoming/outgoing slides; chapter content then cascades: top-level blocks 70/180/290 ms, split-head kicker → headline → copy, line-by-line copy for cover/biggest/personality/finale, art settling with `--ease-out-expo` scale-rise, six observation slips dealt like cards (individual `translate/rotate/scale` properties preserve each slip's tilt).
- Data motion: all naira/count figures use `Counter` with `easeOutCubic` and 220–460 ms start delays so they land after their card settles; MonthBars grow 300 ms + 42 ms/bar; CategoryWheel arcs draw via `stroke-dasharray` (220 ms + 70 ms/slice) with legend rows sliding in; heatmap cells wash in column-by-column (140 ms + 3 ms/week); recipient bars fill (460 ms + 70 ms/row); trait meters grow (380 ms + 90 ms/trait).
- Tokens added: `--dur-rise: 640ms`, `--ease-out-expo`, `--ease-out-soft`, `--ease-spring`. Individual transform properties (`translate`, `scale`, `rotate`) are used wherever base editorial tilts exist so entrances never wipe out rotations.

## Edition palettes

- Five named palettes selected from a compact swatch button in the story and summary headers: **Midnight Ledger** (default OPay indigo/mint/gold), **Mint Condition** (pine + mint + butter), **Gold Standard** (espresso + gold + emerald), **Sunday Best** (indigo + coral + cream), **After Hours** (graphite + neon mint + cream).
- Implemented as scoped custom-property remaps in `src/styles/themes.css` on `[data-theme]` for `.story` and `.summary-page`; all chapters, controls, progress meter and summary tables re-theme coherently without layout changes. Share cards/PDF stay on the official OPay edition palette, stated plainly in the palette popover.
- Palette popover: paper card with themed ink + accent offset shadow, swatch strip (dark/accent/gold/paper), name + tagline, radio semantics, arrow-key roving focus, Escape/outside-click dismiss; on mobile it becomes a fixed sheet inset 12px under the header. Auto-play pauses while it is open. Choice persists in `localStorage` (`opay-wrapped:edition-palette`) — non-sensitive preference only.

## Changelog

- 2026-12-19: Initial system created from OPay brand research (official logo SVG, mint #1DCF9F, indigo #210F60), Spotify Wrapped/GitHub Wrapped pacing research, and local-first product constraints.
- 2026-12-19: Added author credit rules, Share Studio action dock, chapter fit scaling, PDF appendix statement check + disclaimer; completed slop audit.
- 2026-12-19: QA coverage — 46 Vitest tests, 38 Playwright e2e checks on dev + production preview, full demo flow QA on desktop and mobile, 13-page PDF inspection.
- 2026-12-19: Motion pass inspired by OPayWrap: story auto-play with live progress fill, hold/hover/focus/dialog pause, staggered chapter choreography, delayed easeOutCubic count-ups, animated wheel arcs/heatmap/recipient bars, landing hero cascade and mark sweep, processing stage text swaps, summary top entrance.
- 2026-12-19: Added five named Edition palettes with live colour-token theming across story + summary (ThemePicker, themes.css, themes.ts), persisted preference, palette button in both headers, mobile-safe popover, and docs/tests.
- 2026-12-19: Annotation pass — landing/validation cleanups (flagged TOC + summary check details), sample-demo copy, Selim Abdulsalam-credit domain cleanup, icon share cluster + direct social quick shares, soundtrack mini player, 3-mode Share Studio with local 9:16/16:9 recap video recorder, wheel hover, icon-only finale actions, and mobile-safe footer/studio layouts.
- 2026-12-20: Rebalanced landing rhythm after copy removals (centred hero copy against the art, tighter chapter/feature/how/privacy spacing, 2-col features down to 901px, single col at ≤900px) and recoloured the Full summary page as a full-bleed colour-blocked annual report (indigo cover + mint KPI strip + alternating paper/butter/mint/indigo bands, receipt-slip observations, coloured closing/footer) driven by edition-palette tokens with contrast audits in all five themes; story-header Full summary pill kept neutral.
- 2026-12-20: Native theme-music picker (5 Deezer preview tracks, JSONP on demand, loop/pause/switch, persistence, helper copy) replacing YouTube; theme audio muxed into a faster ~29 s recap video built with Mediabunny/WebCodecs (variable-duration timeline, MP4 H.264/AAC where supported, VP9/Opus WebM fallback, mobile-centred portrait scenes, measured 6.6–9.2 s / ~1.6 MB fallback); hook-first captions; author credit renamed to Selim Abdulsalam; studio hint/footer copy removed; aspect-switch preview URL revocation race fixed; MIT license; ready for public repo.
- 2026-12-20: Festive hat accent removed after review; landing ticker restored as looping marquee, hero lead + first-feature h3 restored, 'Unofficial, and Open', product/credit sweep to Selim Abdulsalam, MIT license, launch config for opaywrapped.selimabdulsalam.com.
- 2026-12-20: Mobile Wrapped pass (≤720px): dedicated pocket-issue layouts for landing and all 11 chapters, hero fitting 390x844 above the fold, swipe decks for steps/feature cards/principles/VIPs/categories/observations, chapter folio watermarks, full-year mobile heatmap, compact height tiers, fit-to-viewport safety net, single-row 44px story controls, drawer fitting 390x844 and 360x740, and post-share popup clearing the studio dock. Desktop >720px untouched.
