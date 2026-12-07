# storybook-lettering

Set a picture book's words on its paintings at a fixed type size. The text is measured in a browser with the book's own font
files, broken into lines, laid out as a block and checked against its box. A block that does not fit is reported, never
shrunk: the fix is to move or split the words. A painting's quiet areas (open paper or a flat wash, away from painted detail,
the safe line and the gutter) can be found as candidate text boxes.

It provides the building blocks: measuring, line breaking, block layout and fit, contrast, the detail grid and the quiet-area
mask. Deciding which box a page uses, or where a passage splits across pages, is left to the caller.

## Install

Node 22 or later for the text engine and the detail grid. They run in a browser page you pass in (Playwright's `chromium`,
with Chrome or Chromium). Python 3.9 or later, standard library only, for the quiet-area mask (`src/quiet.py`).

```sh
npm install github:storybook-kit/storybook-lettering#v0.1.0 playwright-core
```

## Set a block

```js
import { chromium } from 'playwright-core';
import { openMeasurer, setBlock } from 'storybook-lettering';

const faces = {
  body: { family: 'Andika', files: [['andika/Andika-Regular.ttf', '400']], weight: 400, xh: .498 },
};
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const m = await openMeasurer(browser, { faces, pairs: { plain: { display: 'body', body: 'body' } }, fontsDir: './fonts', pxPerIn: 125 });

const style = { opt: 'plain', body: 18, display: 24, lineH: 1.4, ink: '#2b2b2b' };
const block = { box: { x: 180, y: 160, w: 1000, h: 600 }, align: 'left', ink: '#2b2b2b', lead: true };
const paras = [{ lines: ['A Day by the Sea.'] }, { lines: ['We walked down to the water when the tide was out.'] }];
const r = await setBlock(m, block, style, paras, 'page-3');
// r.fits, r.fitScale (the scale it would need, for the report), r.lines, r.layer (an SVG <g>), r.overflowPx
```

| Input | Fields |
|---|---|
| faces | `{ key: { family, files: [[file under fontsDir, CSS weight or range], ...], weight, css?, xh } }`; `xh` is the x-height as a fraction of the em at that weight |
| pairs | `{ name: { display: face key, body: face key } }` |
| style | `opt` (a pair), `body` and `display` (pt), `lineH` (body line advance, ems), `ink`; optional `max_measure` (px), `cover_title_xh` (pt of x-height for a title block), and a title label: `lead_style: 'label'`, `lead_face`, `lead_scale` (0.82), `lead_track` (0.16 em), `lead_ink`, `lead_rule`, `lead_label_skip` (a pattern of page ids set without the label) |
| block | `box: { x, y, w, h }` (px), `align` (`center` or `left`), `valign` (`center` or top), `ink`, `lead` (the first paragraph is a title), `verse` (keep each paragraph's lines), `title` (a cover title) |
| paras | `[{ lines: [string, ...] }]`: a paragraph's lines are joined and broken again unless the block is verse |

`setBlock` lays the block at scale 1. When it does not fit, `fitScale` is the largest scale (steps of 0.02, down to 0.5) at
which it would. The layer is still set at scale 1, unless a word is wider than the measure.

Line breaking (`BREAK`, `breakLines`) minimises the total squared slack of a paragraph's lines. It also adds costs that avoid
a one-word last line, a very short last line, a last line of one or two words, and a line ending on a short function word
(a, an, the, I, of, to, in, on, and, our, for, with). It favours a break after a comma, semicolon or colon.

`ratio(lum(hex(ink)), backgroundLuminance)` is the WCAG 2 contrast ratio.

To render the layer, put a stylesheet with the page's fonts in the same SVG or page. `fontCSS(faces, fontsDir)` embeds every
face (the measurer uses this); `fontCSS(faces, fontsDir, bookFaces(m, style))` embeds only the faces that style is set in: its
pair's display and body, and the label's face when it sets a title label. Each rule is the one the full stylesheet has, so the
same layer renders the same either way.

## Find quiet areas

```js
import { detailGrid } from 'storybook-lettering';
const page = await browser.newPage();
const png = 'data:image/png;base64,' + fs.readFileSync('spread.png').toString('base64');
fs.writeFileSync('spread.grid', Buffer.from(new Uint16Array(await detailGrid(page, png, { width: 3000, height: 1500 })).buffer));
```

```python
from quiet import Mask
M = Mask(width=3000, height=1500, safe=(90, 90, 2910, 1410), gutter=(1390, 1610))
o = M.open_grid(M.decode(open("spread.grid", "rb").read()))
left, right = M.rects(o, 0, 139), M.rects(o, 161, 300)     # maximal open rectangles, largest first, [x, y, w, h] px
fraction_closed, cells_closed = M.check(o, (x, y, w, h))   # a set block's ink extent
```

The grid holds, for every 10 px cell of the painting drawn at `width` x `height` and averaged 2 x 2: the luminance gradient,
the standard deviation and the mean. A cell is busy when the range of the 3 x 3 neighbourhood of cell means is above `r_max`
(14) or its standard deviation is above `s_max` (9), on a 0-255 scale. Busy cells are grown by `grow` cells (4, 40 px). An
open cell is not grown-busy, lies inside `safe` and lies outside `gutter`. The thresholds were calibrated on watercolour
spreads rendered at 125 px per inch; set your own for other work. `busy_relaxed` opens pale, even cells (mean at least
`m_light`, range up to `r_light`) inside one region, for words set on a soft sky.

## Develop

```sh
npm ci
make verify          # the Node tests (in Chrome) and the Python tests, as CI runs them
```

The browser tests use `$CHROME`, or Chrome or Chromium at the usual paths, and are skipped when there is none (CI sets
`REQUIRE_BROWSER=1`, so there they fail instead). The test face is Andika, under the SIL Open Font License
(`tests/fixtures/fonts/andika/OFL.txt`). The test paintings are drawn by the tests.

## License

Copyright (C) 2026 Caleb Piekstra. Licensed under the GNU Affero General Public License, version 3 only
(AGPL-3.0-only); see LICENSE.
