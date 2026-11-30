"""Snapshot referential integrity and coverage checks."""

import json
import math
from collections import Counter


def validate(root):
    manifest = json.loads((root / "manifest.json").read_bytes())
    checks = Counter()
    for kind, pattern in (("TCL", "totals/*/*.json"), ("TM", "partners/*/*.json")):
        for path in sorted(root.glob(pattern)):
            item = path.parent.name
            if item not in manifest["items"]:
                raise ValueError(f"Unknown item: {path}")
            previous = None
            for row in json.loads(path.read_bytes()):
                key = tuple(row[:3] if kind == "TM" else row[:2])
                if previous is not None and key <= previous:
                    raise ValueError(f"Duplicate or out-of-order observation: {path}")
                previous = key
                area = row[2] if kind == "TM" else row[0]
                if area not in manifest["areas"] or row[1] not in {"iv", "ev", "iq", "eq"}:
                    raise ValueError(f"Broken partition reference: {path}")
                checks[kind] += 1
    for path in sorted(root.glob("history/*/*.json")):
        item, reporter = path.parent.name, path.stem
        if reporter not in manifest["nationalReporters"].get(item, []):
            raise ValueError(f"Unknown history reporter: {path}")
        rows = json.loads(path.read_bytes())
        keys = [(year, key) for year, key, _, _, _ in rows]
        if keys != sorted(set(keys)) or any(row[2] != reporter for row in rows):
            raise ValueError(f"Invalid history rows in {path}")
    if "regions" in manifest:
        regions = manifest["regions"]
        for item, years in regions["years"].items():
            for year in years:
                path = root / "regions" / item / f"{year}.json"
                group = json.loads(path.read_bytes())
                keys = [tuple(row[:3]) for row in group["flows"]]
                if keys != sorted(set(keys)):
                    raise ValueError(f"Duplicate or unordered regional flows: {path}")
                if any(
                    reporter not in regions["names"] or partner not in regions["names"] or not math.isfinite(value)
                    for _, reporter, partner, value in group["flows"]
                ):
                    raise ValueError(f"Unknown regional mapping or value: {path}")
                if any(region not in regions["names"] or count < 0 for _, region, _, count in group["summaries"]):
                    raise ValueError(f"Invalid regional summary: {path}")
    if "foodBalances" in manifest:
        food = manifest["foodBalances"]
        for item, years in food["years"].items():
            for year in years:
                path = root / "food-balances" / item / f"{year}.json"
                for area, fields in json.loads(path.read_bytes()).items():
                    if manifest["areas"].get(area, {}).get("kind") != "country":
                        raise ValueError(f"Unknown Food Balances area: {path}")
                    for key, (value, flag) in fields.items():
                        if (
                            key not in {"P", "M", "X", "S", "V"}
                            or (flag and flag not in food["flags"])
                            or (value is not None and not math.isfinite(value))
                        ):
                            raise ValueError(f"Invalid Food Balances observation: {path}")
                        checks["FBS"] += 1
        if not checks["FBS"]:
            raise ValueError("Empty Food Balances source")
    if any(not checks[code] for code in ("TM", "TCL")):
        raise ValueError("Empty source")
    print("Validated observations:", dict(checks))
    return checks
