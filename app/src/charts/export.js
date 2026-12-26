import { D, P, hasParents, initials, surnameOf } from '../data/relations.js';
import { LAY } from './layout.js';
import { $, clamp, dlg, esc, fanLayer, prefs, stage, state } from '../ui/dom.js';
import { applyCam, onFan, shaped } from './camera.js';
import { nodeAlpha } from './surface.js';
import { CARD_TXT, cardEls, cardMeta, lastBounds, svgPen, traceLink, tracePair, treeLinks } from './tree.js';
import { pedSVG } from './pedigree.js';
import { FF, fanDepth, fanDownDepth, fanSpots, fitFs, fitText, sizeMarks } from './fan.js';
import { VIEW_NAMES } from '../ui/navigation.js';
import { openDialog } from '../ui/dialogs.js';
import { fmtBytes, toast } from '../ui/files.js';
import { LENS_NAMES, lens } from './lenses.js';
import { groundSVG, placesOn } from './places.js';
import { syncBars, tlLayer, tlState } from './timeline.js';
import { rc } from './minimap.js';
import { FILM_VARS, filmSVG } from './lights.js';
import { SKY_VARS } from '../pages/poster.js';
import { RIVER_VARS, SHAPES } from './shapes.js';
import { crestMini } from '../pages/crest.js';

/* =====================================================================
   Export — the current view as SVG or PNG
   ===================================================================== */
