"""Pure logic of the Streamlit dashboard: parity with the web explorer and safe outputs."""

import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from dashboard import analysis as A  # noqa: E402
from dashboard import figures as F  # noqa: E402
from dashboard import snapshot as S  # noqa: E402

PARTNERS = [
    [2021, "iv", "185", 3000, "A"],
    [2021, "iv", "230", 1200, "A"],
    [2021, "iv", "68", 800, "A"],
    [2021, "iq", "185", 9000, "A"],
    [2022, "iv", "185", 2500, "A"],
    [2022, "iv", "230", 2600, "A"],
    [2022, "iv", "9", 400, "X"],
    [2022, "iv", "68", None, ""],
    [2022, "iv", "5000", 9999, "A"],
    [2023, "iv", "68", 0, "A"],
]


def country(code: str) -> bool:
    return code != "5000"


class RankingTest(unittest.TestCase):
    """The same cases as tests/topfive.test.ts, so both front ends rank alike."""

    def setUp(self):
        self.series = A.series_from_partners(PARTNERS, "iv", country)

    def test_series_keep_one_measure_and_countries_only(self):
        self.assertEqual(sorted(self.series), ["185", "230", "68", "9"])
        self.assertEqual(self.series["185"][2021], (3000, "A"))
        self.assertIsNone(self.series["68"][2022][0])

    def test_ranking_is_positive_largest_first_ties_by_code(self):
        tied = A.series_from_partners(
            [*PARTNERS, [2023, "iv", "230", 50, "A"], [2023, "iv", "10", 50, "A"]], "iv", country
        )
        self.assertEqual(A.top_codes(self.series, 2022), ["230", "185", "9"])
        self.assertEqual([code for code, _ in A.ranked(tied, 2023)], ["10", "230"])
        self.assertEqual(A.ranks(self.series, 2021), {"185": 1, "230": 2, "68": 3})

    def test_empty_year_falls_back_to_the_latest_earlier_year(self):
        years = [2020, 2021, 2022, 2023, 2024]
        self.assertEqual(A.ranking_year(self.series, years, 2022), 2022)
        self.assertEqual(A.ranking_year(self.series, years, 2024), 2022)
        self.assertEqual(A.ranking_year(self.series, years, 2020), 2022)
        self.assertIsNone(A.ranking_year({}, years, 2022))

    def test_colours_follow_the_country(self):
        slots = A.colour_slots(self.series, [2021, 2022, 2023], 2021, 3, 4)
        self.assertEqual(slots, {"185": 0, "230": 1, "68": 2, "9": 3})
        self.assertIsNone(A.colour_slots(self.series, [2021, 2022], 2021, 3, 3)["9"])
        self.assertEqual(A.colour(None), A.OTHER_COLOUR)

    def test_national_series_combine_partitions(self):
        series = A.series_from_totals(
            {
                2021: [["59", "iv", 10, "A", ""]],
                2022: [["59", "iv", 12, "E", "Estimated"], ["5000", "iv", 99, "A", ""]],
            },
            "iv",
            country,
        )
        self.assertEqual(series, {"59": {2021: (10, "A"), 2022: (12, "E")}})


class FormatTest(unittest.TestCase):
    def test_compact_numbers_match_the_web_explorer(self):
        self.assertEqual(A.compact(3900), "3.9k")
        self.assertEqual(A.compact(3_061_234), "3.06m")
        self.assertEqual(A.compact(595_130), "595.13k")
        self.assertEqual(A.compact(-4_440_000), "-4.44m")
        self.assertEqual(A.compact(7), "7")
        self.assertEqual(A.compact(None), "—")

    def test_csv_neutralises_formulas_and_keeps_numbers(self):
        self.assertEqual(A.csv_cell("=SUM(A1)"), '"\'=SUM(A1)"')
        self.assertEqual(A.csv_cell('Say "hi"'), '"Say ""hi"""')
        self.assertEqual(A.csv_cell(3900.0), "3900")
        self.assertEqual(A.csv_cell(12.5), "12.5")
        self.assertEqual(A.csv_cell(None), "")
        self.assertEqual(A.to_csv([["a", 1]]), '﻿"a",1\r\n')


