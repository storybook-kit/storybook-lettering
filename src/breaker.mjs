// Optimal line breaking for one paragraph at a fixed measure (minimum total squared slack), with costs that avoid a one-word
// last line, a very short last line, a last line of one or two words, and a line ending on a short function word, and that
// favour a break after a comma, semicolon or colon. A title (title = true) may also break after its own comma.
// BREAK is source text, because it runs inside the measuring page (page.evaluate); breakLines is the same function here.
//   words: the paragraph's words; W: the measure in px; wl(i, j): the set width of words[i..j) joined by spaces.
//   Returns [[i, j], ...] line ranges, or null when a word is wider than W.
export const BREAK = `(words, W, wl, title) => {
  const n = words.length, best = Array(n + 1).fill(Infinity), from = Array(n + 1).fill(-1); best[0] = 0;
  const depth = i => { let k = 0; for (let q = i; q > 0; q = from[q]) k++; return k; };
  for (let j = 1; j <= n; j++) for (let i = j - 1; i >= 0; i--) {
    const L = wl(i, j); if (L > W) break;
    const last = j === n; let c = last ? 0 : (W - L) ** 2;
    const afterComma = title && i > 0 && /,$/.test(words[i - 1]);
    if (last && j - i === 1 && n > 1 && !afterComma) c += 1e9;
    if (last && L < W * .3 && i > 0 && depth(i) >= 2 && !afterComma) c += 4e6;
    if (last && i > 0 && j - i <= 2 && !afterComma) c += (W * .45) ** 2;
    if (!last && /[,;:]$/.test(words[j - 1])) c -= (W * .25) ** 2;
    if (!last && /^(a|an|the|I|of|to|in|on|and|our|for|with)$/i.test(words[j - 1])) c += (W * .25) ** 2;
    if (best[i] + c < best[j]) { best[j] = best[i] + c; from[j] = i; }
  }
  if (!isFinite(best[n])) return null;
  const br = []; for (let j = n; j > 0; j = from[j]) br.unshift([from[j], j]); return br;
}`;
export const breakLines = (0, eval)(BREAK);
