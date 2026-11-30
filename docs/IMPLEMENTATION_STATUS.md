# Implementation status

Branch `feat/food-trade-navigator-mvp` starts from `9a746945360354269ec8c44806dedb7136b46d3e`. The phase checkpoints are `b0abc4c` (audit and plan), `55e8c2f` (official data foundation), `d9502c7` (interactive explorer), and `c183b61` (statistical validation and analytical extensions). See the branch tip for release preparation and subsequent fixes.

| Phase | Result |
| --- | --- |
| Audit | Official catalogue, licences, units and schema checked. Apache 2.0 code licence preserved. |
| Data foundation | Reproducible official bulk ingestion, size-limited ZIP streaming, schema and duplicate checks, source lock, flags and reconciliation. Real 2010–2024 pilot snapshot built. |
| P0 explorer | Directed flow map, national choropleth, keyboard table and search, ranking, national profile and trends, pilot portfolio, coverage, filters, share links, metadata and safe CSV. |
| P1 | Food Balances ratios, supplier exposure and observed alternatives, regional shares, country comparisons, year playback and change maps, diversification in annual tables, matched unit values, mirror diagnostics and country brief export. |
| Release | Tests, evidence, review-only refresh, gated Pages workflow and deployment guide. Public release requires review and GitHub owner enablement. |

## Review follow-up (`claude/dazzling-rubin-1bzqsb`)

A review against the implementation brief added:

- Compound annual growth (CAGR) as a tested pure function, shown under the annual trend with missing intermediate years stated.
- Hatched missing data and a separate negative-correction colour on the totals and change maps, with legend keys. The previous light grey was close to the lowest palette step.
- Per-colour arrowhead markers, so flow direction does not depend on `context-stroke` support.
- An SVG map download with title, legend description, source, vintage, boundary note and link.
- A stricter production Content-Security-Policy: the build removes the development websocket and `'unsafe-inline'` style allowances.
- A larger synthetic browser fixture in an isolated `dist-fixture/` build, plus a CI job running offline Chromium smoke tests on every pull request.

The release-specific Chromium suite was not re-run in that review because the FAOSTAT bulk host was unreachable from the review environment.

A second pass on the same branch (30 November 2026) added:

- Real-data verification: the locked TM, TCL and FBS archives were downloaded, matched the release-lock SHA-256 digests, and the 10-test official-data Chromium suite passed before and after the changes below.
- A French interface. All interface text lives in `src/i18n/en.ts` and `src/i18n/fr.ts`; `?lang=fr` selects French, shared links keep the language and a header link switches it. FAOSTAT data labels (countries, commodities, regions, flags) remain in the English source release. CSV and metadata columns stay machine-readable English. The French wording should be reviewed by an FAO-familiar translator before institutional use.
- Map navigation: drag to pan, two-finger pinch and Ctrl/⌘ + wheel (including trackpad pinch) to zoom about the pointer. A plain wheel still scrolls the page. The buttons remain as the keyboard alternative.
- Food Balances groups: the panel states that a group such as "Rice and products" describes the whole group, and names the other traded items sharing it (paddy and milled rice). `pipeline/food_balances.py` fails the build if a new mapping shares a group without being listed in `SHARED_GROUPS`.
- Lint and format checks in CI: ESLint with typescript-eslint, Prettier and Ruff (lint and format), all pinned. The one-off formatting commit is listed in `.git-blame-ignore-revs`.
- Pan buttons enlarged to 24 px; the desktop page failed the WCAG 2.2 AA target-size rule before. The real-data mobile scan now also uses the WCAG 2.2 AA tags.
- Long provenance notes wrap inside exported SVG maps.

## Map labels, video, top 5 and Streamlit (`claude/map-labels-video-top5-streamlit`)

Started from `main` at `529503c` on 30 November 2026. The plan, decisions and per-milestone evidence are in [the plan](plans/labels-video-top5-streamlit.md). This work added:

- **Map labels.** Country names beside the partner and reporter dots and values beside the arrows on the flows map.
  - Placement is greedy and priority-ordered, never overlaps, and avoids the dots and the map buttons.
  - Labels keep a constant on-screen size, are enlarged on narrow screens, and wrap long official names.
  - They use the interface's system font stack with a white halo, have a toggle, and are included in SVG exports.
- **Video recording** of the year-by-year view with browser APIs only: MP4 where supported, WebM otherwise.
  - Frames carry the title, legend, provenance and a year stamp. The user's view is restored.
  - Stopping or changing the view discards the recording.
- **Top 5 over time.** The card follows the map view (partners in Flows from TM, reporting countries in Totals and Change from TCL).
  - Grouped columns follow the year selector and playback. A bar-chart race has its own slider and play button.
  - Colours come from a validated palette and follow the country. A table view, SVG, CSV and video downloads are included.
- **A Streamlit dashboard** in `streamlit_app/` over the same snapshot, with shareable filter links, the labelled flow map, the top-5 columns and race, the trend and CSV downloads.
  - [The dashboard guide](streamlit.md) covers local, trusted-network and Community Cloud use. Nothing is deployed.

Validation on Windows with Chrome for Testing 159:
- `npm test`: 41 tests.
- Fixture Chromium suite: 11 tests. Real-data Chromium suite: 10 tests.
- Streamlit: 20 unittest and AppTest cases.
- Lint and format checks pass.
- Real-data MP4 recordings were inspected for playback (23.6 s for 15 years at 1800 × 1164).

CI adds a `streamlit` job on Python 3.12.

## Limitations and remaining work

- The 11-item pilot covers selected crop, meat and dairy lines. The full leaf catalogue has yet to be classified and validated. The app covers annual observations and reports local gaps. It does not include fisheries or forestry.
- TM, TCL and Food Balances releases can differ in vintage and commodity scope. No local mirror imputation is used. The 90% concentration threshold is an interpretation guardrail. The latest joint year is selected by source availability. Per-country gaps remain visible.
- P1 backlog includes a full national adapter; the French translation awaits a terminology review. Food Balances and main trade views use independently defined products. The scenario does not estimate exposure relative to food-balance supply across those mixed definitions.
- P2 includes UN Comtrade and monthly HS detail, additional languages and advanced network or customs adapters. No FAOSTAT authenticated API contract was verified. The anonymous official bulk adapter meets the release path.
- The current boundary treatment and FAO third-party terms need institutional review before publication. No hosted availability or institutional endorsement has been verified. See [deployment steps](deployment.md).
- Map labels use estimated text widths. Collisions are avoided at the rendered scale, so the set of visible labels depends on the window size. Video recording runs in real time and needs `MediaRecorder` with canvas capture. Browsers without it see a disabled button. The Streamlit dashboard is English only and covers a subset of the panels.
- [Validation evidence](validation.md) describes tests and skips. The absence of map-only information allows a table workflow on devices without WebGL. Formal WCAG conformance and institutional deployment are pending.
