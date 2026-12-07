// detailGrid on a synthetic painting (flat paper with one patch of fine noise), then quiet.py on its bytes: the contract between them.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { detailGrid } from '../src/index.mjs';
import { launch, skip } from './browser.mjs';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src');
const W = 600, H = 300, CW = W / 10, CH = H / 10;
let browser, page, grid;

before(async () => {
  if (skip) return;
  browser = await launch();
  page = await browser.newPage();
  // paper at luminance about 240; a 160 x 100 px patch of seeded black-and-white noise at x 60-220, y 60-160
  const png = await page.evaluate(({ W, H }) => {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    x.fillStyle = '#f4f0e6'; x.fillRect(0, 0, W, H);
    const im = x.getImageData(60, 60, 160, 100); let seed = 7;
    for (let k = 0; k < im.data.length; k += 4) { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; const v = (seed >>> 16) & 1 ? 250 : 20; im.data[k] = im.data[k + 1] = im.data[k + 2] = v; }
    x.putImageData(im, 60, 60);
    return c.toDataURL('image/png');
  }, { W, H });
  grid = await detailGrid(page, png, { width: W, height: H });
});
after(async () => { await browser?.close(); });

test('the grid has g, s and m for every 10 px cell', { skip }, () => {
  assert.equal(grid.length, 3 * CW * CH);
  const s = (cx, cy) => grid[CW * CH + cy * CW + cx] / 10, m = (cx, cy) => grid[2 * CW * CH + cy * CW + cx] / 10;
  assert.ok(s(12, 10) > 40, `noise cell sd ${s(12, 10)}`);
  assert.equal(s(45, 20), 0);                                    // flat paper
  assert.ok(Math.abs(m(45, 20) - 240) < 3, `paper mean ${m(45, 20)}`);
});

test('quiet.py reads the grid bytes: the noise is closed with its margin, the paper is open', { skip }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lettering-'));
  try {
    const f = path.join(tmp, 'g.bin');
    fs.writeFileSync(f, Buffer.from(new Uint16Array(grid).buffer));
    const py = `
import json, sys
sys.path.insert(0, ${JSON.stringify(SRC)})
from quiet import Mask
M = Mask(width=${W}, height=${H}, safe=(20, 20, ${W - 20}, ${H - 20}), gutter=(290, 310), grow=2)
o = M.open_grid(M.decode(open(${JSON.stringify(f)}, 'rb').read()))
print(json.dumps({'o': o, 'L': M.rects(o, 0, 29, min_w=4, min_h=4), 'R': M.rects(o, 31, ${CW}, min_w=4, min_h=4)}))`;
    const out = JSON.parse(execFileSync(process.env.PYTHON || 'python3', ['-c', py], { encoding: 'utf8' }));
    const at = (cx, cy) => out.o[cy * CW + cx];
    assert.equal(at(12, 10), 0);                                 // inside the noise
    assert.equal(at(4, 10), 0);                                  // two cells left of it: the grown margin
    assert.equal(at(25, 20), 1);                                 // clear paper
    assert.equal(at(30, 15), 0);                                 // the gutter band
    assert.equal(at(1, 1), 0);                                   // outside the safe line
    assert.deepEqual(out.R[0], [310, 20, 270, 260]);              // the right page is open from the gutter to the safe line
    for (const [x, y, w, h] of out.L) assert.ok(x >= 240 || y >= 180 || x + w <= 40 || y + h <= 40, `left rect over the noise: ${[x, y, w, h]}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('the size must be a multiple of 20 px', { skip }, async () => {
  await assert.rejects(detailGrid(page, 'data:,', { width: 610, height: 300 }), /multiples of 20/);
});
