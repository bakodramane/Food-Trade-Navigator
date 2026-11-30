"""Pure data logic for the Streamlit dashboard (standard library only).

It mirrors the web explorer so both front ends rank, colour and label the same way:
``src/topfive.ts`` (series, rankings, colour slots), ``src/labels.ts`` (label placement)
and ``src/data.ts`` (CSV safety).
"""

from __future__ import annotations

import math
import re
from collections.abc import Callable, Iterable, Mapping, Sequence

Observation = tuple[float | None, str]
Series = dict[str, dict[int, Observation]]

KEYS = {"iv": "Import value", "iq": "Import quantity", "ev": "Export value", "eq": "Export quantity"}
UNITS = {"v": "1,000 USD", "q": "t"}
CSV_UNITS = {"v": "1000 USD", "q": "t"}
# The validated categorical palette of the web explorer (src/charts.ts): fixed order, never cycled.
CATEGORICAL = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6", "#e34948"]
OTHER_COLOUR = "#a3ada6"
FONT = "Inter, Aptos, 'Segoe UI', system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif"


def available_years(manifest: Mapping, item: str) -> list[int]:
    """Years with trade (TM) or national (TCL) observations for an item, ascending."""
    return sorted({*manifest["years"]["TM"].get(item, []), *manifest["years"]["TCL"].get(item, [])})


def default_year(manifest: Mapping, item: str) -> int:
    """The latest year covered by both sources, as in the web explorer, else the latest year."""
    tcl = set(manifest["years"]["TCL"].get(item, []))
    common = [year for year in manifest["years"]["TM"].get(item, []) if year in tcl]
    years = available_years(manifest, item)
    return max(common) if common else years[-1]


def series_from_partners(rows: Iterable[Sequence], key: str, include: Callable[[str], bool]) -> Series:
    """Bilateral series of one reporter: rows are ``[year, key, partner, value, flag]``."""
    series: Series = {}
    for year, row_key, code, value, flag in rows:
        if row_key == key and include(code):
            series.setdefault(code, {})[year] = (value, flag)
    return series


def series_from_totals(by_year: Mapping[int, Iterable[Sequence]], key: str, include: Callable[[str], bool]) -> Series:
    """National series: one ``[area, key, value, flag, note]`` partition per year."""
    series: Series = {}
    for year, rows in by_year.items():
        for code, row_key, value, flag, _note in rows:
            if row_key == key and include(code):
                series.setdefault(code, {})[year] = (value, flag)
    return series


def _code_order(code: str) -> tuple[float, str]:
    return (float(code), code) if code.isdigit() else (math.inf, code)


def ranked(series: Series, year: int) -> list[tuple[str, float]]:
    """Areas with a positive observation in a year, largest first; ties broken by area code."""
    rows = [(code, years[year][0]) for code, years in series.items() if year in years]
    positive = [(code, value) for code, value in rows if value is not None and value > 0]
    return sorted(positive, key=lambda row: (-row[1], _code_order(row[0])))


def top_codes(series: Series, year: int, count: int = 5) -> list[str]:
    return [code for code, _ in ranked(series, year)[:count]]


def ranks(series: Series, year: int) -> dict[str, int]:
    return {code: index + 1 for index, (code, _) in enumerate(ranked(series, year))}


def ranking_year(series: Series, years: Sequence[int], selected: int) -> int | None:
    """The selected year if it has observations, else the latest earlier one, else the latest one."""
    if ranked(series, selected):
        return selected
    observed = [year for year in years if ranked(series, year)]
    earlier = [year for year in observed if year < selected]
    return earlier[-1] if earlier else (observed[-1] if observed else None)


def colour_slots(series: Series, years: Sequence[int], rank_year: int, count: int = 5, slots: int = 8):
    """Colours follow the area, not its rank: ranking-year leaders first, then entrants in year order."""
    order = top_codes(series, rank_year, count)
    for year in years:
        order += [code for code in top_codes(series, year, count) if code not in order]
    return {code: (index if index < slots else None) for index, code in enumerate(order)}


def colour(slot: int | None) -> str:
    return OTHER_COLOUR if slot is None else CATEGORICAL[slot]


