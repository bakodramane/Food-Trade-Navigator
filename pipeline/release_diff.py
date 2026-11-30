"""Compare candidate source metadata and reconciliation with the reviewed snapshot."""

import json
from pathlib import Path

if __name__ == "__main__":
    baseline = json.loads(Path("config/approved-sources.json").read_bytes())
    before = json.loads(Path("docs/reconciliation.json").read_bytes())
    after = json.loads(Path("review/reconciliation.json").read_bytes())
    candidate = json.loads(Path("review/manifest.json").read_bytes())
    changed_samples = {
        key: {"previous": before["sample"].get(key), "candidate": after["sample"].get(key)}
        for key in sorted(before["sample"].keys() | after["sample"].keys())
        if before["sample"].get(key) != after["sample"].get(key)
    }
    print(
        json.dumps(
            {
                "sources": {
                    code: {"previous": source, "candidate": candidate["sources"][code]}
                    for code, source in baseline.items()
                },
                "counts": {"previous": before["counts"], "candidate": after["counts"]},
                "changedSamples": changed_samples,
            },
            indent=2,
        )
    )
