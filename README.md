<div align="center">
  <a href="https://opaywrapped.selimabdulsalam.com/">
    <img src="docs/readme/hero.jpg" alt="OPay Wrapped landing page. Your money went places." width="100%">
  </a>
  <h1>OPay Wrapped</h1>
  <p><b>Your year in money, with receipts.</b><br>
  Drop in a downloaded OPay statement and get a personal year-in-review: biggest month, favourite people, money personality, fees, habits and a full recap you can keep.</p>
  <p>
    <a href="https://opaywrapped.selimabdulsalam.com/"><img src="https://img.shields.io/badge/Try%20the%20demo-live-1DCF9F?style=for-the-badge&labelColor=210F60" alt="Try OPay Wrapped"></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-F4C95D?style=for-the-badge&labelColor=210F60" alt="MIT licence"></a>
    <img src="https://img.shields.io/badge/Statements-stay%20in%20your%20tab-F3F1E9?style=for-the-badge&labelColor=210F60" alt="Statements stay in your browser tab">
  </p>
  <p><sub>Unofficial project by <a href="https://selimabdulsalam.com">Selim Abdulsalam</a>. Not affiliated with OPay.</sub></p>
</div>

## What this is

OPay sends you a statement. It is useful, and also a wall of rows. OPay Wrapped turns that statement into a magazine-style money issue about your own year: the months that went hard, the people who got most of your transfers, the fees you did not notice, and the small patterns that only show up when you look at the whole year at once.

It runs entirely in your browser tab. No account, no upload, no backend, no "sign in with OPay". You pick a file, the page does the maths locally, and the statement is gone when you close the tab.

I built it because "Wrapped" experiences are fun, but they usually live on someone else's server. This one does not need a server at all.

## The 30-second tour

