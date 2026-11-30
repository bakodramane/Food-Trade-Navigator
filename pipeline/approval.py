"""Require an explicitly reviewed source pair before Pages publication."""

import argparse
import json
from hashlib import file_digest
from pathlib import Path

from pipeline.__main__ import catalogue_entries


def check(raw, approved_file):
    approved = json.loads(approved_file.read_bytes())
    entries = catalogue_entries(raw / "catalogue.json")
    if set(entries) != set(approved):
        raise ValueError("Catalogue sources differ from the reviewed release lock")
    for code, entry in entries.items():
        expected = approved[code]
        with (raw / f"{code}.zip").open("rb") as stream:
            digest = file_digest(stream, "sha256").hexdigest()
        if (entry["DateUpdate"], entry["FileLocation"], digest) != (
            expected["release"],
            expected["url"],
            expected["sha256"],
        ):
            raise ValueError(f"{code} changed. Review the refresh candidate before updating the release lock.")
    print("Source releases and archive SHA-256 checksums match the release lock")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw", type=Path, default=Path("raw"))
    parser.add_argument("--approved", type=Path, default=Path("config/approved-sources.json"))
    args = parser.parse_args()
    check(args.raw, args.approved)
