// Large PNGs: written in strips, so they must join without seams and stay within the limits.
export default async ({ev: ev0, sleep}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(300);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  await ev(`setView('fan')`); await sleep(400);
  // the strips must join to exactly what one canvas would draw
  await check('strips match a single canvas', `(async () => { const ex = exportSVG(), r = await svgToPNG(ex, 3), bm = await createImageBitmap(r.blob), get = src => { const c = new OffscreenCanvas(r.w, r.h), x = c.getContext('2d', {willReadFrequently: true}); if (src) x.drawImage(src, 0, 0); return [x, c]; };
    const [a] = get(bm), [b] = get(), img = new Image(); img.src = URL.createObjectURL(new Blob([ex.text], {type: 'image/svg+xml'})); await img.decode(); b.setTransform(r.w / ex.w, 0, 0, r.h / ex.h, 0, 0); b.drawImage(img, 0, 0, ex.w, ex.h);
    const A = a.getImageData(0, 0, r.w, r.h).data, B = b.getImageData(0, 0, r.w, r.h).data; let off = 0; for (let i = 0; i < A.length; i++) if (Math.abs(A[i] - B[i]) > 8) off++; return off / A.length < .0005 || off + ' of ' + A.length; })()`);
  await ev(`setView('ped')`); await sleep(300);
  console.log('sizes:', await ev(`pngSizes(exportSVG()).map(s => s.name + ' ' + s.w + 'x' + s.h).join(', ')`));
  console.log('largest pedigree:', await ev(`(async () => { const ex = exportSVG(), s = pngSizes(ex).at(-1), t = performance.now(), r = await svgToPNG(ex, s.k); globalThis.big = r; return r.w + 'x' + r.h + ', ' + fmtBytes(r.blob.size) + ', ' + ((performance.now() - t) / 1000).toFixed(1) + ' s'; })()`));
  await check('the largest one opens', `(async () => { const b = await createImageBitmap(big.blob, 0, 0, 900, 500); return b.width === 900; })()`);
  await check('no size exceeds the limits', `['tree', 'fan', 'time', 'ped'].every(v => { setView(v); if (v === 'tree') setDepth('all'); return pngSizes(exportSVG()).every(s => s.w <= PNG_SIDE && s.h <= PNG_SIDE && s.w * s.h <= PNG_AREA * 1.01); })`);
  await check('cancel stops the work', `(async () => { const c = new AbortController(), t = performance.now(); try { await svgToPNG(exportSVG(), 4, {signal: c.signal, progress: () => c.abort()}); return 'finished'; } catch (e) { return e.name === 'AbortError'; } })()`);
  await check('fonts are built in', `document.fonts.check('600 17px Fraunces') && document.fonts.check('500 14px Figtree') && exportSVG().text.includes('data:font/woff2')`);
};