1. Open the [live demo](https://opaywrapped.selimabdulsalam.com/).
2. Press **Try the sample demo**. That builds a fake 340-transaction year in memory, so you can look around without handing over a real statement.
3. Flip through the chapters with the arrow keys, swipe on your phone, or let it play itself.
4. Open **Share Studio** to make a card, download the full recap as a PDF, or render a short recap video with theme music.
5. If you want to try your own statement, use a downloaded PDF, XLSX, XLS or CSV export. The file never leaves the device.

## What ends up in your Wrapped

- **The big picture:** external money in and out, net flow, and the months worth talking about.
- **Main-character transactions:** the largest single payment, your peak month, and where the money actually went.
- **Your people:** most frequent recipients and merchants, ranked by count, not just amount.
- **Categories and habits:** bills, food, transport, shopping, airtime, cash, savings and fees. Plus your busiest day, busiest hour, longest streak and after-hours share.
- **Fees, honestly:** total fees, fee events, average per fee, largest fee and a breakdown.
- **Money personality:** one of eight types, picked by a deterministic scoring model, with the evidence that earned it.
- **Observations:** plain notes that only appear when the data backs them up. No horoscope stuff.
- **A full recap:** every number, table, method and statement check in one colour-blocked annual report, plus a 13-page PDF, 11 share cards in three formats, and a recap video.

There are five colour palettes. The Wrapped recolours live, and the app remembers the palette, not the statement.

## What it reads

| Format | Notes |
| :-- | :-- |
| PDF | Text-based OPay statement exports, parsed in the page with `pdfjs-dist`. Locked PDFs ask for their password in a local prompt, then open in the same tab. Image-only or damaged PDFs get a readable error instead of a blank screen. |
| XLSX / XLS | OPay workbooks, read with SheetJS. |
| CSV | OPay CSV exports, or the synthetic sample in `public/samples/opay-wrapped-demo-2026.csv`. |

Files are capped at 25 MB. Parsing is deliberately fussy: headers, section labels, dates and amounts are normalised, then every row is checked. Mirrored transfers between your own OPay sections are removed, along with Spend & Save and OWealth savings-pocket moves, so regular spending and income are not distorted. All amounts are handled as integer kobo before formatting. If the statement includes opening and closing balances, the app checks that the maths adds up; if not, it says what it could validate.

## Privacy, in plain words

- **No backend.** Parsing, analysis, PDF generation and video rendering all run in the browser.
- **No credentials.** It never asks for your OPay login, PIN, OTP, card number or BVN.
- **No statement storage.** Statement data lives in memory for the tab only. Palette and music choices are saved as harmless preferences. Refreshing or closing the tab clears the statement.
- **Very few network calls.** The page loads from GitHub Pages, the author credit links to selimabdulsalam.com, and Deezer is contacted only when you preview or use a theme track. Nothing is sent to either service with your statement data.
- **Cookieless aggregate analytics.** The site records page views, daily unique visitors and completed Wrapped runs through a small Cloudflare Worker + D1 service. It sends no statement data, file names, amounts, names or cookies. No third-party analytics script is loaded.
- **Support is opt-in.** The [Bless my OPay 😂](https://opaywrapped.selimabdulsalam.com/support/) page contacts the existing apex-contact Worker for Paystack checkout and support notes. Notes are emailed through Resend to oasiscreationshub@gmail.com. None of this touches your statement data.
- **Sharing is opt-in.** Nothing leaves the tab until you save a file or tap a share button.

## Run it locally

You need Node.js 20 or newer and npm.

```bash
npm install
npm run dev        # http://127.0.0.1:5173/
```

| Script | What it does |
| :-- | :-- |
| `npm run dev` | Vite dev server on `127.0.0.1:5173` |
| `npm run build` | Type-check with `tsc --noEmit` and build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm test` | Vitest unit suite for parsing, analytics and share helpers |
| `npm run test:e2e` | Headless end-to-end checks; starts its own Vite server |
| `npm run analytics -- 7d` | Read anonymous pageview, unique visitor and Wrapped counts from the analytics Worker |
| `npm run fixtures` | Regenerate the synthetic CSV, XLSX and PDF statements |
| `npm run render:3d` | Re-render the 3D still lifes in `src/assets/renders/` |

No environment variables, API keys or backend are needed.

### Tests and checks

- Unit tests cover PDF layout parsing, duplicates, internal transfer pairs, reconciliation, personas, formatting, masking, captions, intent URLs, the video timeline and the music catalogue.
- The end-to-end script drives CSV, XLSX and PDF uploads through validation, errors, cancellation, resume, keyboard chapter navigation, the share dialog and reduced-motion behaviour.
- The QA flow runs the demo at desktop (1440x960) and mobile (390x844), renders the cards and the 13-page PDF, and checks for overflow and console errors.
- All fixtures are synthetic. No real statement is in the repo.

## How it is put together

```text
src/
  App.tsx                  stage flow, file pipeline, session resume
  components/
    Landing.tsx            editorial landing page
    SupportPage.tsx        Bless my OPay 😂 support page (Paystack + notes)
  analytics/                cookieless Cloudflare Worker + D1 analytics (see analytics/README.md)
    UploadDesk.tsx         drag and drop, demo button
    story/                 story screen, chapters, charts
    ShareStudio.tsx        cards, recap PDF and recap video
    ThemePicker.tsx        five live colour palettes
    MusicModal.tsx         five theme tracks with Deezer previews
  lib/
    parse/                 pdf, pdf-layout, csv, excel, amounts
    analyze.ts             totals, months, recipients, categories
    statement.ts           validation and reconciliation
    persona.ts             money personality scoring
    observations.ts        threshold-based notes
    share/                 canvas cards, masking, captions
    video/                 recap video via Mediabunny + WebCodecs
  styles/                  tokens, landing, story, share, themes
fixtures/                  synthetic statements for tests
scripts/                   fixtures, QA, 3D renders, e2e
DESIGN.md                  art direction and design system
```

The stack is Vite 8, React 19, TypeScript and plain CSS custom properties. No Tailwind. `pdfjs-dist` reads PDFs, SheetJS reads spreadsheets, PapaParse reads CSV, `jspdf` writes the recap PDF, and `mediabunny` handles the video muxing. Theme music previews stream from Deezer when selected and are never bundled.

## Share Studio

| Output | What you get |
| :-- | :-- |
| Cards | 11 slides in portrait, square and story sizes, painted on canvas at full resolution |
| Privacy switches | **Hide amounts** and **Hide names** apply to cards, captions and the PDF |
| Captions | Per-slide hooks that use real figures and end with the credit line |
| X / WhatsApp | Copies the caption and opens the platform intent; attach the saved PNG |
| Instagram / TikTok | Uses the native share sheet when the browser supports file sharing, otherwise saves the PNG and copies the caption |
| Recap PDF | 13 pages: every chapter plus a full recap and a fine-print appendix |
| Recap video | About 29 seconds, phone (9:16) or laptop (16:9), with the selected track mixed in. MP4 where WebCodecs supports it, WebM otherwise |

## Things I know are still imperfect

- OPay can change its statement layout. Unknown layouts fail with a message asking for another export, and Excel or CSV is usually the safest bet.
- Some insights depend on the columns in your export. No times means no busiest hour. No balances means no kobo-level reconciliation.
- Categories, personality and observations are deterministic rules made for reflection, not financial advice.
- Instagram and TikTok do not offer web intents for image posts, so Share Studio falls back to the native share sheet or a manual upload.
- The site is live on the custom domain [opaywrapped.selimabdulsalam.com](https://opaywrapped.selimabdulsalam.com/); the default `recluse-sage.github.io/opaywrapped/` address redirects there.

## Deploying it yourself

The site is a static Vite build. `.github/workflows/deploy.yml` runs `npm ci` and `npm run build` on every push to `main`, then deploys `dist/` to GitHub Pages. `public/CNAME` and the Cloudflare CNAME record (`opaywrapped → recluse-sage.github.io`, DNS only) point the custom domain at GitHub Pages, with HTTPS enforced. `public/robots.txt` and `public/sitemap.xml` point at that domain, and `index.html` has matching canonical and Open Graph tags.

## Credits and licence

Built by [Selim Abdulsalam](https://selimabdulsalam.com). OPay Wrapped is an independent, unofficial project and is not connected to OPay or its affiliates. OPay and the OPay logo belong to their owner and are used only to identify the statements this app reads.

The code, copy and original design are under the [MIT licence](LICENSE), copyright 2026 Selim Abdulsalam. Bundled fonts are under the SIL Open Font License. Theme track previews come from Deezer and are not part of this repository.
