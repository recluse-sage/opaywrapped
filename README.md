# OPay Wrapped by Selim Abdulsalam

**Live:** [opaywrapped.selimabdulsalam.com](https://opaywrapped.selimabdulsalam.com) · **Repo:** [recluse-sage/opaywrapped](https://github.com/recluse-sage/opaywrapped)

An unofficial, local-first year-in-money experience. Drop in a downloaded OPay statement (PDF, XLSX, XLS or CSV) and get a story-driven Wrapped: the big picture, main-character transactions, peak month, VIPs, categories, busiest day, fees, money personality, things you didn’t notice, a full printed recap, and share-ready cards.

Everything runs in the browser tab. Statements are never uploaded, stored or sent anywhere, and the app never asks for OPay login details, a PIN, an OTP or card numbers.

Built by [Selim Abdulsalam](https://selimabdulsalam.com) · unofficial · not affiliated with OPay.

> Workspace note: the project folder keeps its original checkout path; the product and display name are **OPay Wrapped by Selim Abdulsalam**.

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

1. **Landing** — editorial “money issue” tuned as a story funnel: **Hero → looping marquee ticker → Three steps / How it works → Upload desk → Chapters / what you get → Privacy + FAQ → Footer**. The indigo ticker strip (“Biggest month ✳ Favourite people ✳ …”) is a true CSS marquee (duplicated track translating −50% in a loop, paused on hover/focus, still six-item set under reduced motion). Privacy’s third principle reads “Unofficial, and Open”. Each section uses its own colour band so the action peak (upload) sits between the dark explainer and the proof (chapters). Copy and motion are intentionally left as written; the landing carries the demo link, guide slip, warnings and sample CSV.
2. **Upload or demo** — drag/drop or pick a file (max 25 MB). A “Try the sample demo” button loads a generated 340-transaction year so the whole experience can be explored without a real statement.
3. **Processing** — local parsing and analysis with a five-stage progress meter. Cancel is always available.
4. **Statement check** — redesigned as a **slide-like, single-viewport screen** that fits without page scroll at 1440×960, 1394×699 and 390×844. Rows read/parsed, external transactions, mirrored internal transfers removed, fees included, opening/closing balance reconciliation (or an honest “rows validated” state when no balances) are compressed into the What we checked board; the raw row preview is gone. The sample-demo disclaimer is a small auto-collapsing helper (icon + label retracts after a few seconds; hover/focus reveals the full note). The summary page’s statement-check accordion is hidden non-destructively behind `FEATURE_FLAGS.summaryStatementCheckDetails`.
5. **Wrapped story** — 11 chapters with keyboard arrows, swipe, progress segments and chapter navigation. Chapters that are not meaningful for a statement are gracefully omitted. Header icons are borderless; the music button opens a native five-track theme picker; the finale adds a hand-drawn “save it as a video” callout to the recap-video icon.
6. **Full financial recap** — a colour-blocked annual-report page with every figure, table, methodology and statement check: indigo cover, mint KPI band, alternating paper / butter / mint / indigo sections, receipt-slip observations, coloured closing block and footer. Every band reads from the edition-palette tokens, so the recap recolours with the chosen theme.
7. **Share studio** — cards in portrait (4:5, 1080×1350), square (1:1, 1080×1080) and story (9:16, 1080×1920), privacy switches, hook-first captions, PNG download, platform actions, the complete 13-page recap PDF, and a local ~29-second recap video in phone (9:16) or laptop (16:9) framing with your theme music encoded in.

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
| Captions | Hook-first, data-backed copy per slide (e.g. “December 2026 had me moving differently…”), with names and ₦ amounts masked when privacy switches are on and the credit “Made with OPay Wrapped by Selim Abdulsalam — unofficial. https://selimabdulsalam.com” appended. The old helper paragraph under the caption and the extra card/video footer credit line were removed. |
| X / WhatsApp | Copies the caption, opens the platform’s web intent in a new tab; attach the downloaded PNG there. Story footer also has one-tap X / WhatsApp icon buttons |
| Instagram / TikTok | Uses the Web Share sheet with the image file where the browser supports it (`navigator.canShare({ files })`); otherwise saves the PNG and copies the caption. Story and studio platform buttons share the same behaviour |
| Full recap PDF | All chapters as full-resolution 9:16 pages plus two appendix pages: “The full recap” (KPIs, glance, monthly table) and “The fine print” (categories, recipients, habits, fees, savings, observations, methodology, statement check, disclaimer). Author links are clickable on every page |
| Recap video | ~29 s reel (opening title, all chapters, closing card) with **theme music encoded into the file**. Mobile 9:16 / Laptop 16:9; respects Hide amounts / Hide names. Encoded locally with **WebCodecs + Mediabunny**: MP4 (H.264 + AAC) at 720×1280 / 1280×720 when the browser supports it, otherwise WebM (VP9 + Opus) at 540×960 / 960×540, 15 fps. Variable-duration frames (dense slide-in transitions + one held frame per settled chapter) make encoding faster than real time — measured at ~6.6 s landscape / ~9.2 s portrait and ~1.6 MB in the software fallback; no real-time recording wait. No track selected = button disabled with a helper. |

Sharing is always user-initiated: nothing leaves the browser until you choose a platform or save a file.

---

## Story quick actions, soundtrack & recap video

- **Header actions** — Full summary pill, theme-music button, palette picker and exit. Icons in the Wrapped header/footer are borderless (no boxes around the music, palette, close, share or social icons), with subtle fill on hover and clear focus rings that follow the edition palette.
- **Native theme music (no YouTube)** — the music button opens **“Pick your theme music”**, a small paper modal listing five real tracks with 30-second previews:
  1. **Calm Down** — Rema
  2. **Rush** — Ayra Starr
  3. **Last Last** — Burna Boy
  4. **Lonely At The Top** — Asake
  5. **Essence** — Wizkid feat. Tems
  Pick a track and it plays natively via a single HTML `<audio>` element (looping while you flip through; tap again to pause; choosing another switches). Previews are fetched on demand from Deezer’s official preview CDN (JSONP lookup + signed MP3 URL, cached in memory for 8 minutes) — no audio is bundled in the repo and nothing is requested until you choose a track. The selection persists as a harmless local preference (`opay-wrapped:theme-music`); the music button nudges gently while no track is chosen, and the recap-video panel repeats the helper (“Pick a track to give your video sound”).
- **Footer share cluster** — icon-only **Share Studio**, **X**, **WhatsApp** and **Instagram** buttons. X / WhatsApp copy the caption and open the platform intent; Instagram uses native share where available, otherwise saves the portrait card and copies the caption. A brief paper toast confirms each action. On phones the footer splits into two rows (navigation row + centred share row) so all four icons fit at 390 px.
- **Finale actions** — labelled **Download full recap** plus icon-only **Download recap video** (with a hand-drawn arrow + small “save it as a video” helper) and **Share this wrap**.
- **Recap video** — enter from the finale video icon or Share Studio → **Recap video**. Choose Mobile 9:16 / Laptop 16:9, pick a theme track (required; 30-second preview is decoded and mixed into the export), toggle privacy switches, then **Make my video**. Scenes are composed once, frames encoded through Mediabunny → WebCodecs (MP4 H.264/AAC where supported, WebM VP9/Opus fallback), and the music is looped/faded into a stereo 48 kHz AAC/Opus track. Encoding runs faster than real time with a progress bar and **Cancel export**; files are typically a few MB instead of tens of MB. Portrait scenes are purpose-built for mobile — a vertically centred poster (chapter kicker + title, bespoke square artwork card, supporting copy) instead of the desktop-style story cards with bottom dead space; landscape keeps the copy-left / card-right spread. The selected track’s title/artist is stored in the video metadata comment.
- **Captions** — rewritten per-slide hooks with real data, masked consistently when privacy switches are on, ending with “Made with OPay Wrapped by Selim Abdulsalam — unofficial. https://selimabdulsalam.com”.
- **Wheel hover** — category wheel arcs switch the active slice on hover/pointer entry as well as via the legend.
- **Non-destructive removals** — `src/lib/feature-flags.ts` holds `landingChapterToc` (the landing “Inside the issue” TOC) and `summaryStatementCheckDetails` (the summary check-details accordion). Both are `false`; flip either to `true` to bring the original block back without touching layout.

---

## Festive accent

- A custom-drawn **Santa hat** (fixed festive red/cream/ink palette, not tied to the five edition palettes) sits on the **Wrapped** wordmark in UI brand lockups, perches on the **3D OPay Wrapped card** in the landing hero (gentle 5.6 s bob; paused under reduced motion), and is drawn into the canvas chrome header so it carries into share cards, the recap PDF pages and the recap video. The official OPay logo itself is never altered; the favicon gets a tiny matching hat.

---

## Privacy and security

- **Local only** — parsing, analysis, validation, card rendering and PDF generation all happen in the browser. There is no backend, no telemetry, no analytics and no remote upload.
- **No credentials** — the app never asks for OPay login details, PIN, OTP, card numbers or BVN.
- **No storage** — statements are held in memory only for the life of the tab; there is no localStorage/IndexedDB persistence.
- **External links** — the author credit link (`https://selimabdulsalam.com`), X/WhatsApp share intents when clicked, the sample CSV download, and Deezer only when you pick/preview a theme track or export a scored video.
- **Unofficial** — Opay Wrapped is an independent unofficial project. Not affiliated with, endorsed by or connected to OPay or its affiliates. OPay and the OPay logo are trademarks of their respective owner.

---

## Project structure

```
src/
  App.tsx                     stage machine + file pipeline + session resume
  main.tsx                    entry, fonts, CSS imports
  components/
    Landing.tsx, UploadDesk.tsx, FlowScreens.tsx, SummaryScreen.tsx
    ShareStudio.tsx           native <dialog> share studio (cards + recap PDF + recap video)
    ThemePicker.tsx, MusicModal.tsx, MusicPicker.tsx
    story/                    StoryScreen, Chapters, Charts
    Brand.tsx, Icon.tsx, Motion.tsx
  hooks/
    useThemeMusic.ts          single native <audio> controller + persisted track choice
  lib/
    parse/                    pdf, pdf-layout, csv, excel, tabular-core, amounts, index
    analyze.ts, statement.ts, persona.ts, observations.ts, categories.ts, recipients.ts
    money.ts, dates.ts, copy.ts, demo-data.ts, brand.ts, renders.ts, opay-mark.ts
    music.ts                  five-track catalogue, Deezer JSONP previews, audio prep
    themes.ts, feature-flags.ts
    video/                    recap-video.ts (Mediabunny/WebCodecs scenes + music mux)
    share/                    cards.ts (canvas painters), canvas-kit.ts, mask.ts, export.ts
  styles/                     tokens, base, landing, flow, story, summary, share, themes, music
  assets/renders/             3D still lifes (webp + small variants)
fixtures/                     synthetic CSV / XLSX / PDF statements
public/samples/               downloadable synthetic CSV
scripts/                      fixture generator, 3D renderer, e2e / visual QA helpers
DESIGN.md                     design system, art direction, share studio spec, slop audit
LICENSE                       MIT (code, copy, original design/renders)
```

Stack: Vite 8, React 19, TypeScript, plain CSS custom properties (no Tailwind), `pdfjs-dist`, `xlsx` (SheetJS), `papaparse`, `jspdf` (dynamically imported), `mediabunny` (WebCodecs muxing), Vitest, Playwright-core.

---

## Deployment (GitHub Pages)

- Launch domain: **https://opaywrapped.selimabdulsalam.com/** — `public/CNAME` is copied into `dist/` by Vite and `public/robots.txt` + `public/sitemap.xml` point search engines at the canonical URL (`index.html` carries matching `canonical` and `og:url` tags).
- `.github/workflows/deploy.yml` builds with `npm ci && npm run build` on every push to `main` and deploys `dist/` with GitHub Pages Actions.
- One-time repo setup: **Settings → Pages → Source: GitHub Actions**, custom domain `opaywrapped.selimabdulsalam.com`; at the DNS provider add `CNAME opaywrapped → recluse-sage.github.io` (then enable **Enforce HTTPS** once the certificate is issued).
- GitHub repo description stays the boilerplate one-liner: “A local-first web app built with Vite, React and TypeScript.”

---

## Testing

- **Unit tests** (`npm test`, 55 tests): parsing (PDF layout, reconciliation, duplicates, internal pairs, CSV/XLSX/PDF fixtures), analytics (controlled statements, personas, formatting), share helpers (file names, masking, captions, intent URLs, formats), recap-video timeline/file naming, and the five-track music catalogue.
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

## Author credit

Clickable author credits read **Selim Abdulsalam** everywhere and open `https://selimabdulsalam.com` in a new tab: landing header/footer, privacy/legal lines, story/footer lockups, validation/footer credit, summary footer, Share Studio, downloadable card chrome, PDF pages and metadata. The product name is **OPay Wrapped by Selim Abdulsalam**.

## License

The source code, copy and original design/renders are released under the **MIT License** — see [`LICENSE`](./LICENSE), © 2026 Selim Abdulsalam. Bundled fonts are distributed under the SIL Open Font License by their authors; “OPay” and the OPay logo remain trademarks of their owner and are used only to identify the statements this unofficial project reads. Theme-music previews stream from Deezer and are not part of this repository.

---

Made by [Selim Abdulsalam](https://selimabdulsalam.com). OPay Wrapped by Selim Abdulsalam is an unofficial project.
