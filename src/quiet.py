"""Quiet areas of a painting: where words can sit without covering painted detail.

The input is a detail grid (grid.mjs's detailGrid, saved as its Uint16 bytes): per 10 px cell, the mean luminance gradient g, the
standard deviation s and the mean m. A cell is busy when its painted structure is above what a plain wash shows:

  r > r_max   the range of the 3 x 3 neighbourhood of cell means (structure at 10-30 px; paper grain is averaged out), or
  s > s_max   the luminance spread inside the cell (fine strokes, lettering-scale detail).

Busy cells are grown by `grow` cells (the margin words keep from detail). A cell is open when it is not grown-busy, lies inside
the safe line and outside the gutter band. A block of words is clean when every cell under its ink is open (check). rects lists
the maximal open rectangles of a page, largest first, as text-area candidates.

Standard library only, Python 3.9 or later.
"""
import array
from dataclasses import dataclass
from typing import List, Optional, Sequence, Tuple


@dataclass(frozen=True)
class Grid:
    g: List[float]
    s: List[float]
    m: List[float]
    r: List[float]


@dataclass(frozen=True)
class Mask:
    """The render's geometry in px and the thresholds. width x height is the size the detail grid was made at; cell is 10 there.

    safe: (x0, y0, x1, y1), the safe line; gutter: (x0, x1), the band kept clear at the fold. r_max, s_max, grow: see the module.
    """
    width: int
    height: int
    safe: Tuple[int, int, int, int]
    gutter: Tuple[int, int]
    r_max: float = 14.0
    s_max: float = 9.0
    grow: int = 4
    cell: int = 10

    def __post_init__(self):
        if self.width % self.cell or self.height % self.cell:
            raise ValueError(f"width and height must be multiples of the cell ({self.cell} px)")
        x0, y0, x1, y1 = self.safe
        if not (0 <= x0 < x1 <= self.width and 0 <= y0 < y1 <= self.height):
            raise ValueError(f"safe {self.safe} is not inside {self.width} x {self.height}")
        if not (0 <= self.gutter[0] <= self.gutter[1] <= self.width):
            raise ValueError(f"gutter {self.gutter} is not inside the width {self.width}")
        if self.grow < 0:
            raise ValueError("grow must be 0 or more")

    @property
    def cw(self) -> int:
        return self.width // self.cell

    @property
    def ch(self) -> int:
        return self.height // self.cell

    def decode(self, data: bytes) -> Grid:
        """a detail grid's bytes (Uint16, native byte order: g, then s, then m, each x10) as cell values, with r computed"""
        CW, CH = self.cw, self.ch
        a = array.array('H')
        a.frombytes(data)
        n = CW * CH
        if len(a) != 3 * n:
            raise ValueError(f"a {self.width} x {self.height} detail grid has {3 * n} values, this one has {len(a)}")
        g = [v / 10 for v in a[:n]]; s = [v / 10 for v in a[n:2 * n]]; m = [v / 10 for v in a[2 * n:]]
        r = [0.0] * n   # range of cell means over the 3x3 neighbourhood: structure at 10-30 px, paper grain averaged out
        for cy in range(CH):
            for cx in range(CW):
                vs = [m[y * CW + x] for y in range(max(0, cy - 1), min(CH, cy + 2)) for x in range(max(0, cx - 1), min(CW, cx + 2))]
                r[cy * CW + cx] = max(vs) - min(vs)
        return Grid(g, s, m, r)

    def busy(self, G: Grid) -> List[int]:
        return [1 if (G.r[k] > self.r_max or G.s[k] > self.s_max) else 0 for k in range(self.cw * self.ch)]

    def busy_relaxed(self, G: Grid, region: Sequence[int], m_light: float, r_light: float) -> List[int]:
        """busy, except that inside region (x0, y0, x1, y1 px) a light cell (mean >= m_light) counts as open up to range r_light
        instead of r_max: pale, even cloud or sky. s_max still applies; darker cells and edges stay busy."""
        CW, C = self.cw, self.cell
        x0, y0, x1, y1 = region
        sky = lambda k: x0 <= (k % CW) * C and (k % CW + 1) * C <= x1 and y0 <= (k // CW) * C and (k // CW + 1) * C <= y1
        return [1 if (G.s[k] > self.s_max or G.r[k] > (r_light if G.m[k] >= m_light and sky(k) else self.r_max)) else 0
                for k in range(CW * self.ch)]

    def grown(self, b: List[int], n: Optional[int] = None) -> List[int]:
        CW, CH = self.cw, self.ch
        n = self.grow if n is None else n
        out = b[:]
        # separable max filter: rows then columns
        tmp = [0] * (CW * CH)
        for y in range(CH):
            row = b[y * CW:(y + 1) * CW]
            for x in range(CW): tmp[y * CW + x] = 1 if any(row[max(0, x - n):x + n + 1]) else 0
        for x in range(CW):
            col = [tmp[y * CW + x] for y in range(CH)]
            for y in range(CH): out[y * CW + x] = 1 if any(col[max(0, y - n):y + n + 1]) else 0
        return out

    def allowed(self, x: int, y: int) -> bool:
        """cell (x, y) lies inside the safe line and outside the gutter band"""
        C, SAFE, GUT = self.cell, self.safe, self.gutter
        return SAFE[0] <= x * C and (x + 1) * C <= SAFE[2] and SAFE[1] <= y * C and (y + 1) * C <= SAFE[3] and ((x + 1) * C <= GUT[0] or x * C >= GUT[1])

    def open_cells(self, busy: List[int]) -> List[int]:
        """1 for each open cell, from a busy list (busy or busy_relaxed)"""
        CW, CH = self.cw, self.ch
        G = self.grown(busy)
        return [0 if G[y * CW + x] or not self.allowed(x, y) else 1 for y in range(CH) for x in range(CW)]

    def open_grid(self, G: Grid) -> List[int]:
        return self.open_cells(self.busy(G))

    def check(self, o: List[int], ext: Sequence[float]) -> Tuple[float, int]:
        """fraction and number of the ink extent's cells (x, y, w, h px; no extra margin: the margin is in the growth) not open"""
        C, CW, CH = self.cell, self.cw, self.ch
        x, y, w, h = ext
        cs = [(cy, cx) for cy in range(int(y) // C, min(CH, -(-int(y + h) // C))) for cx in range(int(x) // C, min(CW, -(-int(x + w) // C)))]
        bad = sum(1 for cy, cx in cs if not o[cy * CW + cx])
        return bad / max(1, len(cs)), bad

    def rects(self, o: List[int], x0c: int, x1c: int, min_w: int = 40, min_h: int = 12) -> List[List[int]]:
        """maximal all-open rectangles in cell columns x0c..x1c, at least min_w x min_h cells, as px boxes [x, y, w, h], largest
        first. Rectangles of equal area keep the order of Python's set iteration, as the engines that read them expect."""
        CW, CH, C = self.cw, self.ch, self.cell
        H = [0] * CW; found = set()
        for y in range(CH):
            for x in range(x0c, x1c): H[x] = H[x] + 1 if o[y * CW + x] else 0
            st = []
            for x in range(x0c, x1c + 1):
                h = H[x] if x < x1c else 0; start = x
                while st and st[-1][1] >= h:
                    sx, sh = st.pop()
                    if sh >= min_h and x - sx >= min_w: found.add((sx, y - sh + 1, x - sx, sh))
                    start = sx
                st.append((start, h))
        # keep maximal ones only
        L = sorted(found, key=lambda r: -r[2] * r[3]); keep = []
        for r in L:
            if not any(k[0] <= r[0] and k[1] <= r[1] and k[0] + k[2] >= r[0] + r[2] and k[1] + k[3] >= r[1] + r[3] for k in keep): keep.append(r)
        return [[r[0] * C, r[1] * C, r[2] * C, r[3] * C] for r in keep]


def cells(mask: Mask, x0: float, y0: float, x1: float, y1: float):
    """indices of the cells a px box (x0, y0)-(x1, y1) touches"""
    C, CW, CH = mask.cell, mask.cw, mask.ch
    for cy in range(max(0, int(y0) // C), min(CH, -(-int(y1) // C))):
        for cx in range(max(0, int(x0) // C), min(CW, -(-int(x1) // C))): yield cy * CW + cx


def pct(v, p):
    """the p quantile (0-1) of v by rank; 0 for an empty list"""
    v = sorted(v); return v[min(len(v) - 1, int(len(v) * p))] if v else 0
