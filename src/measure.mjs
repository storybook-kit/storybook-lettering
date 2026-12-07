import { BREAK } from './breaker.mjs';
import { fontCSS, checkFaces } from './faces.mjs';

// The measuring page: text is measured in the browser, with the book's own font files, at the size it is set.
// openMeasurer returns the measurer m that layout and setBlock take: { page, css, faces, pairs, pxPerIn, labelFace }.
//   faces: see faces.mjs; pairs: { name: { display: face key, body: face key } }; pxPerIn: the render's pixels per inch;
//   labelFace: the face key for a title label when the style names none (lead_style 'label').
export async function openMeasurer(browser, { faces, pairs, fontsDir, pxPerIn, labelFace = null, width = 3000, height = 1500 }) {
  checkFaces(faces);
  if (!(pxPerIn > 0)) throw new Error('openMeasurer: pxPerIn must be a positive number');
  for (const [k, o] of Object.entries(pairs || {})) if (!faces[o?.display] || !faces[o?.body]) throw new Error(`pairs: ${k} names a face not in faces`);
  const CSS_ALL = fontCSS(faces, fontsDir);
  const mp = await browser.newPage({ viewport: { width, height } });
  await mp.setContent(`<html><head><meta charset="utf-8"><style>${CSS_ALL}</style></head><body style="margin:0"><svg id="m" xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"></svg></body></html>`);
  // load every face at the weight it is set in (the measuring page has no text using them yet, so nothing else triggers the load)
  await mp.evaluate(async faces => { for (const [f, w] of faces) { const ok = await document.fonts.load(`${w} 40px '${f}'`); if (!ok.length) throw new Error('font not loaded: ' + f + ' ' + w); } await document.fonts.ready; },
    [...new Set(Object.values(faces).map(F => F.family + '|' + F.weight))].map(k => k.split('|')));
  return { page: mp, css: CSS_ALL, faces, pairs: pairs || {}, pxPerIn, labelFace };
}

// paras: [{ bold, lines: [string, ...] }]; a verse paragraph keeps its own lines, any other is broken at measure W
export async function layFont(m, paras, F, size, W, verse, title = false) {
  return m.page.evaluate(({ paras, fam, weight, css, size, W, verse, BREAK, title }) => {
    const brk = eval(BREAK);
    const svg = document.getElementById('m'); const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    t.setAttribute('font-family', "'" + fam + "'"); t.setAttribute('font-size', size); t.setAttribute('font-weight', weight); if (css) t.setAttribute('style', css); svg.appendChild(t);
    const meas = s => { t.textContent = s; return t.getComputedTextLength(); };
    const out = [];
    for (const p of paras) {
      if (verse) { p.lines.forEach((l, q) => out.push({ s: l, w: meas(l), pstart: q === 0 })); continue; }
      const words = p.lines.join(' ').split(/\s+/), wl = (i, j) => meas(words.slice(i, j).join(' '));
      const br = brk(words, W, wl, title); if (!br) { t.remove(); return null; }
      br.forEach(([i, j], q) => out.push({ s: words.slice(i, j).join(' '), w: wl(i, j), pstart: q === 0 }));
    }
    t.remove(); return out;
  }, { paras, fam: F.family, weight: F.weight, css: F.css || '', size, W, verse, BREAK, title });
}
