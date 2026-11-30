"""Food Trade Navigator dashboard for sharing with colleagues (Streamlit).

Run from the repository root after building a snapshot (see docs/streamlit.md):

    streamlit run streamlit_app/app.py

It reads the same FAOSTAT snapshot as the static explorer, from ``public/data`` by default,
``FTN_DATA_DIR`` for another local folder, or ``FTN_DATA_URL`` for a published site.
"""

from __future__ import annotations

import pandas as pd
import streamlit as st
from dashboard import analysis as A
from dashboard import figures as F
from dashboard import snapshot as S
from streamlit.errors import StreamlitSecretNotFoundError

st.set_page_config(page_title="Food Trade Navigator dashboard", page_icon=":material/public:", layout="wide")


@st.cache_data(ttl=3600, max_entries=4, show_spinner=False)
def load_manifest(source: S.Source) -> dict:
    return S.manifest(source)


@st.cache_data(ttl=3600, max_entries=4, show_spinner=False)
def load_world(source: S.Source) -> dict:
    return S.world(source)


@st.cache_data(ttl=3600, max_entries=512, show_spinner=False)
def load_totals(source: S.Source, item: str, year: int) -> list:
    return S.totals(source, item, year)


@st.cache_data(ttl=3600, max_entries=256, show_spinner=False)
def load_partners(source: S.Source, item: str, reporter: str) -> list:
    return S.partners(source, item, reporter)


@st.cache_data(ttl=3600, max_entries=256, show_spinner=False)
def load_history(source: S.Source, item: str, reporter: str) -> list:
    return S.history(source, item, reporter)


def configured_secrets() -> dict[str, str]:
    """``FTN_DATA_URL`` from Streamlit secrets, if any (for example on Community Cloud)."""
    try:
        return {"FTN_DATA_URL": st.secrets["FTN_DATA_URL"]} if "FTN_DATA_URL" in st.secrets else {}
    except (FileNotFoundError, StreamlitSecretNotFoundError):
        return {}


try:
    source = S.configured_source(secrets=configured_secrets())
    manifest = load_manifest(source)
except S.SnapshotError as error:
    st.error(str(error), title="The FAOSTAT snapshot is not available")
    st.markdown(
        "Build it from the repository root with `python -m pipeline fetch`, `python -m pipeline.approval` and "
        "`python -m pipeline build`, or set `FTN_DATA_DIR` or `FTN_DATA_URL`. See `docs/streamlit.md`."
    )
    st.stop()

areas, items = manifest["areas"], manifest["items"]


def label(code: str) -> str:
    return areas.get(code, {}).get("label", code)


def is_country(code: str) -> bool:
    return areas.get(code, {}).get("kind") == "country"


def flag_text(domain: str, flag: str) -> str:
    return f"{flag} · {manifest['flags'][domain].get(flag, 'Unknown flag')}" if flag else "No flag"


item_codes = sorted(items, key=lambda code: items[code]["label"].casefold())
country_codes = sorted(
    (code for code, area in areas.items() if area["kind"] in ("country", "historical")),
    key=lambda code: areas[code]["label"].casefold(),
)


def keep_year_valid() -> None:
    """The year list follows the commodity; move to the default year if the chosen one is not covered."""
    chosen = st.session_state["item"]
    if st.session_state.get("year") not in A.available_years(manifest, chosen):
        st.session_state["year"] = A.default_year(manifest, chosen)


