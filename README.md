# OPay Wrapped by Oasis

An unofficial, local-first year-in-money experience. Drop in a downloaded OPay statement (PDF, XLSX, XLS or CSV) and get a story-driven Wrapped: the big picture, main-character transactions, peak month, VIPs, categories, busiest day, fees, money personality, things you didn’t notice, a full printed recap, and share-ready cards.

Everything runs in the browser tab. Statements are never uploaded, stored or sent anywhere, and the app never asks for OPay login details, a PIN, an OTP or card numbers.

Built by [Oasis](https://selimabdulsalam.com) · unofficial · not affiliated with OPay.

> Workspace note: the project folder keeps the requested spelling `opay wrappped by oasis`. The product and display name use the correct spelling: **OPay Wrapped by Oasis**.

---

## Quick start

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev        # http://127.0.0.1:5173/
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server on `127.0.0.1:5173` |
| `npm run build` | Type-check (`tsc --noEmit`) and build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm test` | Vitest unit suite (parsing, analytics, share helpers) |
| `npm run test:e2e` | Headless end-to-end checks (starts its own Vite server) |
| `npm run fixtures` | Regenerate the synthetic CSV / XLSX / PDF fixtures |
| `npm run render:3d` | Re-render the 3D still lifes in `src/assets/renders/` |

No environment variables, API keys or backend are needed.

---

## The journey

1. **Landing** — the editorial “money issue”: a how-to for downloading an OPay statement, privacy explainer, sample CSV, and the sample demo.
2. **Upload or demo** — drag/drop or pick a file (max 25 MB). A “Try the sample demo” button loads a generated 340-transaction year so the whole experience can be explored without a real statement.
3. **Processing** — local parsing and analysis with a five-stage progress meter. Cancel is always available.
4. **Statement check** — rows read/parsed, external transactions, mirrored internal transfers removed, fees included, opening/closing balance reconciliation (or an honest “rows validated” state when the export has no balances). The screen puts **What we checked** front and centre before the primary CTA; the raw row preview was removed. The summary page’s statement-check accordion is hidden non-destructively behind `FEATURE_FLAGS.summaryStatementCheckDetails`.
5. **Wrapped story** — 11 chapters with keyboard arrows, swipe, progress segments and chapter navigation. Chapters that are not meaningful for a statement are gracefully omitted.
6. **Full financial recap** — a colour-blocked annual-report page with every figure, table, methodology and statement check: indigo cover, mint KPI band, alternating paper / butter / mint / indigo sections, receipt-slip observations, coloured closing block and footer. Every band reads from the edition-palette tokens, so the recap recolours with the chosen theme.
7. **Share studio** — cards in portrait (4:5, 1080×1350), square (1:1, 1080×1080) and story (9:16, 1080×1920), privacy switches, captions, PNG download, platform actions, the complete 13-page recap PDF, and a local ~57-second recap video in phone (9:16) or laptop (16:9) framing.

Session state (the parsed statement, current chapter and last screen) stays in memory for the tab only; leaving the Wrapped and returning offers **Resume Wrapped**. Refreshing or closing the tab clears everything.

---

## What gets analysed

- **Totals** — external money in and money out, net flow, transaction count (wallet + savings rows). Mirrored internal transfers between your own OPay sections (matched by opposite direction, time, amount and reference) are excluded from both totals so nothing is double-counted; the savings-side row feeds savings habits instead.
- **Biggest single transaction** — largest external row by amount, in or out.
- **Peak month** — highest external money-out month, with the full month-by-month chart and monthly table.
- **Average monthly spend** — external money out ÷ calendar months in the statement range (including partial months).
- **Most frequent recipients** — people and merchants ranked by count (excluding fees, internal transfers, cash withdrawals and your own account name), with amounts, categories and shares.
- **Categories** — deterministic keyword rules over transaction narrations (transfers to people, bills & utilities, shopping & leisure, food & groceries, transport & fuel, airtime & data, cash & withdrawals, savings, fees, everything else).
- **Busiest day & habits** — most active day, weekday distribution, busiest hour, active days, longest streak, after-hours (10pm–5am) share, calendar heatmap.
- **Fees & charges** — total fees, fee events, share of money out, average per fee, largest fee, and fee breakdown.
- **Savings** — net kept in OWealth, auto-saved, withdrawn and interest earned.
- **Money personality** — one of eight types chosen by a deterministic scoring model across generosity, spending mix, pace, timing, ticket size and saving habits, with trait meters and evidence.
- **Observations** — data-backed notes (e.g. after-midnight activity, round-number payments, cash reliance, longest streaks) generated only when their thresholds are met.
- **Validation** — duplicate removal, invalid row skipping, independent totals check, opening + credits − debits = closing balance check (when balances are present), and warnings for anything that does not line up.

All amounts are handled in integer kobo before formatting. See `src/lib/analyze.ts`, `src/lib/statement.ts`, `src/lib/persona.ts` and `src/lib/observations.ts`.

---

## Supported statements

- **PDF** — text-based OPay statement PDFs (Wallet Account and OWallet/Savings sections), parsed with `pdfjs-dist` in-page. Password-protected PDFs, image-only scans and damaged files produce a clear, friendly error screen.
- **XLSX / XLS** — OPay exported workbooks (SheetJS).
- **CSV** — OPay CSV exports or the sample file in `public/samples/opay-wrapped-demo-2026.csv`.
- 25 MB limit. Files are read locally via `File.arrayBuffer()`.

Parsing is defensive: header names, section labels, date formats and amount formats are normalised, then every row is validated and reconciled. The synthetic fixtures cover CSV, XLSX and a two-section PDF statement.

---

## Edition palettes (colour themes) & demo

The story header (and the summary header) has a palette button that opens **Edition palette — “Choose your colour story”**. Five named themes recolour the entire Wrapped story and summary live, and the choice is remembered on the device (the preference only — never statement data):

| Palette | Mood |
| --- | --- |
| **Midnight Ledger** *(default)* | OPay indigo, mint marks, gold tape. |
| **Mint Condition** | Pine darks, fresh mint, butter highlights. |
| **Gold Standard** | Espresso ink, warm gold, emerald receipts. |
| **Sunday Best** | Cream paper, coral stamps, indigo ink. |
| **After Hours** | Graphite night, neon mint, cream type. |

Each theme is a scoped remap of the colour tokens (`src/styles/themes.css`), so every chapter keeps its composition and contrast: dark spreads, paper pages, the month field and the fees page all shift together. Share cards and the PDF keep the official OPay edition palette (noted inside the picker). Auto-play pauses while the palette is open and resumes when it closes; choose any option to see the story behind recolour instantly.

**Demo:** click **Try the sample demo** on the landing page (hero or upload desk) to generate the synthetic 340-transaction 2026 statement in memory — no file needed. The demo then flows through processing → statement check → the auto-playing Wrapped story → full summary → share studio, so the palettes and motion can be tried immediately.

## Motion

Inspired by the pacing of OPayWrap (opaywrap.com) — the feel, not the look:

- **Self-playing story** — each chapter plays for 8.5–12 s with a live mint progress line. Hold anywhere, hover/focus the controls, open Share Studio, switch tabs or press Space / the Pause button to pause; it resumes from the exact same spot. `prefers-reduced-motion` starts paused. The final chapter never auto-advances.
- **Choreographed page turns** — a 460 ms expo-eased slide lands first, then the chapter cascades: kicker → headline → copy, blocks rising on 70/180/290 ms beats, art settling with a hint of scale, slips dealt like cards. The winning receipt gets its own rotate-settle.
- **Numbers that count** — totals, fees, recipients and analysis figures count up with easeOutCubic starting 220–460 ms after their card arrives. Charts animate in layers: month bars grow with a per-bar delay, category arcs draw around the ring while legend rows slide in, the calendar heatmap washes in by week column, recipient bars fill and trait meters grow.
- **Landing & processing** — the hero cascades on load with a highlight sweep behind *places.*, 3D stills breathe on hover, and the processing screen swaps stage copy with a soft rise as each step ticks over.
- Every animation is transform/opacity based, respects `prefers-reduced-motion`, and auto-play is driven by a single requestAnimationFrame loop that writes to the DOM directly (no per-frame React re-renders).

## Sharing and downloads

| Output | Details |
| --- | --- |
| Share cards | 11 slides × 3 formats (portrait 1080×1350, square 1080×1080, story 1080×1920), rendered on `<canvas>` at full resolution |
| Privacy switches | **Hide amounts** (every naira figure becomes `₦••••••`) and **Hide names** (people, merchants and your first name are replaced by placeholders) — applied consistently to cards, captions and PDF |
| PNG | One click download with descriptive file names, e.g. `opay-wrapped-2026-overview-story-no-amounts-no-names.png` |
| X / WhatsApp | Copies the caption, opens the platform’s web intent in a new tab; attach the downloaded PNG there |
| Instagram / TikTok | Uses the Web Share sheet with the image file where the browser supports it (`navigator.canShare({ files })`); otherwise saves the PNG and copies the caption with short instructions |
| Full recap PDF | All chapters as full-resolution 9:16 pages plus two appendix pages: “The full recap” (KPIs, glance, monthly table) and “The fine print” (categories, recipients, habits, fees, savings, observations, methodology, statement check, disclaimer). Oasis credit links are clickable on every page |
| Recap video | ~57 s reel (3 s opening title, all chapters with animated transitions, closing card) rendered locally at 1080×1920 (Mobile 9:16) or 1920×1080 (Laptop 16:9). Respects Hide amounts / Hide names. Silent (no audio track). Saved as MP4 (H.264) where the browser can encode it, otherwise WebM (VP9/VP8). Recording runs in real time — keep the tab open and visible (~1 minute). |

Sharing is always user-initiated: nothing leaves the browser until you choose a platform or save a file.

---

## Story quick actions, soundtrack & recap video

- **Header actions** — Full summary pill, soundtrack note button, palette picker and exit. The soundtrack button opens a compact **Wrapped soundtrack** modal that embeds *Rema — Calm Down* from YouTube (`youtube-nocookie.com`). YouTube is not contacted until the modal opens; playback needs internet, auto-play pauses while it is open and resumes on close. There is also an “Open on YouTube” fallback link.
- **Footer share cluster** — the old text buttons are now icon buttons: **Share Studio** (opens the full studio for this chapter), **X**, **WhatsApp** and **Instagram**. X / WhatsApp copy the caption and open the platform intent; Instagram uses the native share sheet with the rendered portrait card where available, otherwise saves the PNG and copies the caption. A brief toast confirms each action. On phones the footer becomes two rows (navigation above, share cluster below) so all four icons fit at 390 px.
- **Finale actions** — **Download full recap** stays labelled; the recap video and share-wrap buttons are now icon-only squares (`Download recap video`, `Share this wrap`).
- **Recap video entry points** — the finale video icon opens Share Studio straight on **Recap video**; the same tab is always available inside Share Studio alongside **Share card** and **Recap PDF**. Choose **Mobile 9:16** or **Laptop 16:9**, toggle privacy, then **Record & download video**. A live preview, progress bar and **Cancel recording** button stay visible while the reel renders. The module lives in `src/lib/video/recap-video.ts`; recording uses `canvas.captureStream(30)` + `MediaRecorder` with no server and no extra dependency. WebM recordings from MediaRecorder may report no duration metadata in some players; MP4/H.264 is selected first wherever the browser supports it (modern desktop Chrome/Safari).
- **Wheel hover** — category arcs on the wheel now switch the active slice on hover/pointer entry as well as the legend list.
- **Non-destructive removals** — `src/lib/feature-flags.ts` holds `landingChapterToc` (the landing “Inside the issue” TOC) and `summaryStatementCheckDetails` (the summary check-details accordion). Both are `false`; flip either to `true` to bring the original block back without touching layout.

---

## Privacy and security

- **Local only** — parsing, analysis, validation, card rendering and PDF generation all happen in the browser. There is no backend, no telemetry, no analytics and no remote upload.
- **No credentials** — the app never asks for OPay login details, PIN, OTP, card numbers or BVN.
- **No storage** — statements are held in memory only for the life of the tab; there is no localStorage/IndexedDB persistence.
- **External links** — the Oasis credit link (`https://selimabdulsalam.com`), X/WhatsApp share intents when clicked, the sample CSV download, and YouTube only when the soundtrack modal is opened.
- **Unofficial** — OPay Wrapped by Oasis is an independent project. Not affiliated with, endorsed by or connected to OPay or its affiliates. OPay and the OPay logo are trademarks of their respective owner.

---

## Project structure

```
src/
  App.tsx                     stage machine + file pipeline + session resume
  main.tsx                    entry, fonts, CSS imports
  components/
    Landing.tsx, UploadDesk.tsx, FlowScreens.tsx, SummaryScreen.tsx
    ShareStudio.tsx           native <dialog> share studio (cards + recap PDF + recap video)
    story/                    StoryScreen, Chapters, Charts
    Brand.tsx, Icon.tsx, Motion.tsx
  lib/
    parse/                    pdf, pdf-layout, csv, excel, tabular-core, amounts, index
    analyze.ts, statement.ts, persona.ts, observations.ts, categories.ts, recipients.ts
    money.ts, dates.ts, copy.ts, demo-data.ts, brand.ts, renders.ts, opay-mark.ts
    share/                    cards.ts (canvas painters), canvas-kit.ts, mask.ts, export.ts
  styles/                     tokens, base, landing, flow, story, summary, share
  assets/renders/             3D still lifes (webp + small variants)
fixtures/                     synthetic CSV / XLSX / PDF statements
public/samples/               downloadable synthetic CSV
scripts/                      fixture generator, 3D renderer, e2e / visual QA helpers
DESIGN.md                     design system, art direction, share studio spec, slop audit
```

Stack: Vite 8, React 19, TypeScript, plain CSS custom properties (no Tailwind), `pdfjs-dist`, `xlsx` (SheetJS), `papaparse`, `jspdf` (dynamically imported), Vitest, Playwright-core.

---

## Testing

- **Unit tests** (`npm test`, 46 tests): parsing (PDF layout, reconciliation, duplicates, internal pairs, CSV/XLSX/PDF fixtures), analytics (controlled statements, personas, formatting), and share helpers (file names, masking, captions, intent URLs, formats).
- **End-to-end** (`npm run test:e2e`, 38 checks): starts a private Vite server and drives the dedicated Agent Chromium via Playwright-core:
  - CSV, XLSX and PDF fixture uploads through validation into the story
  - inline errors for unsupported/empty files; error screen for unreadable CSV/PDF; “Try another file” recovery
  - cancelling processing leaves the app on the landing page
  - session banner, resume to validation/story/summary, chapter position restored
  - keyboard chapter navigation, focus trap inside the share dialog, keyboard format selection, Escape closes and restores focus, scroll-lock cleanup
  - reduced-motion mode and touch swipe on mobile
- **Visual / flow QA** (`scripts/qa-flow.mjs`): exercises the full demo flow in headless Chromium at desktop (1440×960) and mobile (390×844), rendering all 11 cards unmasked and masked, downloading a PNG and the 13-page PDF, and checking horizontal overflow and console errors. Verified with zero console errors and zero overflow at both sizes; the PDF was rendered back through `pdfjs-dist` to inspect all 13 pages.
- The production build (`npm run build` + `npm run preview`) was checked with the same upload and demo flows, including PDF parsing and recap PDF generation.

All test statements are synthetic (`fixtures/opay-wrapped-demo-2026.*`). No real statement data is bundled.

---

## Notes and limits

- OPay statement layouts can change. Unrecognised layouts fail safely with guidance to try another export format (Excel/CSV are usually the most reliable).
- Insights depend on what the statement includes: exports without times cannot compute busiest hour; exports without balances show “Rows validated” instead of a kobo-level reconciliation.
- Categories, personality and observations are deterministic rules built for fun and reflection — not financial advice.
- Instagram and TikTok do not offer web intents for image posts; the studio therefore uses the native share sheet where available and otherwise saves the PNG and copies the caption for manual posting.

---

Made by [Oasis](https://selimabdulsalam.com). OPay Wrapped by Oasis is an unofficial project.
