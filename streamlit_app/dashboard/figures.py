"""Chart builders for the Streamlit dashboard.

Altair (Vega-Lite) draws the maps, the grouped columns and the trend, and an ECharts timeline
draws the bar-chart race with its own play button. Colours, fonts and label rules follow the web
explorer (src/map.ts, src/charts.ts) so exported images look alike.
"""

from __future__ import annotations

import math
from collections.abc import Mapping, Sequence

import altair as alt
import pandas as pd

from . import analysis as A

INK = {"primary": "#1d3228", "secondary": "#52645a", "faint": "#c3cec5", "grid": "#e2e9e0", "band": "#eef4ef"}
LABEL_COLOUR = {"origin": "#184a33", "name": "#1d3228", "value": "#1f5c40"}
LABEL_WEIGHT = {"origin": 700, "name": 600, "value": 600}
ROUTE = {"normal": "#36825f", "selected": "#a94d22"}
SHADES = ["#d8eada", "#b4d7b9", "#7db88c", "#479a69", "#236b4b"]
MISSING, NEGATIVE = "#eef1ec", "#9aa59c"
WIDTH, HEIGHT = 900, 445


def _features(world: Mapping, extra: Mapping[str, Mapping] | None = None) -> list[dict]:
    """Country features with optional properties merged in by map identifier."""
    features = []
    for feature in world["features"]:
        properties = dict(feature["properties"])
        properties.update((extra or {}).get(properties["id"], {}))
        features.append({"type": "Feature", "geometry": feature["geometry"], "properties": properties})
    return features


def _base_layers(features: list[dict], fill, tooltip: list) -> list:
    sphere = alt.Chart(alt.sphere()).mark_geoshape(fill="#eef4ef", stroke=None)
    graticule = alt.Chart(alt.graticule(step=[15, 15])).mark_geoshape(filled=False, stroke="#dae6dc", strokeWidth=0.65)
    countries = (
        alt.Chart(alt.Data(values=features))
        .mark_geoshape(stroke="#fafcf8", strokeWidth=0.65)
        .encode(fill=fill, tooltip=tooltip)
    )
    return [sphere, graticule, countries]


def _label_layers(labels: list[dict]) -> list:
    """Text with a white halo underneath, one layer per label kind and side (Vega-Lite offsets are per mark)."""
    layers = []
    placement = {
        "right": {"align": "left", "baseline": "middle"},
        "left": {"align": "right", "baseline": "middle"},
        "above": {"align": "center", "baseline": "bottom"},
        "below": {"align": "center", "baseline": "top"},
    }
    for kind in ("origin", "name", "value"):
        gap = {"origin": 14, "name": 7.1, "value": 2.5}[kind]
        for side, anchor in placement.items():
            subset = [label for label in labels if label["kind"] == kind and label["side"] == side]
            if not subset:
                continue
            dx = gap if side == "right" else -gap if side == "left" else 0
            dy = -gap if side == "above" else gap if side == "below" else 0
            properties = {
                **anchor,
                "dx": dx,
                "dy": dy,
                "font": A.FONT,
                "fontSize": A.LABEL_SIZE[kind],
                "fontWeight": LABEL_WEIGHT[kind],
                "lineBreak": "\n",
            }
            base = alt.Chart(alt.Data(values=subset)).encode(longitude="lon:Q", latitude="lat:Q", text="text:N")
            halo = base.mark_text(
                **properties, fill="white", stroke="white", strokeWidth=3, strokeJoin="round", opacity=0.92
            )
            layers += [halo, base.mark_text(**properties).encode(fill=alt.Fill("colour:N", scale=None))]
    return layers


