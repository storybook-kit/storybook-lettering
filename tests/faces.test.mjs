// fontCSS with face keys and bookFaces: no browser. The "font files" are invented bytes; fontCSS only embeds them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs'; import os from 'os'; import path from 'path';
import { fontCSS, bookFaces } from '../src/index.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'faces-'));
for (const f of ['a.ttf', 'b.ttf', 'c.ttf']) fs.writeFileSync(path.join(dir, f), 'invented ' + f);
const faces = {
  aReg: { family: 'A', files: [['a.ttf', '400']], weight: 400, xh: .5 },
  aBold: { family: 'A', files: [['a.ttf', '700']], weight: 700, xh: .5 },   // shares a.ttf: declared once, with aReg's weight
  b: { family: 'B', files: [['b.ttf', '100 900']], weight: 600, xh: .5 },
  c: { family: 'C', files: [['c.ttf', '400']], weight: 400, xh: .5 },
};
const rules = css => css.match(/@font-face\{[^}]*\}/g) || [];

test('fontCSS with keys keeps exactly the full stylesheet\'s rules for those faces, in its order', () => {
  const full = rules(fontCSS(faces, dir));
  assert.equal(full.length, 3);
  const some = rules(fontCSS(faces, dir, ['c', 'aBold']));
  assert.deepEqual(some, [full[0], full[2]]);
  assert.match(some[0], /font-weight:400\}$/);                        // a.ttf keeps the first face's weight
  assert.equal(fontCSS(faces, dir, []), '');
  assert.throws(() => fontCSS(faces, dir, ['nope']), /no face "nope"/);
});

test('bookFaces names the pair and, for a title label, its face', () => {
  const m = { faces, pairs: { ab: { display: 'aBold', body: 'b' } }, labelFace: 'c' };
  assert.deepEqual(bookFaces(m, { opt: 'ab' }), ['aBold', 'b']);
  assert.deepEqual(bookFaces(m, { opt: 'ab', lead_style: 'label' }), ['aBold', 'b', 'c']);
  assert.deepEqual(bookFaces(m, { opt: 'ab', lead_style: 'label', lead_face: 'aReg' }), ['aBold', 'b', 'aReg']);
  assert.throws(() => bookFaces(m, { opt: 'zz' }), /no face pair "zz"/);
  assert.throws(() => bookFaces({ ...m, labelFace: null }, { opt: 'ab', lead_style: 'label' }), /needs lead_face/);
});
