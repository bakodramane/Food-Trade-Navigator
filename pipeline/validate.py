"""Snapshot referential integrity and coverage checks."""
from collections import Counter
import json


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
    if any(not checks[code] for code in ("TM", "TCL")):
        raise ValueError("Empty source")
    print("Validated observations:", dict(checks))
    return checks
