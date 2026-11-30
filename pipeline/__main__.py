import argparse
import csv
import io
import json
import math
import re
import shutil
import tempfile
from collections import Counter, defaultdict
from datetime import UTC, datetime
from hashlib import file_digest
from pathlib import Path
from time import sleep
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, build_opener
from zipfile import ZipFile

CATALOGUE = "https://bulks-faostat.fao.org/production/datasets_E.json"
TERMS = "https://www.fao.org/contact-us/terms/db-terms-of-use/en/"
DOMAINS = ("TM", "TCL")
BULK_DOMAINS = (*DOMAINS, "FBS")
ITEMS = {
    "15": "primary",
    "56": "primary",
    "27": "primary",
    "31": "processed",
    "236": "primary",
    "162": "processed",
    "257": "processed",
    "661": "primary",
    "656": "primary",
    "870": "processed",
    "886": "processed",
}
ELEMENTS = {"5610": ("iq", "t"), "5910": ("eq", "t"), "5622": ("iv", "1000 USD"), "5922": ("ev", "1000 USD")}
TM_HEADER = (
    "Reporter Country Code,Reporter Country Code (M49),Reporter Countries,"
    "Partner Country Code,Partner Country Code (M49),Partner Countries,"
    "Item Code,Item Code (CPC),Item,Element Code,Element,Year Code,Year,Unit,Value,Flag"
)
TCL_HEADER = (
    "Area Code,Area Code (M49),Area,Item Code,Item Code (CPC),Item,"
    "Element Code,Element,Year Code,Year,Unit,Value,Flag,Note"
)
M49 = json.loads((Path(__file__).parent / "m49.json").read_text(encoding="utf-8"))


def write_json(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False), encoding="utf-8")


def catalogue_entries(path):
    datasets = json.loads(path.read_bytes())["Datasets"]["Dataset"]
    entries = {row["DatasetCode"]: row for row in datasets}
    return {code: entries[code] for code in BULK_DOMAINS if code in entries}


class BulkRedirectHandler(HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, msg, headers, newurl):
        if not newurl.startswith("https://bulks-faostat.fao.org/production/"):
            raise ValueError("Unexpected redirect outside FAOSTAT")
        return super().redirect_request(request, fp, code, msg, headers, newurl)


def download(url, path):
    if not url.startswith("https://bulks-faostat.fao.org/production/"):
        raise ValueError(f"Archive outside official bulk directory: {url}")
    opener = build_opener(BulkRedirectHandler())
    for attempt in range(3):
        delay = 2**attempt
        try:
            with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as output:
                temporary = Path(output.name)
            try:
                with opener.open(url, timeout=90) as response, temporary.open("wb") as output:
                    shutil.copyfileobj(response, output)
                temporary.replace(path)
                return
            finally:
                temporary.unlink(missing_ok=True)
        except HTTPError as error:
            if error.code not in {429, 500, 502, 503, 504} or attempt == 2:
                raise
            retry_after = error.headers.get("Retry-After", "")
            if retry_after.isdigit():
                delay = min(120, int(retry_after))
        except (URLError, TimeoutError, ConnectionError):
            if attempt == 2:
                raise
        sleep(delay)


def fetch(raw, previous=None):
    raw.mkdir(parents=True, exist_ok=True)
    catalogue = raw / "catalogue.json"
    download(CATALOGUE, catalogue)
    entries = catalogue_entries(catalogue)
    if previous and previous.exists():
        sources = json.loads(previous.read_bytes())["sources"]
        if all(entry["DateUpdate"] == sources.get(code, {}).get("release") for code, entry in entries.items()):
            print("No new catalogue release")
            return
    for code, entry in entries.items():
        download(entry["FileLocation"], raw / f"{code}.zip")
    write_json(raw / "retrieval.json", {"retrieved": datetime.now(UTC).isoformat()})


def member(archive, suffix, limit):
    matches = [info for info in archive.infolist() if info.filename.endswith(suffix)]
    if (
        len(matches) != 1
        or not re.fullmatch(r"[A-Za-z0-9_(). -]+", matches[0].filename)
        or matches[0].file_size > limit
    ):
        raise ValueError(f"Missing or unsafe archive member: {suffix}")
    return archive.open(matches[0])


