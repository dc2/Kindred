import { words } from '../locales/words.js';
/* ---------- relations ---------- */
export let D = null; // current data
export const P = id => D.people.get(id);
export const F = id => D.families.get(id);
export function parentFamily(p){
  if (!p || !p.famc.length) return null;
  const pick = p.famc.find(x => !x.pedi || x.pedi === 'birth') || p.famc[0];
  return F(pick.id) || null;
}
export const fatherOf = p => { const f = parentFamily(p); return f && f.husb ? P(f.husb) : null; };
export const motherOf = p => { const f = parentFamily(p); return f && f.wife ? P(f.wife) : null; };
export const childrenOf = p => p.fams.flatMap(fid => F(fid).children).map(P);
export const hasParents = p => { const f = parentFamily(p); return !!(f && (f.husb || f.wife)); };
export const hasChildren = p => p.fams.some(fid => F(fid).children.length);
export const spouseIn = (f, pid) => { const s = f.husb === pid ? f.wife : f.husb; return s && s !== pid ? s : null; };
export function siblingsOf(p){
  const f = parentFamily(p);
  return f ? f.children.filter(c => c !== p.id).map(P) : [];
}
export function lifespan(p){
  const b = (p.birth?.date || p.birthAlt?.date), d = (p.death?.date || p.deathAlt?.date);
  const bs = b?.short || '', ds = d?.short || '';
  if (bs && ds) return `${bs} – ${ds}`;
  if (bs) return p.deceased ? `${bs} – ?` : words().born(bs);
  if (ds) return words().died(ds);
  return p.deceased ? words().deceased : '';
}
export function shortPlace(pl){
  if (!pl) return '';
  const parts = pl.split(',').map(s => s.trim()).filter(Boolean);
  if (parts.length <= 2) return parts.join(', ');
  return parts[0] + ', ' + parts[parts.length - 1];
}
export const surnameOf = p => [p.surname, p.suffix].filter(Boolean).join(' ');
export const initials = p => ((p.given || '').trim()[0] || '') + ((p.surname || '').trim()[0] || '') || (p.name[0] || '?');
export const word = (p, m, f, u) => p.sex === 'M' ? m : p.sex === 'F' ? f : u;

// other modules change these through here: imports are read-only
export const setD = (v) => (D = v);