const EXPORT_VARS = ['--bg', '--card', '--cardline', '--ink', '--muted', '--line', '--brand', '--brand-ink', '--m', '--f', '--u', '--b1', '--b2', '--b3', '--b4', '--fanbase', '--bark', '--bark-d', '--bark-l', '--canopy', '--soil', '--grass', '--raise', '--accent'];
const xml = new XMLSerializer();
function exportCards(){
  const {W, H} = LAY, out = [], LZ = lens();
  for (const c of cardEls.values()){
    const p = P(c.pid), x = c.x - W / 2, y = c.y - H / 2, sel = p.id === state.focus;
    const op = nodeAlpha(c.pid), lc = LZ.keyOf ? LZ.color(p) : null;
    const fill = sel ? 'var(--brand)' : lc ? `color-mix(in oklab,${lc} 13%,var(--card))` : 'var(--card)';
    const strong = !sel && (p.id === state.root || (state.hl && state.hl.pids.has(p.id)));
    const sur = surnameOf(p), giv = p.given || (sur ? '' : p.name);
    const meta = cardMeta(p);
    const tc = sel ? '#fff' : 'var(--ink)', mc = sel ? 'rgb(255 255 255 / .8)' : 'var(--muted)';
    const gfs = fitFs(giv, 500, 14, 12, CARD_TXT), sfs = fitFs(sur, 700, 16, 12.5, CARD_TXT);
    const lines = [];
    if (giv) lines.push([giv, `500 ${gfs}px var(--sans)`, sel ? mc : tc, gfs * 1.2]);
    if (sur) lines.push([sur, `700 ${sfs}px var(--sans)`, tc, sfs * 1.2]);
    lines.push([fitText(meta, `400 13px ${FF}`, CARD_TXT), '400 13px var(--sans)', mc, 19]);
    let ty = y + (H - lines.reduce((s, l) => s + l[3], 0)) / 2, texts = '';
    for (const [t, font, col, lh] of lines){ ty += lh; texts += `<text x="${x + 60}" y="${(ty - lh * .25).toFixed(1)}" style="font:${font};fill:${col}">${esc(t)}</text>`; }
    out.push(`<g class="s-${p.sex}" opacity="${op}">` +
      `<rect x="${x}" y="${y}" width="${W}" height="${H}" rx="14" style="fill:${fill};stroke:${sel ? 'none' : strong ? 'var(--brand-ink)' : 'var(--cardline)'};stroke-width:${strong ? 2 : 1}${c.n.dup ? ';stroke-dasharray:4 3' : ''}"/>` +
      (lc && !sel ? `<rect x="${x - .5}" y="${y + 12}" width="5" height="${H - 24}" rx="2" style="fill:${lc}"/>` : '') +
      `<circle cx="${x + 30}" cy="${y + H / 2}" r="20" style="fill:${sel ? 'rgb(255 255 255 / .15)' : 'color-mix(in oklab,var(--c) 16%,var(--card))'};stroke:${sel ? 'rgb(255 255 255 / .5)' : 'color-mix(in oklab,var(--c) 45%,transparent)'};stroke-width:1.5"/>` +
      (prefs.crests ? `<g clip-path="url(#crRound)">${crestMini(p).replace('<svg class="cr"', `<svg x="${x + 10}" y="${y + H / 2 - 20}" width="40" height="40"`)}</g>` : `<text x="${x + 30}" y="${y + H / 2 + 5}" text-anchor="middle" style="font:600 15px var(--serif);fill:${sel ? '#fff' : 'var(--c)'}">${esc(initials(p).toUpperCase())}</text>`) +
      texts + '</g>');
  }
  if (prefs.crests) out.unshift('<defs><clipPath id="crRound" clipPathUnits="objectBoundingBox"><circle cx=".5" cy=".5" r=".5"/></clipPath></defs>');
  return out.join('');
}
function exportSVG(){
  if (!D || !lastBounds) return null;
  const lights = prefs.view === 'film' && filmSVG(), b = lights ? lights.b : lastBounds, pad = 48, head = 78;
  const x0 = b.x1 - pad, y0 = b.y1 - pad - head, w = Math.ceil(b.x2 - b.x1 + 2 * pad), h = Math.ceil(b.y2 - b.y1 + 2 * pad + head);
  const ser = el => [...el.childNodes].map(n => xml.serializeToString(n)).join('');
  let body = '';
  if (prefs.view === 'tree'){
    const path = (cls, draw) => { const pen = svgPen(); draw(pen); return pen.d ? `<path class="${cls}" d="${pen.d}"/>` : ''; };
    body = (placesOn() ? groundSVG() : '') + `<g${state.hl ? ' opacity=".3"' : ''}>${treeLinks.map(l => path(`ln ${l.kind}${l.div ? ' div' : ''}`, pen => traceLink(l, pen))).join('')}</g>` +
      (state.hl && state.hl.pairs ? path('hlln', pen => state.hl.pairs.forEach(x => tracePair(x, pen))) : '') + exportCards();
  } else if (prefs.view === 'ped'){
    body = pedSVG();
  } else if (lights){
    body = lights.body;
  } else if (onFan()) { for (const s of fanSpots){ s.on = true; s.el.style.display = ''; } sizeMarks(1); body = (shaped() ? SHAPES[prefs.view].svg() : '') + ser(fanLayer); applyCam(); }
  else {
    syncBars(true); body = ser(tlLayer); tlState.drawn = null; applyCam();
    if (tlState) for (let yr = Math.ceil(tlState.y0 / 10) * 10; yr <= tlState.y1; yr += 10)
      body += `<text x="${tlState.X(yr)}" y="20" text-anchor="middle" style="font:${yr % 50 ? 400 : 600} 12px var(--sans);fill:${yr % 50 ? 'var(--muted)' : 'var(--ink)'}">${yr}</text>`;
  }
  const root = P(state.root), L = lens();
  const title = onFan() && fanDownDepth() ? `${root.name}’s ${fanDepth() && hasParents(root) ? 'ancestors and ' : ''}descendants` : onFan() || prefs.view === 'ped' ? `${root.name}’s ancestors` : prefs.view === 'time' ? `Lives in ${root.name}’s family` : `${root.name}’s family tree`;
  const sub = [`${state.fileName}`, L.keyOf ? `coloured by ${LENS_NAMES[L.id].toLowerCase()}` : '', state.tt && prefs.view !== 'time' && prefs.view !== 'film' ? `as of ${state.tt.year}` : '', state.hl ? state.hl.label : '', `made with Kindred, ${new Date().toLocaleDateString(undefined, {day: 'numeric', month: 'long', year: 'numeric'})}`].filter(Boolean).join(' · ');
  const vars = EXPORT_VARS.map(v => `${v}:${lights && FILM_VARS[v] || prefs.view === 'sky' && SKY_VARS[v] || prefs.view === 'river' && RIVER_VARS[v] || rc(`var(${v})`)}`).join(';');
  const css = [...document.querySelectorAll('style')].map(s => s.textContent).join('\n') + `\n:root{${vars}}`;
  const text = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${w} ${h}" width="${w}" height="${h}">` +
    `<style><![CDATA[${css.replace(/]]>/g, ']] >')}]]></style>` +
    `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" style="fill:var(--bg)"/>` +
    `<text x="${x0 + pad}" y="${y0 + pad + 6}" style="font:600 28px var(--serif);fill:var(--ink)">${esc(title)}</text>` +
    `<text x="${x0 + pad}" y="${y0 + pad + 32}" style="font:400 14px var(--sans);fill:var(--muted)">${esc(sub)}</text>` +
    `<g class="${esc(stage.className)}">${body}</g></svg>`;
  const slug = title.replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  return {text, w, h, name: slug};
}
// inside Claude the page saves through the downloads capability; opened as a plain file it uses a link
const dlReady = window.claude && typeof window.claude.use === 'function'
  ? Promise.resolve(window.claude.use('downloads')).catch(() => null) : Promise.resolve(null);
