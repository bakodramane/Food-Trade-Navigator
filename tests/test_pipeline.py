import io
import json
import tempfile
import unittest
from pathlib import Path
from zipfile import ZipFile

from pipeline.__main__ import TCL_HEADER, TM_HEADER, area, build, member
from pipeline.food_balances import PRODUCTS, SHARED_GROUPS, unreviewed_shared_groups
from pipeline.validate import validate


def fixture(raw, duplicate=False, wrong_unit=False, schema_drift=False):
    raw.mkdir(parents=True, exist_ok=True)
    sources = [
        {
            "DatasetCode": code,
            "DatasetName": f"Synthetic FAOSTAT {code}",
            "DateUpdate": "2000-01-01",
            "FileLocation": f"https://bulks-faostat.fao.org/production/{code}.zip",
        }
        for code in ("TM", "TCL")
    ]
    (raw / "catalogue.json").write_text(json.dumps({"Datasets": {"Dataset": sources}}))
    flags = "Flag,Description\nA,Official value\nI,Imputed\n"
    items = "Code,CPC,Item\n15,'0111,Wheat\n"
    areas = "Code,M49,Area\n59,'818,Egypt\n185,'643,Russian Federation\n5000,'001,World\n"
    for domain in ("TM", "TCL"):
        with ZipFile(raw / f"{domain}.zip", "w") as archive:
            archive.writestr(f"{domain}_ItemCodes.csv", items)
            archive.writestr(f"{domain}_Flags.csv", flags)
            if domain == "TM":
                for suffix in ("ReporterCountries", "PartnerCountries"):
                    archive.writestr(f"TM_{suffix}.csv", areas)
                unit = "kg" if wrong_unit else "1000 USD"
                row = (
                    f"59,'818,Egypt,185,'643,Russian Federation,15,'0111,Wheat,5622,Import value,2024,2024,{unit},0,I\n"
                )
                missing = "59,'818,Egypt,5000,'001,World,15,'0111,Wheat,5622,Import value,2024,2024,1000 USD,,A\n"
                header = TM_HEADER.replace("Value", "Price") if schema_drift else TM_HEADER
                contents = header + "\n" + row + missing + (row if duplicate else "")
            else:
                archive.writestr("TCL_AreaCodes.csv", areas)
                contents = TCL_HEADER + "\n59,'818,Egypt,15,'0111,Wheat,5622,Import value,2024,2024,1000 USD,20,A,\n"
            archive.writestr(f"{domain}_(Normalized).csv", contents)


class SnapshotTests(unittest.TestCase):
    def test_rebuild_is_identical_and_keeps_zero_and_null(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            fixture(root / "raw")
            build(root / "raw", root / "snapshot", "fixture")
            first = {
                path.relative_to(root / "snapshot"): path.read_bytes() for path in (root / "snapshot").rglob("*.json")
            }
            build(root / "raw", root / "snapshot", "fixture")
            self.assertEqual(
                first,
                {
                    path.relative_to(root / "snapshot"): path.read_bytes()
                    for path in (root / "snapshot").rglob("*.json")
                },
            )
            self.assertEqual(
                json.loads(first[Path("partners/15/59.json")]),
                [[2024, "iv", "185", 0, "I"], [2024, "iv", "5000", None, "A"]],
            )
            self.assertEqual(dict(validate(root / "snapshot")), {"TM": 2, "TCL": 1})
            regional = json.loads(first[Path("regions/15/2024.json")])
            self.assertEqual(regional["flows"], [["iv", "002", "150", 0]])
            self.assertEqual(regional["summaries"], [["iv", "002", 20, 1]])

    def test_invalid_input_retains_previous_snapshot(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            output = root / "snapshot"
            output.mkdir()
            sentinel = output / "previous"
            sentinel.write_text("unchanged")
            for failure, message in (
                ("duplicate", "Duplicate"),
                ("wrong_unit", "unexpected unit"),
                ("schema_drift", "schema changed"),
            ):
                with self.subTest(failure=failure):
                    fixture(root / "raw", **{failure: True})
                    with self.assertRaisesRegex(ValueError, message):
                        build(root / "raw", output, "fixture")
                    self.assertEqual(sentinel.read_text(), "unchanged")

    def test_unsafe_member_and_area_classes(self):
        buffer = io.BytesIO()
        with ZipFile(buffer, "w") as archive:
            archive.writestr("../TM_(Normalized).csv", "test")
        with ZipFile(buffer) as archive:
            with self.assertRaisesRegex(ValueError, "unsafe"):
                member(archive, "(Normalized).csv", 100)
        self.assertEqual(area("5000", "'001", "World")["kind"], "world")
        self.assertEqual(area("15", "'058", "Belgium-Luxembourg")["kind"], "historical")
        self.assertEqual(area("351", "'159", "China")["kind"], "aggregate")
        self.assertEqual(area("132", "'462", "Maldives")["iso"], "MDV")


class FoodBalanceGroupTest(unittest.TestCase):
    def test_shared_groups_are_reviewed(self):
        self.assertEqual(unreviewed_shared_groups(), {})
        self.assertEqual(SHARED_GROUPS, {"2807": ("27", "31")})
        self.assertTrue(all(PRODUCTS[trade] == food for food, trades in SHARED_GROUPS.items() for trade in trades))

    def test_new_shared_group_needs_review(self):
        products = {**PRODUCTS, "28": "2807", "99": "2511"}
        self.assertEqual(unreviewed_shared_groups(products), {"2807": ("27", "28", "31"), "2511": ("15", "99")})


if __name__ == "__main__":
    unittest.main()
