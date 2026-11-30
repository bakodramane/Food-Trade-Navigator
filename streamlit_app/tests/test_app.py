"""Headless runs of the Streamlit app against the synthetic fixture (no browser, no network)."""

import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from streamlit.testing.v1 import AppTest

APP = Path(__file__).resolve().parents[1] / "app.py"
REPOSITORY = Path(__file__).resolve().parents[2]


class AppTestCase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.folder = tempfile.TemporaryDirectory()
        # The labelled synthetic snapshot used by the browser smoke tests; never official data.
        subprocess.run(
            [sys.executable, "-m", "pipeline.fixture", "--browser", "--output", cls.folder.name],
            cwd=REPOSITORY,
            check=True,
            capture_output=True,
        )
        cls.previous = os.environ.get("FTN_DATA_DIR")
        os.environ["FTN_DATA_DIR"] = cls.folder.name

    @classmethod
    def tearDownClass(cls):
        if cls.previous is None:
            os.environ.pop("FTN_DATA_DIR", None)
        else:
            os.environ["FTN_DATA_DIR"] = cls.previous
        cls.folder.cleanup()

    def run_app(self) -> AppTest:
        app = AppTest.from_file(str(APP), default_timeout=30).run()
        self.assertFalse(app.exception, app.exception)
        return app

    def test_default_view_shows_egypt_wheat_and_labels_itself_as_synthetic(self):
        app = self.run_app()
        self.assertEqual(app.title[0].value, "Egypt · Wheat · 2024")
        self.assertIn("synthetic test fixture", app.warning[0].value)
        self.assertEqual(len(app.metric), 3)
        self.assertTrue(app.get("vega_lite_chart"), "the flow map is drawn")

    def test_top_five_follows_the_view_and_offers_both_charts(self):
        app = self.run_app()
        app.segmented_control(key="section").set_value("top5").run()
        self.assertFalse(app.exception, app.exception)
        self.assertEqual(app.subheader[0].value, "Top 5 suppliers of Egypt over time")
        self.assertIn("ranked by 2024", app.caption[1].value)
        self.assertTrue(app.dataframe)
        app.segmented_control(key="chart").set_value("race").run()
        self.assertFalse(app.exception, app.exception)
        self.assertTrue(app.get("echarts_chart"), "the race is drawn")
        app.segmented_control(key="view").set_value("totals").run()
        self.assertFalse(app.exception, app.exception)
        self.assertEqual(app.subheader[0].value, "Top 5 importing countries over time")

    def test_trend_data_and_totals_map_run(self):
        app = self.run_app()
        for section in ("trend", "data"):
            app.segmented_control(key="section").set_value(section).run()
            self.assertFalse(app.exception, app.exception)
            self.assertTrue(app.dataframe)
        app.segmented_control(key="section").set_value("map").run()
        app.segmented_control(key="view").set_value("totals").run()
        self.assertFalse(app.exception, app.exception)
        self.assertTrue(app.get("vega_lite_chart"))

    def test_a_missing_snapshot_explains_how_to_build_one(self):
        with tempfile.TemporaryDirectory() as empty:
            os.environ["FTN_DATA_DIR"] = empty
            try:
                app = AppTest.from_file(str(APP), default_timeout=30).run()
            finally:
                os.environ["FTN_DATA_DIR"] = self.folder.name
        self.assertFalse(app.exception, app.exception)
        self.assertIn("not available", app.error[0].proto.title or app.error[0].value)


if __name__ == "__main__":
    unittest.main()