def flow_map(
    world: Mapping,
    reporter: Mapping,
    links: Sequence[Mapping],
    *,
    importing: bool,
    selected: str = "",
    labels: bool = True,
) -> alt.LayerChart:
    """Directed links between the reporter and its largest partners, with names and values.

    ``reporter`` is ``{code, name, iso, point}`` and ``links`` are ``{code, name, value, point, tooltip}``,
    largest first. Arrows point from supplier to importer.
    """
    features = _features(world)
    fill = (
        alt.when(f"datum.properties.id == '{reporter['iso']}'")
        .then(alt.value("#28704f"))
        .otherwise(alt.value("#dce5d9"))
    )
    layers = _base_layers(features, fill, [alt.Tooltip("properties.label:N", title="Area")])
    origin = reporter["point"]
    largest = max((link["value"] for link in links), default=1) or 1
    routes, heads, dots = [], [], []
    for link in reversed(links):
        start, end = (link["point"], origin) if importing else (origin, link["point"])
        colour = ROUTE["selected" if link["code"] == selected else "normal"]
        properties = {
            "width": 0.9 + 3.4 * math.sqrt(link["value"] / largest),
            "colour": colour,
            "tooltip": link["tooltip"],
        }
        routes.append(
            {
                "type": "Feature",
                "geometry": {"type": "LineString", "coordinates": A.arc(start, end)},
                "properties": properties,
            }
        )
        head = A.great_circle(start, end, 0.965)
        heads.append(
            {
                "lon": head[0],
                "lat": head[1],
                "angle": A.arrow_angle(start, end),
                "colour": colour,
                "tooltip": link["tooltip"],
            }
        )
        dots.append({"lon": link["point"][0], "lat": link["point"][1], "tooltip": link["tooltip"]})
    if routes:
        layers.append(
            alt.Chart(alt.Data(values=routes))
            .mark_geoshape(filled=False, opacity=0.74, strokeCap="round")
            .encode(
                stroke=alt.Stroke("properties.colour:N", scale=None),
                strokeWidth=alt.StrokeWidth("properties.width:Q", scale=None),
                tooltip=alt.Tooltip("properties.tooltip:N", title="Link"),
            )
        )
        layers.append(
            alt.Chart(pd.DataFrame(heads))
            .mark_point(shape="triangle-up", filled=True, size=55, opacity=0.9)
            .encode(
                longitude="lon:Q",
                latitude="lat:Q",
                angle=alt.Angle("angle:Q", scale=None),
                fill=alt.Fill("colour:N", scale=None),
                tooltip=alt.Tooltip("tooltip:N", title="Link"),
            )
        )
        layers.append(
            alt.Chart(pd.DataFrame(dots))
            .mark_circle(size=40, color="#256d4a", stroke="white", strokeWidth=1.2, opacity=1)
            .encode(longitude="lon:Q", latitude="lat:Q", tooltip=alt.Tooltip("tooltip:N", title="Partner"))
        )
    centre = pd.DataFrame([{"lon": origin[0], "lat": origin[1], "name": reporter["name"]}])
    layers.append(
        alt.Chart(centre)
        .mark_circle(size=314, fill="#ffffff", fillOpacity=0.6, stroke="#2a7250", strokeWidth=1)
        .encode(longitude="lon:Q", latitude="lat:Q")
    )
    layers.append(
        alt.Chart(centre)
        .mark_circle(size=100, color="#256d4a", stroke="white", strokeWidth=1.2, opacity=1)
        .encode(longitude="lon:Q", latitude="lat:Q", tooltip=alt.Tooltip("name:N", title="Reporter"))
    )
    if labels:
        layers += _label_layers(map_labels(reporter, links, selected, importing=importing))
    return alt.layer(*layers).project(type="equalEarth").properties(width=WIDTH, height=HEIGHT)


def map_labels(
    reporter: Mapping, links: Sequence[Mapping], selected: str = "", *, importing: bool = True
) -> list[dict]:
    """Place the reporter name, partner names and arrow values without overlaps (see analysis.place_labels)."""
    candidates, obstacles, positions = [], [], []
    rx, ry = A.to_screen(*reporter["point"])
    candidates.append(
        {"id": "o", "kind": "origin", "x": rx, "y": ry, "lines": A.label_lines(reporter["name"]), "radius": 10}
    )
    positions.append((reporter["point"], A.label_lines(reporter["name"]), "origin", LABEL_COLOUR["origin"]))
    obstacles.append({"id": "o", "x": rx, "y": ry, "radius": 10})
    for link in links:
        x, y = A.to_screen(*link["point"])
        obstacles.append({"id": f"n:{link['code']}", "x": x, "y": y, "radius": 3.1})
    ordered = [link for link in links if link["code"] == selected] + [
        link for link in links if link["code"] != selected
    ]
    for link in ordered:
        colour = "#8f3f1b" if link["code"] == selected else None
        x, y = A.to_screen(*link["point"])
        lines = A.label_lines(link["name"])
        candidates.append({"id": f"n:{link['code']}", "kind": "name", "x": x, "y": y, "lines": lines, "radius": 3.1})
        positions.append((link["point"], lines, "name", colour or LABEL_COLOUR["name"]))
        start, end = (link["point"], reporter["point"]) if importing else (reporter["point"], link["point"])
        middle = A.great_circle(start, end, 0.5)
        mx, my = A.to_screen(*middle)
        text = A.compact(link["value"])
        candidates.append(
            {
                "id": f"v:{link['code']}",
                "kind": "value",
                "x": mx,
                "y": my,
                "lines": [text],
                "requires": f"n:{link['code']}",
            }
        )
        positions.append((middle, [text], "value", colour or LABEL_COLOUR["value"]))
    sides = A.place_labels(candidates, obstacles, bounds=(2, 27, 898, 468))
    return [
        {"lon": point[0], "lat": point[1], "text": "\n".join(lines), "kind": kind, "colour": colour, "side": side}
        for (point, lines, kind, colour), side in zip(positions, sides, strict=True)
        if side
    ]


