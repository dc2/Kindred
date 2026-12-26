import { words } from '../locales/words.js';
import { ageBetween, norm } from '../data/gedcom.js';
import { D, F, P, fatherOf, lifespan, motherOf } from '../data/relations.js';
import { esc } from '../ui/dom.js';
import { avatar } from '../ui/photos.js';
import { bloodKin } from '../data/kinship.js';
import { byYear } from '../charts/lenses.js';
import { cap, listJoin } from '../data/story.js';
import { birthOf, deathOf, firstName, memo, plural, rowsHTML } from './pages.js';

/* =====================================================================
   Family patterns — what repeats, and what changed, across the whole file
   ===================================================================== */
export const median = a => { if (!a.length) return null; a = [...a].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2); };
const fullDate = d => d && d.y && d.m && d.d && !d.qual ? d : null;
export const patternsOf = () => memo('patterns', () => {
  const ps = [...D.people.values()], fs = [...D.families.values()], NOW = new Date().getFullYear();
  // longest run down the generations of people who share something with a parent (or, for names, a grandparent)
  const runs = (keysOf, elders, min) => {
    const best = new Map(), at = p => { // iterative: files can be deep, or go in circles
      const stack = [p], busy = new Set();
      while (stack.length){
        const q = stack[stack.length - 1]; if (best.has(q.id)){ stack.pop(); continue; }
        const up = elders(q).filter(e => !busy.has(e.id) || best.has(e.id)), todo = up.filter(e => !best.has(e.id));
        if (!busy.has(q.id) && todo.length){ busy.add(q.id); stack.push(...todo); continue; }
        busy.add(q.id); const m = new Map();
        for (const k of keysOf(q)){ let b = null; for (const e of up){ const r = best.get(e.id)?.get(k); if (r && (!b || r.n > b.n)) b = r; } m.set(k, {n: b ? b.n + 1 : 1, id: q.id, up: b}); }
        best.set(q.id, m); stack.pop();
      }
    };
    ps.forEach(at);
    const all = []; for (const m of best.values()) for (const [k, r] of m) if (r.n >= min) all.push({k, r});
    const used = new Set(), out = [];
    for (const x of all.sort((a, b) => b.r.n - a.r.n)){ const line = []; for (let r = x.r; r; r = r.up) line.unshift(r.id); if (line.some(id => used.has(x.k + id))) continue; line.forEach(id => used.add(x.k + id)); out.push({k: x.k, ids: line}); if (out.length === 6) break; }
    return out;
  };
  const par = p => [fatherOf(p), motherOf(p)].filter(Boolean), nameKey = p => p.given ? norm(firstName(p)) : '';
  const names = runs(p => nameKey(p) ? [nameKey(p)] : [], p => [...par(p), ...par(p).flatMap(par)], 3);
  const trades = runs(p => [...new Set(p.events.filter(e => e.tag === 'OCCU' && e.value).map(e => norm(e.value.trim())))], par, 2);
  const twins = [], again = [];
  for (const f of fs){
    const kids = f.children.map(P).filter(Boolean), dated = kids.filter(c => fullDate(birthOf(c))).sort((a, b) => birthOf(a).sort - birthOf(b).sort), day = c => { const d = birthOf(c); return Date.UTC(d.y, d.m - 1, d.d) / 864e5; };
    for (let i = 0; i < dated.length;){ let j = i + 1; while (j < dated.length && day(dated[j]) - day(dated[j - 1]) <= 1) j++; if (j - i > 1) twins.push(dated.slice(i, j)); i = j; }
    for (const c of kids) for (const e of kids) if (c !== e && nameKey(c) && nameKey(c) === nameKey(e) && deathOf(e)?.y && byYear(c) && byYear(e) < byYear(c) && deathOf(e).y <= byYear(c)){ again.push([e, c]); break; }
  }
  const lastDay = ps.filter(p => { const a = fullDate(p.birth?.date), b = fullDate(p.death?.date); return a && b && a.m === b.m && a.d === b.d && b.y > a.y; });
  const near = id => { const m = new Map([[id, 0]]); let g = [id]; for (let d = 1; d <= 6; d++){ g = g.flatMap(x => par(P(x)).map(y => y.id)).filter(x => !m.has(x)); g.forEach(x => m.set(x, d)); } return m; };
  const kin = fs.filter(f => f.husb && f.wife).map(f => { const a = near(f.husb); let b = 99; for (const [id, d] of near(f.wife)) if (a.has(id)) b = Math.min(b, a.get(id) + d); return b < 99 ? {f, b, k: bloodKin(f.wife, f.husb)} : null; }).filter(x => x && x.k).sort((x, y) => x.b - y.b);
  const months = Array(13).fill(0); for (const p of ps){ const d = p.birth?.date; if (d && d.m && !d.qual) months[d.m]++; }
  // how life changed, by century of birth or marriage
  const eras = new Map(), era = y => { const c = Math.floor(y / 100) * 100; return eras.get(c) || eras.set(c, {c, n: 0, age: [], young: 0, wm: [], wf: [], kids: []}).get(c); };
  for (const p of ps){ const y = byYear(p); if (!y) continue; const e = era(y); e.n++; const a = p.death && ageBetween(birthOf(p), p.death.date); if (a && a.y >= 0 && y < NOW - 100){ e.age.push(a.y); if (a.y < 5) e.young++; }
    const m = p.fams.map(id => F(id).marriage?.date).filter(d => d?.y).sort((x, z) => x.sort - z.sort)[0], w = m && ageBetween(birthOf(p), m); if (w && w.y >= 12) (p.sex === 'M' ? e.wm : p.sex === 'F' ? e.wf : []).push(w.y); }
  for (const f of fs) if (f.children.length){ const y = f.marriage?.date?.y || Math.min(...f.children.map(c => byYear(P(c)) || 9999)); if (y < 9999 && y < NOW - 45) era(y).kids.push(f.children.length); }
  return {names, trades, twins, again, lastDay, kin, months, eras: [...eras.values()].filter(e => e.n >= 5).sort((a, b) => a.c - b.c)};
});
export function patternsPage(){
  const t = patternsOf(), cols = [['age', 'Age at death'], ['wf', 'Women marry at'], ['wm', 'Men marry at'], ['kids', 'Children per couple']], cell = a => a.length >= 5 ? median(a) : null;
  const max = Object.fromEntries(cols.map(([k]) => [k, Math.max(1, ...t.eras.map(e => cell(e[k]) || 0))]));
  const line = (ids, title) => `<div class="pt-l"><h4>${title}</h4><div>${ids.map(id => { const p = P(id); return `<button class="s-${p.sex}" data-go="${esc(id)}"><b>${esc(firstName(p))}</b><span>${esc(lifespan(p) || p.surname)}</span></button>`; }).join('')}</div></div>`;
  const row = (p, sub, right, name) => `<button class="row s-${p.sex}" data-go="${esc(p.id)}">${avatar(p, 'sm')}<span class="a"><b>${name || esc(p.name)}</b><small>${esc(sub)}</small></span><span class="b">${esc(right)}</span></button>`;
  const list = (title, note, items, make) => items.length ? `<div><h2>${title}</h2><p class="hint">${note}</p><div class="rows">${rowsHTML(items, make)}</div></div>` : '';
  const top = Math.max(...t.months), nM = t.months.reduce((a, b) => a + b, 0), hi = t.months.indexOf(top), lo = t.months.indexOf(Math.min(...t.months.slice(1)), 1);
  const boxes = [
    list('Twins', 'Brothers and sisters born within a day of each other.', t.twins, g => row(g[0], `Children of ${listJoin([fatherOf(g[0]), motherOf(g[0])].filter(Boolean).map(p => p.name))}`, String(byYear(g[0])), listJoin(g.map(p => esc(firstName(p)))) + ' ' + esc(g[0].surname))),
    list('Named again', 'Children given the name of a brother or sister who had died.', t.again, ([a, b]) => row(b, `after ${firstName(a)}, ${lifespan(a)}`, String(byYear(b)))),
    list('Married within the family', 'Couples who share an ancestor within six generations.', t.kin, x => row(P(x.f.husb), `${/cousin/.test(x.k.label) ? cap(x.k.label.replace('cousin', 'cousins')) : `She was his ${x.k.label}`} · shared ancestor ${P(x.k.ca).name}`, String(x.f.marriage?.date?.y || ''), `${esc(P(x.f.husb).name)} and ${esc(P(x.f.wife).name)}`)),
    list('Died on their birthday', 'Born and died on the same day of the year.', t.lastDay, p => row(p, `${birthOf(p).d} ${words().monthsFull[birthOf(p).m]}`, `${deathOf(p).y - byYear(p)} years`))].filter(Boolean);
  const any = t.eras.length > 1 || t.names.length || t.trades.length || boxes.length;
  return `<h1>Family patterns</h1><p class="lead">${any ? 'What repeats across the generations, and what changed.' : 'There are not enough dates and names in this file to find patterns yet.'}</p>
    ${t.eras.length > 1 ? `<h2>How life changed</h2><p class="hint">The middle value for people in this file, by century of birth (children: by century of marriage). Shown where at least five are known.</p><div class="pt-e"><table><thead><tr><th>Born in</th>${cols.map(c => `<th>${c[1]}</th>`).join('')}<th>Died before age 5</th></tr></thead><tbody>${t.eras.map(e => `<tr><th>${e.c}s<small>${plural(e.n, 'person', 'people')}</small></th>${cols.map(([k]) => { const v = cell(e[k]); return `<td>${v == null ? '<span class="missing">–</span>' : `<b>${v}</b><i style="width:${(v / max[k] * 100).toFixed(0)}%"></i>`}</td>`; }).join('')}<td>${e.age.length >= 5 ? `<b>${Math.round(e.young / e.age.length * 100)}%</b>` : '<span class="missing">–</span>'}</td></tr>`).join('')}</tbody></table></div>` : ''}
    <div class="two even">${t.names.length ? `<div><h2>Names passed down</h2><p class="hint">First names handed from parent or grandparent to child.</p>${t.names.map(x => line(x.ids, `${esc(firstName(P(x.ids.at(-1))))}, ${plural(x.ids.length, 'time')}`)).join('')}</div>` : ''}
    ${t.trades.length ? `<div><h2>In the trade</h2><p class="hint">The same occupation from parent to child.</p>${t.trades.map(x => line(x.ids, `${esc(cap(x.k))}, ${plural(x.ids.length, 'generation')}`)).join('')}</div>` : ''}</div>
    ${nM >= 60 ? `<h2>Birthdays through the year</h2><p class="hint">${words().monthsFull[hi]} has the most birthdays (${top}), ${words().monthsFull[lo]} the fewest (${t.months[lo]}).</p><figure class="hist pt-m"><div>${t.months.slice(1).map((v, i) => `<i style="height:${(v / top * 100).toFixed(1)}%" data-tip="${words().monthsFull[i + 1]}: ${plural(v, 'birthday')}"></i>`).join('')}</div><figcaption>${words().months.slice(1).map(m => `<span>${m}</span>`).join('')}</figcaption></figure>` : ''}
    <div class="two even">${boxes.join('')}</div>`;
}
