// Faces: { key: { family, files: [[file under fontsDir, CSS weight or weight range], ...], weight, css?, xh } }, where xh is the
// x-height as a fraction of the em at the weight used. fontCSS embeds every file once as an @font-face rule.
import fs from 'fs'; import path from 'path';

export function checkFaces(faces) {
  const bad = [];
  for (const [k, F] of Object.entries(faces || {})) {
    if (!F || typeof F.family !== 'string' || !F.family) bad.push(`${k}: family`);
    if (!Array.isArray(F?.files) || !F.files.length || !F.files.every(f => Array.isArray(f) && typeof f[0] === 'string' && typeof f[1] === 'string')) bad.push(`${k}: files`);
    if (!Number.isFinite(F?.weight)) bad.push(`${k}: weight`);
    if (!(F?.xh > 0 && F.xh < 1)) bad.push(`${k}: xh`);
  }
  if (!Object.keys(faces || {}).length) bad.push('no faces');
  if (bad.length) throw new Error('faces: ' + bad.join(', '));
  return faces;
}

// fontCSS(faces, fontsDir, keys?): the @font-face rules for the given face keys, or for every face when keys is omitted (a measuring
// page). Each rule is exactly the one the full stylesheet has: a file shared by several faces is declared once, with the weight of the
// first face (in object order) that uses it. A page set in one book's faces needs only bookFaces(m, style)'s keys.
export function fontCSS(faces, fontsDir, keys = null) {
  const want = keys ? new Set(keys.flatMap(k => { if (!faces[k]) throw new Error(`fontCSS: no face ${JSON.stringify(k)}`); return faces[k].files.map(([f]) => f); })) : null;
  const seen = new Set(); let css = '';
  for (const F of Object.values(faces)) for (const [file, w] of F.files) { if (seen.has(file)) continue; seen.add(file);
    if (want && !want.has(file)) continue;
    css += `@font-face{font-family:'${F.family}';src:url(data:font/ttf;base64,${fs.readFileSync(path.join(fontsDir, file)).toString('base64')}) format('truetype');font-style:normal;font-weight:${w}}`; }
  return css;
}
export const faceAttrs = (F, size) => `font-family="'${F.family}'" font-size="${size.toFixed(2)}" font-weight="${F.weight}"${F.css ? ` style="${F.css}"` : ''}`;
