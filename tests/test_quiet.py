"""quiet.py on small synthetic grids: a 400 x 200 px render (40 x 20 cells), safe line 20 px in, gutter 190-210 px."""
import array
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src"))
from quiet import Grid, Mask, cells, pct  # noqa: E402

CW, CH = 40, 20
M = Mask(width=400, height=200, safe=(20, 20, 380, 180), gutter=(190, 210), grow=1)


def grid_bytes(s_cells=(), m_cells=None, m_default=240.0):
    """a grid with g = 0, s = 20 on s_cells (else 0), m = m_cells[k] or m_default, as detailGrid writes it (x10, Uint16)"""
    n = CW * CH
    g = [0] * n
    s = [200 if k in s_cells else 0 for k in range(n)]
    m = [round((m_cells or {}).get(k, m_default) * 10) for k in range(n)]
    return array.array("H", g + s + m).tobytes()


def block(x0, y0, x1, y1):
    return {y * CW + x for y in range(y0, y1) for x in range(x0, x1)}


class Decode(unittest.TestCase):
    def test_values_and_range(self):
        G = M.decode(grid_bytes(m_cells={5 * CW + 5: 200.0}))
        self.assertIsInstance(G, Grid)
        self.assertEqual(G.m[5 * CW + 5], 200.0)
        self.assertEqual(G.r[5 * CW + 5], 40.0)                 # 240 around a 200 cell
        self.assertEqual(G.r[4 * CW + 4], 40.0)                 # a neighbour sees it too
        self.assertEqual(G.r[8 * CW + 8], 0.0)

    def test_wrong_size(self):
        with self.assertRaisesRegex(ValueError, "2400 values, this one has 3"):
            M.decode(array.array("H", [1, 2, 3]).tobytes())


class MaskRules(unittest.TestCase):
    def test_busy_by_spread_or_range(self):
        G = M.decode(grid_bytes(s_cells={3 * CW + 3}, m_cells={10 * CW + 30: 100.0}))
        b = M.busy(G)
        self.assertEqual(b[3 * CW + 3], 1)                       # s 20 > 9
        self.assertEqual(b[10 * CW + 30], 1)                     # range 140 > 14
        self.assertEqual(b[15 * CW + 15], 0)

    def test_grown_by_the_margin(self):
        b = [0] * (CW * CH); b[10 * CW + 10] = 1
        g = M.grown(b)
        self.assertEqual(sum(g), 9)                              # 3 x 3 with grow 1
        self.assertEqual(sum(M.grown(b, 2)), 25)

    def test_allowed_keeps_safe_line_and_gutter(self):
        self.assertFalse(M.allowed(1, 10))                        # x 10-20 px: outside the safe line
        self.assertTrue(M.allowed(2, 10))
        self.assertFalse(M.allowed(19, 10))                       # x 190-200: the gutter
        self.assertFalse(M.allowed(20, 10))                       # x 200-210: the gutter
        self.assertTrue(M.allowed(21, 10))
        self.assertFalse(M.allowed(10, 18))                       # y 180-190: below the safe line

    def test_open_grid_and_check(self):
        o = M.open_grid(M.decode(grid_bytes(s_cells=block(5, 5, 8, 8))))
        self.assertEqual(o[6 * CW + 6], 0)
        self.assertEqual(o[6 * CW + 8], 0)                       # the grown margin
        self.assertEqual(o[6 * CW + 9], 1)
        self.assertEqual(M.check(o, (250, 50, 100, 80)), (0.0, 0))
        frac, bad = M.check(o, (40, 40, 60, 60))                 # cells 4-9 x 4-9: 36 cells, 5 x 5 of them closed
        self.assertEqual((bad, round(frac, 3)), (25, round(25 / 36, 3)))

    def test_rects_are_maximal_and_largest_first(self):
        o = M.open_grid(M.decode(grid_bytes(s_cells=block(5, 5, 8, 8))))
        R = M.rects(o, 21, 40, min_w=4, min_h=4)
        self.assertEqual(R, [[210, 20, 170, 160]])               # the right page, gutter to safe line
        L = M.rects(o, 0, 19, min_w=4, min_h=4)
        self.assertTrue(L)
        areas = [w * h for _, _, w, h in L]
        self.assertEqual(areas, sorted(areas, reverse=True))
        for x, y, w, h in L:
            self.assertFalse(any(o[cy * CW + cx] == 0 for cy in range(y // 10, (y + h) // 10) for cx in range(x // 10, (x + w) // 10)))
        for a in L:                                              # none inside another
            self.assertFalse(any(b != a and b[0] <= a[0] and b[1] <= a[1] and b[0] + b[2] >= a[0] + a[2] and b[1] + b[3] >= a[1] + a[3] for b in L))
        self.assertEqual(M.rects(o, 0, 19, min_w=19, min_h=4), [])   # no open run 19 cells wide on the left page

    def test_relaxed_opens_light_cells_inside_the_region_only(self):
        light = {k: (250.0 if (k // CW + k % CW) % 2 else 232.0) for k in range(CW * CH)}   # pale, even cloud: range 18
        G = M.decode(grid_bytes(m_cells=light))
        self.assertTrue(all(M.busy(G)[k] for k in range(CW * CH)))
        b = M.busy_relaxed(G, (0, 0, 200, 100), m_light=180, r_light=20.0)
        self.assertEqual(b[5 * CW + 5], 0)                       # inside the region
        self.assertEqual(b[15 * CW + 5], 1)                      # below it
        self.assertEqual(M.busy_relaxed(G, (0, 0, 200, 100), m_light=255, r_light=20.0)[5 * CW + 5], 1)   # not light enough


class Helpers(unittest.TestCase):
    def test_cells_and_pct(self):
        self.assertEqual(list(cells(M, 0, 0, 20, 10)), [0, 1])
        self.assertEqual(pct([5, 1, 3], 0.5), 3)
        self.assertEqual(pct([], 0.5), 0)

    def test_mask_is_validated(self):
        with self.assertRaisesRegex(ValueError, "multiples"):
            Mask(width=405, height=200, safe=(0, 0, 400, 200), gutter=(0, 0))
        with self.assertRaisesRegex(ValueError, "safe"):
            Mask(width=400, height=200, safe=(0, 0, 500, 200), gutter=(0, 0))
        with self.assertRaisesRegex(ValueError, "gutter"):
            Mask(width=400, height=200, safe=(0, 0, 400, 200), gutter=(300, 200))


if __name__ == "__main__":
    unittest.main()