with st.sidebar:
    st.header("Filters")
    item = st.selectbox(
        "Commodity",
        item_codes,
        index=item_codes.index("15") if "15" in item_codes else 0,
        format_func=lambda code: items[code]["label"],
        key="item",
        bind="query-params",
        on_change=keep_year_valid,
    )
    country = st.selectbox(
        "Reporting country",
        country_codes,
        index=country_codes.index("59") if "59" in country_codes else 0,
        format_func=label,
        key="country",
        bind="query-params",
    )
    years = A.available_years(manifest, item)
    year = st.select_slider(
        "Year", options=years, value=A.default_year(manifest, item), key="year", bind="query-params"
    )
    flow = st.segmented_control(
        "Trade flow",
        ["i", "e"],
        default="i",
        format_func=lambda value: "Imports" if value == "i" else "Exports",
        key="flow",
        bind="query-params",
        required=True,
    )
    measure = st.segmented_control(
        "Measure",
        ["v", "q"],
        default="v",
        format_func=lambda value: "Value" if value == "v" else "Quantity",
        key="measure",
        bind="query-params",
        required=True,
    )
    view = st.segmented_control(
        "Ranking",
        ["flows", "totals"],
        default="flows",
        format_func=lambda value: "Partners (TM)" if value == "flows" else "Countries (TCL)",
        key="view",
        bind="query-params",
        required=True,
        help="Partners ranks the reporting country's suppliers or destinations. Countries ranks every reporter.",
    )
    limit = st.select_slider("Mapped links", options=[5, 10, 20], value=10, key="links", bind="query-params")
    show_labels = st.toggle("Country names and values on the map", value=True, key="labels", bind="query-params")

key = f"{flow}{measure}"
unit = A.UNITS[measure]
importing = flow == "i"
flows_view = view == "flows"
release = {domain: manifest["sources"][domain]["release"][:10] for domain in ("TM", "TCL")}

st.title(f"{label(country)} · {items[item]['label']} · {year}", anchor=False)
st.caption(
    f"{'Imports' if importing else 'Exports'} in {unit}. Source: FAO, FAOSTAT Detailed Trade Matrix (TM, "
    f"{release['TM']}) and Crops and livestock products trade (TCL, {release['TCL']}), {manifest['licence']}. "
    "Filtered and repackaged by Food Trade Navigator, an independent project with no FAO endorsement."
)
if manifest.get("fixture"):
    st.warning("These figures come from the synthetic test fixture and are not official statistics.", title="Test data")

# National totals for the selected year, used by the headline figures, the map and the tables.
national_rows = load_totals(source, item, year) if year in manifest["years"]["TCL"].get(item, []) else []
national = {(code, row_key): (value, flag) for code, row_key, value, flag, _ in national_rows}
imports = national.get((country, f"i{measure}"), (None, ""))[0]
exports = national.get((country, f"e{measure}"), (None, ""))[0]
with st.container(horizontal=True):
    st.metric(f"Imports ({unit})", A.compact(imports), border=True)
    st.metric(f"Exports ({unit})", A.compact(exports), border=True)
    balance = None if imports is None or exports is None else exports - imports
    st.metric(f"Balance ({unit})", A.compact(balance), border=True)

partner_rows = load_partners(source, item, country) if country in manifest["reporters"].get(item, []) else []

section = st.segmented_control(
    "Section",
    ["map", "top5", "trend", "data"],
    default="map",
    format_func={
        "map": ":material/public: Map",
        "top5": ":material/bar_chart: Top 5 over time",
        "trend": ":material/show_chart: Annual trend",
        "data": ":material/table: Data",
    }.get,
    key="section",
    bind="query-params",
    required=True,
    label_visibility="collapsed",
)