def compact(value: float | None) -> str:
    """Compact number in the web explorer's en-GB style: 3.9k, 3.06m, 1.2bn (at most two decimals)."""
    if value is None:
        return "—"
    magnitude = abs(value)
    for threshold, suffix in ((1e12, "tn"), (1e9, "bn"), (1e6, "m"), (1e3, "k")):
        if magnitude >= threshold:
            return f"{value / threshold:.2f}".rstrip("0").rstrip(".") + suffix
    return f"{value:.2f}".rstrip("0").rstrip(".")


def full(value: float | None) -> str:
    """Grouped number with at most two decimals, or an em dash when missing."""
    if value is None:
        return "—"
    return f"{value:,.2f}".rstrip("0").rstrip(".")


def csv_cell(value: str | int | float | None) -> str:
    """Quote text and neutralise spreadsheet formulas, exactly like ``csvCell`` in src/data.ts."""
    if value is None:
        return ""
    if isinstance(value, int | float):
        return repr(value) if isinstance(value, float) and not value.is_integer() else str(int(value))
    text = "'" + value if re.match(r"^[\s﻿]*[=+\-@]|^[\t\r\n]", value) else value
    return '"' + text.replace('"', '""') + '"'


def to_csv(rows: Iterable[Sequence[str | int | float | None]]) -> str:
    """UTF-8 CSV with a byte-order mark and CRLF line endings, readable by spreadsheet software."""
    return "﻿" + "".join(",".join(csv_cell(cell) for cell in row) + "\r\n" for row in rows)


# --- Map geometry -------------------------------------------------------------------------------

_A1, _A2, _A3, _A4 = 1.340264, -0.081106, 0.000893, 0.003796
_M = math.sqrt(3) / 2


def equal_earth(lon: float, lat: float) -> tuple[float, float]:
    """Equal Earth projection (Šavrič, Patterson and Jenny, 2018) in unit-sphere coordinates, y north."""
    lam, phi = math.radians(lon), math.radians(lat)
    theta = math.asin(_M * math.sin(phi))
    t2 = theta * theta
    t6 = t2 * t2 * t2
    x = lam * math.cos(theta) / (_M * (_A1 + 3 * _A2 * t2 + t6 * (7 * _A3 + 9 * _A4 * t2)))
    y = theta * (_A1 + _A2 * t2 + t6 * (_A3 + _A4 * t2))
    return x, y


def to_screen(lon: float, lat: float, scale: float = 145.0, translate: tuple[float, float] = (450.0, 255.0)):
    """Screen position (y down) matching the web explorer's d3 geoEqualEarth().scale(145).translate([450, 255])."""
    x, y = equal_earth(lon, lat)
    return translate[0] + scale * x, translate[1] - scale * y


def great_circle(start: Sequence[float], end: Sequence[float], t: float) -> tuple[float, float]:
    """Point at fraction ``t`` along the great circle from ``start`` to ``end`` (longitude, latitude)."""

    def vector(point: Sequence[float]):
        lam, phi = math.radians(point[0]), math.radians(point[1])
        return (math.cos(phi) * math.cos(lam), math.cos(phi) * math.sin(lam), math.sin(phi))

    a, b = vector(start), vector(end)
    angle = math.acos(max(-1.0, min(1.0, sum(p * q for p, q in zip(a, b, strict=True)))))
    if angle < 1e-12:
        return float(start[0]), float(start[1])
    wa, wb = math.sin((1 - t) * angle) / math.sin(angle), math.sin(t * angle) / math.sin(angle)
    x, y, z = (wa * p + wb * q for p, q in zip(a, b, strict=True))
    return math.degrees(math.atan2(y, x)), math.degrees(math.atan2(z, math.hypot(x, y)))


def arc(start: Sequence[float], end: Sequence[float], points: int = 25) -> list[list[float]]:
    """The drawn link: the great circle trimmed at both ends so arrowheads stop short of the dots."""
    return [list(great_circle(start, end, 0.035 + index * 0.93 / (points - 1))) for index in range(points)]


