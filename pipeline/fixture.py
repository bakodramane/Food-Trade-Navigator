"""Write a clearly labelled synthetic snapshot for local smoke tests.

The default fixture is the minimal unit-test archive. ``--browser`` writes a
larger synthetic archive with several reporters, partners, years and edge cases
(a missing value, a reported zero, a missing national row and a partial-coverage
reporter) so that the browser smoke tests can exercise every panel offline.
None of these figures are official statistics.
"""

import argparse
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from pipeline.__main__ import TCL_HEADER, TM_HEADER, build, write_json

AREAS = {
    "59": ("818", "Egypt"),
    "185": ("643", "Russian Federation"),
    "68": ("250", "France"),
    "231": ("840", "United States of America"),
    "230": ("804", "Ukraine"),
    "9": ("032", "Argentina"),
    "5000": ("001", "World"),
}
ITEMS = {"15": ("0111", "Wheat", 1.0, 250), "56": ("0112", "Maize (corn)", 0.5, 200)}
YEARS = range(2021, 2025)
# Synthetic base flows in 1,000 USD: exporter -> importer -> value.
FLOWS = {
    "185": {"59": 3000, "68": 0},
    "230": {"59": 1200, "68": 150, "231": 10},
    "68": {"59": 800, "231": 50},
    "9": {"59": 400},
    "231": {"59": 300, "68": 40},
}
IMPORT_REPORTERS = ("59", "68", "231")
ELEMENTS = {
    "iv": ("5622", "Import value", "1000 USD"),
    "iq": ("5610", "Import quantity", "t"),
    "ev": ("5922", "Export value", "1000 USD"),
    "eq": ("5910", "Export quantity", "t"),
}


def _row(*values):
    return ",".join(str(value) for value in values) + "\n"


def _area(code):
    m49, label = AREAS[code]
    return code, f"'{m49}", label


def _observations():
    """Return TM records keyed by (item, year, reporter, partner, measure)."""
    records = {}
    for item, (_, _, factor, price) in ITEMS.items():
        for year in YEARS:
            growth = 1 + 0.1 * (year - 2021)
            for exporter, partners in FLOWS.items():
                for importer, base in partners.items():
                    value = round(base * factor * growth, 2)
                    if importer in IMPORT_REPORTERS:
                        records[item, year, importer, exporter, "iv"] = (value, "A")
                        records[item, year, importer, exporter, "iq"] = (round(value * 1000 / price, 2), "I")
                    exported = round(value * 0.95, 2)
                    records[item, year, exporter, importer, "ev"] = (exported, "A")
                    records[item, year, exporter, importer, "eq"] = (round(exported * 1000 / price, 2), "E")
    # Edge cases: an unavailable declaration and a reported zero.
    records["15", 2022, "59", "9", "iv"] = (None, "")
    records["15", 2024, "59", "231", "iq"] = (0, "A")
    return records


def browser_fixture(raw):
    raw.mkdir(parents=True, exist_ok=True)
    sources = [
        {
            "DatasetCode": code,
            "DatasetName": f"Synthetic FAOSTAT {code}",
            "DateUpdate": "2000-01-01",
            "FileLocation": f"https://bulks-faostat.fao.org/production/{code}.zip",
        }
        for code in ("TM", "TCL")
    ]
    (raw / "catalogue.json").write_text(json.dumps({"Datasets": {"Dataset": sources}}))
    flags = "Flag,Description\nA,Official figure\nE,Estimated value\nI,Imputed value\n"
    items = "Code,CPC,Item\n" + "".join(_row(code, f"'{cpc}", label) for code, (cpc, label, _, _) in ITEMS.items())
    areas = "Code,M49,Area\n" + "".join(_row(*_area(code)) for code in AREAS)
    records = _observations()

    tm = [TM_HEADER + "\n"]
    for (item, year, reporter, partner, measure), (value, flag) in sorted(records.items()):
        element, name, unit = ELEMENTS[measure]
        cpc, label = ITEMS[item][:2]
        tm.append(
            _row(
                *_area(reporter),
                *_area(partner),
                item,
                f"'{cpc}",
                label,
                element,
                name,
                year,
                year,
                unit,
                "" if value is None else value,
                flag,
            )
        )

    totals = {}
    for (item, year, reporter, _, measure), (value, _) in records.items():
        if value is not None:
            totals[item, year, reporter, measure] = totals.get((item, year, reporter, measure), 0) + value
    for code in AREAS:
        for item in ITEMS:
            for year in YEARS:
                for measure in ELEMENTS:
                    totals.setdefault((item, year, code, measure), 5.0 if code != "5000" else 0)
    tcl = [TCL_HEADER + "\n"]
    for (item, year, code, measure), value in sorted(totals.items()):
        if code == "5000":
            value = sum(
                total for (i, y, c, m), total in totals.items() if (i, y, m) == (item, year, measure) and c != "5000"
            )
        elif code == "68" and measure.startswith("i"):
            value *= 1.2  # Partial known-partner coverage withholds concentration.
        if code == "9" and year == 2023:
            continue  # Missing national rows for the change map.
        flag, text = "A", ""
        if (item, year, code, measure) == ("15", 2022, "59", "iv"):
            value, flag, text = None, "", "Synthetic unavailable observation"
        element, name, unit = ELEMENTS[measure]
        cpc, label = ITEMS[item][:2]
        tcl.append(
            _row(
                *_area(code),
                item,
                f"'{cpc}",
                label,
                element,
                name,
                year,
                year,
                unit,
                "" if value is None else round(value, 2),
                flag,
                text,
            )
        )

    for domain, contents in (("TM", tm), ("TCL", tcl)):
        with ZipFile(raw / f"{domain}.zip", "w") as archive:
            archive.writestr(f"{domain}_ItemCodes.csv", items)
            archive.writestr(f"{domain}_Flags.csv", flags)
            if domain == "TM":
                for suffix in ("ReporterCountries", "PartnerCountries"):
                    archive.writestr(f"TM_{suffix}.csv", areas)
            else:
                archive.writestr("TCL_AreaCodes.csv", areas)
            archive.writestr(f"{domain}_(Normalized).csv", "".join(contents))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--browser", action="store_true", help="write the larger browser smoke-test fixture")
    args = parser.parse_args()
    if args.output.resolve() == Path("public/data").resolve():
        parser.error("choose an isolated output directory for synthetic data")
    with TemporaryDirectory() as temp:
        raw = Path(temp) / "raw"
        if args.browser:
            browser_fixture(raw)
        else:
            from tests.test_pipeline import fixture

            fixture(raw)
        build(raw, args.output, "synthetic fixture")
        path = args.output / "manifest.json"
        manifest = json.loads(path.read_bytes())
        manifest["fixture"] = True
        write_json(path, manifest)
