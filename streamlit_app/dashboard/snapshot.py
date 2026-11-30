"""Read the built FAOSTAT snapshot from a local folder or a published HTTPS site.

The layout is the static site's (docs/data-dictionary.md): ``manifest.json``,
``totals/{item}/{year}.json``, ``partners/{item}/{reporter}.json`` and
``history/{item}/{reporter}.json`` under a data folder, plus ``world.json`` beside it.
Every file is size-limited and shape-checked like ``src/data.ts`` before use.
"""

from __future__ import annotations

import json
import math
import os
import re
import urllib.request
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path

REPOSITORY = Path(__file__).resolve().parents[2]
MAX_BYTES = 32 * 1024 * 1024
TIMEOUT_SECONDS = 20
_RELATIVE = re.compile(r"(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+\.json")
_ID = re.compile(r"^\d+$")
_KEYS = {"iv", "iq", "ev", "eq"}


class SnapshotError(Exception):
    """A missing, oversized or malformed snapshot file, or an unsafe configuration."""


@dataclass(frozen=True)
class Source:
    """Where the snapshot lives: a local folder or an HTTPS base URL, plus the world boundaries."""

    data: str
    world: str
    remote: bool

    @property
    def label(self) -> str:
        return self.data if self.remote else str(Path(self.data))


def configured_source(environ: Mapping[str, str] | None = None, secrets: Mapping[str, str] | None = None) -> Source:
    """Read ``FTN_DATA_URL`` (a published site, HTTPS only) or ``FTN_DATA_DIR`` (a local data folder).

    The URL is the site root that holds ``data/`` and ``world.json``, for example the GitHub Pages
    address. Without either setting the repository's ``public/data`` build is used.
    """
    environ = os.environ if environ is None else environ
    url = environ.get("FTN_DATA_URL") or (secrets or {}).get("FTN_DATA_URL")
    if url:
        if not url.startswith("https://"):
            raise SnapshotError("FTN_DATA_URL must be an https:// address")
        base = url.rstrip("/") + "/"
        return Source(base + "data/", base + "world.json", True)
    folder = Path(environ.get("FTN_DATA_DIR") or REPOSITORY / "public" / "data").resolve()
    world = folder.parent / "world.json"
    if not world.is_file():
        world = REPOSITORY / "public" / "world.json"
    return Source(str(folder), str(world), False)


def _read_bytes(location: str, remote: bool) -> bytes:
    if remote:
        request = urllib.request.Request(location, headers={"User-Agent": "food-trade-navigator-dashboard"})
        try:
            # Only https:// sources are configured (see configured_source).
            with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
                data = response.read(MAX_BYTES + 1)
        except OSError as error:
            raise SnapshotError(f"Could not load {location}: {error}") from error
    else:
        path = Path(location)
        if not path.is_file():
            raise SnapshotError(f"Missing snapshot file {path}")
        if path.stat().st_size > MAX_BYTES:
            raise SnapshotError(f"Snapshot file too large: {path}")
        data = path.read_bytes()
    if len(data) > MAX_BYTES:
        raise SnapshotError(f"Snapshot file too large: {location}")
    return data


def read_json(source: Source, relative: str):
    """Read one snapshot file by its path inside the data folder (no traversal, JSON only)."""
    if not _RELATIVE.fullmatch(relative):
        raise SnapshotError(f"Unexpected snapshot path {relative!r}")
    if source.remote:
        location = source.data + relative
    else:
        root = Path(source.data).resolve()
        target = (root / relative).resolve()
        if root not in target.parents:
            raise SnapshotError(f"Unexpected snapshot path {relative!r}")
        location = str(target)
    try:
        return json.loads(_read_bytes(location, source.remote))
    except json.JSONDecodeError as error:
        raise SnapshotError(f"Unexpected format in {relative}") from error


def _numeric(value) -> bool:
    return value is None or (isinstance(value, int | float) and not isinstance(value, bool) and math.isfinite(value))


def manifest(source: Source) -> dict:
    data = read_json(source, "manifest.json")
    required = ("areas", "items", "years", "flags", "reporters", "nationalReporters", "sources")
    if not isinstance(data, dict) or data.get("schema") != 1 or any(key not in data for key in required):
        raise SnapshotError("Unexpected manifest format")
    if not all(_ID.match(code) and isinstance(area.get("label"), str) for code, area in data["areas"].items()):
        raise SnapshotError("Unexpected manifest areas")
    if not all(_ID.match(code) and isinstance(item.get("label"), str) for code, item in data["items"].items()):
        raise SnapshotError("Unexpected manifest items")
    return data


def totals(source: Source, item: str, year: int) -> list:
    """``[area, key, value, flag, note]`` rows of one commodity and year (FAOSTAT TCL)."""
    if not _ID.match(item):
        raise SnapshotError("Unexpected item code")
    rows = read_json(source, f"totals/{item}/{int(year)}.json")
    valid = isinstance(rows, list) and all(
        isinstance(row, list)
        and len(row) == 5
        and isinstance(row[0], str)
        and _ID.match(row[0])
        and row[1] in _KEYS
        and _numeric(row[2])
        and isinstance(row[3], str)
        and isinstance(row[4], str)
        for row in rows
    )
    if not valid:
        raise SnapshotError(f"Unexpected format in totals/{item}/{year}.json")
    return rows


def _year_rows(source: Source, folder: str, item: str, reporter: str) -> list:
    if not (_ID.match(item) and _ID.match(reporter)):
        raise SnapshotError("Unexpected item or reporter code")
    relative = f"{folder}/{item}/{reporter}.json"
    rows = read_json(source, relative)
    valid = isinstance(rows, list) and all(
        isinstance(row, list)
        and len(row) == 5
        and isinstance(row[0], int)
        and row[1] in _KEYS
        and isinstance(row[2], str)
        and _ID.match(row[2])
        and _numeric(row[3])
        and isinstance(row[4], str)
        for row in rows
    )
    if not valid:
        raise SnapshotError(f"Unexpected format in {relative}")
    return rows


def partners(source: Source, item: str, reporter: str) -> list:
    """``[year, key, partner, value, flag]`` rows declared by one reporter (FAOSTAT TM), every year."""
    return _year_rows(source, "partners", item, reporter)


def history(source: Source, item: str, reporter: str) -> list:
    """``[year, key, reporter, value, flag]`` national rows of one reporter (FAOSTAT TCL), every year."""
    return _year_rows(source, "history", item, reporter)


def world(source: Source) -> dict:
    """Natural Earth country features with ``properties.id`` (map identifier) and ``properties.point``."""
    data = json.loads(_read_bytes(source.world, source.remote))
    if (
        not isinstance(data, dict)
        or data.get("type") != "FeatureCollection"
        or not isinstance(data.get("features"), list)
    ):
        raise SnapshotError("Unexpected world.json format")
    return data
