"""Summarise reconciliation of identified TM partners with official TCL totals."""

import argparse
import json
from collections import Counter, defaultdict
from pathlib import Path
from statistics import median


def report(root):
    manifest = json.loads((root / "manifest.json").read_bytes())
    areas = manifest["areas"]
    subsets = defaultdict(Counter)
    ratios = []
    for file in sorted((root / "partners").glob("*/*.json")):
        item, code = file.parent.name, file.stem
        if areas[code]["kind"] != "country":
            continue
        for year, key, partner, value, _ in json.loads(file.read_bytes()):
            counts = subsets[item, year, code, key]
            if value is not None and areas[partner]["kind"] == "country":
                counts["sum"] += value
                counts["identified"] += 1
            elif value is not None and areas[partner]["kind"] in {"historical", "special"}:
                counts["special"] += 1
    counts = Counter()
    examples = {}
    for file in sorted((root / "totals").glob("*/*.json")):
        item, year = file.parent.name, int(file.stem)
        for code, key, value, flag, _ in json.loads(file.read_bytes()):
            if areas[code]["kind"] != "country":
                continue
            tm = subsets.pop((item, year, code, key), None)
            counts["TCL country rows"] += 1
            if value is None or value <= 0:
                counts["TCL null or nonpositive denominator"] += 1
            elif not tm or not tm["identified"]:
                counts["positive TCL without identified TM"] += 1
            else:
                ratio = round(tm["sum"] / value, 11)
                ratios.append(ratio)
                counts["matched positive TCL"] += 1
                counts["below 90%" if ratio < 0.9 else "above 100%" if ratio > 1 else "90% to 100%"] += 1
            if (
                code in {"59", "196", "181", "231", "68", "29"}
                and item in {"15", "661", "31"}
                and year in {2010, 2017, 2024}
                and key in {"iv", "eq"}
            ):
                known = tm["sum"] if tm and tm["identified"] else None
                examples[f"{year}/{item}/{code}/{key}"] = {
                    "identifiedTM": known,
                    "TCL": value,
                    "TCLFlag": flag,
                    "coveragePct": 100 * known / value if known is not None and value and value > 0 else None,
                }
    counts["TM keys without matching TCL country row"] = len(subsets)
    return {"counts": dict(counts), "medianCoveragePct": 100 * median(ratios) if ratios else None, "sample": examples}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--snapshot", type=Path, default=Path("public/data"))
    args = parser.parse_args()
    print(json.dumps(report(args.snapshot), indent=2))
