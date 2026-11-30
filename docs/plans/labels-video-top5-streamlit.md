# Plan and progress: map labels, video recording, top-5 chart and Streamlit app

This file is the hand-off for any agent or maintainer continuing this work. Read it fully, then check the **Progress** table and the branch history before editing. Follow `AGENTS.md` in the parent folder (British English, a commit per milestone, verified pushes to the task branch, no merge, no deployment).

| | |
| --- | --- |
| Task branch | `claude/map-labels-video-top5-streamlit` |
| Base | `main` at `529503c4060e29ee1d1529e3af286c3998d73646` |
| Remote | `origin` = `https://github.com/bakodramane/Food-Trade-Navigator.git` |
| Authorised | Commits and pushes to the task branch, a **draft** PR to `main`. Not authorised: merging, Pages dispatch, Streamlit Community Cloud deployment, new paid services. |

## Requests (maintainer, 30 November 2026)

1. In the global map, display country names next to the dots and values beside the arrows, with suitable fonts.
2. Allow the user to record and download a sequence of the annual dynamic view.
3. Include a specific downloadable and dynamic visualisation with histograms of the top 5 countries' time series.
4. Consider a Streamlit app to share the dashboard with colleagues directly.

## Decisions (answered by the maintainer)

- **Recording format:** browser-native video, no new dependency. MP4 where `MediaRecorder` supports it (Chrome, Edge), WebM otherwise (Firefox, Playwright's Chromium).
- **Top-5 chart:** both forms in one card, switchable: grouped columns by year, and a bar-chart race.
- **Which countries:** follow the map view, like the existing ranking panel. Flows view: top 5 partners of the selected reporter (FAOSTAT TM). Totals and Change views: top 5 reporting countries worldwide (FAOSTAT TCL, levels).
- **Streamlit:** a native Streamlit app reading the same built snapshot, plus a sharing guide. Nothing is deployed.

## Codebase facts the plan relies on

- Vite + TypeScript, no framework. `src/main.ts` builds the whole page and state (`State`, `change()`, `render()`, `populate()`, `updateMap()`, `toggleAnimation()`, `exportMap()`, `tradeData()`). `src/map.ts` draws the D3-geo SVG map (`drawMap`, `applyView`, `exportSvg`, `exportStyles`); the projection is `geoEqualEarth().scale(145).translate([450, 255])` and the SVG viewBox is `0 25 900 445`. `src/viewport.ts` holds zoom/pan (`transform`, zoom 1–5).
- Interface text lives in `src/i18n/en.ts` and `src/i18n/fr.ts`; `tests/i18n.test.ts` fails unless both define the same keys and arities, and long French strings must differ from English.
- Data: `public/data` (gitignored; a real 2010–2024 snapshot exists on the maintainer's machine). Layout in `docs/data-dictionary.md`: `totals/{item}/{year}.json` rows `[area, key, value, flag, note]`; `partners/{item}/{reporter}.json` rows `[year, key, partner, value, flag]` for every year; keys `iv`, `iq`, `ev`, `eq`; units 1,000 USD or tonnes. Only areas with `kind === 'country'` are ranked or mapped.
- `read()` in `src/data.ts` caches up to 96 JSON files. `download()` and `csvCell()` (formula-injection safe) are reused for exports.
- CSP in `index.html`: `img-src 'self' data:`; the production build removes `'unsafe-inline'` styles and websockets (`vite.config.ts`). Inline `style` *properties* set from script are fine; no `<style>` injection in the page.
- Tests: `npm test` (node test runner, pure modules), `npm run build:fixture` + `npm run test:fixture` (synthetic offline site, Playwright, CSP violation check), `npm run test:e2e` (real snapshot). Fixture years are 2021–2024; Egypt (59) imports wheat (15) from Russian Federation (185) worth 3,900 in 2024.
- Python: pipeline is standard library only, Ruff 0.17.6, CI on Python 3.12. The maintainer's machine has Python 3.14 and Streamlit 1.56 globally.

## Milestones

### 1. Labels on the flows map

- New pure module `src/labels.ts` (unit-tested in `tests/labels.test.ts`): greedy placement in screen space. Priority: reporter name, selected partner, then partners by value; value labels anchored at each arrow's midpoint. Try offsets (right, left, above, below; value labels above/below), hide a label whose estimated box (characters × font size) overlaps a placed label or a dot. Re-run when zoom changes so more labels appear when zoomed in. Hidden labels keep the `<title>` tooltips.
- `src/map.ts`: `drawMap` takes `labels: boolean` and per-flow `name` and `valueText` (formatted in `main.ts`). Append `<g class="map-labels">` last in the viewport layer, `pointer-events: none`. Each label is `<g transform="translate(x y) scale(1/zoom)"><text>` so size, halo and offsets stay constant on screen. Value anchor: `projection(curve(0.5))`. `applyView` re-scales and re-places labels when zoom changes (state kept in a `WeakMap` per SVG). Add label rules to `exportStyles`.
- Fonts: `'Inter','Aptos','Segoe UI',system-ui,-apple-system,'Helvetica Neue',Arial,sans-serif` (no bundled web font: SVGs rasterised for video cannot use page web fonts). Names 600, ~10.5 viewBox units, `#1d3228`; reporter 700, ~12 units, `#184a33`; values 600, ~9.5 units, tabular numerals, `#1f5c40` (selected `#8f3f1b`); white halo with `paint-order: stroke`, 3 units, round joins.
- `src/main.ts`: pass `label(code)` and `format(value, compact)`; flows legend adds "Arrow labels in {unit}"; a **Labels** toggle (`aria-pressed`, on by default) in `.map-links`. CSS and en/fr strings.

### 2. Record the annual animation as video

- New `src/recorder.ts`: pure `pickVideoType(isSupported)` (order: `video/mp4;codecs=avc1.42E01E`, `video/mp4`, `video/webm;codecs=vp9`, `video/webm;codecs=vp8`, `video/webm`) and `videoExtension(type)`, unit-tested in `tests/recorder.test.ts`; `svgToImage(svg)` through a `data:image/svg+xml;base64` URL (allowed by CSP); `createRecorder(width, height, type)` with a canvas, `captureStream(30)` and `MediaRecorder`, redrawing the held frame on a timer; `stop()` resolves to a Blob.
- `exportSvg(root, title, subtitle, notes, options?)` gains optional `styles` (reuse by the chart) and `stamp` (large year stamp on frames).
- `src/main.ts`: **Record video** button beside "Download map (SVG)". Disabled with an explanation when unsupported or the map is unavailable. Stop playback, make filters and view buttons `inert`, step through `availableYears(item)` ascending using the animation's update pattern (`history.replaceState`, `await render()`), build each frame with `exportSvg` plus the year stamp, draw at 1800 px wide (even dimensions), hold 1.5 s (last frame 2.5 s), download `faostat-map-animation-{item}-{country}-{view}-{first}-{last}.{mp4|webm}`. Status shows progress; the button becomes **Stop recording**; stopping, `change()`, `popstate` or a hidden tab cancels and discards. Always restore the original year and partner. Keeps current zoom, pan, view and labels.

### 3. Top 5 over time (columns and race)

- New pure `src/topfive.ts` (unit-tested in `tests/topfive.test.ts`): `seriesFromPartners`, `seriesFromTotals` → `Map<code, Map<year, {value, flag}>>` (countries only); `topCodes(series, year, n = 5)` by nonnegative value, ties by code; `raceRanking(series, year, n)`.
- New `src/charts.ts`: SVG grouped columns (years on x, five bars per year for the selected year's top 5, a band on the selected year that follows the year selector and playback, gaps for missing observations with a note, compact y ticks) and a race (horizontal bars re-ranked each year, large year label, values at bar ends, CSS transitions disabled under `prefers-reduced-motion`, own slider and play/pause). Stable colour per country from a validated categorical palette (use the `dataviz` skill); extra countries get a neutral tone and every bar is named.
- `src/main.ts`: full-width card `#top-five` between the map workspace and the trend grid; caption such as "Top 5 suppliers of Egypt in 2024 · Wheat · 1,000 USD · FAOSTAT TM"; Columns/Race toggle; legend chips select the partner or country; downloads: SVG (generalised `exportSvg` frame with provenance), CSV (year, rank, area code and name, value, unit, flag, source, release, item, direction, reporter; via `csvCell`), **Record video** (one frame per year via `recorder.ts`); `<details>` table alternative. Flows uses `currentPartners`; Totals/Change load each year's totals with `getTotals` (async with the abort signal, like `renderTrend`).

### 4. Streamlit app (`streamlit_app/`)

> **Deviation (recorded during implementation):** the bundled Streamlit 1.67 guidance recommends Vega-Lite or ECharts over Plotly for 2D charts, and `st.echarts_chart` cannot register map geometry. The app therefore uses Altair for the maps, columns and trend and an ECharts timeline for the race; Plotly is not a dependency. See `docs/streamlit.md`.

- First create `.venv` (gitignored) and install the pinned `streamlit_app/requirements.txt` (Streamlit ≥ 1.57), then read the Streamlit skill's bundled docs before writing Streamlit code.
- `snapshot.py`: data from `FTN_DATA_DIR` (default `public/data`) or HTTPS-only `FTN_DATA_URL` (env or `st.secrets`), timeouts and size limits, shape validation like `src/data.ts`, `st.cache_data`.
- `analysis.py`: pure functions with the web app's top-5, race and bilateral/national semantics.
- `figures.py`: Plotly flow map (`Scattergeo`, great-circle arcs with arrow markers, names beside dots, values at arc midpoints, same font stack), top-5 grouped bars and race (`animation_frame`, native play button), annual trend.
- `app.py`: sidebar filters (country, commodity, year, flow, measure, view), tabs Map, Top 5, Trend, Data; downloads: CSV and self-contained chart HTML (`include_plotlyjs=True`); provenance caption, synthetic-data banner for the fixture, no-endorsement note.
- `.streamlit/config.toml` brand theme (location per Streamlit docs), pinned `requirements.txt`, `tests/` (unittest on the synthetic fixture plus a `streamlit.testing.v1.AppTest` smoke run).
- `docs/streamlit.md`: Streamlit versus the Pages site; local run; sharing on a trusted network (`--server.address 0.0.0.0`, no built-in authentication); Community Cloud with `FTN_DATA_URL` pointing at a reviewed published snapshot (check access settings in current Streamlit docs); FAO redistribution review still applies.
- CI: new `streamlit` job on Python 3.12 (install requirements, Ruff on `streamlit_app`, build fixture, run app tests). NOTICE: Streamlit, Plotly, pandas.

### 5. Docs and hand-off

README Explore and Verify sections, `docs/IMPLEMENTATION_STATUS.md` section, draft PR body with validation evidence, final report per `AGENTS.md` section 7.

## Tests to add

- `npm test` script includes `tests/labels.test.ts`, `tests/recorder.test.ts`, `tests/topfive.test.ts`.
- `tests/fixture.spec.ts`: labels show "Russian Federation" and "3.9K" and the toggle hides them; SVG export contains labels and font rules; Record video downloads a non-empty `.webm`/`.mp4` and restores the year; top-5 card ranks Russian Federation first, switches to the race, and downloads CSV and SVG with provenance; mobile axe check including the new card.

## Verification commands

```sh
npm test
npm run lint
npm run format:check
npm run build
npm run build:fixture
npm run test:fixture
npm run test:e2e
python -m unittest discover -s tests
ruff check pipeline tests streamlit_app
ruff format --check pipeline tests streamlit_app
python -m unittest discover -s streamlit_app/tests
npm audit --audit-level=high
python -m pipeline.secret_check
```

Also check the real snapshot in a browser (Egypt · wheat · imports, 10 and 20 links, zoomed into Europe, French interface, mobile width) and run `streamlit run streamlit_app/app.py`.

## Progress

Update this table with each milestone commit (short SHA, date, validation).

| Milestone | Status | Commit | Validation |
| --- | --- | --- | --- |
| 0. Plan hand-off | Done | this commit | n/a |
| 1. Map labels | Done | `9baece6` | `npm test` 31/31; lint, tsc; fixture Chromium 9/9; real-data Chromium 10/10; visual check on real data |
| 2. Video recording | Done | `640a0ba` | `npm test` 34/34; fixture Chromium 10/10 (WebM or MP4 download, stop and restore); real-data Chromium 10/10; real-data MP4 checked: 15 years, 23.6 s, 1800 x 1164, frames inspected |
| 3. Top-5 card | Done | `8024bee` (CI test fix `25a845c`) | `npm test` 41/41; fixture Chromium 11/11; real-data Chromium 10/10; real data checked: columns, tooltip, race playback, chart MP4 (478 KB), mobile width with sideways scroll; palette validated (adjacent CVD ΔE 9.1, normal 19.6; contrast relief via legend, labels and table) |
| 4. Streamlit app | Done | `40f2eea` | 20 unittest and AppTest cases pass (Python 3.14 locally; CI job on 3.12); Ruff clean; agent-API run of every section on the real snapshot with no exceptions or warnings; visual check of map, columns and race |
| 5. Docs and PR | Done | the commit updating README and status | README Explore and Verify, status section, PR body |

## How to resume

1. `git fetch origin && git switch claude/map-labels-video-top5-streamlit && git pull --ff-only`.
2. Compare the Progress table with `git log --oneline main..HEAD`; if they disagree, trust the commits and report the discrepancy.
3. Run `npm ci`, then `npm test` and `npm run build` to confirm a clean starting point. The real-data E2E suite needs `public/data` (see README); the fixture suite does not.
4. Continue with the first milestone not marked Done. Commit, push, verify with `git ls-remote --heads origin refs/heads/claude/map-labels-video-top5-streamlit`, and update the table.
