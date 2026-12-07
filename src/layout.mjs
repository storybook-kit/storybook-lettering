import { faceAttrs } from './faces.mjs';
import { layFont } from './measure.mjs';

// lead_style 'label': the block's lead (its title) set as a small letter-spaced capital label, apart from the read words.
// Not on a cover title (B.title), and not on a page whose id matches the style's lead_label_skip pattern.
export const labelled = (K, B, nLead, pageId = '') => !!(nLead && K.lead_style === 'label' && !B.title && !(K.lead_label_skip && new RegExp(K.lead_label_skip).test(pageId)));
// bookFaces(m, K): the face keys a style is set in: its pair's display and body, and the title label's face when it sets labels
// (lead_style 'label': K.lead_face, else the measurer's labelFace). Pass them to fontCSS for a stylesheet with only those faces.
export function bookFaces(m, K) {
  const o = m.pairs?.[K.opt];
  if (!o) throw new Error(`bookFaces: no face pair ${JSON.stringify(K.opt)}`);
  const keys = [o.display, o.body];
  if (K.lead_style === 'label') {
    const l = K.lead_face || m.labelFace;
    if (!m.faces?.[l]) throw new Error(`bookFaces: lead_style 'label' needs lead_face or the measurer's labelFace (a key in faces), got ${JSON.stringify(l)}`);
    keys.push(l);
  }
  return keys;
}
export const labelParas = ps => ps.map(p => ({ ...p, lines: p.lines.map((s, k) => { s = s.toUpperCase(); return k === p.lines.length - 1 ? s.replace(/\.$/, '') : s; }) }));
// One block as an SVG group: B = { box: { x, y, w, h }, align: 'center' | 'left', valign?, ink, verse?, lead?, title? }; L from layout.
export function buildLayer(B, L, top, gid) {
  const { lead, body, dF, bF, dSize, bSize, lineH } = L;
  const tx = B.align === 'center' ? B.box.x + B.box.w / 2 : B.box.x, anchor = B.align === 'center' ? 'middle' : 'start';
  let y = top, tsp = [];
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const dAdv = dSize * 1.18, bAdv = bSize * lineH;
  y += lead.length ? dSize * .8 : bSize * .8;
  const lab = L.label; let rule = '';
  lead.forEach((l, i) => { if (i > 0) y += dAdv; tsp.push(`<tspan x="${tx.toFixed(1)}" y="${y.toFixed(1)}" ${faceAttrs(dF, dSize)}${lab ? ` fill="${lab.ink}"` : ''}>${esc(l.s)}</tspan>`); });
  // a title label (lead_style 'label'): small letter-spaced capitals in lead_ink, then a short wavy line (lead_rule)
  if (lab && lab.rule && lead.length) { const w = bSize * 3.6, x0 = anchor === 'middle' ? tx - w / 2 : tx + 2, yr = y + bSize * .75, pts = [];
    for (let d = 0; d <= w; d += 2) pts.push(`${(x0 + d).toFixed(1)},${(yr + bSize * .113 * Math.sin(d / (bSize * .354))).toFixed(1)}`);
    rule = `<polyline class="title-rule" points="${pts.join(' ')}" fill="none" stroke="${lab.ink}" stroke-width="${(bSize * .097).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>`; }
  body.forEach((l, i) => {
    if (i === 0 && lead.length) y += lab ? bSize * (lab.rule ? 2.5 : 2.05) : dSize * .42 + bSize * (B.verse ? .95 : 1.05) + (B.verse ? bSize * .25 : bSize * .55);
    else if (i > 0) y += bAdv + (l.pstart ? (B.verse ? bAdv * .5 : bAdv * .5) : 0);
    tsp.push(`<tspan x="${tx.toFixed(1)}" y="${y.toFixed(1)}" ${faceAttrs(bF, bSize)}>${esc(l.s)}</tspan>`);
  });
  return `<g class="typeset-layer" id="${gid}"><text class="typeset" fill="${B.ink}" text-anchor="${anchor}" xml:space="preserve" style="font-kerning:normal;font-variant-ligatures:common-ligatures;font-optical-sizing:auto">${tsp.join('')}</text>${rule}</g>`;
}
export const EXTENT = `(gid) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const add = (a, b, c, d) => { x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, d); };
  for (const t of document.querySelectorAll('#' + gid + ' tspan')) { const n = t.getNumberOfChars(); for (let i = 0; i < n; i++) { const e = t.getExtentOfChar(i); add(e.x, e.y, e.x + e.width, e.y + e.height); } }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; }`;