if section == "map":
    world = load_world(source)
    points = {feature["properties"]["id"]: feature["properties"]["point"] for feature in world["features"]}
    reporter_iso = areas.get(country, {}).get("iso")
    if flows_view:
        observed = sorted(
            (
                (code, value, flag)
                for row_year, row_key, code, value, flag in partner_rows
                if row_year == year and row_key == key and is_country(code) and value is not None and value > 0
            ),
            key=lambda row: -row[1],
        )
        links = [
            {
                "code": code,
                "name": label(code),
                "value": value,
                "point": points[areas[code]["iso"]],
                "tooltip": f"{label(code)} · {A.full(value)} {unit} · {flag_text('TM', flag)}",
            }
            for code, value, flag in observed[:limit]
            if areas[code].get("iso") in points and code != country
        ]
        if reporter_iso not in points:
            st.info("This reporting country has no map geometry; use the Data section.")
        else:
            reporter = {"code": country, "name": label(country), "iso": reporter_iso, "point": points[reporter_iso]}
            chart = F.flow_map(world, reporter, links, importing=importing, labels=show_labels)
            st.altair_chart(chart, alt=f"{'Suppliers' if importing else 'Destinations'} of {label(country)}")
        direction = "supplier to importer" if importing else "exporter to destination"
        st.caption(
            f"{len(links)} mapped links. Arrows point from {direction}; width is proportional to the square root of "
            f"the value. Labels show {unit}; crowded labels are hidden (hover for values). Lines are schematic links, "
            "not shipping routes. Boundaries: Natural Earth; boundaries and names imply no position on legal status."
        )
    else:
        values = {}
        for code, area in areas.items():
            observation = national.get((code, key))
            if area["kind"] == "country" and area.get("iso") and observation and observation[0] is not None:
                text = f"{A.full(observation[0])} {unit} · {flag_text('TCL', observation[1])}"
                values[area["iso"]] = {"name": area["label"], "value": observation[0], "text": text}
        st.altair_chart(
            F.totals_map(world, values, reporter_iso),
            alt=f"{'Imports' if importing else 'Exports'} of {items[item]['label']} by country in {year}",
        )
        highest = max((entry["value"] for entry in values.values()), default=0)
        st.caption(
            f"National totals, 0–{A.compact(highest)} {unit}: five equal intervals on a log(1 + x) scale, light grey "
            "for no data and dark grey for negative corrections. Boundaries: Natural Earth."
        )

elif section == "top5":
    if flows_view:
        series = A.series_from_partners(partner_rows, key, lambda code: is_country(code) and code != country)
        title = f"Top 5 {'suppliers' if importing else 'destinations'} of {label(country)} over time"
        domain = "TM"
    else:
        tcl_years = manifest["years"]["TCL"].get(item, [])
        by_year = {period: load_totals(source, item, period) for period in years if period in tcl_years}
        series = A.series_from_totals(by_year, key, is_country)
        title = f"Top 5 {'importing' if importing else 'exporting'} countries over time"
        domain = "TCL"
    rank_year = A.ranking_year(series, years, year)
    st.subheader(title, anchor=False)
    if rank_year is None:
        st.info("No observations to rank for this selection.")
    else:
        slots = A.colour_slots(series, years, rank_year)
        leaders = A.top_codes(series, rank_year)
        st.caption(f"{items[item]['label']} · ranked by {rank_year} · {unit} · FAOSTAT {domain}")
        if rank_year != year:
            st.info(f"No observations in {year}, so the ranking uses {rank_year}.")
        chart_type = st.segmented_control(
            "Chart",
            ["columns", "race"],
            default="columns",
            format_func=lambda value: "Columns" if value == "columns" else "Race",
            key="chart",
            bind="query-params",
            required=True,
        )
        if chart_type == "columns":
            frame = pd.DataFrame(
                [
                    {
                        "year": period,
                        "name": label(code),
                        "value": series[code][period][0],
                        "value_text": A.full(series[code][period][0]),
                        "flag": flag_text(domain, series[code][period][1]),
                    }
                    for code in leaders
                    for period in years
                    if period in series[code] and (series[code][period][0] or 0) > 0
                ]
            )
            names = [label(code) for code in leaders]
            colours = [A.colour(slots[code]) for code in leaders]
            st.altair_chart(F.columns_chart(frame, years, names, colours, year, unit), alt=title)
            st.caption(
                "Columns compare the five largest of the ranking year across every year; a gap means no observation."
            )
        else:
            spec = F.race_spec(
                series,
                years,
                {code: label(code) for code in slots},
                {code: A.colour(slot) for code, slot in slots.items()},
                year,
                unit,
            )
            st.echarts_chart(spec, height=380, alt=title)
            st.caption("Press play on the timeline. The race re-ranks the five largest each year on a common scale.")
        rows = [
            [
                f"FAOSTAT {domain}",
                manifest["sources"][domain]["release"],
                item,
                items[item]["label"],
                "imports" if importing else "exports",
                country if flows_view else "",
                label(country) if flows_view else "",
                period,
                A.ranks(series, period).get(code),
                code,
                label(code),
                series.get(code, {}).get(period, (None, ""))[0],
                A.CSV_UNITS[measure],
                series.get(code, {}).get(period, (None, ""))[1],
                "yes" if code in leaders else "no",
            ]
            for period in years
            for code in slots
        ]
        header = [
            "source",
            "release",
            "item_code",
            "item",
            "direction",
            "reporter_code",
            "reporter",
            "year",
            "rank_in_year",
            "area_code",
            "area",
            "value",
            "unit",
            "flag",
            "top5_in_ranking_year",
        ]
        table = pd.DataFrame(
            {"Year": years}
            | {label(code): [series.get(code, {}).get(p, (None, ""))[0] for p in years] for code in slots}
        )
        st.dataframe(table, hide_index=True, placeholder="—", alt=f"{title}: values by year")
        scope = f"{country}-partners" if flows_view else "countries"
        st.download_button(
            "Download data (CSV)",
            A.to_csv([header, *rows]),
            file_name=f"faostat-top5-{item}-{scope}-{key}-{years[0]}-{years[-1]}.csv",
            mime="text/csv",
            icon=":material/download:",
            on_click="ignore",
        )

