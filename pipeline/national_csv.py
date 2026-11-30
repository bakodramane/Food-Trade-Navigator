"""Validate the national adaptation CSV grain before writing a custom adapter."""

import argparse
import csv
from decimal import Decimal, InvalidOperation
from pathlib import Path

FIELDS = (
    "source",
    "release",
    "frequency",
    "period",
    "reporter_id",
    "partner_id",
    "flow",
    "item_id",
    "classification_version",
    "measure",
    "unit",
    "value",
    "flag",
    "reporting_status",
)


def validate(path):
    seen = set()
    with path.open(encoding="utf-8-sig", newline="") as source:
        rows = csv.DictReader(source)
        if rows.fieldnames != list(FIELDS):
            raise ValueError("Header does not match the canonical national CSV")
        for row in rows:
            if None in row or any(not row[field] for field in (*FIELDS[:11], "reporting_status")):
                raise ValueError(f"Missing required field at line {rows.line_num}")
            if row["flow"] not in {"import", "export"} or row["measure"] not in {"value", "quantity"}:
                raise ValueError(f"Invalid flow or measure at line {rows.line_num}")
            key = tuple(row[field] for field in FIELDS[:11])
            if key in seen:
                raise ValueError(f"Duplicate grain at line {rows.line_num}")
            seen.add(key)
            raw = row["value"]
            if row["reporting_status"] in {"suppressed", "missing"}:
                if raw:
                    raise ValueError(f"Suppressed or missing value supplied at line {rows.line_num}")
            else:
                try:
                    if not Decimal(raw).is_finite():
                        raise ValueError(f"Non-finite value at line {rows.line_num}")
                except InvalidOperation as error:
                    raise ValueError(f"Invalid numeric value at line {rows.line_num}") from error
    if not seen:
        raise ValueError("National CSV contains no observations")
    return len(seen)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    args = parser.parse_args()
    print(f"Validated {validate(args.input)} national observations")
