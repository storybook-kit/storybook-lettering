// Layout and fit, measured in a real browser with an open-licensed face (Andika, SIL OFL; tests/fixtures/fonts/andika/OFL.txt).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openMeasurer, layout, setBlock, checkFaces } from '../src/index.mjs';
import { launch, skip, FONTS } from './browser.mjs';

const FACES = {
  text: { family: 'Andika', files: [['andika/Andika-Regular.ttf', '400']], weight: 400, xh: .498 },
  label: { family: 'Andika', files: [['andika/Andika-Regular.ttf', '400']], weight: 400, xh: .498 },
};
const PAIRS = { plain: { display: 'text', body: 'text' } };
const STYLE = { opt: 'plain', body: 18, display: 24, lineH: 1.4, ink: '#2b2b2b' };
const PARAS = [
  { bold: true, lines: ['A Day by the Sea.'] },
  { bold: false, lines: ['We walked down to the water when the tide was out, and the sand was cool and ridged under our feet.'] },
  { bold: false, lines: ['The gulls kept watch from the posts.'] },
];
const block = (w, h, extra = {}) => ({ box: { x: 100, y: 100, w, h }, align: 'left', ink: '#2b2b2b', lead: true, ...extra });

let browser, m;
before(async () => {
  if (skip) return;
  browser = await launch();
  m = await openMeasurer(browser, { faces: FACES, pairs: PAIRS, fontsDir: FONTS, pxPerIn: 125 });
});
after(async () => { await browser?.close(); });

test('a block that fits is set at the style size', { skip }, async () => {
  const r = await setBlock(m, block(1100, 700), STYLE, PARAS, 'b1');
  assert.equal(r.fits, true);
  assert.equal(r.fitScale, 1);
  assert.equal(r.L.bSize, 18 / 72 * 125);                       // 31.25 px: 18 pt at 125 px/in
  assert.match(r.layer, /font-size="31\.25"/);
  assert.equal(r.lines[0], '[lead] A Day by the Sea.');
  assert.ok(r.L.ext.w <= 1100 + 1 && r.L.ext.h <= 700);
  for (const l of r.L.body) assert.ok(l.w <= 1100, l.s);
});

test('a block that does not fit is reported, never shrunk', { skip }, async () => {
  const r = await setBlock(m, block(600, 260), STYLE, PARAS, 'b2');
  assert.equal(r.fits, false);
  assert.ok(r.overflowPx > 0);
  assert.ok(r.fitScale === null || (r.fitScale >= .5 && r.fitScale < 1), String(r.fitScale));
  assert.match(r.layer, /font-size="31\.25"/);                   // the layer is still at scale 1
  assert.equal(r.L.scale, 1);
});

test('max_measure shortens the lines, not the box', { skip }, async () => {
  const wide = await layout(m, block(1400, 900), STYLE, PARAS);
  const capped = await layout(m, block(1400, 900), { ...STYLE, max_measure: 600 }, PARAS);
  assert.ok(capped.body.length > wide.body.length);
  for (const l of capped.body) assert.ok(l.w <= 600, l.s);
});

test('verse keeps its own lines', { skip }, async () => {
  const verse = [{ bold: false, lines: ['Hush now, little one,', 'the boats are home.'] }];
  const L = await layout(m, block(1400, 900, { lead: false, verse: true }), STYLE, verse);
  assert.deepEqual(L.body.map(l => l.s), ['Hush now, little one,', 'the boats are home.']);
});

test('a word wider than the measure gives null', { skip }, async () => {
  const L = await layout(m, block(60, 900, { lead: false }), STYLE, [{ bold: false, lines: ['Seashells'] }]);
  assert.equal(L, null);
});

test('a title label: capitals, no closing full stop, skipped on matching pages', { skip }, async () => {
  const K = { ...STYLE, lead_style: 'label', lead_face: 'label', lead_rule: true, lead_label_skip: '^dedication' };
  const L = await layout(m, block(1100, 700), K, PARAS, 1, 'p03');
  assert.equal(L.lead[0].s, 'A DAY BY THE SEA');
  assert.equal(L.dF.family, 'Andika');
  assert.match(L.dF.css, /^letter-spacing:/);
  const plain = await layout(m, block(1100, 700), K, PARAS, 1, 'dedication');
  assert.equal(plain.lead[0].s, 'A Day by the Sea.');
  const r = await setBlock(m, block(1100, 700), K, PARAS, 'b3', 'p03');
  assert.match(r.layer, /class="title-rule"/);
});

test('a title label with no face to set it in is an error', { skip }, async () => {
  await assert.rejects(layout(m, block(1100, 700), { ...STYLE, lead_style: 'label' }, PARAS), /lead_face or the measurer's labelFace/);
  await assert.rejects(layout(m, block(1100, 700), { ...STYLE, opt: 'none' }, PARAS), /no face pair/);
});

test('faces and pairs are checked when the measurer opens', async () => {
  assert.throws(() => checkFaces({ x: { family: 'X', files: [['x.ttf', '400']], weight: 400 } }), /x: xh/);
  assert.throws(() => checkFaces({}), /no faces/);
  const page = { never: true };
  const fake = { newPage: async () => page };
  await assert.rejects(openMeasurer(fake, { faces: FACES, pairs: { p: { display: 'text', body: 'missing' } }, fontsDir: FONTS, pxPerIn: 125 }), /pairs: p names a face/);
  await assert.rejects(openMeasurer(fake, { faces: FACES, pairs: PAIRS, fontsDir: FONTS, pxPerIn: 0 }), /pxPerIn/);
});