elif section == "trend":
    history_rows = load_history(source, item, country) if country in manifest["nationalReporters"].get(item, []) else []
    by_year = {row[0]: row for row in history_rows if row[1] == key}
    frame = pd.DataFrame(
        [
            {
                "year": period,
                "value": by_year[period][3] if period in by_year else None,
                "value_text": A.full(by_year[period][3]) if period in by_year else "—",
                "flag": flag_text("TCL", by_year[period][4]) if period in by_year else "No observation",
            }
            for period in years
        ]
    )
    st.subheader(f"{label(country)} · {items[item]['label']} · annual national totals", anchor=False)
    if frame["value"].notna().any():
        st.altair_chart(
            F.trend_chart(frame, year, unit),
            alt=f"Annual national {'imports' if importing else 'exports'} of {label(country)}",
        )
    else:
        st.info("No national series for this selection.")
    st.dataframe(frame[["year", "value", "flag"]], hide_index=True, placeholder="—", alt="Annual national totals")

else:
    if flows_view:
        observations = [
            {
                "Partner": label(code),
                "Area type": areas.get(code, {}).get("kind", "unmapped"),
                unit: value,
                "Flag": flag,
            }
            for row_year, row_key, code, value, flag in partner_rows
            if row_year == year and row_key == key
        ]
        domain = "TM"
    else:
        observations = [
            {
                "Reporter": label(code),
                "Area type": areas.get(code, {}).get("kind", "unmapped"),
                unit: value,
                "Flag": flag,
            }
            for code, row_key, value, flag, _note in national_rows
            if row_key == key
        ]
        domain = "TCL"
    st.subheader(f"FAOSTAT {domain} observations, {year}", anchor=False)
    if observations:
        frame = pd.DataFrame(observations).sort_values(unit, ascending=False, na_position="last")
        st.dataframe(frame, hide_index=True, placeholder="—", alt=f"FAOSTAT {domain} observations")
        st.download_button(
            "Download data (CSV)",
            A.to_csv([list(frame.columns), *frame.astype(object).where(frame.notna(), None).values.tolist()]),
            file_name=f"faostat-{item}-{year}-{view}.csv",
            mime="text/csv",
            icon=":material/download:",
            on_click="ignore",
        )
    else:
        st.info("No observations for this selection.")

st.divider()
st.caption(
    "Read the methodology before interpreting ranks or concentration. Country, commodity and flag names are as "
    "published in the English FAOSTAT release. Recording videos and the full set of panels are in the static "
    "explorer. Project: https://github.com/bakodramane/Food-Trade-Navigator"
)
