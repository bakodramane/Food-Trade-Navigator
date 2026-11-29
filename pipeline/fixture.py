"""Write a clearly labelled synthetic snapshot for local smoke tests."""
import argparse
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from pipeline.__main__ import build, write_json
from tests.test_pipeline import fixture


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if args.output.resolve() == Path("public/data").resolve():
        parser.error("choose an isolated output directory for synthetic data")
    with TemporaryDirectory() as temp:
        raw = Path(temp) / "raw"
        fixture(raw)
        build(raw, args.output, "synthetic fixture")
        path = args.output / "manifest.json"
        manifest = json.loads(path.read_bytes())
        manifest["fixture"] = True
        write_json(path, manifest)
