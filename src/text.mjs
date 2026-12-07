// Text helpers: typographic quotes, word lists for a words-match check, and WCAG 2 relative luminance and contrast ratio.
export const typo = s => s.replace(/(\w)'(\w)/g, '$1’$2').replace(/'(\w)/g, '‘$1').replace(/(\w)'/g, '$1’');
// word lists for the words-match check: the strict typesetter compares lower case without a closing full stop (a title label is set
// in capitals without it); the keep-art search compares the words as set
export const wordsNorm = s => s.replace(/[’‘]/g, "'").split(/\s+/).filter(Boolean).map(w => w.toLowerCase().replace(/\.$/, ''));
export const wordsRaw = s => s.replace(/[’‘]/g, "'").split(/\s+/).filter(Boolean);
export const lin = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
export const lum = ([r, g, b]) => .2126 * lin(r) + .7152 * lin(g) + .0722 * lin(b);
export const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const ratio = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
