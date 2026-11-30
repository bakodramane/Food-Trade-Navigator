"""Independently compare a fixed, stratified sample with the official ZIP tables."""

import argparse
import csv
import io
import json
import re
from decimal import Decimal
from pathlib import Path
from zipfile import ZipFile

# Domain, year, item, reporter, partner, source element, published numeric value, flag.
SAMPLE = [
    ("TM", 2024, "15", "59", "185", "5622", "3057344", "A"),
    ("TM", 2024, "15", "59", "185", "5610", "9012082.58", "I"),
    ("TM", 2024, "15", "231", "138", "5922", "1050378", "A"),
    ("TM", 2024, "15", "231", "138", "5910", "3796895.2", "A"),
    ("TM", 2024, "15", "196", "200", "5622", "56", "A"),
    ("TM", 2024, "15", "196", "200", "5610", "75.09", "A"),
    ("TM", 2024, "15", "181", "202", "5622", "52977", "A"),
    ("TM", 2024, "15", "181", "144", "5910", "30", "A"),
    ("TM", 2024, "15", "115", "117", "5922", "0", "A"),
    ("TM", 2024, "15", "68", "255", "5910", "2544408.95", "A"),
    ("TCL", 2024, "15", "59", "", "5622", "4442761", None),
    ("TCL", 2024, "15", "196", "", "5622", "86", None),
    ("TCL", 2024, "15", "231", "", "5622", "784096", None),
]
KEYS = {"5622": "iv", "5610": "iq", "5922": "ev", "5910": "eq"}


def verify(raw, snapshot):
    for domain in ("TM", "TCL"):
        expected = {case[1:6]: case[6:] for case in SAMPLE if case[0] == domain}
        found = {}
        with ZipFile(raw / f"{domain}.zip") as archive:
            entry = next(name for name in archive.namelist() if name.endswith("(Normalized).csv"))
            with archive.open(entry) as source:
                header = next(source).decode("utf-8-sig")
                for line in source:
                    if not re.search(rb',"15",\x27?|,"15","\x27', line) or b',"2024","' not in line:
                        continue
                    row = next(csv.DictReader(io.StringIO(header + line.decode("utf-8"))))
                    if row["Item Code"] != "15":
                        continue
                    key = (
                        int(row["Year"]),
                        row["Item Code"],
                        row.get("Reporter Country Code", row.get("Area Code")),
                        row.get("Partner Country Code", ""),
                        row["Element Code"],
                    )
                    if key in expected:
                        if key in found:
                            raise ValueError(f"Duplicate spot-check key {key}")
                        found[key] = row
        if found.keys() != expected.keys():
            raise ValueError(f"Missing {domain} spot-check cases: {expected.keys() - found.keys()}")
        for (year, item, reporter, partner, element), (numeric, flag) in expected.items():
            row = found[year, item, reporter, partner, element]
            unit = "t" if KEYS[element].endswith("q") else "1000 USD"
            assert Decimal(row["Value"]) == Decimal(numeric)
            assert flag is None or row["Flag"] == flag
            assert row["Unit"] == unit
            if domain == "TM":
                data = json.loads((snapshot / f"partners/{item}/{reporter}.json").read_bytes(), parse_float=Decimal)
                transformed = next(record for record in data if record[:3] == [year, KEYS[element], partner])
                assert Decimal(transformed[3]) == Decimal(numeric) and transformed[4] == row["Flag"]
            else:
                data = json.loads((snapshot / f"totals/{item}/{year}.json").read_bytes(), parse_float=Decimal)
                transformed = next(record for record in data if record[:2] == [reporter, KEYS[element]])
                assert Decimal(transformed[2]) == Decimal(numeric) and transformed[3] == row["Flag"]
            print(
                domain,
                year,
                item,
                reporter,
                partner or "national",
                row["Element"],
                numeric,
                unit,
                row["Flag"],
                flush=True,
            )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw", type=Path, required=True)
    parser.add_argument("--snapshot", type=Path, default=Path("public/data"))
    args = parser.parse_args()
    verify(args.raw, args.snapshot)
