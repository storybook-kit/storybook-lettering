import test from 'node:test';
import assert from 'node:assert/strict';
import { typo, wordsNorm, wordsRaw, lum, hex, ratio, breakLines } from '../src/index.mjs';

test('typographic quotes and apostrophes', () => {
  assert.equal(typo("it's 'here' now"), 'it’s ‘here’ now');
});

test('word lists for the words-match check', () => {
  assert.deepEqual(wordsNorm('The sea’s edge.'), ['the', "sea's", 'edge']);
  assert.deepEqual(wordsRaw('The sea’s  edge.'), ['The', "sea's", 'edge.']);
});

test('WCAG contrast', () => {
  assert.deepEqual(hex('#ff8000'), [255, 128, 0]);
  assert.equal(lum([255, 255, 255]), 1);
  assert.equal(lum([0, 0, 0]), 0);
  assert.equal(ratio(1, 0), 21);
  assert.equal(ratio(0.2, 0.2), 1);
});

// a width of 10 px per character, so the breaks can be worked out by hand
const by10 = words => (i, j) => words.slice(i, j).join(' ').length * 10;

test('lines stay within the measure', () => {
  const words = 'we walked down to the water and the wind came up off the sea'.split(' ');
  const br = breakLines(words, 200, by10(words), false);
  assert.ok(br.length >= 3);
  assert.equal(br[0][0], 0);
  for (let k = 1; k < br.length; k++) assert.equal(br[k][0], br[k - 1][1]);   // consecutive, nothing skipped
  assert.equal(br.at(-1)[1], words.length);
  for (const [i, j] of br) assert.ok(by10(words)(i, j) <= 200, words.slice(i, j).join(' '));
});

test('no one-word last line when the paragraph can avoid it', () => {
  const words = 'one two three four five six seven'.split(' ');
  const br = breakLines(words, 240, by10(words), false);
  assert.ok(br.at(-1)[1] - br.at(-1)[0] > 1, JSON.stringify(br));
});

test('a line ending on a short function word costs more than one ending on another word', () => {
  // the same text with "the" spelt "tho" (same width, not a function word): only the cost differs
  const set = text => { const words = text.split(' '); return breakLines(words, 160, by10(words), false).map(([i, j]) => words.slice(i, j).join(' ')); };
  assert.deepEqual(set('we saw tho big ship sail out past tho long grey wall'), ['we saw tho', 'big ship sail', 'out past tho', 'long grey wall']);
  assert.deepEqual(set('we saw the big ship sail out past the long grey wall'), ['we saw the big', 'ship sail out', 'past the long', 'grey wall']);
});

test('a word wider than the measure gives null', () => {
  const words = ['a', 'extraordinarily', 'b'];
  assert.equal(breakLines(words, 100, by10(words), false), null);
});
