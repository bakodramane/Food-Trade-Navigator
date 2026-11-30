"""Aggregate one FAOSTAT reporting perspective for UN M49 regions."""

import json
from collections import defaultdict
from pathlib import Path

M49_REGIONS = json.loads(Path(__file__).with_name("regions_m49.json").read_bytes())
REGION_NAMES = {"002": "Africa", "019": "Americas", "142": "Asia", "150": "Europe", "009": "Oceania"}


def build_regions(root, areas):
    from pipeline.__main__ import write_json

    index = {
        code: "142" if code == "214" else M49_REGIONS.get(area["m49"])
        for code, area in areas.items()
        if area["kind"] == "country"
    }
    bilateral = defaultdict(lambda: defaultdict(float))
    reporter_sets = defaultdict(set)
    national = defaultdict(lambda: defaultdict(float))
    for path in sorted(root.glob("partners/*/*.json")):
        reporter = path.stem
        reporter_region = index.get(reporter)
        if not reporter_region:
            continue
        for year, measure, partner, value, _ in json.loads(path.read_bytes()):
            partner_region = index.get(partner)
            if not partner_region or partner == reporter or value is None:
                continue
            group = (path.parent.name, year)
            bilateral[group][measure, reporter_region, partner_region] += value
            reporter_sets[group + (measure, reporter_region)].add(reporter)
    for path in sorted(root.glob("totals/*/*.json")):
        group = (path.parent.name, int(path.stem))
        for reporter, measure, value, _, _ in json.loads(path.read_bytes()):
            reporter_region = index.get(reporter)
            if reporter_region and value is not None:
                national[group][measure, reporter_region] += value
    for item, year in sorted(bilateral.keys() | national.keys()):
        group = item, year
        flows = [[*key, value] for key, value in sorted(bilateral[group].items())]
        summaries = [
            [*key, national[group].get(key), len(reporter_sets[group + key])]
            for key in sorted(national[group].keys() | {(measure, region) for measure, region, _ in bilateral[group]})
        ]
        write_json(root / "regions" / item / f"{year}.json", {"flows": flows, "summaries": summaries})
    return {
        "names": REGION_NAMES,
        "years": {
            item: sorted(year for code, year in bilateral.keys() | national.keys() if code == item)
            for item in sorted({code for code, _ in bilateral.keys() | national.keys()})
        },
    }
