// Pointing at someone in a shape of the tree must not move or change anything but the way to them, at any zoom and on any screen.
export default async ({ev: ev0, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`);
  // a canvas between two pixels of the screen is stretched, and blocks of it jump: with the graphics card only, so the place is checked instead
  const onPix = c => `(c => { const b = c.getBoundingClientRect(), d = devicePixelRatio, w = v => Math.abs(v - Math.round(v)) < .06, p = c.parentElement.getBoundingClientRect(); return w(b.left * d) && w(b.top * d) && Math.abs(b.width * d - c.width) < .06 && Math.abs(b.height * d - c.height) < .06 && b.left <= p.left + .02 && b.top <= p.top + .02 && b.right >= p.right - .02 && b.bottom >= p.bottom - .02 || [b.left * d, b.top * d, b.width * d, b.height * d, c.width, c.height]; })(${c})`;
  for (const dpr of [1, 1.1, 1.25, 1.5, 1.6, 1.75, 2]) for (const [w, h] of [[1333, 861], [1291, 777]]){
    await send('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: dpr, mobile: false}); await sleep(80); const out = [];
    for (const [go, c] of [["closePage(); setView('river')", 'under'], ["setPanel(false)", 'under'], ["setPanel(true)", 'under'], ["openBrowse('map')", "$('#mapCv')"]]){ await ev(go); await sleep(120); out.push(await ev(onPix(c))); }
    console.log(out.every(x => x === true) ? 'ok  ' : 'FAIL', `canvases on whole pixels at ${dpr}x, ${w}x${h}`, out.every(x => x === true) ? '' : JSON.stringify(out));
  }
  await ev(`closePage()`);
  for (const dpr of [1, 1.25, 1.5, 1.6, 2]){
    await send('Emulation.setDeviceMetricsOverride', {width: 1440, height: 900, deviceScaleFactor: dpr, mobile: false}); await sleep(200);
    for (const v of ['river', 'sky']){
      await ev(`prefs.fanGens = 12; prefs.fanGrid = true; overview(); setView('${v}'); fitView()`); await sleep(450);
      for (const f of [1, 1.37, 1.9, 2.71]){
        await ev(`(() => { const g = cam, w = stage.clientWidth / 2, h = stage.clientHeight / 2; Object.assign(cam, zoomedAt(w + .3, h + .4, g.k * ${f})); applyCam(); })()`); await sleep(350);
        const r = await ev(`(() => { const c = ctx.canvas, R = ctx.getTransform().a, W = c.width, H = c.height, grab = () => { flushCam(); return ctx.getImageData(0, 0, W, H).data; }; hoverSlot = null; leafSel = null; const cam0 = JSON.stringify(cam), a = grab();
          const it = leafNow.items.filter(i => i.g === 6 && i.p[0] * cam.k + cam.x > 300 && i.p[0] * cam.k + cam.x < stage.clientWidth - 100 && i.p[1] * cam.k + cam.y > 50)[2] || leafNow.of.get('5'); hoverSlot = {pid: it.pid, n: it.n, it}; const b = grab(), way = new Set(prefs.view === 'river' ? riverWays(it) : leafLine(it.n)), keep = new Uint8Array(W * H), S = p => [(p[0] * cam.k + cam.x) * R, (p[1] * cam.k + cam.y) * R];
          const mark = (x, y, r) => { for (let j = Math.max(0, y - r | 0); j <= Math.min(H - 1, y + r); j++) keep.fill(1, j * W + Math.max(0, Math.min(W, x - r | 0)), j * W + Math.max(0, Math.min(W, x + r + 1 | 0))); };
          const line = (p, q, r = 9) => { const [ax, ay] = S(p), [bx, by] = S(q), n = Math.hypot(bx - ax, by - ay) / 3 + 1; for (let i = 0; i <= n; i++) mark(ax + (bx - ax) * i / n, ay + (by - ay) * i / n, r * R); };
          for (const o of way){ if (o.w.mid) line([o.w.mid[0].x, o.w.mid[0].y], o.p); else { for (const w of o.w) for (let i = 1; i < w.mid.length; i++) line(w.mid[i - 1], w.mid[i]); const [x1, y1] = S([o.x - o.room / 2 - 4, o.y + o.tb[0] - 4]), [x2, y2] = S([o.x + o.room / 2 + 4, o.y + o.tb[1] + 4]); for (let j = Math.max(0, y1 | 0); j < Math.min(H, y2); j++) keep.fill(1, j * W + Math.max(0, x1 | 0), j * W + Math.max(0, Math.min(W, x2 | 0))); } if (!o.w.length || o.t && prefs.view === 'sky') line(o.p, [o.lx + Math.cos(o.a) * (o.len + 5 + o.tw), o.ly + Math.sin(o.a) * (o.len + 5 + o.tw)], o.fs * 1.5 * cam.k + 4); }
          const names = prefs.view !== 'river' ? null : (() => { // names on the way are drawn again: in the same place, so they hardly change
            const near = new Uint8Array(W * H), old = keep.slice(); keep.fill(0); for (const o of way) for (const w of o.w) for (let i = 1; i < w.mid.length; i++) line(w.mid[i - 1], w.mid[i], 6); near.set(keep); keep.set(old); let sum = 0, px = 0;
            for (const o of way) if (o !== it && o.fs * cam.k >= 4){ const [x1, y1] = S([o.x - o.room / 2, o.y + o.tb[0]]), [x2, y2] = S([o.x + o.room / 2, o.y + o.tb[1]]); for (let j = Math.max(0, y1 | 0); j < Math.min(H, y2); j++) for (let i = Math.max(0, x1 | 0); i < Math.min(W, x2); i++){ const q = j * W + i; if (!near[q]){ px++; sum += Math.abs(a[4 * q] - b[4 * q]); } } } return px ? +(sum / px).toFixed(2) : 0; })();
          let n = 0, worst = 0; for (let i = 0; i < W * H; i++) if (!keep[i]){ const d = Math.max(Math.abs(a[4 * i] - b[4 * i]), Math.abs(a[4 * i + 1] - b[4 * i + 1]), Math.abs(a[4 * i + 2] - b[4 * i + 2])); if (d > 2){ n++; worst = Math.max(worst, d); } }
          const X = (leafPic.x1 * cam.k + cam.x) * R, Y = (leafPic.y1 * cam.k + cam.y) * R, m = ctx.getTransform(); hoverSlot = null; return {names, n, worst, off: [X - Math.round(X), Y - Math.round(Y)].map(x => +x.toFixed(2)), cam: cam0 === JSON.stringify(cam), k: +cam.k.toFixed(2), sharp: leafPic.z === cam.k}; })()`);
        console.log(r && r.n === 0 && r.cam && !(r.names > 2) ? 'ok  ' : 'FAIL', `${v} at ${dpr}x, zoom ${r?.k}: nothing else changes`, JSON.stringify(r));
      }
    }
  }
};
