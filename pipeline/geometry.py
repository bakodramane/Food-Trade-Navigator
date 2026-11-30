"""Rebuild the trimmed Natural Earth 5.1.2 map from the two upstream GeoJSONs."""

import argparse
import json
from pathlib import Path


def trim(coordinates):
    return [round(value, 3) if isinstance(value, (int, float)) else trim(value) for value in coordinates]


def ident(properties):
    return properties["ISO_A3_EH"] if properties["ISO_A3_EH"] != "-99" else properties["ADM0_A3"]


def build(small, detailed):
    def features(path):
        return json.loads(path.read_bytes())["features"]

    overview = features(small)
    included = {ident(feature["properties"]) for feature in overview}
    overview += [feature for feature in features(detailed) if ident(feature["properties"]) not in included]
    result = []
    for feature in overview:
        props, geom = feature["properties"], feature["geometry"]
        key = ident(props)
        if key != "ATA":
            result.append(
                {
                    "type": "Feature",
                    "properties": {"id": key, "label": props["ADMIN"], "point": [props["LABEL_X"], props["LABEL_Y"]]},
                    "geometry": {"type": geom["type"], "coordinates": trim(geom["coordinates"])},
                }
            )
    return {"type": "FeatureCollection", "features": result}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("overview", type=Path)
    parser.add_argument("detailed", type=Path)
    parser.add_argument("--output", type=Path, default=Path("public/world.json"))
    args = parser.parse_args()
    args.output.write_text(json.dumps(build(args.overview, args.detailed), separators=(",", ":")), encoding="utf-8")