def metadata(archive, suffix):
    with member(archive, suffix, 1_000_000) as source:
        return list(csv.reader(io.TextIOWrapper(source, encoding="utf-8-sig")))[1:]


def area(code, m49, label):
    m49 = m49.lstrip("'")
    iso = "TWN" if code == "214" and m49 == "158" else M49.get(m49)
    kind = "historical" if code in HISTORICAL else "country" if iso else "special"
    if code == "5000":
        kind = "world"
    elif int(code) >= 5000 or code in {"351", "265"} or "." in m49:
        kind = "aggregate"
    return {"label": label, "m49": m49, "iso": iso, "kind": kind}


HISTORICAL = {"15", "228", "248", "206", "62", "51", "186"}


def read_domain(path, domain, output):
    matrix = domain == "TM"
    groups = defaultdict(dict)
    anomalies = Counter()
    areas = {}
    with ZipFile(path) as archive:
        area_files = ("_ReporterCountries.csv", "_PartnerCountries.csv") if matrix else ("_AreaCodes.csv",)
        for suffix in area_files:
            for code, m49, label in metadata(archive, suffix):
                areas[code] = area(code, m49, label)
        items = {
            code: {"cpc": cpc.lstrip("'"), "label": label, "stage": ITEMS[code]}
            for code, cpc, label in metadata(archive, "_ItemCodes.csv")
            if code in ITEMS
        }
        if "27" in items:
            items["27"]["sourceLabel"] = items["27"]["label"]
            items["27"]["label"] = "Rice (paddy)"
        flags = {code: label.strip() for code, label in metadata(archive, "_Flags.csv")}
        with member(archive, "(Normalized).csv", 18_000_000_000) as source:
            header = source.readline().decode("utf-8-sig").strip()
            if header != (TM_HEADER if matrix else TCL_HEADER):
                raise ValueError(f"{domain} schema changed: {header}")
            item_index, element_index, year_index, unit_index = (6, 9, 12, 13) if matrix else (3, 6, 9, 10)
            for row in csv.reader(io.TextIOWrapper(source, encoding="utf-8", newline="")):
                if len(row) != (16 if matrix else 14):
                    raise ValueError(f"{domain} unexpected record width: {row}")
                item = row[item_index]
                year = int(row[year_index]) if item in ITEMS else 0
                element = row[element_index]
                if year < 2010:
                    continue
                if element not in ELEMENTS:
                    anomalies[f"excluded element {element} ({row[unit_index]})"] += 1
                    continue
                reporter = row[0]
                measure, expected = ELEMENTS[element]
                unit, raw, flag = row[unit_index : unit_index + 3]
                if unit != expected or (flag and flag not in flags):
                    raise ValueError(f"{domain} unexpected unit or flag: {row}")
                value = float(raw) if raw else None
                if value is not None and not math.isfinite(value):
                    raise ValueError(f"{domain} non-finite observation")
                if value is not None and value < 0:
                    anomalies["negative observations"] += 1
                if matrix:
                    partner = row[3]
                    if partner not in areas or reporter not in areas:
                        raise ValueError(f"Uncatalogued geography: {row}")
                    group = groups[(item, reporter)]
                    key = (year, measure, partner)
                    record = [*key, value, flag]
                else:
                    if reporter not in areas:
                        raise ValueError(f"Uncatalogued geography: {row}")
                    group = groups[(item, year)]
                    key = (reporter, measure)
                    record = [*key, value, flag, row[-1]]
                if key in group:
                    raise ValueError(f"Duplicate {domain} observation: {row}")
                group[key] = record
    years = defaultdict(set)
    history = defaultdict(list)
    for (item, dimension), records in sorted(groups.items()):
        directory = "partners" if matrix else "totals"
        write_json(output / directory / item / f"{dimension}.json", [records[key] for key in sorted(records)])
        if matrix:
            years[item].update(record[0] for record in records)
        else:
            years[item].add(dimension)
            for reporter, measure, value, flag, _ in records.values():
                history[(item, reporter)].append([dimension, measure, reporter, value, flag])
    for (item, reporter), rows in sorted(history.items()):
        write_json(output / "history" / item / f"{reporter}.json", sorted(rows))
    print(domain, sum(map(len, groups.values())), dict(anomalies), flush=True)
    return areas, items, flags, {item: sorted(values) for item, values in years.items()}, dict(anomalies), list(groups)