export async function extentOf(m, layer, gid) {
  return m.page.evaluate(({ layer, EXTENT, gid }) => { const s = document.getElementById('m'); s.insertAdjacentHTML('beforeend', layer); const r = eval(EXTENT)(gid); document.getElementById(gid).remove(); return r; }, { layer, EXTENT, gid });
}
// Lay a block at the style's size (scale 1), or at a given scale. K is the style: { opt: a pair in m.pairs, body (pt), display?
// (pt), lineH (body line advance in ems), ink, max_measure? (px), cover_title_xh? (pt of x-height for a title block), lead_style?,
// lead_face?, lead_scale?, lead_track?, lead_ink?, lead_rule?, lead_label_skip? }. Returns null when a word is wider than the measure.
export async function layout(m, B, K, paras, scale = 1, pageId = '') {
  const o = m.pairs[K.opt];
  if (!o) throw new Error(`layout: no face pair ${JSON.stringify(K.opt)}`);
  const dF = m.faces[o.display], bF = m.faces[o.body], PT = pt => pt / 72 * m.pxPerIn;
  const nLead = B.lead ? 1 : 0;
  const leadParas = paras.slice(0, nLead), bodyParas = paras.slice(nLead);
  // a title block (B.title) is set at cover_title_xh: the same x-height whatever the display face
  const dPt = B.title && K.cover_title_xh ? K.cover_title_xh / dF.xh : (K.display || K.body);
  const bSize = PT(K.body * scale), dSize = PT(dPt * scale);
  // max_measure: the longest line allowed, px
  const meas = Math.min(B.box.w, K.max_measure || Infinity);
  const body = await layFont(m, bodyParas, bF, bSize, meas, !!B.verse);
  const LBL = labelled(K, B, nLead, pageId), lSize = bSize * (K.lead_scale || .82), lKey = K.lead_face || m.labelFace;
  if (LBL && !m.faces[lKey]) throw new Error(`layout: lead_style 'label' needs lead_face or the measurer's labelFace (a key in faces), got ${JSON.stringify(lKey)}`);
  const lF = LBL ? { ...m.faces[lKey], css: `letter-spacing:${(lSize * (K.lead_track || .16)).toFixed(2)}px` } : null;
  const lead = !nLead ? [] : LBL ? await layFont(m, labelParas(leadParas), lF, lSize, meas, false) : await layFont(m, leadParas, dF, dSize, B.title ? B.box.w : meas, false, !!B.title);
  if (!body || !lead) return null;
  const L = { lead, body, dF: LBL ? lF : dF, bF, dSize: LBL ? lSize : dSize, bSize, dPt: +(dPt * scale).toFixed(2), lineH: K.lineH, label: LBL ? { ink: K.lead_ink || K.ink, rule: !!K.lead_rule } : null };
  const ext = await extentOf(m, buildLayer(B, L, 0, 'probe'), 'probe');
  return { ...L, ext, scale };
}
// Set a block at the style's size, never smaller: fits says whether it fits its box at scale 1; fitScale is the largest scale
// (steps of 0.02, down to 0.5) at which it would, for the report only. The layer is always set at scale 1, unless no line fits.
export async function setBlock(m, B, K, paras, gid, pageId = '') {
  let L = await layout(m, B, K, paras, 1, pageId);
  const fits = L && L.ext.h <= B.box.h && L.ext.w <= B.box.w + 1;
  let fitScale = fits ? 1 : null;
  if (!fits) for (let s = .98; s >= .5; s -= .02) { const T = await layout(m, B, K, paras, s, pageId); if (T && T.ext.h <= B.box.h && T.ext.w <= B.box.w + 1) { fitScale = s; break; } }
  if (!L) L = await layout(m, B, K, paras, fitScale || .5, pageId);
  const top = B.valign === 'center' ? B.box.y + Math.max(0, (B.box.h - L.ext.h) / 2) - L.ext.y : B.box.y - L.ext.y;
  const layer = buildLayer(B, L, top, gid);
  return { layer, L, fits, fitScale, lines: [...L.lead.map(l => '[lead] ' + l.s), ...L.body.map(l => l.s)], nLines: L.lead.length + L.body.length,
    overflowPx: fits ? 0 : Math.round(Math.max(L.ext.h - B.box.h, 0)), overflowW: fits ? 0 : Math.round(Math.max(L.ext.w - B.box.w, 0)) };
}
