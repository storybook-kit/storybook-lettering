// Detail grid of a painting, for the quiet-area mask (quiet.py). The image is drawn at width x height, averaged 2 x 2 (taking out
// paper grain), and measured per 10 px cell: g = mean luminance gradient (|dx| + |dy| of central differences), s = standard
// deviation of luminance in the cell, m = mean luminance (0-255). Returns the cells' g, then s, then m, each x10 and rounded
// (0-65535), width/10 x height/10 values each: the bytes of new Uint16Array(result) are the grid file quiet.py decodes.
//   page: a browser page (Playwright); png: the image as a data: URL; width and height: multiples of 20.
export async function detailGrid(page, png, { width = 3000, height = 1500 } = {}) {
  if (width % 20 || height % 20) throw new Error('detailGrid: width and height must be multiples of 20');
  return page.evaluate(async ({ png, width, height }) => {
    const i = new Image(); i.src = png; await i.decode();
    const c = document.createElement('canvas'); c.width = width; c.height = height; const x = c.getContext('2d'); x.drawImage(i, 0, 0, width, height);
    const d = x.getImageData(0, 0, width, height).data, W = width / 2, H = height / 2, Y = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let X = 0; X < W; X++) { let s = 0; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const k = ((2 * y + b) * width + 2 * X + a) * 4; s += .2126 * d[k] + .7152 * d[k + 1] + .0722 * d[k + 2]; } Y[y * W + X] = s / 4; }
    const CW = width / 10, CH = height / 10, g = new Float32Array(CW * CH), sd = new Float32Array(CW * CH), mu = new Float32Array(CW * CH);
    for (let cy = 0; cy < CH; cy++) for (let cx = 0; cx < CW; cx++) {
      let sg = 0, s1 = 0, s2 = 0, n = 0;
      for (let y = cy * 5; y < cy * 5 + 5; y++) for (let X = cx * 5; X < cx * 5 + 5; X++) {
        const v = Y[y * W + X]; s1 += v; s2 += v * v; n++;
        const xm = Math.max(0, X - 1), xp = Math.min(W - 1, X + 1), ym = Math.max(0, y - 1), yp = Math.min(H - 1, y + 1);
        sg += Math.abs(Y[y * W + xp] - Y[y * W + xm]) / 2 + Math.abs(Y[yp * W + X] - Y[ym * W + X]) / 2;
      }
      g[cy * CW + cx] = sg / n; mu[cy * CW + cx] = s1 / n; sd[cy * CW + cx] = Math.sqrt(Math.max(0, s2 / n - (s1 / n) ** 2));
    }
    return [...g, ...sd, ...mu].map(v => Math.min(65535, Math.round(v * 10)));
  }, { png, width, height });
}