def shade(value: float | None, highest: float) -> str:
    """The web explorer's totals colours: five log-scale steps, plus missing and negative tones."""
    if value is None:
        return MISSING
    if value < 0:
        return NEGATIVE
    step = math.floor(5 * math.log1p(value) / (math.log1p(highest) or 1))
    return SHADES[min(4, max(0, step))]


def totals_map(world: Mapping, values: Mapping[str, Mapping], reporter_iso: str | None) -> alt.LayerChart:
    """National totals by country (FAOSTAT TCL); ``values`` maps the map identifier to ``{name, value, text}``."""
    highest = max((entry["value"] for entry in values.values() if entry["value"] is not None), default=0)
    extra = {
        iso: {"fill": shade(entry["value"], highest), "name": entry["name"], "text": entry["text"]}
        for iso, entry in values.items()
    }
    features = _features(world, extra)
    for feature in features:
        feature["properties"].setdefault("fill", MISSING)
        feature["properties"].setdefault("name", feature["properties"]["label"])
        feature["properties"].setdefault("text", "No data")
    fill = alt.Fill("properties.fill:N", scale=None)
    tooltip = [alt.Tooltip("properties.name:N", title="Area"), alt.Tooltip("properties.text:N", title="Value")]
    layers = _base_layers(features, fill, tooltip)
    if reporter_iso:
        selected = [feature for feature in features if feature["properties"]["id"] == reporter_iso]
        layers.append(
            alt.Chart(alt.Data(values=selected)).mark_geoshape(filled=False, stroke="#184a33", strokeWidth=1.8)
        )
    return alt.layer(*layers).project(type="equalEarth").properties(width=WIDTH, height=HEIGHT)


def columns_chart(
    frame: pd.DataFrame,
    years: Sequence[int],
    names: Sequence[str],
    colours: Sequence[str],
    highlight: int,
    unit: str,
) -> alt.LayerChart:
    """Grouped columns: one group per year and one column per area, with a band on the selected year.

    ``frame`` has ``year``, ``name``, ``value``, ``value_text`` and ``flag`` columns; every year in
    ``years`` keeps its slot on the axis, so a year without observations shows as a gap.
    """
    band = (
        alt.Chart(pd.DataFrame({"year": [str(highlight)]}))
        .mark_rect(color=INK["band"], cornerRadius=5)
        .encode(x=alt.X("year:N", scale=alt.Scale(domain=[str(year) for year in years])))
    )
    data = frame.assign(year=frame["year"].astype(str))
    columns = (
        alt.Chart(data)
        .mark_bar(cornerRadiusEnd=4)
        .encode(
            x=alt.X(
                "year:N", scale=alt.Scale(domain=[str(year) for year in years]), title=None, axis=alt.Axis(labelAngle=0)
            ),
            xOffset=alt.XOffset("name:N", sort=list(names)),
            y=alt.Y("value:Q", title=unit, axis=alt.Axis(format="~s", gridColor=INK["grid"])),
            color=alt.Color(
                "name:N",
                scale=alt.Scale(domain=list(names), range=list(colours)),
                legend=alt.Legend(orient="top", title=None),
            ),
            tooltip=[
                alt.Tooltip("year:N", title="Year"),
                alt.Tooltip("name:N", title="Area"),
                alt.Tooltip("value_text:N", title=unit),
                alt.Tooltip("flag:N", title="FAOSTAT flag"),
            ],
        )
    )
    return alt.layer(band, columns).properties(height=320)


