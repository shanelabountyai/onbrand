import os
import random
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import oracle  # noqa: E402

CFG = oracle.load_config()


class KnownAnswers(unittest.TestCase):
    """A few PRD section 10 values, so the oracle itself is anchored to the hand derivations."""

    def test_size(self):
        self.assertEqual(oracle.size(110, CFG), {"ratio_bp": 9166, "status": "warn"})
        self.assertEqual(oracle.size(108, CFG)["ratio_bp"], 9000)
        self.assertEqual(oracle.size(107, CFG)["status"], "fail")

    def test_aspect(self):
        self.assertEqual(oracle.aspect(200, 51, CFG), {"deviation_bp": 196, "status": "pass"})
        self.assertEqual(oracle.aspect(210, 50, CFG), {"deviation_bp": 500, "status": "warn"})

    def test_clear_space(self):
        logo = {"x": 50, "y": 50, "w": 200, "h": 50}
        canvas = {"w": 1000, "h": 500}
        r = oracle.clear_space(logo, [{"x": 260, "y": 110, "w": 50, "h": 20}], canvas, CFG)
        self.assertEqual((r["required_px"], r["worst_gap_px"], r["ratio_bp"], r["status"]), (25, 10, 4000, "fail"))
        r = oracle.clear_space(logo, [{"x": 260, "y": 130, "w": 50, "h": 20}], canvas, CFG)
        self.assertEqual((r["worst_gap_px"], r["ratio_bp"], r["status"]), (30, 12000, "pass"))
        r = oracle.clear_space(logo, [{"x": 200, "y": 60, "w": 100, "h": 30}], canvas, CFG)
        self.assertTrue(r["overlap"])
        self.assertEqual((r["ratio_bp"], r["status"]), (0, "fail"))

    def test_touching_is_a_gap_of_zero_not_an_overlap(self):
        logo = {"x": 50, "y": 50, "w": 200, "h": 50}
        r = oracle.clear_space(logo, [{"x": 250, "y": 60, "w": 40, "h": 20}], {"w": 1000, "h": 500}, CFG)
        self.assertFalse(r["overlap"])
        self.assertEqual((r["worst_gap_px"], r["ratio_bp"], r["status"]), (0, 0, "fail"))

    def test_colors(self):
        r = oracle.colors([{"rgb": [200, 40, 200], "px": 600}, {"rgb": [31, 94, 66], "px": 5400}, {"rgb": [240, 230, 210], "px": 4000}], CFG)
        self.assertEqual((r["status"], r["code"], r["metrics"]["off_bp"]), ("fail", "PALETTE_OFF_MAJOR", 600))
        r = oracle.colors([{"rgb": [31, 94, 66], "px": 5950}, {"rgb": [240, 230, 210], "px": 4000}, {"rgb": [200, 40, 200], "px": 50}], CFG)
        self.assertEqual((r["status"], r["metrics"]["noise_px"]), ("pass", 50))

    def test_matches(self):
        self.assertEqual(oracle.matches("A risk-free trial. Truly risk free!", ["risk", "free"]), [
            {"start": 2, "end": 11, "matched": "risk free"}, {"start": 25, "end": 34, "matched": "risk free"}])
        self.assertEqual(oracle.matches("Unguaranteed", ["guaranteed"]), [])

    def test_histogram(self):
        B, M, O = [31, 94, 66], [200, 40, 200], [240, 230, 210]
        grid = [B, B, B, B, B, B, M, M, B, B, O, O, B, O, O, B]
        h = oracle.histogram(4, 4, [v for p in grid for v in p])
        self.assertEqual([e["px"] for e in h], [10, 2, 4])
        self.assertEqual(h[1]["bbox"], {"x": 2, "y": 1, "w": 2, "h": 1})
        self.assertEqual(h[2]["bbox"], {"x": 1, "y": 2, "w": 3, "h": 2})


class Self(unittest.TestCase):
    def test_brute_force_gap_equals_the_formula(self):
        """The oracle walks outward; the formula is max(gx, gy). They must agree wherever the two do not overlap."""
        r = random.Random(7)
        for _ in range(3000):
            a = {"x": r.randint(0, 300), "y": r.randint(0, 300), "w": r.randint(5, 80), "h": r.randint(5, 80)}
            b = {"x": r.randint(0, 300), "y": r.randint(0, 300), "w": r.randint(5, 80), "h": r.randint(5, 80)}
            gx = max(b["x"] - (a["x"] + a["w"]), a["x"] - (b["x"] + b["w"]))
            gy = max(b["y"] - (a["y"] + a["h"]), a["y"] - (b["y"] + b["h"]))
            g = oracle._obstacle_gap(a, b)
            if g is None:
                self.assertLessEqual(max(gx, gy), 0)
            else:
                self.assertEqual(g, max(gx, gy))


if __name__ == "__main__":
    unittest.main()
