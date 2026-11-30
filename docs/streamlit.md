# Streamlit dashboard

`streamlit_app/` is an optional Python dashboard over the same FAOSTAT snapshot as the static explorer. It is meant for sharing a running dashboard with colleagues: on your own computer, on a machine on a trusted network, or on a hosting service once a reviewed snapshot is published. Nothing in this repository deploys it.

## Which one to share

| | Static explorer (GitHub Pages) | Streamlit dashboard |
| --- | --- | --- |
| Hosting | Static files, no server; the gated Pages workflow in `docs/deployment.md` | A running Python process |
| Who can open it | Anyone with the public address | Whoever can reach the server; access control depends on the host |
| Panels | Everything: map, ranking, top 5, trends, coverage, Food Balances, scenario, regions, mirror, comparisons | Map, top 5 over time (columns and race), annual trend, data tables |
| Exports | CSV, SVG, metadata, country brief, video recordings | CSV, chart images from the chart menus |
| Languages | English and French | English |

For a public link, enabling the Pages deployment is the simpler route. Choose Streamlit when colleagues should use a Python dashboard they can extend, or when the host can restrict who sees it.

## Run it

Use Python 3.12 or later. CI runs Python 3.12. From the repository root:

```sh
python -m venv .venv
.venv/Scripts/python -m pip install -r streamlit_app/requirements.txt   # Windows
# .venv/bin/python -m pip install -r streamlit_app/requirements.txt     # Linux and macOS
python -m pipeline fetch
python -m pipeline.approval
python -m pipeline build
.venv/Scripts/streamlit run streamlit_app/app.py
```

Then open `http://localhost:8501`. If a snapshot is already built in `public/data`, skip the pipeline commands. The filters in the sidebar and the chosen section are kept in the address, so a copied link reopens the same view.

## Choose the data

| Setting | Meaning |
| --- | --- |
| none | Read `public/data` and `public/world.json` from this repository |
| `FTN_DATA_DIR` | Read another local snapshot folder, for example `fixture-data` for the labelled synthetic test data |
| `FTN_DATA_URL` | Read a published site over HTTPS, for example `https://bakodramane.github.io/Food-Trade-Navigator/`. The address is the site root that holds `data/` and `world.json`. Plain `http://` is refused. |

Set them as environment variables, or `FTN_DATA_URL` as a Streamlit secret. Every file is size-limited and checked for the expected shape before use, and results are cached for an hour.

## Share it on a trusted network

```sh
.venv/Scripts/streamlit run streamlit_app/app.py --server.address 0.0.0.0 --server.port 8501
```

Colleagues on the same network then open `http://<computer name>:8501`. The dashboard has no sign-in, so only do this on a network you trust, allow the port in the firewall deliberately, and stop the process when you are done. For wider access, ask your IT team for a host behind your organisation's authentication.

## Host it on Streamlit Community Cloud

The snapshot is not stored in Git, so a hosted dashboard must read it from a published copy:

1. Complete the redistribution review and publish the reviewed snapshot with the Pages workflow (`docs/deployment.md`).
2. In Community Cloud, create an app from this repository with the entry point `streamlit_app/app.py`. Its dependencies come from `streamlit_app/requirements.txt`.
3. Add the secret `FTN_DATA_URL` with the Pages address.
4. Review the app's sharing settings in the current Streamlit documentation before inviting colleagues, and confirm that the FAO terms allow the intended audience.

Community Cloud and other hosts are third-party services. Check their terms and data location before use.

## Privacy

`streamlit_app/.streamlit/config.toml` turns off Streamlit's usage statistics. The dashboard sends no telemetry of its own and contacts only the configured data address. Keep `secrets.toml` files out of Git; `.gitignore` excludes them.

## Charts

The dashboard follows the static explorer's rules:

- Altair (Vega-Lite) draws the Equal Earth flow map with great-circle links, arrowheads, country names and values. Labels use the same greedy placement as the web map: crowded labels are hidden, and their values stay in the tooltips and tables.
- Altair also draws the totals map, the grouped columns and the annual trend.
- An ECharts timeline draws the bar-chart race, with its own play button and a save-image control.
- Colours follow the country through the same validated categorical palette.

`st.echarts_chart` cannot register custom map geometry, and Streamlit recommends Vega-Lite or ECharts over Plotly for two-dimensional charts. That is why the dashboard needs no charting package beyond Streamlit.

## Verify

```sh
.venv/Scripts/python -m pip install ruff==0.17.6
.venv/Scripts/ruff check streamlit_app
.venv/Scripts/ruff format --check streamlit_app
.venv/Scripts/python -m unittest discover -s streamlit_app/tests
```

The tests check that the ranking, colour, projection and label logic matches the web explorer, including reference coordinates from d3-geo. They also run the app headlessly with `streamlit.testing.v1.AppTest` against the synthetic fixture, which they build into a temporary folder. CI runs them in the `streamlit` job.

## Limitations

- The interface is English only. Country, commodity and flag names are as published in the English FAOSTAT release.
- Label placement is computed for a 900-pixel-wide map, so on a much narrower window some labels may touch. Hover for exact values.
- The dashboard has no Food Balances, scenario, regional, mirror or comparison panels and no video export. Use the static explorer for those.