export async function download(blob, name){
  const ns = await dlReady;
  if (ns){
    try { await ns.save({filename: name, data: blob}); return true; }
    catch (e){
      const code = e && e.code;
      if (code === 'declined') return false;
      if (code === 'rate_limited'){ toast('Another save is waiting for your answer — try again in a moment.'); return false; }
      if (code === 'host_unavailable'){ toast('This app cannot save files — open Kindred in a browser to download.'); return false; }
      toast('Could not save the file' + (e && e.message ? ': ' + e.message : '.')); return false;
    }
  }
  const a = document.createElement('a'), u = URL.createObjectURL(blob);
  a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 4000);
  return true;
}
// PNGs are written strip by strip, so their size is not bound by what one canvas can hold.
const CRC = Uint32Array.from({length: 256}, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function pngChunk(type, data){
  const out = new Uint8Array(data.length + 12), v = new DataView(out.buffer);
  v.setUint32(0, data.length); for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  let c = 0xFFFFFFFF; for (let i = 4; i < data.length + 8; i++) c = CRC[(c ^ out[i]) & 255] ^ (c >>> 8);
  v.setUint32(data.length + 8, (c ^ 0xFFFFFFFF) >>> 0);
  return out;
}
export const DPI = 300;
export async function svgToPNG(ex, k = 2, {progress, signal} = {}){
  const W = Math.round(ex.w * k), H = Math.round(ex.h * k), img = new Image(), u = URL.createObjectURL(new Blob([ex.text], {type: 'image/svg+xml'}));
  let writer = null;
  try {
    img.src = u;
    try { await img.decode(); } catch (e) { throw new Error('could not render the image'); }
    const TW = Math.min(W, 8192), SH = clamp(Math.floor(16e6 / W), 32, 2048), cv = document.createElement('canvas');
    cv.width = TW; cv.height = Math.min(SH, H);
    const cx = cv.getContext('2d', {willReadFrequently: true, alpha: false});
    if (!cx) throw new Error('the browser ran out of memory');
    const zip = new CompressionStream('deflate'), parts = [];
    writer = zip.writable.getWriter();
    const reading = (async () => { const r = zip.readable.getReader(); for (;;){ const {done, value} = await r.read(); if (done) return; parts.push(pngChunk('IDAT', value)); } })();
    reading.catch(() => {}); // reported by the writer
    const row = W * 3; let prev = new Uint8Array(row);
    for (let y = 0; y < H; y += SH){
      if (signal?.aborted) throw signal.reason;
      const h = Math.min(SH, H - y), rgb = new Uint8Array(row * h);
      for (let x = 0; x < W; x += TW){
        const w = Math.min(TW, W - x);
        cx.setTransform(W / ex.w, 0, 0, H / ex.h, -x, -y); cx.drawImage(img, 0, 0, ex.w, ex.h);
        const px = cx.getImageData(0, 0, w, h).data;
        for (let r = 0, i = 0; r < h; r++) for (let o = r * row + x * 3, e = o + w * 3; o < e; o += 3, i += 4){ rgb[o] = px[i]; rgb[o + 1] = px[i + 1]; rgb[o + 2] = px[i + 2]; }
      }
      // each row is stored as its difference to the one above, which packs flat colours tightly
      const raw = new Uint8Array((row + 1) * h);
      for (let r = 0; r < h; r++){
        const o = r * (row + 1) + 1, a = r * row; raw[o - 1] = 2;
        if (r) for (let i = 0; i < row; i++) raw[o + i] = rgb[a + i] - rgb[a - row + i]; else for (let i = 0; i < row; i++) raw[o + i] = rgb[i] - prev[i];
      }
      prev = rgb.slice(row * (h - 1));
      await writer.write(raw);
      progress?.((y + h) / H);
      await new Promise(r => setTimeout(r, 0));
    }
    await writer.close(); await reading;
    const head = new Uint8Array(13), hv = new DataView(head.buffer); hv.setUint32(0, W); hv.setUint32(4, H); head[8] = 8; head[9] = 2;
    const phys = new Uint8Array(9), pv = new DataView(phys.buffer), ppm = Math.round(DPI / .0254); pv.setUint32(0, ppm); pv.setUint32(4, ppm); phys[8] = 1;
    return {blob: new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', head), pngChunk('pHYs', phys), ...parts, pngChunk('IEND', new Uint8Array(0))], {type: 'image/png'}), w: W, h: H};
  } catch (e){ writer?.abort(e).catch(() => {}); throw e; }
  finally { URL.revokeObjectURL(u); }
}
// the sizes on offer: many programs give up on images beyond these limits
const PNG_SIDE = 60000, PNG_AREA = 400e6;
function pngSizes(ex){
  const max = Math.min(PNG_SIDE / ex.w, PNG_SIDE / ex.h, Math.sqrt(PNG_AREA / (ex.w * ex.h)));
  const out = [['Screen', 2], ['High', 4], ['Very high', 8]].filter(s => s[1] <= max);
  if (out.length < 3 && max > 1.3 * (out.at(-1)?.[1] || 0)) out.push(['Largest', Math.floor(max * 100) / 100]);
  return out.map(([name, k]) => ({name, k, w: Math.round(ex.w * k), h: Math.round(ex.h * k)}));
}
let exportURL = null;
export function openExport(){
  const ex = exportSVG(); if (!ex) return;
  if (exportURL) URL.revokeObjectURL(exportURL);
  exportURL = URL.createObjectURL(new Blob([ex.text], {type: 'image/svg+xml'}));
  const what = VIEW_NAMES[prefs.view], sizes = pngSizes(ex), cm = px => { const v = px / DPI * 2.54; return v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString(); };
  let pick = 0; sizes.forEach((s, i) => { if (s.k <= 4 && s.w * s.h <= 120e6) pick = i; }); // sharp, but quick to make and to open
  openDialog(`<h2>Download ${prefs.view === 'film' ? 'the lights' : `this ${what}`}</h2>
    <p class="missing" style="margin-top:-8px">Everything currently shown, with its colours and highlights${state.tt && prefs.view !== 'time' && prefs.view !== 'film' ? ' and the time-travel year' : ''}.</p>
    <div class="ex-prev"><img src="${exportURL}" alt="Preview of the image"></div>
    <fieldset class="ex-size"><legend>PNG resolution</legend>${sizes.map((s, i) => `<label><input type="radio" name="exk" value="${i}"${i === pick ? ' checked' : ''}><b>${s.name}</b><span>${s.w.toLocaleString()} × ${s.h.toLocaleString()} px</span><span>prints ${cm(s.w)} × ${cm(s.h)} cm at ${DPI} dpi</span></label>`).join('')}</fieldset>
    <div class="acts2 ex-acts"><button class="btn primary" data-ex="png">Download PNG</button><button class="btn" data-ex="svg">Download SVG <span>sharp at any size</span></button></div>
    <div class="ex-prog" hidden><progress max="1" value="0" aria-label="Rendering the image"></progress><span></span><button class="btn sm" data-ex="stop">Cancel</button></div>`, 'wide', 'export');
  const box = $('#dlgBody'), acts = box.querySelector('.ex-acts'), prog = box.querySelector('.ex-prog');
  let job = null;
  dlg.addEventListener('close', () => job?.abort(), {once: true});
  box.querySelector('.ex-prog button').onclick = () => job?.abort();
  acts.addEventListener('click', async e => {
    const bt = e.target.closest('[data-ex]'); if (!bt || job) return;
    if (bt.dataset.ex === 'svg'){ download(new Blob([ex.text], {type: 'image/svg+xml'}), ex.name + '.svg'); return; }
    const s = sizes[box.querySelector('[name=exk]:checked').value], show = v => { prog.firstElementChild.value = v; prog.children[1].textContent = `Rendering… ${Math.round(v * 100)}%`; };
    job = new AbortController(); acts.hidden = true; prog.hidden = false; show(0);
    try {
      const r = await svgToPNG(ex, s.k, {progress: show, signal: job.signal});
      if (await download(r.blob, ex.name + '.png')) toast(`Saved ${ex.name}.png (${r.w.toLocaleString()} × ${r.h.toLocaleString()} px, ${fmtBytes(r.blob.size)})`);
    } catch (err){ if (!job.signal.aborted) toast('Could not make the PNG: ' + err.message + '. Try a smaller size or the SVG.'); }
    job = null; acts.hidden = false; prog.hidden = true;
  });
}
