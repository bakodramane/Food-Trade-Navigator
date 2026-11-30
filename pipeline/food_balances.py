"""Publish compatible P/M/X quantities from FAOSTAT Food Balances."""
from collections import defaultdict
import csv
import io
import math
from zipfile import ZipFile

PRODUCTS = {"15": "2511", "56": "2514", "27": "2807", "31": "2807", "236": "2555",
            "162": "2542", "257": "2577", "661": "2633", "656": "2630", "870": "2731"}
ELEMENTS = {"5511": "P", "5611": "M", "5911": "X", "5301": "S", "5072": "V"}


def build_food_balances(path, output, area_codes):
    from pipeline.__main__ import member, metadata, write_json

    groups = defaultdict(lambda: defaultdict(dict))
    years = defaultdict(set)
    with ZipFile(path) as archive:
        items = {code: {"code": code, "sourceCode": source_code, "label": label}
                 for code, source_code, label in metadata(archive, "_ItemCodes.csv")
                 if code in PRODUCTS.values()}
        flags = {code: label.strip() for code, label in metadata(archive, "_Flags.csv")}
        with member(archive, "(Normalized).csv", 2_000_000_000) as source:
            rows = csv.reader(io.TextIOWrapper(source, encoding="utf-8-sig", newline=""))
            fields = next(rows)
            expected = ("Area Code,Area Code (M49),Area,Item Code,Item Code (FBS),Item,Element Code,"
                        "Element,Year Code,Year,Unit,Value,Flag,Note")
            if fields != expected.split(","):
                raise ValueError(f"Food Balances schema changed: {fields}")
            for row in rows:
                reporter, item, element = row[0], row[3], row[6]
                if item not in items or element not in ELEMENTS or area_codes.get(reporter, {}).get("kind") != "country":
                    continue
                year, unit, raw, flag = int(row[9]), row[10], row[11], row[12]
                if unit != "1000 t" or (flag and flag not in flags):
                    raise ValueError(f"Unexpected Food Balances unit/flag: {row}")
                value = float(raw) if raw else None
                if value is not None and not math.isfinite(value):
                    raise ValueError(f"Non-finite Food Balances value: {row}")
                code = ELEMENTS[element]
                group = groups[item, year][reporter]
                if code in group:
                    raise ValueError(f"Duplicate Food Balances observation: {row}")
                group[code] = [value, flag]
                years[item].add(year)
    if not groups:
        raise ValueError("No compatible Food Balances observations")
    for (item, year), records in sorted(groups.items()):
        write_json(output / "food-balances" / item / f"{year}.json", records)
    print("FBS", sum(sum(map(len, group.values())) for group in groups.values()), flush=True)
    return {"products": {trade: items[food] for trade, food in PRODUCTS.items() if food in items},
            "years": {item: sorted(periods) for item, periods in years.items()}, "flags": flags, "unit": "1000 t"}