def build(raw, output, revision):
    output.parent.mkdir(parents=True, exist_ok=True)
    lock = output.with_name(f".{output.name}-build-lock")
    lock.mkdir()
    try:
        build_locked(raw, output, revision)
    finally:
        lock.rmdir()


def build_locked(raw, output, revision):
    entries = catalogue_entries(raw / "catalogue.json")
    receipt = raw / "retrieval.json"
    retrieved = json.loads(receipt.read_bytes())["retrieved"] if receipt.exists() else None
    staging_parent = output.parent.parent if output.parent.name == "public" else output.parent
    with tempfile.TemporaryDirectory(dir=staging_parent, prefix=".ftn-stage-") as temp:
        staging = Path(temp) / "snapshot"
        sources, domains = {}, {}
        for code in DOMAINS:
            path = raw / f"{code}.zip"
            with path.open("rb") as stream:
                checksum = file_digest(stream, "sha256").hexdigest()
            entry = entries[code]
            sources[code] = {
                "name": entry["DatasetName"],
                "release": entry["DateUpdate"],
                "url": entry["FileLocation"],
                "sha256": checksum,
            }
            domains[code] = read_domain(path, code, staging)
        bilateral, national = (domains[code] for code in DOMAINS)
        areas = national[0] | bilateral[0]
        items = national[1] | bilateral[1]
        reporters = defaultdict(list)
        for item, reporter in bilateral[5]:
            reporters[item].append(reporter)
        national_reporters = defaultdict(list)
        for item, reporter in sorted((path.parent.name, path.stem) for path in staging.glob("history/*/*.json")):
            national_reporters[item].append(reporter)
        if not items or not reporters or not national[3]:
            raise ValueError("Snapshot has no usable trade observations")
        manifest = {
            "schema": 1,
            "retrieved": retrieved,
            "revision": revision,
            "licence": "CC BY 4.0",
            "terms": TERMS,
            "sources": sources,
            "areas": areas,
            "items": items,
            "flags": {code: domains[code][2] for code in DOMAINS},
            "years": {"TM": bilateral[3], "TCL": national[3]},
            "reporters": reporters,
            "nationalReporters": national_reporters,
            "anomalies": {code: domains[code][4] for code in DOMAINS},
        }
        balances = raw / "FBS.zip"
        if balances.exists():
            from pipeline.food_balances import build_food_balances

            with balances.open("rb") as stream:
                checksum = file_digest(stream, "sha256").hexdigest()
            entry = entries["FBS"]
            sources["FBS"] = {
                "name": entry["DatasetName"],
                "release": entry["DateUpdate"],
                "url": entry["FileLocation"],
                "sha256": checksum,
            }
            manifest["foodBalances"] = build_food_balances(balances, staging, areas)
        from pipeline.regions import build_regions

        manifest["regions"] = build_regions(staging, areas)
        write_json(staging / "manifest.json", manifest)
        from pipeline.validate import validate

        validate(staging)
        backup = Path(temp) / "previous"
        if output.exists():
            try:
                output.rename(backup)
            except PermissionError as error:
                # Windows refuses to rename a folder another program is watching or has open.
                raise PermissionError(
                    f"Cannot replace {output}: another program is using it. Stop the Vite dev server "
                    "or any file watcher on that folder, then run the build again. The previous snapshot is unchanged."
                ) from error
        try:
            staging.rename(output)
        except BaseException:
            if backup.exists():
                backup.rename(output)
            raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("fetch", "build", "validate"))
    parser.add_argument("--raw", type=Path, default=Path("raw"))
    parser.add_argument("--output", type=Path, default=Path("public/data"))
    parser.add_argument("--previous", type=Path)
    parser.add_argument("--revision", default="local")
    args = parser.parse_args()
    if args.command == "fetch":
        fetch(args.raw, args.previous)
    elif args.command == "build":
        build(args.raw, args.output, args.revision)
    else:
        from pipeline.validate import validate

        validate(args.output)


if __name__ == "__main__":
    main()
