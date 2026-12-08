# Food Trade Navigator

An independent, open-source explorer for official FAOSTAT agricultural trade. Follow a reporting country's suppliers and destinations, inspect national totals and historical trends, and export the observations behind each view. The pilot covers 11 commodities, 2010–2024, where FAOSTAT published observations. It is intended for analysts, researchers and public exploration.

**[Explore the live navigator](https://bakodramane.github.io/Food-Trade-Navigator/)** · [Developer portfolio](https://bakodramane.github.io/) · [Methodology](docs/methodology.md)

Developed by Dramane Bako as an independent open-source statistical dissemination project, the navigator demonstrates how agricultural trade statistics can support transparent exploration of bilateral trade patterns, supplier concentration and historical changes. It is not an official FAO product or a forecasting tool.

## What you can explore

- Bilateral import and export flows by reporter, partner, commodity and year, alongside national totals and rankings.
- Historical trends, year-on-year change, mirror declarations, and selected food-balance indicators with explicit product definitions.
- Supplier concentration and clearly labelled illustrative supplier-loss scenarios, not predictions.
- Shareable views, CSV and provenance exports, charts and animated trade visualisations.
- An English/French interface and an optional Streamlit dashboard for self-hosted exploration.

## Run locally

Use Git, Python 3.12 and Node.js 24. Python uses the standard library. The same commands run in a Linux shell or PowerShell with the corresponding Python executable. Allow roughly 1 GB of working disk space for the official archives and build.

```sh
npm ci
python -m pipeline fetch
python -m pipeline.approval
python -m pipeline build
npm run dev
```

Open `http://127.0.0.1:5173/Food-Trade-Navigator/`. The dev server does not watch the data folders, so after rebuilding a snapshot refresh the page. The public bulk endpoint requires no credentials. The approval command compares the downloaded release with the reviewed lock. For local exploration of a newer release, build it directly and inspect its manifest and reconciliation.

The local build accepts a previously downloaded catalogue as `catalogue.json` and official archives named `TM.zip`, `TCL.zip` and optionally `FBS.zip`. Copy the retrieval receipt if available. Otherwise the manifest marks the retrieval date as unrecorded.

```sh
python -m pipeline build --raw /path/to/local-input
python -m pipeline validate
python -m pipeline.reconcile
npm run build
npm run preview
```

The production preview uses port 4173 and the same repository subpath.

## Verify

```sh
python -m unittest discover -s tests
python -m pipeline.fixture --output fixture-data
python -m pipeline validate --output fixture-data
npm run build:fixture
npm run test:fixture
python -m pipeline.spotcheck --raw raw
python -m pipeline.secret_check
npm test
npm run lint
npm run format:check
ruff check pipeline tests streamlit_app
ruff format --check pipeline tests streamlit_app
npm audit --audit-level=high
npx playwright install chromium
npm run test:e2e
```

Install Ruff with `python -m pip install ruff==0.17.6`; CI uses the same version. The Streamlit dashboard has its own tests: install `streamlit_app/requirements.txt` in a virtual environment and run `python -m unittest discover -s streamlit_app/tests` (see [the dashboard guide](docs/streamlit.md)). `npm run format` applies the Prettier style. The isolated fixture exercises synthetic sources for offline ETL checks. `npm run build:fixture` writes a larger synthetic snapshot into a separate `dist-fixture/` build, and `npm run test:fixture` runs offline Chromium smoke tests against it, including a check for Content-Security-Policy violations. The synthetic site labels itself and never enters `dist/` or `public/data`. The Chromium suite uses the built official snapshot and has release-specific checks. On Linux, `npx playwright install --with-deps chromium` installs system dependencies where needed. If Chromium is already installed, set `CHROMIUM_PATH` to its executable. See [validation](docs/validation.md) for the checked release and test evidence.

## Explore

1. Search for a reporting country and commodity, then choose a year. Click a search box to list every name, then pick one, or type part of a name (for example `fra`) and press Enter.
2. Switch between imports and exports, and value or quantity. A selected country's import arrows point towards it.
3. Use **Totals** for the country choropleth and rankings. The linear or logarithmic legend recalculates for each year, measure and commodity.
4. Select a partner from the ranking or table. The map shows a limited number of links, with country names beside the dots and values beside the arrows (in the legend's unit). Crowded labels are hidden and reappear when you zoom in; **Labels** turns them off. The table and CSV include the full filtered source observations.
5. Read the profile, annual table and coverage before interpreting ranks or concentration. Use **Share view** to copy the filters and **Metadata JSON** to capture provenance.
6. Drag the map to pan, and pinch or use Ctrl/⌘ + scroll to zoom; the buttons do the same from the keyboard.
7. Use **Record video** to download the year-by-year view as a video: MP4 where the browser can encode it (Chrome, Edge), otherwise WebM. Each year is held for 1.5 seconds and keeps the current view, zoom and labels.
8. **Top 5 over time** follows the map view: the reporter's top 5 partners in Flows, and the top 5 reporting countries in Totals and Change. Switch between grouped columns and a bar-chart race, and download the chart (SVG), the series (CSV) or a video.

To share a running Python dashboard with colleagues instead, see the [Streamlit dashboard](docs/streamlit.md) in `streamlit_app/`.

Use the **Français** link in the header, or add `?lang=fr`, for the French interface. Country, commodity and flag names stay as published in the English FAOSTAT release.

The pilot provides import dependency and self-sufficiency for selected Food Balances product groups, plus a static supplier-loss scenario for observed imports. Open the regional or comparison panels to compare areas, use **Change** for year-over-year differences, or select a partner to view mirror declarations. Food Balances product definitions differ from some trade commodities and are identified in the panel.

See the [methodology](docs/methodology.md), [Streamlit dashboard](docs/streamlit.md), [data dictionary](docs/data-dictionary.md), [deployment and maintenance guide](docs/deployment.md), [country adaptation guide](docs/country-adaptation.md), [implementation plan](docs/IMPLEMENTATION_PLAN.md) and [status](docs/IMPLEMENTATION_STATUS.md).

The application code is Apache 2.0. See the [third-party notices](NOTICE.md) for data, map and dependency attribution. This independent project has no FAO endorsement.