def arrow_angle(start: Sequence[float], end: Sequence[float]) -> float:
    """Clockwise angle from screen-up of the link's direction where its arrowhead sits."""
    x1, y1 = to_screen(*great_circle(start, end, 0.93))
    x2, y2 = to_screen(*great_circle(start, end, 0.965))
    return math.degrees(math.atan2(x2 - x1, y1 - y2)) % 360


# --- Label placement (src/labels.ts at zoom 1) ----------------------------------------------------

LABEL_SIZE = {"origin": 12.0, "name": 10.5, "value": 9.5}
LINE_HEIGHT = 1.18
SIDES = {
    "origin": ("right", "left", "above", "below"),
    "name": ("right", "left", "above", "below"),
    "value": ("above", "below", "right", "left"),
}


def text_width(text: str, size: float) -> float:
    """Approximate advance width of sans-serif text, as in src/labels.ts."""
    em = 0.0
    for character in text:
        if re.match(r"[\s.,;:'’·()|!]", character):
            em += 0.28
        elif character in "iljIft":
            em += 0.32
        elif character in "mwMW":
            em += 0.86
        elif character.isdigit():
            em += 0.58
        elif character.isupper():
            em += 0.68
        else:
            em += 0.56
    return em * size


def label_lines(text: str, limit: int = 18) -> list[str]:
    """Wrap long official names over up to three balanced lines rather than shortening them."""
    if len(text) <= limit:
        return [text]
    width = max(limit, math.ceil(len(text) / min(3, math.ceil(len(text) / limit))))
    lines: list[str] = []
    line = ""
    for word in text.split():
        if line and len(line) + 1 + len(word) > width:
            lines.append(line)
            line = word
        else:
            line = f"{line} {word}" if line else word
    return [*lines, line] if line else lines


def _overlaps(a: Sequence[float], b: Sequence[float]) -> bool:
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]


def place_labels(
    candidates: Sequence[Mapping],
    obstacles: Sequence[Mapping],
    bounds: Sequence[float] = (2, 2, 898, 443),
) -> list[str | None]:
    """Greedy, priority-ordered placement; returns each label's side or None when it does not fit.

    Candidates are ``{"id", "kind", "x", "y", "lines", "radius"?, "requires"?}`` in screen units;
    obstacles are dots ``{"id", "x", "y", "radius"}``. A label never overlaps a placed label or
    another dot, and a label whose ``requires`` id was not placed is hidden.
    """
    taken: list[tuple[float, float, float, float]] = []
    placed: set[str] = set()
    sides: list[str | None] = []
    for candidate in candidates:
        if candidate.get("requires") and candidate["requires"] not in placed:
            sides.append(None)
            continue
        x, y, kind = candidate["x"], candidate["y"], candidate["kind"]
        size = LABEL_SIZE[kind]
        lines = candidate["lines"]
        height = (len(lines) - 1) * LINE_HEIGHT * size + 0.98 * size
        width = max(text_width(line, size) for line in lines)
        gap = (2.5 if kind == "value" else 4) + candidate.get("radius", 0)
        chosen = None
        for side in SIDES[kind]:
            horizontal = side in ("right", "left")
            top = y - height / 2 if horizontal else (y - gap - height if side == "above" else y + gap)
            left = x + gap if side == "right" else (x - gap - width if side == "left" else x - width / 2)
            box = (left, top, left + width, top + height)
            padded = (left - 1.5, top - 1.5, box[2] + 1.5, box[3] + 1.5)
            inside = box[0] >= bounds[0] and box[1] >= bounds[1] and box[2] <= bounds[2] and box[3] <= bounds[3]
            if not inside or any(_overlaps(other, padded) for other in taken):
                continue
            dots = (
                (dot["x"] - dot["radius"], dot["y"] - dot["radius"], dot["x"] + dot["radius"], dot["y"] + dot["radius"])
                for dot in obstacles
                if dot["id"] != candidate["id"]
            )
            if any(_overlaps(dot, box) for dot in dots):
                continue
            chosen = side
            taken.append(padded)
            placed.add(candidate["id"])
            break
        sides.append(chosen)
    return sides