class GeometryTest(unittest.TestCase):
    def test_projection_matches_the_web_map(self):
        # Reference values from d3-geo geoEqualEarth().scale(145).translate([450, 255]).
        for point, expected in (
            ((0, 0), (450, 255)),
            ((31.2, 30), (513.630102, 169.024408)),
            ((-98.5, 39.8), (259.415943, 143.188121)),
            ((151.2, -33.9), (752.56281, 351.462039)),
        ):
            for got, want in zip(A.to_screen(*point), expected, strict=True):
                self.assertAlmostEqual(got, want, places=4)

    def test_great_circle_and_arrow_direction(self):
        lon, lat = A.great_circle((0, 0), (90, 0), 0.5)
        self.assertAlmostEqual(lon, 45)
        self.assertAlmostEqual(lat, 0)
        self.assertAlmostEqual(A.arrow_angle((0, 0), (60, 0)), 90, places=3)  # eastwards points right
        self.assertAlmostEqual(A.arrow_angle((0, 0), (0, 60)), 0, places=3)  # northwards points up
        arc = A.arc((0, 0), (90, 0))
        self.assertEqual(len(arc), 25)
        self.assertGreater(arc[0][0], 0)
        self.assertLess(arc[-1][0], 90)

    def test_labels_never_overlap_and_values_need_their_names(self):
        candidates = [
            {"id": f"n:{index}", "kind": "name", "x": 450 + (index % 3) * 4, "y": 200 + index * 2, "lines": ["Country"]}
            for index in range(10)
        ]
        candidates.append({"id": "v:9", "kind": "value", "x": 300, "y": 300, "lines": ["7"], "requires": "n:9"})
        sides = A.place_labels(candidates, [])
        self.assertIsNotNone(sides[0])
        self.assertIn(None, sides)
        self.assertEqual(sides[-1] is None, sides[-2] is None)

    def test_long_names_wrap_instead_of_shortening(self):
        lines = A.label_lines("United Kingdom of Great Britain and Northern Ireland")
        self.assertEqual(" ".join(lines), "United Kingdom of Great Britain and Northern Ireland")
        self.assertTrue(2 <= len(lines) <= 3)
        self.assertEqual(A.label_lines("Egypt"), ["Egypt"])


class FigureTest(unittest.TestCase):
    world = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "geometry": {"type": "Polygon", "coordinates": [[[25, 22], [35, 22], [35, 31], [25, 31], [25, 22]]]},
                "properties": {"id": "EGY", "label": "Egypt", "point": [30, 26]},
            }
        ],
    }

    def test_flow_map_is_valid_vega_lite_with_labels(self):
        reporter = {"code": "59", "name": "Egypt", "iso": "EGY", "point": [30, 26]}
        links = [{"code": "185", "name": "Russian Federation", "value": 3900, "point": [100, 60], "tooltip": "x"}]
        spec = F.flow_map(self.world, reporter, links, importing=True).to_dict()
        text = str(spec)
        self.assertIn("Russian Federation", text)
        self.assertIn("3.9k", text)
        self.assertIn("equalEarth", text)
        without = str(F.flow_map(self.world, reporter, links, importing=True, labels=False).to_dict())
        self.assertNotIn("3.9k", without)

    def test_race_has_one_step_per_year_on_a_common_scale(self):
        series = A.series_from_partners(PARTNERS, "iv", country)
        spec = F.race_spec(series, [2021, 2022, 2023], {"185": "Russia"}, {"185": "#2a78d6"}, 2022, "1,000 USD")
        self.assertEqual(len(spec["options"]), 3)
        self.assertEqual(spec["baseOption"]["timeline"]["currentIndex"], 1)
        self.assertEqual(spec["baseOption"]["xAxis"]["max"], 3000)
        self.assertEqual(spec["options"][0]["yAxis"]["data"][0], "Russia")
        self.assertIn("No observations in 2023", str(spec["options"][2]))


class SnapshotTest(unittest.TestCase):
    def test_remote_sources_must_use_https(self):
        with self.assertRaises(S.SnapshotError):
            S.configured_source({"FTN_DATA_URL": "http://example.org/"})
        source = S.configured_source({"FTN_DATA_URL": "https://example.org/site"})
        self.assertEqual(source.data, "https://example.org/site/data/")
        self.assertEqual(source.world, "https://example.org/site/world.json")

    def test_paths_cannot_leave_the_data_folder(self):
        with tempfile.TemporaryDirectory() as folder:
            source = S.configured_source({"FTN_DATA_DIR": folder})
            for path in ("../secret.json", "totals/../../x.json", "a\\b.json", "totals/1/2.txt"):
                with self.assertRaises(S.SnapshotError):
                    S.read_json(source, path)

    def test_malformed_partitions_are_rejected(self):
        with tempfile.TemporaryDirectory() as folder:
            (Path(folder) / "totals" / "15").mkdir(parents=True)
            (Path(folder) / "totals" / "15" / "2024.json").write_text('[["59", "iv", "NaN", "A", ""]]')
            with self.assertRaises(S.SnapshotError):
                S.totals(S.configured_source({"FTN_DATA_DIR": folder}), "15", 2024)


if __name__ == "__main__":
    unittest.main()