def race_spec(
    series: A.Series,
    years: Sequence[int],
    names: Mapping[str, str],
    colours: Mapping[str, str],
    start: int,
    unit: str,
    *,
    count: int = 5,
) -> dict:
    """ECharts option for a bar-chart race: one timeline step per year, bars re-ranked on a common scale."""
    highest = max((rows[0][1] for year in years if (rows := A.ranked(series, year))), default=1)
    steps = []
    for year in years:
        rows = A.ranked(series, year)[:count]
        steps.append(
            {
                "yAxis": {"data": [names.get(code, code) for code, _ in rows]},
                "series": [
                    {
                        "data": [
                            {
                                "value": value,
                                "itemStyle": {"color": colours.get(code, A.OTHER_COLOUR)},
                                "label": {"formatter": A.compact(value)},
                            }
                            for code, value in rows
                        ]
                    }
                ],
                "graphic": {
                    "elements": [
                        {
                            "id": "year",
                            "type": "text",
                            "right": 24,
                            "bottom": 74,
                            "style": {"text": str(year), "fontSize": 40, "fontWeight": 700, "fill": INK["faint"]},
                        },
                        {
                            "id": "empty",
                            "type": "text",
                            "left": 190,
                            "top": 60,
                            "style": {
                                "text": "" if rows else f"No observations in {year}",
                                "fontSize": 12,
                                "fill": INK["secondary"],
                            },
                        },
                    ]
                },
            }
        )
    return {
        "baseOption": {
            "timeline": {
                "axisType": "category",
                "data": [str(year) for year in years],
                "currentIndex": years.index(start) if start in years else len(years) - 1,
                "autoPlay": False,
                "loop": False,
                "playInterval": 1500,
                "left": 30,
                "right": 30,
                "bottom": 4,
            },
            "grid": {"left": 180, "right": 90, "top": 14, "bottom": 70},
            "xAxis": {
                "type": "value",
                "max": highest,
                "axisLabel": {"show": False},
                "splitLine": {"lineStyle": {"color": INK["grid"]}},
            },
            "yAxis": {
                "type": "category",
                "inverse": True,
                "axisTick": {"show": False},
                "axisLabel": {
                    "fontSize": 12,
                    "fontWeight": 600,
                    "color": INK["primary"],
                    "width": 165,
                    "overflow": "break",
                },
            },
            "series": [
                {
                    "type": "bar",
                    "name": unit,
                    "barWidth": 22,
                    "itemStyle": {"borderRadius": [0, 4, 4, 0]},
                    "label": {"show": True, "position": "right", "color": INK["secondary"], "fontSize": 11},
                    "tooltip": {"valueFormatter": "localized"},
                }
            ],
            "graphic": {
                "elements": [
                    {
                        "id": "year",
                        "type": "text",
                        "right": 24,
                        "bottom": 74,
                        "style": {"fontSize": 40, "fontWeight": 700, "fill": INK["faint"]},
                    },
                    {
                        "id": "empty",
                        "type": "text",
                        "left": 190,
                        "top": 60,
                        "style": {"fontSize": 12, "fill": INK["secondary"]},
                    },
                ]
            },
            "tooltip": {"trigger": "item"},
            "toolbox": {
                "right": 10,
                "top": 0,
                "feature": {"saveAsImage": {"title": "Save image", "name": "faostat-top5-race"}},
            },
            "animationDurationUpdate": 600,
            "animationEasingUpdate": "quinticInOut",
        },
        "options": steps,
    }


def trend_chart(frame: pd.DataFrame, selected: int, unit: str) -> alt.LayerChart:
    """Annual national series (FAOSTAT TCL) with the selected year emphasised; gaps stay gaps."""
    data = frame.assign(current=frame["year"] == selected)
    x = alt.X("year:O", title=None, axis=alt.Axis(labelAngle=0))
    y = alt.Y("value:Q", title=unit, axis=alt.Axis(format="~s", gridColor=INK["grid"]))
    # Missing years break the line instead of being bridged.
    line = (
        alt.Chart(data).mark_line(color="#33805a", strokeWidth=2, invalid="break-paths-show-domains").encode(x=x, y=y)
    )
    points = (
        alt.Chart(data)
        .mark_circle(color="#256948", stroke="white", strokeWidth=1, opacity=1)
        .encode(
            x=x,
            y=y,
            size=alt.Size("current:N", scale=alt.Scale(domain=[False, True], range=[40, 120]), legend=None),
            tooltip=[
                alt.Tooltip("year:O", title="Year"),
                alt.Tooltip("value_text:N", title=unit),
                alt.Tooltip("flag:N", title="FAOSTAT flag"),
            ],
        )
    )
    return alt.layer(line, points).properties(height=280)
