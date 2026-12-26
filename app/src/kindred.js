import { createApp } from 'vue';
import KeysDialog from './components/KeysDialog.vue';
import { i18n } from './i18n.js';

{
/* =====================================================================
   GEDCOM decoding & parsing
   ===================================================================== */
const ANSEL_SP = {0xA1:'Ł',0xA2:'Ø',0xA3:'Đ',0xA4:'Þ',0xA5:'Æ',0xA6:'Œ',0xA7:'ʹ',0xA8:'·',0xA9:'♭',0xAA:'®',0xAB:'±',0xAC:'Ơ',0xAD:'Ư',0xAE:'ʼ',0xB0:'ʻ',0xB1:'ł',0xB2:'ø',0xB3:'đ',0xB4:'þ',0xB5:'æ',0xB6:'œ',0xB7:'ʺ',0xB8:'ı',0xB9:'£',0xBA:'ð',0xBC:'ơ',0xBD:'ư',0xBE:'□',0xBF:'■',0xC0:'°',0xC1:'ℓ',0xC2:'℗',0xC3:'©',0xC4:'♯',0xC5:'¿',0xC6:'¡',0xC7:'ß',0xC8:'€',0xCF:'ß'};
const ANSEL_CM = {0xE0:'̉',0xE1:'̀',0xE2:'́',0xE3:'̂',0xE4:'̃',0xE5:'̄',0xE6:'̆',0xE7:'̇',0xE8:'̈',0xE9:'̌',0xEA:'̊',0xEB:'︠',0xEC:'︡',0xED:'̕',0xEE:'̋',0xEF:'̐',0xF0:'̧',0xF1:'̨',0xF2:'̣',0xF3:'̤',0xF4:'̥',0xF5:'̳',0xF6:'̲',0xF7:'̦',0xF8:'̜',0xF9:'̮',0xFA:'︢',0xFB:'︣',0xFE:'̓'};
function decodeAnsel(b){
  const out = []; let marks = '', chunk = '';
  for (let i = 0; i < b.length; i++){
    const c = b[i];
    if (c < 0x80){ chunk += String.fromCharCode(c) + marks; marks = ''; }
    else if (ANSEL_CM[c]) marks += ANSEL_CM[c];
    else { chunk += (ANSEL_SP[c] || '\uFFFD') + marks; marks = ''; }
    if (chunk.length > 65536){ out.push(chunk); chunk = ''; }
  }
  out.push(chunk);
  return out.join('').normalize('NFC');
}
function decode(buffer){
  const b = new Uint8Array(buffer);
  const td = (enc, sub) => new TextDecoder(enc).decode(sub || b);
  if (b[0] === 0xEF && b[1] === 0xBB && b[2] === 0xBF) return td('utf-8', b.subarray(3));
  if (b[0] === 0xFF && b[1] === 0xFE) return td('utf-16le', b.subarray(2));
  if (b[0] === 0xFE && b[1] === 0xFF) return td('utf-16be', b.subarray(2));
  if (b[0] === 0x30 && b[1] === 0x00) return td('utf-16le');
  if (b[0] === 0x00 && b[1] === 0x30) return td('utf-16be');
  const head = td('windows-1252', b.subarray(0, 8192));
  const m = /\n\s*1\s+CHAR\s+([^\r\n]+)/i.exec(head);
  const cs = m ? m[1].trim().toUpperCase() : '';
  try { return new TextDecoder('utf-8', {fatal:true}).decode(b); } catch (e) {}
  if (cs === 'ANSEL') return decodeAnsel(b);
  return td('windows-1252');
}

function parseTree(text){
  const recs = [], stack = [];
  const re = /^\s*(\d{1,2})\s+(@[^@]+@\s+)?([A-Za-z0-9_]+)(?:[ \t](.*))?$/;
  const lines = text.split(/\r\n|\r|\n/);
  for (let i = 0; i < lines.length; i++){
    const line = lines[i];
    if (!line) continue;
    const m = re.exec(line);
    if (!m){ // tolerate hard-wrapped values from sloppy exporters
      const last = stack[stack.length - 1];
      if (last && line.trim()) last.value += ' ' + line.trim();
      continue;
    }
    const lvl = +m[1], tag = m[3].toUpperCase(), val = m[4] || '';
    if (tag === 'CONC' || tag === 'CONT'){
      const p = stack[lvl - 1];
      if (p) p.value += (tag === 'CONT' ? '\n' : '') + val;
      continue;
    }
    const node = {tag, value: val, xref: m[2] ? m[2].trim() : null, kids: null};
    if (lvl === 0){ recs.push(node); stack.length = 0; stack[0] = node; continue; }
    const parent = stack[lvl - 1] || stack[stack.length - 1];
    if (!parent) continue;
    (parent.kids || (parent.kids = [])).push(node);
    stack[lvl] = node; stack.length = lvl + 1;
  }
  return recs;
}
const sub = (n, tag) => { if (!n.kids) return ''; for (const k of n.kids) if (k.tag === tag) return k.value.trim(); return ''; };
const subNode = (n, tag) => { if (!n.kids) return null; for (const k of n.kids) if (k.tag === tag) return k; return null; };
const isPtr = v => /^@[^@#][^@]*@$/.test(v.trim());

/* ---------- dates ---------- */
const MONTHS = {JAN:1,FEB:2,MAR:3,APR:4,MAY:5,JUN:6,JUL:7,AUG:8,SEP:9,OCT:10,NOV:11,DEC:12};
const MN = ['','Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const QUAL = {ABT:'c.',ABOUT:'c.',CIRCA:'c.',CA:'c.',C:'c.',EST:'est.',CAL:'calc.',BEF:'before',BEFORE:'before',AFT:'after',AFTER:'after',FROM:'from',TO:'until'};
function simpleDate(s){
  const m = /^(?:(\d{1,2})\s+)?(?:([A-Z]{3,9})\.?\s+)?(\d{1,4})(?:\/\d{1,4})?(\s*B\.?\s?C\.?E?\.?)?$/.exec(s.trim());
  if (!m) return null;
  const mo = m[2] ? (MONTHS[m[2].slice(0, 3)] || 0) : 0;
  if (m[2] && !mo) return null;
  let y = +m[3]; if (m[4]) y = -y;
  return {y, m: mo, d: m[1] && mo ? +m[1] : 0};
}
const fmtSimple = o => (o.d ? o.d + ' ' : '') + (o.m ? MN[o.m] + ' ' : '') + (o.y < 0 ? (-o.y) + ' BC' : o.y);
const mkDate = (a, text, short, qual) => ({y: a.y, m: a.m, d: a.d, sort: a.y * 10000 + a.m * 100 + a.d, text, short, qual});
function parseDate(raw){
  if (!raw || !raw.trim()) return null;
  const orig = raw.trim();
  const phrase = (/\((.*?)\)/.exec(orig) || [])[1];
  const s = orig.toUpperCase().replace(/@#D[^@]*@/g, ' ').replace(/\(.*?\)/g, ' ').replace(/\s+/g, ' ').trim().replace(/^INT /, '');
  let m, a, b;
  if ((m = /^(BET|BETWEEN|FROM) (.+?) (AND|TO|-) (.+)$/.exec(s)) && (a = simpleDate(m[2])) && (b = simpleDate(m[4])))
    return mkDate(a, `${fmtSimple(a)} – ${fmtSimple(b)}`, a.y === b.y ? String(a.y) : `${a.y}–${b.y}`, 'range');
  if ((m = /^(ABT|ABOUT|CIRCA|CA|C|EST|CAL|BEF|BEFORE|AFT|AFTER|FROM|TO)\.? (.+)$/.exec(s)) && (a = simpleDate(m[2]))){
    const q = QUAL[m[1]];
    const short = q === 'before' ? `bef. ${a.y}` : q === 'after' ? `aft. ${a.y}` : (q === 'from' || q === 'until') ? String(a.y) : `c. ${a.y}`;
    return mkDate(a, `${q} ${fmtSimple(a)}`, short, q);
  }
  if ((a = simpleDate(s))) return mkDate(a, fmtSimple(a), a.y < 0 ? (-a.y) + ' BC' : String(a.y), null);
  const ym = /(\d{3,4})/.exec(s);
  return {y: ym ? +ym[1] : null, m: 0, d: 0, sort: ym ? +ym[1] * 10000 : null, text: phrase || orig, short: ym ? 'c. ' + ym[1] : '', qual: '?'};
}
function ageBetween(a, b){
  if (!a || !b || a.y == null || b.y == null) return null;
  const bad = q => q === 'before' || q === 'after' || q === 'range' || q === '?';
  if (bad(a.qual) || bad(b.qual)) return null;
  let y = b.y - a.y;
  if (a.m && b.m && (b.m < a.m || (b.m === a.m && a.d && b.d && b.d < a.d))) y--;
  if (y < 0 || y > 125) return null;
  return {y, approx: !!(a.qual || b.qual) || !a.m || !b.m};
}

/* ---------- model ---------- */
const EV = {BIRT:'Birth',CHR:'Christening',BAPM:'Baptism',DEAT:'Death',BURI:'Burial',CREM:'Cremation',ADOP:'Adoption',BARM:'Bar mitzvah',BASM:'Bat mitzvah',BLES:'Blessing',CHRA:'Adult christening',CONF:'Confirmation',FCOM:'First communion',ORDN:'Ordination',NATU:'Naturalization',EMIG:'Emigration',IMMI:'Immigration',CENS:'Census',PROB:'Probate',WILL:'Will',GRAD:'Graduation',RETI:'Retirement',RESI:'Residence',OCCU:'Occupation',EDUC:'Education',RELI:'Religion',TITL:'Title',NATI:'Nationality',DSCR:'Description',PROP:'Property',CAST:'Caste',EVEN:'Event',FACT:'Fact',MARR:'Marriage',DIV:'Divorce',DIVF:'Divorce filed',ENGA:'Engagement',MARB:'Marriage banns',MARC:'Marriage contract',MARL:'Marriage licence',MARS:'Marriage settlement',ANUL:'Annulment',_MILT:'Military service',_MILI:'Military service',_DEG:'Degree',_ELEC:'Elected',_EMPLOY:'Employment'};
const IMG_EXT = /\.(jpe?g|png|gif|webp|bmp|avif|svg)$/i;

function titleCaseCaps(s){
  if (s.length < 2 || s !== s.toUpperCase() || s === s.toLowerCase()) return s;
  return s.toLowerCase().replace(/(^|[\s\-'’(])(\p{L})/gu, (m, a, c) => a + c.toUpperCase());
}
function parseName(k){
  const raw = k.value.replace(/\s+/g, ' ').trim();
  let given = raw, surname = '', suffix = '';
  const m = /^([^/]*)\/([^/]*)\/?(.*)$/.exec(raw);
  if (m){ given = m[1].trim(); surname = m[2].trim(); suffix = m[3].trim(); }
  const GIVN = sub(k, 'GIVN'), SURN = sub(k, 'SURN'), SPFX = sub(k, 'SPFX');
  if (!given && GIVN) given = GIVN;
  if (!surname && SURN) surname = (SPFX ? SPFX + ' ' : '') + SURN;
  if (!suffix) suffix = sub(k, 'NSFX');
  surname = titleCaseCaps(surname);
  const clean = s => s.replace(/^[_?.\s]+$/, '');
  given = clean(given); surname = clean(surname);
  return {given, surname, suffix, nick: sub(k, 'NICK'), prefix: sub(k, 'NPFX'), type: sub(k, 'TYPE'),
    full: [given, surname, suffix].filter(Boolean).join(' ')};
}
function noteText(n, ctx){
  const v = n.value;
  if (isPtr(v)) return ctx.notes.get(v.trim()) || '';
  return v;
}
function mediaOf(n, ctx){
  if (isPtr(n.value)) return ctx.objects.get(n.value.trim()) || [];
  const out = [], title = sub(n, 'TITL'), note = (n.kids || []).filter(k => k.tag === 'NOTE' || k.tag === 'SNOTE').map(k => noteText(k, ctx)).filter(Boolean).join('\n');
  for (const k of n.kids || []) if (k.tag === 'FILE' && k.value.trim()){
    const form = subNode(k, 'FORM') || subNode(n, 'FORM') || {kids: null};
    out.push({file: k.value.trim(), title: sub(k, 'TITL') || title, prim: sub(n, '_PRIM') === 'Y', kind: (sub(form, 'TYPE') || sub(form, 'MEDI')).toLowerCase(), note});
  }
  return out;
}
// A picture of a person, or of a page about them? The file may say so; else what hangs on an event or a source, or lies in a folder of records, is a document.
const DOC_DIR = /(beleg|quelle|urkund|dokument|document|record|source|register|certificate)[^\\/]*[\\/]/i;
const isPhoto = (m, onPerson) => m.prim || (m.kind ? m.kind === 'photo' : onPerson && !DOC_DIR.test(m.file));
function citations(n, ctx, docs){ // docs: takes the pictures that come with the citations
  const out = [];
  for (const k of n.kids || []){
    if (k.tag !== 'SOUR') continue;
    const ptr = isPtr(k.value) ? k.value.trim() : '';
    const s = ptr ? (ctx.sources.get(ptr) || {title: k.value.replace(/@/g, '')}).title : k.value.trim();
    const page = sub(k, 'PAGE'), text = page ? `${s}, ${page}` : s;
    if (s){ out.push(text); ctx.cites.set(text, {id: ptr || s, title: s, page}); }
    if (docs) for (const c of k.kids || []) if (c.tag === 'OBJE') for (const m of mediaOf(c, ctx)) docs.push({...m, src: s ? text : '', quay: sub(k, 'QUAY')});
  }
  return out;
}
// Godparents: ROLE GODP is GEDCOM 7, under the christening or the person; RELA in words is 5.5.1.
const isGod = k => k.tag === 'ASSO' && (sub(k, 'ROLE').toUpperCase() === 'GODP' || /^(god ?(parent|father|mother)|(tauf)?pat(e|in))$/i.test(sub(k, 'RELA')));
const parseGod = (k, date, ctx) => ({id: k.value.trim(), name: sub(k, 'PHRASE'), as: sub(subNode(k, 'ROLE') || {}, 'PHRASE'), date,
  note: (k.kids || []).filter(c => c.tag === 'NOTE' || c.tag === 'SNOTE').map(c => noteText(c, ctx)).filter(Boolean).join('\n'), sources: citations(k, ctx)});
function parseEvent(k, ctx){
  let place = sub(k, 'PLAC');
  if (!place){ const a = subNode(k, 'ADDR'); if (a) place = [a.value.trim(), sub(a, 'CITY'), sub(a, 'STAE'), sub(a, 'CTRY')].filter(Boolean).join(', '); }
  const type = sub(k, 'TYPE');
  const val = k.value.trim();
  const notes = [], docs = (k.kids || []).filter(c => c.tag === 'OBJE').flatMap(c => mediaOf(c, ctx));
  for (const c of k.kids || []) if (c.tag === 'NOTE') { const t = noteText(c, ctx); if (t) notes.push(t); }
  return {
    tag: k.tag,
    label: (k.tag === 'EVEN' || k.tag === 'FACT') ? (type || EV[k.tag]) : (EV[k.tag] || k.tag),
    value: val === 'Y' ? '' : (isPtr(val) ? '' : val) || ((k.tag !== 'EVEN' && k.tag !== 'FACT') ? type : ''),
    date: parseDate(sub(k, 'DATE')), place, cause: sub(k, 'CAUS'), note: notes.join('\n'),
    sources: citations(k, ctx, docs), docs,
    weak: (l => l.length > 0 && l.every(c => /^[01]$/.test(sub(c, 'QUAY').trim())))((k.kids || []).filter(c => c.tag === 'SOUR')), // every source is marked as unreliable or questionable
  };
}
function buildPerson(r, ctx){
  const p = {id: r.xref, sex: 'U', names: [], events: [], famc: [], fams: [], notes: [], media: [], docs: [], sources: [], gods: [], uid: ''};
  for (const k of r.kids || []){
    switch (k.tag){
      case 'NAME': p.names.push(parseName(k)); break;
      case 'SEX': { const s = k.value.trim().toUpperCase()[0]; p.sex = s === 'M' || s === 'F' ? s : 'U'; break; }
      case 'FAMC': if (isPtr(k.value)) p.famc.push({id: k.value.trim(), pedi: (sub(k, 'PEDI') || '').toLowerCase()}); break;
      case 'FAMS': if (isPtr(k.value)) p.fams.push(k.value.trim()); break;
      case 'NOTE': case 'SNOTE': { const t = noteText(k, ctx); if (t) p.notes.push(t); break; }
      case 'OBJE': for (const m of mediaOf(k, ctx)) (isPhoto(m, true) ? p.media : p.docs).push(m); break;
      case 'SOUR': p.sources.push(...citations({kids: [k]}, ctx, p.docs)); break;
      case '_UID': case 'UID': p.uid = k.value.trim(); break;
      case 'ASSO': if (isGod(k)) p.gods.push(parseGod(k, null, ctx)); break;
      default: if (EV[k.tag]){ const e = parseEvent(k, ctx); p.events.push(e); for (const c of k.kids || []) if (isGod(c)) p.gods.push(parseGod(c, e.date, ctx)); }
    }
  }
  for (const e of p.events){ p.media.push(...e.docs.filter(m => isPhoto(m))); e.docs = e.docs.filter(m => !isPhoto(m)); }
  const n = p.names.find(x => !x.type || /birth/i.test(x.type)) || p.names[0] || {given: '', surname: '', full: ''};
  p.given = n.given; p.surname = n.surname; p.suffix = n.suffix || ''; p.nick = n.nick || '';
  p.name = n.full || 'Unknown';
  const first = (...tags) => { for (const t of tags){ const e = p.events.find(e => e.tag === t); if (e) return e; } return null; };
  p.birth = first('BIRT', 'CHR', 'BAPM');
  p.death = first('DEAT', 'BURI', 'CREM');
  p.deceased = !!p.death;
  for (const g of p.gods) g.date ||= (p.events.find(e => (e.tag === 'CHR' || e.tag === 'BAPM') && e.date) || {date: null}).date;
  if (p.birth && !p.birth.date){ const alt = p.events.find(e => (e.tag === 'CHR' || e.tag === 'BAPM') && e.date); if (alt && p.birth.tag === 'BIRT') p.birthAlt = alt; }
  if (p.death && !p.death.date){ const alt = p.events.find(e => (e.tag === 'BURI' || e.tag === 'CREM') && e.date); if (alt) p.deathAlt = alt; }
  return p;
}
function buildFamily(r, ctx){
  const f = {id: r.xref, husb: null, wife: null, children: [], events: [], notes: [], sources: [], divorced: false};
  for (const k of r.kids || []){
    if (k.tag === 'HUSB' && isPtr(k.value)) f.husb = k.value.trim();
    else if (k.tag === 'WIFE' && isPtr(k.value)) f.wife = k.value.trim();
    else if (k.tag === 'CHIL' && isPtr(k.value)){ const c = k.value.trim(); if (!f.children.includes(c)) f.children.push(c); }
    else if (k.tag === 'NOTE' || k.tag === 'SNOTE'){ const t = noteText(k, ctx); if (t) f.notes.push(t); }
    else if (k.tag === 'SOUR') f.sources.push(...citations({kids: [k]}, ctx));
    else if (EV[k.tag]) f.events.push(parseEvent(k, ctx));
  }
  f.marriage = f.events.find(e => e.tag === 'MARR') || null;
  f.divorced = f.events.some(e => e.tag === 'DIV' || e.tag === 'ANUL');
  return f;
}
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').replace(/[łŁ]/g, 'l').replace(/[øØ]/g, 'o').toLowerCase();

function buildData(recs){
  const ctx = {notes: new Map(), sources: new Map(), objects: new Map(), cites: new Map()};
  let head = null;
  for (const r of recs){
    if (r.tag === 'HEAD') head = r;
    if (!r.xref) continue;
    if (r.tag === 'NOTE' || r.tag === 'SNOTE') ctx.notes.set(r.xref, r.value);
    else if (r.tag === 'SOUR') ctx.sources.set(r.xref, {title: sub(r, 'TITL') || sub(r, 'ABBR') || r.xref.replace(/@/g, ''), author: sub(r, 'AUTH'), publ: sub(r, 'PUBL')});
  }
  for (const r of recs) if (r.xref && r.tag === 'OBJE') ctx.objects.set(r.xref, mediaOf({value: '', kids: r.kids}, ctx));
  const people = new Map(), families = new Map();
  let firstId = null;
  for (const r of recs){
    if (!r.xref) continue;
    if (r.tag === 'INDI'){ const p = buildPerson(r, ctx); people.set(p.id, p); if (!firstId) firstId = p.id; }
    else if (r.tag === 'FAM'){ const f = buildFamily(r, ctx); families.set(f.id, f); }
  }
  // what is a document in one place is one everywhere
  const papers = new Set([...people.values(), ...families.values()].flatMap(x => [...x.docs || [], ...x.events.flatMap(e => e.docs)]).filter(m => !isPhoto(m)).map(m => m.file)), paper = m => !m.prim && !m.kind && papers.has(m.file);
  for (const p of people.values()) if (p.media.some(paper)){ p.docs.push(...p.media.filter(paper)); p.media = p.media.filter(m => !paper(m)); }
  // reconcile links that only one side declares
  for (const f of families.values()){
    for (const pid of [f.husb, f.wife]){ const p = pid && people.get(pid); if (p && !p.fams.includes(f.id)) p.fams.push(f.id); }
    for (const c of f.children){ const p = people.get(c); if (p && !p.famc.some(x => x.id === f.id)) p.famc.push({id: f.id, pedi: ''}); }
  }
  for (const p of people.values()){
    p.famc = p.famc.filter(x => families.has(x.id));
    p.fams = [...new Set(p.fams)].filter(id => families.has(id));
    for (const fc of p.famc){ const f = families.get(fc.id); if (!f.children.includes(p.id)) f.children.push(p.id); }
    for (const fid of p.fams){
      const f = families.get(fid);
      if (f.husb !== p.id && f.wife !== p.id){ if (!f.husb && p.sex !== 'F') f.husb = p.id; else if (!f.wife) f.wife = p.id; }
    }
  }
  for (const f of families.values()){
    f.children = f.children.filter(c => people.has(c));
    const ys = f.children.map(c => people.get(c).birth?.date?.sort);
    if (f.children.length > 1 && ys.every(y => y != null)){
      const idx = new Map(f.children.map((c, i) => [c, ys[i]]));
      f.children.sort((a, b) => idx.get(a) - idx.get(b));
    }
    if (f.husb && !people.has(f.husb)) f.husb = null;
    if (f.wife && !people.has(f.wife)) f.wife = null;
  }
  for (const p of people.values()) for (const g of p.gods) if (!people.has(g.id)) g.id = null; // only a name
  // search index
  const index = [];
  for (const p of people.values()){
    const names = p.names.map(n => n.full).concat(p.nick ? [p.nick] : []);
    const yrs = [p.birth?.date?.y, p.death?.date?.y].filter(Boolean).join(' ');
    index.push({id: p.id, key: norm(names.join(' ') + ' ' + yrs + ' ' + (p.birth?.place || '')), name: norm(p.name)});
  }
  let home = null;
  if (head) for (const t of ['_ROOT', '_HOME', '_HOMEPERSON']){ const v = sub(head, t); if (v && people.has(v)) { home = v; break; } }
  return {people, families, index, home: home || firstId, sources: ctx.sources, cites: ctx.cites,
    source: head ? (sub(subNode(head, 'SOUR') || {kids: null}, 'NAME') || sub(head, 'SOUR')) : '',
    version: head ? sub(subNode(head, 'GEDC') || {kids: null}, 'VERS') : ''};
}

/* ---------- relations ---------- */
let D = null; // current data
const P = id => D.people.get(id);
const F = id => D.families.get(id);
function parentFamily(p){
  if (!p || !p.famc.length) return null;
  const pick = p.famc.find(x => !x.pedi || x.pedi === 'birth') || p.famc[0];
  return F(pick.id) || null;
}
const fatherOf = p => { const f = parentFamily(p); return f && f.husb ? P(f.husb) : null; };
const motherOf = p => { const f = parentFamily(p); return f && f.wife ? P(f.wife) : null; };
const childrenOf = p => p.fams.flatMap(fid => F(fid).children).map(P);
const hasParents = p => { const f = parentFamily(p); return !!(f && (f.husb || f.wife)); };
const hasChildren = p => p.fams.some(fid => F(fid).children.length);
const spouseIn = (f, pid) => { const s = f.husb === pid ? f.wife : f.husb; return s && s !== pid ? s : null; };
function siblingsOf(p){
  const f = parentFamily(p);
  return f ? f.children.filter(c => c !== p.id).map(P) : [];
}
function lifespan(p){
  const b = (p.birth?.date || p.birthAlt?.date), d = (p.death?.date || p.deathAlt?.date);
  const bs = b?.short || '', ds = d?.short || '';
  if (bs && ds) return `${bs} – ${ds}`;
  if (bs) return p.deceased ? `${bs} – ?` : `b. ${bs}`;
  if (ds) return `d. ${ds}`;
  return p.deceased ? 'Deceased' : '';
}
function shortPlace(pl){
  if (!pl) return '';
  const parts = pl.split(',').map(s => s.trim()).filter(Boolean);
  if (parts.length <= 2) return parts.join(', ');
  return parts[0] + ', ' + parts[parts.length - 1];
}
const surnameOf = p => [p.surname, p.suffix].filter(Boolean).join(' ');
const initials = p => ((p.given || '').trim()[0] || '') + ((p.surname || '').trim()[0] || '') || (p.name[0] || '?');
const word = (p, m, f, u) => p.sex === 'M' ? m : p.sex === 'F' ? f : u;

/* =====================================================================
   Tree layout — compact contour packing (hourglass)
   ===================================================================== */
const LAY = {W: 236, H: 80, GX: 24, GY: 64, CG: 20};
const TREE_AUTO = 70; // people shown at first in a large file: whole generations, still readable
const TREE_MAX = 12000; // most people a tree is opened to at once
// what each kind of card may expand, given how it is attached to the tree
const CAN = {root: {up: 1, down: 1, sib: 1}, parent: {up: 1, down: 1, sib: 1}, spouse: {up: 1, down: 1}, child: {down: 1}, sibling: {down: 1}};

// Ancestors and descendants, one whole generation at a time, until the wanted depth or the cap
function expansionTo(root, upMax, downMax, cap){
  const up = new Set(), down = new Set(), sib = new Set([root]);
  let count = 1 + siblingsOf(P(root)).length;
  let ug = [root], dg = [root], ui = 0, di = 0, upOpen = upMax > 0, downOpen = downMax > 0;
  const useen = new Set([root]), dseen = new Set([root]);
  while ((upOpen && ug.length) || (downOpen && dg.length)){
    if (upOpen && ug.length){
      const next = [], adds = [];
      for (const pid of ug){
        const f = parentFamily(P(pid)); if (!f || (!f.husb && !f.wife)) continue;
        adds.push(pid);
        for (const x of [f.husb, f.wife]) if (x && !useen.has(x)){ useen.add(x); next.push(x); }
      }
      if (count + next.length > cap) upOpen = false;
      else { adds.forEach(a => up.add(a)); count += next.length; ug = next; if (++ui >= upMax) upOpen = false; }
    }
    if (downOpen && dg.length){
      const next = [], adds = []; let cost = 0;
      for (const pid of dg){
        const p = P(pid); if (!p.fams.length) continue;
        adds.push(pid);
        for (const fid of p.fams){
          const f = F(fid); if (spouseIn(f, pid)) cost++;
          for (const c of f.children) if (!dseen.has(c)){ dseen.add(c); next.push(c); cost++; }
        }
      }
      if (count + cost > cap) downOpen = false;
      else { adds.forEach(a => down.add(a)); count += cost; dg = next; if (++di >= downMax) downOpen = false; }
    }
  }
  return {up, down, sib};
}
// how far a tree opens by itself: as many generations as were last asked for, or as many as stay easy to read
const autoExpansion = root => prefs.depth ? expansionTo(root, prefs.depth.up, prefs.depth.down, TREE_MAX) : expansionTo(root, Infinity, Infinity, D.people.size <= 200 ? 900 : TREE_AUTO);

// Who is shown, and through which relative each card hangs (a tree, even when the family graph is not)
function displayTree(root, exp){
  const seen = new Set();
  const mk = (pid, rel) => { const dup = seen.has(pid); seen.add(pid); return {pid, rel, dup, spouses: [], fams: [], parents: null, older: [], younger: [], dx: 0, dr: 0}; };
  const top = mk(root, 'root'), queue = [top];
  for (let qi = 0; qi < queue.length; qi++){
    const n = queue[qi];
    if (n.dup) continue;
    const p = P(n.pid), can = CAN[n.rel];
    if (can.down && exp.down.has(n.pid)){
      // a parent's or partner's "down" shows their other families (half-siblings, step-parents)
      let rn = 0, ln = 0;
      for (const fid of p.fams){
        if (fid === n.via) continue;
        const f = F(fid), sid = spouseIn(f, n.pid);
        const sn = sid ? mk(sid, 'spouse') : null;
        if (sn){
          const right = n.side ? n.side > 0 : rn <= ln;
          right ? rn++ : ln++;
          sn.side = right ? 1 : -1; sn.via = fid;
          n.spouses.push(sn); queue.push(sn);
        }
        const kids = f.children.map(c => mk(c, 'child'));
        queue.push(...kids);
        n.fams.push({f, sn, kids});
      }
    }
    if (can.up && exp.up.has(n.pid)){
      const f = parentFamily(p);
      if (f && (f.husb || f.wife)){
        const fn = f.husb ? mk(f.husb, 'parent') : null, mn = f.wife ? mk(f.wife, 'parent') : null;
        if (fn){ fn.side = -1; fn.via = f.id; queue.push(fn); }
        if (mn){ mn.side = 1; mn.via = f.id; queue.push(mn); }
        n.parents = {f, fn, mn};
      }
    }
    if (can.sib && exp.sib.has(n.pid)){
      const f = parentFamily(p);
      if (f){
        const i = f.children.indexOf(n.pid);
        f.children.forEach((c, j) => { if (c === n.pid) return; const sn = mk(c, 'sibling'); (j < i ? n.older : n.younger).push(sn); queue.push(sn); });
      }
    }
  }
  return top;
}

/* Collision avoidance: every subtree carries a contour (row -> [left, right]).
   Each attached branch is placed as a rigid block at the offset nearest to where it
   would like to be that overlaps nothing already placed, on any row. */
function cAdd(c, r, L, R){ const e = c.get(r); if (e){ if (L < e[0]) e[0] = L; if (R > e[1]) e[1] = R; } else c.set(r, [L, R]); }
function cMerge(d, s, dx, dr){ for (const [r, [L, R]] of s) cAdd(d, r + dr, L + dx, R + dx); }
function placeNear(acc, c, dr, pref, dir, g0){
  const bad = [];
  for (const [r, [L, R]] of c){
    const a = acc.get(r + dr); if (!a) continue;
    const g = (r + dr === 0 && g0 != null) ? g0 : LAY.GX;
    bad.push([a[0] - R - g, a[1] - L + g]);
  }
  if (!bad.length) return pref;
  bad.sort((a, b) => a[0] - b[0]);
  const m = [bad[0].slice()];
  for (let i = 1; i < bad.length; i++){ const t = m[m.length - 1], b = bad[i]; if (b[0] <= t[1]) t[1] = Math.max(t[1], b[1]); else m.push(b.slice()); }
  if (!m.some(([lo, hi]) => pref > lo + 1e-6 && pref < hi - 1e-6)) return pref;
  let best = null;
  for (const [lo, hi] of m) for (const x of [lo, hi]){
    if ((dir < 0 && x > pref) || (dir > 0 && x < pref)) continue;
    if (m.some(([a, b]) => x > a + 1e-6 && x < b - 1e-6)) continue;
    if (best === null || Math.abs(x - pref) < Math.abs(best - pref)) best = x;
  }
  return best ?? pref;
}
function build(n){
  const {W, GX, CG} = LAY;
  const acc = new Map(); cAdd(acc, 0, -W / 2, W / 2);
  if (n.dup) return acc;
  // partners: first to the right, second to the left, …
  let rn = 0, ln = 0;
  for (const sn of n.spouses){
    const sc = build(sn), right = sn.side ? sn.side > 0 : rn <= ln, r0 = acc.get(0);
    const pref = right ? r0[1] + CG - sc.get(0)[0] : r0[0] - CG - sc.get(0)[1];
    sn.dx = placeNear(acc, sc, 0, pref, right ? 1 : -1, CG); sn.dr = 0;
    cMerge(acc, sc, sn.dx, 0);
    right ? rn++ : ln++;
  }
  // children of all partnerships, packed as one block and centred under their parents
  const fams = n.fams.filter(fx => fx.kids.length).sort((a, b) => (a.sn ? a.sn.dx : 0) - (b.sn ? b.sn.dx : 0));
  if (fams.length){
    const blk = new Map(), all = []; let lastF = null;
    for (const fx of fams) for (const k of fx.kids){
      const kc = build(k);
      if (!all.length) k.dx = 0;
      else { const r0 = blk.get(0); k.dx = placeNear(blk, kc, 0, r0[1] + (fx === lastF ? GX : GX * 2) - kc.get(0)[0], 1); }
      cMerge(blk, kc, k.dx, 0); all.push(k); lastF = fx;
    }
    const target = fams.reduce((s, fx) => s + (fx.sn ? fx.sn.dx / 2 : 0), 0) / fams.length;
    let pref = target - (all[0].dx + all[all.length - 1].dx) / 2;
    // a parent's other children stay on the outer side, clear of the child the tree came through
    if (n.rel === 'parent' && n.side < 0) pref = Math.min(pref, CG / 2 - GX * 1.5 - blk.get(0)[1]);
    if (n.rel === 'parent' && n.side > 0) pref = Math.max(pref, -CG / 2 + GX * 1.5 - blk.get(0)[0]);
    const off = placeNear(acc, blk, 1, pref, n.rel === 'parent' ? n.side : 0);
    for (const k of all){ k.dx += off; k.dr = 1; }
    cMerge(acc, blk, off, 1);
  }
  // parents as a couple block, centred above
  if (n.parents){
    const {fn, mn} = n.parents, pair = new Map();
    let mx = 0;
    if (fn) cMerge(pair, build(fn), 0, 0);
    if (mn){ const mc = build(mn); mx = fn ? placeNear(pair, mc, 0, W + CG, 1, CG) : 0; cMerge(pair, mc, mx, 0); }
    const mid = fn && mn ? mx / 2 : 0, pc = new Map();
    cMerge(pc, pair, -mid, 0);
    const off = placeNear(acc, pc, -1, 0, 0);
    if (fn){ fn.dx = off - mid; fn.dr = -1; }
    if (mn){ mn.dx = off - mid + mx; mn.dr = -1; }
    cMerge(acc, pc, off, -1);
  }
  // siblings beside; a father's siblings all go left, a mother's all go right
  let older = n.older, younger = n.younger;
  if (n.side === -1){ older = [...n.older, ...n.younger]; younger = []; }
  if (n.side === 1){ younger = [...n.older, ...n.younger]; older = []; }
  for (const sn of older.slice().reverse()){
    const sc = build(sn), r0 = acc.get(0);
    sn.dx = placeNear(acc, sc, 0, r0[0] - GX * 1.6 - sc.get(0)[1], -1); sn.dr = 0; cMerge(acc, sc, sn.dx, 0);
  }
  for (const sn of younger){
    const sc = build(sn), r0 = acc.get(0);
    sn.dx = placeNear(acc, sc, 0, r0[1] + GX * 1.6 - sc.get(0)[0], 1); sn.dr = 0; cMerge(acc, sc, sn.dx, 0);
  }
  return acc;
}
function layoutTree(root, exp){
  const tree = displayTree(root, exp);
  build(tree);
  const ROW = LAY.H + LAY.GY, nodes = [], links = [], seen = new Map();
  const key = pid => { const n = seen.get(pid) || 0; seen.set(pid, n + 1); return n ? pid + '~' + n : pid; };
  (function emit(n, x, row, src){
    const k = n.key = key(n.pid), p = P(n.pid), can = n.dup ? {} : CAN[n.rel];
    nodes.push({key: k, pid: n.pid, x, y: row * ROW, rel: n.rel, dup: n.dup, src,
      up: !!(can.up && !exp.up.has(n.pid) && hasParents(p)),
      down: !!(can.down && !exp.down.has(n.pid) && p.fams.some(f => f !== n.via)),
      sib: can.sib && !exp.sib.has(n.pid) ? siblingsOf(p).length : 0,
      upOpen: !!n.parents, downOpen: n.fams.length > 0, sibOpen: n.older.length + n.younger.length > 0});
    for (const sn of n.spouses) emit(sn, x + sn.dx, row, k);
    const withKids = n.fams.filter(fx => fx.kids.length).sort((a, b) => (a.sn ? a.sn.dx : 0) - (b.sn ? b.sn.dx : 0));
    for (const fx of n.fams){
      if (fx.sn) links.push({kind: 'couple', a: k, b: fx.sn.key, div: fx.f.divorced});
      if (!fx.kids.length) continue;
      for (const c of fx.kids) emit(c, x + c.dx, row + 1, k);
      const lane = withKids.length > 1 ? (withKids.indexOf(fx) - (withKids.length - 1) / 2) * 14 : 0;
      links.push({kind: 'fam', a: k, b: fx.sn ? fx.sn.key : null, kids: fx.kids.map(c => c.key), lane});
    }
    const pr = n.parents;
    if (pr){ if (pr.fn) emit(pr.fn, x + pr.fn.dx, row - 1, k); if (pr.mn) emit(pr.mn, x + pr.mn.dx, row - 1, k); }
    const sibs = [...n.older, ...n.younger];
    for (const s of sibs) emit(s, x + s.dx, row, k);
    const row0 = [{k, x: 0}, ...sibs.map(s => ({k: s.key, x: s.dx}))].sort((a, b) => a.x - b.x).map(o => o.k);
    if (pr){
      links.push({kind: 'fam', a: pr.fn?.key || null, b: pr.mn?.key || null, kids: row0});
      if (pr.fn && pr.mn) links.push({kind: 'couple', a: pr.fn.key, b: pr.mn.key, div: pr.f.divorced});
    } else if (sibs.length) links.push({kind: 'sibs', kids: row0});
  })(tree, 0, 0, null);
  return {nodes, links};
}

/* =====================================================================
   UI
   ===================================================================== */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const NS = 'http://www.w3.org/2000/svg';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = t => 1 - Math.pow(1 - t, 3);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ls = {
  get(k, d){ try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};
const IC = {
  up: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7.5 6 4.5l3 3"/></svg>',
  down: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4.5 6 7.5l3-3"/></svg>',
  less: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h6"/></svg>',
};

const app = $('#app'), stage = $('#stage'), world = $('#world'), cardsEl = $('#cards');
const fanLayer = $('#fanLayer');
const panel = $('#panel'), panelBody = $('#panelBody');
const pageEl = $('#page');
const q = $('#q'), results = $('#results');
const tip = $('#tip'), dlg = $('#dlg');

const prefs = Object.assign({view: 'tree', fanGens: 6, fanSpan: 270, panel: innerWidth > 980, lens: 'default', tlGroup: true}, ls.get('kindred.prefs', {}));
const savePrefs = () => ls.set('kindred.prefs', prefs);
const state = {page: null, tt: null, home: null, focus: null, root: null, exp: {up: new Set(), down: new Set(), sib: new Set()}, fileName: '', fileKey: '', tok: new Map(), untok: new Map()};

/* ---------- camera ---------- */
const cam = {x: 0, y: 0, k: 1, ax: 1}; // ax: how much wider than high the Lights view is drawn
let camRaf = 0, camDirty = 0, camTo = null;
const MOVE = 240; // no camera move takes longer than this
// the pedigree keeps its columns readable while the rows shrink, so x and y scale differently there
const shaped = (v = prefs.view) => v === 'leaf' || v === 'sky' || v === 'rings' || v === 'river'; // the tree in another shape, see SHAPES
const onFan = (v = prefs.view) => v === 'fan' || shaped(v); // all draw on fanLayer, with the same steppers
const kxOf = k => prefs.view === 'ped' ? clamp(k, .5, 1.3) : prefs.view === 'film' ? k * cam.ax : k;
const kMin = () => prefs.view === 'ped' && lastBounds ? Math.min(.03, 500 / lastBounds.y2) : prefs.view === 'tree' && lastBounds ? Math.min(.03, 500 / (lastBounds.x2 - lastBounds.x1)) : .03;
const clampK = k => clamp(k, kMin(), prefs.view === 'film' ? 12 : 2.5);
function applyCam(){ if (!camDirty) camDirty = requestAnimationFrame(flushCam); }
// one place draws everything that depends on the camera, at most once a frame
function flushCam(){
  cancelAnimationFrame(camDirty); camDirty = 0;
  world.style.transform = `translate(${cam.x}px,${cam.y}px) scale(${cam.k})`;
  let g = 24 * cam.k;
  while (g < 14) g *= 2; // keep the dot grid airy when zoomed far out
  stage.style.backgroundSize = `${g}px ${g}px`;
  stage.style.backgroundPosition = `${cam.x}px ${cam.y}px`;
  if (!D || (prefs.view !== 'tree' && prefs.view !== 'ped' && prefs.view !== 'film' && !shaped())) paintFrame();
  if (!D) return;
  if (prefs.view === 'tree'){ syncCards(); drawTree(); }
  else if (prefs.view === 'ped') drawPed();
  else if (prefs.view === 'film') drawFilm();
  else if (prefs.view === 'time'){ syncBars(); updateAxis(); }
  else if (shaped()) drawLeaf();
  else cullFan();
  placeRail(); drawMinimap(); rememberSoon();
}
const viewSize = () => ({w: stage.clientWidth, h: stage.clientHeight});
function camFor(x, y, k){ const {w, h} = viewSize(); return {x: w / 2 - x * kxOf(k), y: h / 2 - y * k, k}; }
const camGoal = () => camTo || {...cam};
function animateCam(to, ms = MOVE){
  cancelAnimationFrame(camRaf);
  if (to.ax && to.ax !== cam.ax){ const c = viewSize().w / 2; cam.x = c - (c - cam.x) * to.ax / cam.ax; cam.ax = to.ax; }
  if (reduced || !ms){ camTo = null; Object.assign(cam, to); applyCam(); return; }
  ms = Math.min(ms, MOVE); camTo = {ax: cam.ax, ...to};
  const from = {...cam}, t0 = performance.now();
  const step = now => {
    const t = clamp((now - t0) / ms, 0, 1), e = ease(t);
    cam.x = from.x + (to.x - from.x) * e; cam.y = from.y + (to.y - from.y) * e; cam.k = from.k + (to.k - from.k) * e;
    if (t < 1) camRaf = requestAnimationFrame(step); else camTo = null;
    flushCam();
  };
  camRaf = requestAnimationFrame(step);
}
const stopCam = () => { cancelAnimationFrame(camRaf); camTo = null; };
// the camera after zooming to k while the point (px, py) stays where it is
function zoomedAt(px, py, k, c = cam){ k = clampK(k); return {x: px - (px - c.x) * kxOf(k) / kxOf(c.k), y: py - (py - c.y) * k / c.k, k}; }
function zoomAt(px, py, f){ Object.assign(cam, zoomedAt(px, py, cam.k * f)); applyCam(); }
function zoomBy(f){ const {w, h} = viewSize(), c = camGoal(); animateCam(zoomedAt(w / 2, h / 2, c.k * f, c)); }
function fitBounds(b, maxK = 1.1){
  const {w, h} = viewSize();
  const bw = b.x2 - b.x1, bh = b.y2 - b.y1;
  if (prefs.view === 'ped'){
    const k = clamp((h - PED.head - 80) / bh, kMin(), 1), full = bw * kxOf(k);
    return {x: full < w - 40 ? (w - full) / 2 : 20, y: PED.head + 8 + Math.max(0, (h - PED.head - 80 - bh * k) / 2), k};
  }
  if (prefs.view === 'film') return fitFilm();
  if (prefs.view === 'river'){ // its legend is always there: the chart lies beside it, on a narrow screen between it and the bar
    const box = $('#legend').parentElement, side = w > 720, l = side ? box.offsetLeft + box.offsetWidth : 0, t = Math.max(side ? 0 : box.offsetTop + box.offsetHeight, state.hl?.gone ? $('#hlPill').offsetTop + $('#hlPill').offsetHeight : 0), end = side ? h - 100 : $('#genFan').offsetTop, k = clamp(Math.min((w - l - 30) / bw, (end - t - 20) / bh, maxK), kMin(), 2.5), c = camFor((b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2, k);
    return {...c, x: c.x + l / 2, y: c.y + (t + end - h) / 2};
  }
  const k = clamp(Math.min((w - 70) / bw, (h - 140) / bh, maxK), kMin(), 2.5);
  return camFor((b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2 + 20 / k, k);
}

// pan, pinch, wheel
const pts = new Map();
let drag = null, dragDist = 0, pinch = null;
stage.addEventListener('pointerdown', e => {
  if (e.target.closest('.ctl,.welcome') || (e.pointerType === 'mouse' && e.button !== 0)) return;
  pts.set(e.pointerId, {x: e.clientX, y: e.clientY});
  stopCam();
  if (pts.size === 1){ drag = {x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y}; dragDist = 0; }
  if (pts.size === 2){
    const [a, b] = [...pts.values()];
    pinch = {d: Math.hypot(a.x - b.x, a.y - b.y), cam: {...cam}, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2};
    drag = null;
  }
});
addEventListener('pointermove', e => {
  if (!pts.has(e.pointerId)) return;
  pts.set(e.pointerId, {x: e.clientX, y: e.clientY});
  if (pinch && pts.size >= 2){
    const [a, b] = [...pts.values()], r = stage.getBoundingClientRect();
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const c = zoomedAt(pinch.mx - r.left, pinch.my - r.top, pinch.cam.k * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, pinch.cam);
    cam.k = c.k; cam.x = c.x + mx - pinch.mx; cam.y = c.y + my - pinch.my;
    dragDist = 99; applyCam();
  } else if (drag){
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    dragDist = Math.max(dragDist, Math.hypot(dx, dy));
    if (dragDist > 4){ stage.classList.add('dragging'); hideTip(); }
    cam.x = drag.cx + dx; cam.y = drag.cy + dy; applyCam();
  }
});
const endPtr = e => {
  if (!pts.delete(e.pointerId)) return;
  if (pts.size < 2) pinch = null;
  if (pts.size === 1){ const [p] = [...pts.values()]; drag = {x: p.x, y: p.y, cx: cam.x, cy: cam.y}; }
  if (!pts.size){ drag = null; stage.classList.remove('dragging'); }
};
addEventListener('pointerup', endPtr);
addEventListener('pointercancel', endPtr);
stage.addEventListener('wheel', e => {
  if (e.target.closest('.welcome,.legend')) return;
  e.preventDefault(); stopCam();
  const r = stage.getBoundingClientRect();
  const u = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
  if (e.shiftKey && !e.ctrlKey){ cam.x -= (e.deltaX || e.deltaY) * u; applyCam(); return; }
  zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-clamp(e.deltaY * u, -120, 120) * (e.ctrlKey ? .01 : .0018)));
}, {passive: false});

/* ---------- drawing surface under the cards ---------- */
const under = $('#under'), ctx = under.getContext('2d');
/* Puts a canvas that fills its parent on whole pixels of the screen, a part of one larger if need be, and says how many it has. With a display scale like 1.6 the parent begins and ends between two pixels;
   the browser would stretch the picture by that part, and whole blocks of it would jump by a pixel whenever something is drawn again. */
function onPixels(cv, r){
  const p = cv.parentElement, b = p.getBoundingClientRect(), d = devicePixelRatio || 1, L = b.left + p.clientLeft, T = b.top + p.clientTop, x = Math.floor(L * d + .02), y = Math.floor(T * d + .02), W = Math.max(1, Math.ceil((L + p.clientWidth) * d - .02) - x), H = Math.max(1, Math.ceil((T + p.clientHeight) * d - .02) - y);
  const st = [x / d - L, y / d - T, W / d, H / d].map(v => v.toFixed(4) + 'px'), key = st.join(); if (cv._at !== key){ cv._at = key; [cv.style.left, cv.style.top, cv.style.width, cv.style.height] = st; }
  return [Math.round(W * r / d), Math.round(H * r / d)];
}
function paintFrame(){
  const {w, h} = viewSize(), r = Math.min(devicePixelRatio || 1, 4, Math.max(1, Math.sqrt(24e6 / (w * h)))); // as sharp as the screen, within reason
  const [W, H] = onPixels(under, r); if (under.width !== W || under.height !== H){ under.width = W; under.height = H; }
  ctx.setTransform(r, 0, 0, r, 0, 0); ctx.globalAlpha = 1; ctx.clearRect(0, 0, w + 2, h + 2);
  return {w, h, r};
}
// how strongly to draw someone, given a highlight or the time-travel year
function ttState(pid){ const r = lifeRange(P(pid)), y = state.tt.year; return !r ? 'unk' : y < r.s ? 'unborn' : y > r.e ? 'gone' : 'alive'; }
const TT_ALPHA = {unk: .22, unborn: .12, gone: .32, alive: 1};
const nodeAlpha = pid => state.hl && !state.hl.pids.has(pid) ? state.hl.gone ? goneAlpha(state.hl, pid) : .26 : state.tt ? TT_ALPHA[ttState(pid)] : 1;
const sexVar = p => `var(--${p.sex === 'M' ? 'm' : p.sex === 'F' ? 'f' : 'u'})`;

// a click, double click or hover on something that is painted rather than an element
function hitAt(e){
  if (!D || e.target.closest('.card,.ctl,.welcome,.hlpill,.rail,.genhead')) return null;
  const r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  return prefs.view === 'ped' ? hitPed(x, y) : shaped() ? hitLeaf(x, y) : prefs.view === 'film' ? hitFilm(x, y) : prefs.view === 'tree' && cam.k < FAR ? hitFar(x, y) : null;
}
let farClick = 0;
stage.addEventListener('click', e => {
  if (dragDist > 5) return;
  const hit = hitAt(e); if (!hit) return;
  hideTip();
  if (prefs.view === 'tree') farClick = performance.now();
  if (prefs.view === 'ped'){ if (hit.pid === state.focus) setPanel(true); pedState.selFor = hit.pid; pedState.sel = hit.slot; applyCam(); }
  if (shaped() && hit.pid === state.focus){ markLeaf(hit.n); setPanel(true); return; }
  select(hit.pid, {key: hit.key, slot: shaped() ? hit.n : undefined});
});
stage.addEventListener('dblclick', e => {
  if (e.target.closest('.card,.fseg,.ctl,.welcome,.rail,.genhead') || performance.now() - farClick < 700) return;
  const hit = hitAt(e);
  if (hit){ if (hit.pid !== state.root) reroot(hit.pid); return; }
  const r = stage.getBoundingClientRect();
  animateCam(zoomedAt(e.clientX - r.left, e.clientY - r.top, cam.k * 1.6));
});
let hoverSlot = null;
stage.addEventListener('pointermove', e => {
  if ((prefs.view !== 'ped' && prefs.view !== 'film' && !shaped() && !(prefs.view === 'tree' && cam.k < FAR)) || (drag && dragDist > 4)) return;
  const hit = hitAt(e);
  stage.style.cursor = hit ? 'pointer' : '';
  if ((prefs.view === 'ped' || shaped()) && hoverSlot !== hit){ hoverSlot = hit; applyCam(); }
  if (!hit){ if (!e.target.closest('.rail,.genhead')) hideTip(); return; }
  showTip(e, personTip(P(hit.pid), String(hit.n)[0] === 'd' ? descTip(hit.pid) : hit.n > 1 ? relation(hit.n) : '') + (prefs.view === 'river' && hasParents(P(hit.pid)) ? `<span>Parents: ${LINK_NAMES[linkGrade(P(hit.pid))].toLowerCase()}</span>` : ''));
});
stage.addEventListener('pointerleave', () => { stage.style.cursor = ''; hideTip(); if (hoverSlot){ hoverSlot = null; applyCam(); } });
const personTip = (p, rel) => `<b>${esc(p.name)}</b><span>${esc(lifespan(p))}</span>${rel ? `<span>${esc(rel)}</span>` : ''}${(b => b ? `<span>${esc(b.how)}</span>` : '')(bestPlace(p))}`;
function showTip(e, html){
  tip.innerHTML = html; tip.hidden = false;
  tip.style.left = Math.min(innerWidth - tip.offsetWidth - 8, e.clientX + 14) + 'px';
  tip.style.top = Math.min(innerHeight - tip.offsetHeight - 8, e.clientY + 14) + 'px';
}

/* ---------- photos ---------- */
// The pictures of the linked folder. A file is only ever looked up in this list, so nothing outside the folder can be reached, whatever a GEDCOM file says.
const pics = {by: new Map(), hit: new Map(), n: 0, name: '', wait: null}; // by: file name -> [{path, f, url}]; wait: a remembered folder the browser wants to ask about first
const picPath = t => t.normalize('NFC').toLowerCase().split(/[\\/]+/).filter(x => x && x !== '.' && x !== '..');
const unpercent = t => { try { return decodeURIComponent(t); } catch (e) { return t; } };
function clearPics(){ for (const l of pics.by.values()) for (const x of l) if (x.url) URL.revokeObjectURL(x.url); pics.by = new Map(); pics.hit = new Map(); pics.n = 0; pics.name = ''; pics.wait = null; }
function addPic(path, f){ const p = picPath(path), k = p.at(-1); (pics.by.get(k) || pics.by.set(k, []).get(k)).push({path: p, f}); pics.n++; }
function findPic(file){ // the one whose path agrees furthest from the end; two that agree equally well are no answer
  if (pics.hit.has(file)) return pics.hit.get(file);
  let best = null, top = 0;
  for (const t of new Set([file, unpercent(file)])){
    const p = picPath(t);
    for (const x of pics.by.get(p.at(-1)) || []){ let n = 1; while (n < p.length && n < x.path.length && p.at(-1 - n) === x.path.at(-1 - n)) n++; if (n > top){ top = n; best = x; } else if (n === top && x !== best) best = null; }
    if (best) break;
  }
  pics.hit.set(file, best); return best;
}
function mediaURL(file){
  if (/^(https?:|data:|blob:)/i.test(file)) return file;
  const x = findPic(file); return x ? x.url ||= URL.createObjectURL(x.f) : null;
}
const isImage = m => IMG_EXT.test(m.file) || /^data:image/.test(m.file);
const picHint = n => `<p class="missing">${plural(n, 'file')} not ${pics.n ? `found in “${esc(pics.name)}”` : 'linked'}. <button class="link" data-act="pics">${pics.wait ? `Allow access to “${esc(pics.wait.name)}”` : pics.n ? 'Link another folder' : 'Link picture folder'}</button></p>`;
function photoOf(p){
  const imgs = p.media.filter(isImage);
  imgs.sort((a, b) => (b.prim ? 1 : 0) - (a.prim ? 1 : 0));
  for (const m of imgs){ const u = mediaURL(m.file); if (u) return u; }
  return null;
}
const avatar = (p, cls = '') => {
  const u = photoOf(p);
  return `<span class="av ${cls}">${u ? `<img src="${esc(u)}" alt="" loading="lazy" draggable="false">` : prefs.crests ? crestMini(p) : esc(initials(p).toUpperCase())}</span>`;
};

/* ---------- tree view ---------- */
// cardEls holds everyone placed in the tree (key -> {n, pid, x, y, el}); el exists only while the
// card is on screen and large enough to read. Lines, and people seen from far away, are painted.
const FAR = .42; // below this zoom cards are painted as labelled blocks
let cardEls = new Map(), treeRows = new Map(), treeLinks = [], lastBounds = null, lastNodes = [];
const live = new Map();
const ROWH = LAY.H + LAY.GY;
const CARD_TXT = LAY.W - 10 - 40 - 10 - 12; // padding, avatar, gap, padding
let reachMemo = new Map(), reachOf = null;
// how many ancestors someone has, and how many generations they go back
function reach(pid){
  if (reachOf !== D){ reachMemo = new Map(); reachOf = D; }
  let r = reachMemo.get(pid);
  if (!r){ const A = ancestorsDist(pid); let g = 0; for (const v of A.values()) g = Math.max(g, v.d); reachMemo.set(pid, r = {n: A.size - 1, g}); }
  return r;
}
const cardMeta = p => [lifespan(p), placesOn() ? townText(p) : shortPlace(p.birth?.place).split(',')[0]].filter(Boolean).join(' · ');
function cardHTML(n, p){
  const sur = surnameOf(p), giv = p.given || (sur ? '' : p.name);
  const meta = cardMeta(p);
  const gfs = fitFs(giv, 500, 14, 12, CARD_TXT), sfs = fitFs(sur, 700, 16, 12.5, CARD_TXT);
  const nm = esc(p.name), a = n.up ? reach(p.id) : null;
  const less = (kind, cls, what) => `<button class="more less ${cls}" data-less="${kind}" title="Hide ${what}" aria-label="Hide ${what} of ${nm}">${IC.less}</button>`;
  return (quick.isStar(p.id) ? `<span class="cstar" aria-label="Starred">${STAR_IC}</span>` : '') + `${avatar(p)}<div class="meta" title="${nm}">` +
    (giv ? `<div class="gv" style="font-size:${gfs}px">${esc(giv)}</div>` : '') +
    (sur ? `<div class="nm" style="font-size:${sfs}px">${esc(sur)}</div>` : '') +
    `<div class="yr">${esc(meta) || '&nbsp;'}</div></div>` +
    (n.up ? `<button class="more up" data-exp="up" title="Show ancestors: ${a.n} over ${a.g} generation${a.g > 1 ? 's' : ''} (Shift-click for all)" aria-label="Show ancestors of ${nm}">${IC.up}${a.n > 2 ? a.n : ''}</button>` : n.upOpen ? less('up', 'up', 'ancestors') : '') +
    (n.down ? `<button class="more down" data-exp="down" title="Show descendants (Shift-click for all)" aria-label="Show descendants of ${nm}">${IC.down}</button>` : n.downOpen ? less('down', 'down', 'descendants') : '') +
    (n.sib ? `<button class="more sib" data-exp="sib" title="Show ${n.sib} sibling${n.sib > 1 ? 's' : ''}" aria-label="Show siblings of ${nm}">+${n.sib}</button>` : n.sibOpen ? less('sib', 'sib', 'siblings') : '');
}
// everything about a card that changes without a new layout: selection, highlight, lens, year
function decorate(c){
  const p = P(c.pid), LZ = lens(), lc = LZ.keyOf ? LZ.color(p) : null, el = c.el;
  let cls = `card s-${p.sex}`;
  if (c.pid === state.focus) cls += ' sel';
  if (c.pid === state.root) cls += ' root';
  if (c.n.dup) cls += ' dup';
  if (lc) cls += ' lensed';
  if (state.hl && state.hl.pids.has(c.pid)) cls += ' hl';
  if (state.hover && state.hover.pids.has(c.pid)) cls += ' lin';
  delete el.dataset.age;
  if (state.tt){ const st = ttState(c.pid), r = lifeRange(p); cls += ' tt-' + st; if (st === 'alive' && !r.estS) el.dataset.age = state.tt.year - r.s; }
  if (c.fresh){ cls += ' fresh'; }
  el.className = cls;
  if (lc) el.style.setProperty('--lc', lc); else el.style.removeProperty('--lc');
}
const decorateAll = () => { for (const c of live.values()) decorate(c); };
// first index in a row whose x is >= v
function rowFrom(row, v){ let lo = 0, hi = row.length; while (lo < hi){ const m = (lo + hi) >> 1; if (row[m].x < v) lo = m + 1; else hi = m; } return lo; }
function* cardsIn(x1, y1, x2, y2){
  const {W, H} = LAY;
  for (let r = Math.ceil((y1 - H / 2) / ROWH); r <= Math.floor((y2 + H / 2) / ROWH); r++){
    const row = treeRows.get(r); if (!row) continue;
    for (let i = rowFrom(row, x1 - W / 2); i < row.length && row[i].x <= x2 + W / 2; i++) yield row[i];
  }
}
const worldView = pad => { const {w, h} = viewSize(), k = cam.k; return [(-cam.x - pad) / k, (-cam.y - pad) / k, (w - cam.x + pad) / k, (h - cam.y + pad) / k]; };
function syncCards(){
  const want = new Set();
  if (cam.k >= FAR){
    const frag = document.createDocumentFragment();
    for (const c of cardsIn(...worldView(80))){
      want.add(c);
      if (c.el) continue;
      const el = c.el = document.createElement('div');
      el.dataset.key = c.n.key; el.dataset.pid = c.pid;
      el.style.transform = `translate(${c.x - LAY.W / 2}px,${c.y - LAY.H / 2}px)`;
      el.innerHTML = cardHTML(c.n, P(c.pid)); decorate(c); c.fresh = false;
      live.set(c.n.key, c); frag.appendChild(el);
    }
    if (frag.childNodes.length) cardsEl.appendChild(frag);
  }
  for (const [k, c] of live) if (!want.has(c)){ c.el.remove(); c.el = null; live.delete(k); }
}
function dropCards(){ cardsEl.textContent = ''; for (const c of live.values()) c.el = null; live.clear(); }

function renderTree(opts = {}){
  const {W, H} = LAY;
  const L = layoutTree(state.root, state.exp), old = cardEls;
  lastNodes = L.nodes; treeLinks = L.links; state.hover = null;
  dropCards();
  cardEls = new Map(); treeRows = new Map();
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  const entering = [];
  for (const n of L.nodes){
    const c = {n, pid: n.pid, x: n.x, y: n.y, el: null, fresh: !opts.initial && !opts.instant && old.size > 0 && !old.has(n.key)};
    if (c.fresh) entering.push(c);
    cardEls.set(n.key, c);
    const r = Math.round(n.y / ROWH), row = treeRows.get(r); row ? row.push(c) : treeRows.set(r, [c]);
    x1 = Math.min(x1, n.x - W / 2); x2 = Math.max(x2, n.x + W / 2); y1 = Math.min(y1, n.y - H / 2); y2 = Math.max(y2, n.y + H / 2);
  }
  for (const row of treeRows.values()) row.sort((a, b) => a.x - b.x);
  for (const l of treeLinks) boundLink(l);
  lastBounds = {x1, y1, x2, y2};
  // keep the anchor card still on screen while everything else re-flows around it
  const an = opts.anchor && cardEls.get(opts.anchor), ao = opts.anchor && old.get(opts.anchor);
  if (an && ao){ stopCam(); cam.x -= (an.x - ao.x) * cam.k; cam.y -= (an.y - ao.y) * cam.k; }
  renderLegend([...new Set(L.nodes.map(n => n.pid))]);
  buildRail();
  applyHL(); applyTT();
  if (opts.initial){
    const {w, h} = viewSize();
    const k = clamp(Math.min(1, (h - 130) / (y2 - y1), (w - 40) / (x2 - x1)), .46, 1);
    const fitsV = (y2 - y1) * k <= h - 130, f = cardEls.get(state.focus);
    animateCam(f && state.focus !== state.root ? camFor(f.x, f.y, Math.max(k, .7)) : camFor(0, fitsV ? (y1 + y2) / 2 + 20 / k : 0, k), 0);
  } else if (opts.fit) animateCam(fitBounds(lastBounds, 1));
  else if (opts.reroot) animateCam(camFor(0, 0, Math.max(cam.k, .6)));
  else if (opts.reveal && entering.length){
    const b = {x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity};
    for (const n of entering.concat(an ? [an] : [])){ b.x1 = Math.min(b.x1, n.x - W / 2); b.x2 = Math.max(b.x2, n.x + W / 2); b.y1 = Math.min(b.y1, n.y - H / 2); b.y2 = Math.max(b.y2, n.y + H / 2); }
    ensureVisible(b, an);
  }
  flushCam();
}
// pan just enough to show a region; if it cannot fit, keep the anchor in view instead
function ensureVisible(b, anchor){
  const {w, h} = viewSize(), padL = w < 600 ? 50 : 96, pad = 36, top = 66, bottom = 86;
  const fit = (lo, hi, size, padLo, padHi) => {
    if (hi - lo > size - padLo - padHi) return null;
    if (lo < padLo) return padLo - lo;
    if (hi > size - padHi) return size - padHi - hi;
    return 0;
  };
  let dx = fit(cam.x + b.x1 * cam.k, cam.x + b.x2 * cam.k, w, padL, pad);
  let dy = fit(cam.y + b.y1 * cam.k, cam.y + b.y2 * cam.k, h, top, bottom);
  if ((dx === null || dy === null) && anchor){
    const ax = cam.x + anchor.x * cam.k, ay = cam.y + anchor.y * cam.k;
    if (dx === null) dx = ax < pad + 120 ? pad + 120 - ax : ax > w - pad - 120 ? w - pad - 120 - ax : 0;
    if (dy === null) dy = ay < pad + 60 ? pad + 60 - ay : ay > h - bottom - 60 ? h - bottom - 60 - ay : 0;
  }
  dx = dx || 0; dy = dy || 0;
  if (Math.abs(dx) > 1 || Math.abs(dy) > 1) animateCam({x: cam.x + dx, y: cam.y + dy, k: cam.k});
}

// Lines are described once and traced either onto the canvas or into an SVG path string.
const svgPen = () => ({d: '', moveTo(x, y){ this.d += `M${x},${y}`; }, lineTo(x, y){ this.d += `L${x},${y}`; }, quadraticCurveTo(a, b, x, y){ this.d += `Q${a},${b} ${x},${y}`; }, bezierCurveTo(a, b, c, d, x, y){ this.d += `C${a},${b} ${c},${d} ${x},${y}`; }});
function boundLink(l){
  let x1 = Infinity, x2 = -Infinity, y1 = Infinity, y2 = -Infinity;
  for (const k of [l.a, l.b, ...(l.kids || [])]){ const c = k && cardEls.get(k); if (!c) continue; x1 = Math.min(x1, c.x); x2 = Math.max(x2, c.x); y1 = Math.min(y1, c.y); y2 = Math.max(y2, c.y); }
  l.box = [x1, y1 - ROWH / 2, x2, y2];
}
function elbow(pen, ox, oy, cx, top, by){
  const dx = cx - ox;
  pen.moveTo(ox, oy);
  if (Math.abs(dx) < 1){ pen.lineTo(ox, top); return; }
  const s = Math.sign(dx), r = Math.max(0, Math.min(12, Math.abs(dx) / 2, Math.abs(by - oy), Math.abs(top - by)));
  pen.lineTo(ox, by - r); pen.quadraticCurveTo(ox, by, ox + s * r, by); pen.lineTo(cx - s * r, by); pen.quadraticCurveTo(cx, by, cx, by + r); pen.lineTo(cx, top);
}
function traceLink(l, pen){
  const {W, H, GY} = LAY, W2 = W / 2, H2 = H / 2, at = k => k && cardEls.get(k);
  const a = at(l.a), b = at(l.b);
  if (l.kind === 'couple'){
    if (a && b){ const [p, q2] = a.x < b.x ? [a, b] : [b, a]; pen.moveTo(p.x + W2, p.y); pen.lineTo(q2.x - W2, q2.y); }
  } else if (l.kind === 'sibs'){
    const ks = l.kids.map(at).filter(Boolean);
    if (ks.length < 2) return;
    const by = ks[0].y - H2 - GY / 3, xs = ks.map(c => c.x);
    pen.moveTo(Math.min(...xs), by); pen.lineTo(Math.max(...xs), by);
    for (const c of ks){ pen.moveTo(c.x, by); pen.lineTo(c.x, c.y - H2); }
  } else {
    const s = a || b; if (!s) return;
    const ox = a && b ? (a.x + b.x) / 2 : s.x, oy = a && b ? (a.y + b.y) / 2 : s.y + H2;
    for (const k of l.kids){ const c = at(k); if (c) elbow(pen, ox, oy, c.x, c.y - H2, c.y - H2 - GY / 2 + (l.lane || 0)); }
  }
}
function tracePair([u, v], pen){
  const {W, H, GY, CG} = LAY, W2 = W / 2, H2 = H / 2, a = cardEls.get(u), b = cardEls.get(v);
  if (!a || !b) return;
  if (Math.abs(a.y - b.y) < 1){
    const [l, r] = a.x < b.x ? [a, b] : [b, a];
    if (r.x - l.x <= W + CG + 2){ pen.moveTo(l.x + W2, l.y); pen.lineTo(r.x - W2, r.y); }
    else { const y = l.y - H2; pen.moveTo(l.x, y); pen.bezierCurveTo(l.x, y - 46, r.x, y - 46, r.x, y); }
  } else { const [p, c] = a.y < b.y ? [a, b] : [b, a]; elbow(pen, p.x, p.y + H2, c.x, c.y - H2, c.y - H2 - GY / 2); }
}
function drawTree(){
  const {w, h} = paintFrame(), k = cam.k, [vx1, vy1, vx2, vy2] = worldView(20);
  ctx.save(); ctx.translate(cam.x, cam.y); ctx.scale(k, k);
  ctx.lineCap = ctx.lineJoin = 'round';
  const seen = treeLinks.filter(l => l.box[0] <= vx2 && l.box[2] >= vx1 && l.box[1] <= vy2 && l.box[3] >= vy1);
  if (placesOn()) paintGround(cardsIn(...worldView(20)), seen);
  ctx.strokeStyle = rc('var(--line)'); ctx.globalAlpha = state.hl ? .3 : 1;
  for (const [div, wd] of [[false, 2], [true, 2.5]]){
    ctx.lineWidth = Math.max(wd, .9 / k); ctx.setLineDash(div ? [2, 6] : []);
    ctx.beginPath(); for (const l of seen) if (!!l.div === div) traceLink(l, ctx); ctx.stroke();
  }
  ctx.setLineDash([]);
  const strong = (pairs, wd) => { ctx.strokeStyle = rc('var(--brand-ink)'); ctx.lineWidth = Math.max(wd, wd * .6 / k); ctx.beginPath(); for (const p of pairs) tracePair(p, ctx); ctx.stroke(); };
  ctx.globalAlpha = 1;
  if (state.hover) strong(state.hover.pairs, 3.5);
  if (state.hl && state.hl.pairs) strong(state.hl.pairs, 4);
  ctx.restore();
  if (k < FAR) drawFar(w, h);
}
// far away: every person a block in their colour, with a name at a constant, readable size while one fits
function drawFar(w, h){
  const {W, H} = LAY, k = cam.k, bw = Math.max(2, W * k), bh = Math.max(3, H * k), LZ = lens();
  const paper = rc('var(--card)'), ink = rc('var(--ink)'), named = bw >= 44, rad = Math.min(5, bh / 4);
  let lastX = -9, lastY = null;
  const tags = [];
  ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  for (const c of cardsIn(...worldView(10))){
    const x = cam.x + c.x * k - bw / 2, y = cam.y + c.y * k - bh / 2;
    if (c.pid === state.focus || c.pid === state.root){ if (tags.length < 4) tags.push([c, x, y]); if (c.pid === state.focus) continue; }
    if (y === lastY && x - lastX < 1) continue; // thinner than a pixel: already covered
    lastX = x; lastY = y;
    const p = P(c.pid), a = nodeAlpha(c.pid), col = rc((LZ.keyOf ? LZ.color(p) || 'var(--u)' : sexVar(p)));
    if (!named){ ctx.globalAlpha = a * .85; ctx.fillStyle = col; ctx.fillRect(x, y, bw, bh); continue; }
    ctx.globalAlpha = a; ctx.fillStyle = paper; ctx.beginPath(); ctx.roundRect(x, y, bw, bh, rad); ctx.fill();
    ctx.globalAlpha = a * .28; ctx.fillStyle = col; ctx.fill();
    ctx.globalAlpha = a; ctx.fillStyle = ink;
    const wk = Math.round(bw), two = bh >= 25;
    if (c.fw !== wk){ c.fw = wk; c.ft = [fitText(p.surname || p.given || p.name, `700 10.5px ${FF}`, bw - 6), two ? fitText((p.given || '').split(' ')[0], `500 10.5px ${FF}`, bw - 6) : '']; }
    ctx.font = `700 10.5px ${FF}`; ctx.fillText(c.ft[0], x + bw / 2, y + bh / 2 + (c.ft[1] ? 6 : .5));
    if (c.ft[1]){ ctx.font = `500 10.5px ${FF}`; ctx.fillText(c.ft[1], x + bw / 2, y + bh / 2 - 6); }
  }
  // the selected person and the starting person always keep a readable name tag
  ctx.globalAlpha = 1; ctx.font = `600 12.5px ${FF}`;
  for (const [c, x, y] of tags.sort((a, b) => (a[0].pid === state.focus) - (b[0].pid === state.focus))){
    const sel = c.pid === state.focus, t = P(c.pid).name, tw = ctx.measureText(t).width + 18, cx = clamp(x + bw / 2, tw / 2 + 4, w - tw / 2 - 4), cy = y + bh / 2;
    ctx.fillStyle = rc(sel ? 'var(--brand)' : 'var(--card)'); ctx.strokeStyle = rc('var(--brand-ink)'); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(cx - tw / 2, cy - 12, tw, 24, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = sel ? '#fff' : ink; ctx.fillText(t, cx, cy + .5);
  }
}
function hitFar(px, py){
  const x = (px - cam.x) / cam.k, y = (py - cam.y) / cam.k, r = Math.round(y / ROWH), row = treeRows.get(r);
  if (!row || Math.abs(y - r * ROWH) > Math.max(LAY.H / 2, 5 / cam.k)) return null;
  const i = rowFrom(row, x), near = [row[i - 1], row[i]].filter(Boolean).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
  return near && Math.abs(near.x - x) <= Math.max(LAY.W / 2, 4 / cam.k) ? {pid: near.pid, key: near.n.key} : null;
}
cardsEl.addEventListener('click', e => {
  if (dragDist > 5) return;
  const el = e.target.closest('.card'); if (!el) return;
  const b = e.target.closest('[data-exp]'), l = e.target.closest('[data-less]');
  if (b){ expand(el.dataset.pid, b.dataset.exp, el.dataset.key, e.shiftKey); return; }
  if (l){ collapse(el.dataset.pid, l.dataset.less, el.dataset.key); return; }
  if (el.dataset.pid === state.focus){ setPanel(true); return; }
  select(el.dataset.pid, {key: el.dataset.key});
});
cardsEl.addEventListener('dblclick', e => {
  const el = e.target.closest('.card');
  if (el && !e.target.closest('.more') && el.dataset.pid !== state.root) reroot(el.dataset.pid);
});

/* ---------- generation rail: which generation is this row or column? ---------- */
const rail = $('#rail'), genHead = $('#genHead');
let railRows = [];
const genTag = g => g >= 1 ? 'G' + g : '+' + (1 - g);
function genText(g){ // relative to the home person, who is generation 1
  const hp = P(state.home), n = Math.abs(g - 1), hn = `${hp.given || hp.name}’s`;
  if (!n) return `${hn} generation`;
  return `${hn} ${g > 1 ? (n === 1 ? 'parents' : greats(n - 2) + 'grandparents') : (n === 1 ? 'children' : greats(n - 2) + 'grandchildren')}’ generation`.replace('children’', 'children’s');
}
// generation of anyone, counted from the home person
function genOf(pid){
  const k = kinship(pid, state.home); if (!k || !k.path) return 1;
  if (k.kind === 'blood') return 1 + k.a - k.b;
  let g = 1; for (let i = 0; i < k.path.length - 1; i++) g -= stepWord(k.path[i], k.path[i + 1]).dl;
  return g;
}
const yearSpan = pids => { let a = Infinity, b = -Infinity; for (const id of pids){ const y = byYear(P(id)); if (y){ a = Math.min(a, y); b = Math.max(b, y); } } return a === Infinity ? '' : a === b ? String(a) : `${a}–${b}`; };
function buildRail(){
  const base = genOf(state.root);
  railRows = [...treeRows].sort((a, b) => a[0] - b[0]).map(([r, cs]) => ({r, g: base - r, n: cs.length, yrs: yearSpan(cs.map(c => c.pid))}));
  rail.innerHTML = railRows.map(o => `<button data-row="${o.r}" title="${esc(genText(o.g))} · ${o.n.toLocaleString()} shown${o.yrs ? ' · born ' + o.yrs : ''}"><b>${genTag(o.g)}</b><span>${o.yrs}</span></button>`).join('');
  railRows.forEach((o, i) => { o.el = rail.children[i]; });
}
function placeRail(){
  const v = prefs.view;
  rail.hidden = v !== 'tree' || railRows.length < 2; genHead.hidden = v !== 'ped';
  if (v === 'tree' && !rail.hidden){
    const {h} = viewSize(), gap = ROWH * cam.k, every = Math.max(1, Math.ceil(24 / gap));
    rail.classList.toggle('slim', gap < 46);
    for (const o of railRows){ const y = cam.y + o.r * gap, on = o.r % every === 0 && y > 70 && y < h - 76; o.el.style.display = on ? '' : 'none'; if (on) o.el.style.transform = `translateY(${y.toFixed(1)}px) translateY(-50%)`; }
  } else if (v === 'ped' && pedState){
    const cw = PED.col * kxOf(cam.k);
    genHead.classList.toggle('slim', cw < 130);
    [...genHead.children].forEach((el, g) => { el.style.width = cw + 'px'; el.style.transform = `translateX(${cam.x + g * cw}px)`; });
  }
}
rail.addEventListener('click', e => {
  const b = e.target.closest('[data-row]'); if (!b || dragDist > 5) return;
  const row = treeRows.get(+b.dataset.row), {w} = viewSize(), x = (w / 2 - cam.x) / cam.k;
  const c = row.reduce((m, c) => Math.abs(c.x - x) < Math.abs(m.x - x) ? c : m);
  animateCam(camFor(c.x, c.y, Math.max(cam.k, .7)));
});
genHead.addEventListener('click', e => {
  const b = e.target.closest('[data-g]'); if (!b || dragDist > 5) return;
  animateCam({x: 20 - b.dataset.g * PED.col * kxOf(cam.k), y: cam.y, k: cam.k});
});

/* ---------- ancestor slots: shared by the fan chart and the pedigree ---------- */
const SLOT_CAP = 30000;
// Every known position in the pedigree, one generation at a time. Someone who is an ancestor
// twice has two slots. n is the Ahnentafel number: father 2n, mother 2n + 1.
function slotTree(root, G){
  const top = {pid: root, n: 1, g: 0, kid: null, fa: null, mo: null}, gens = [[top]];
  let count = 1;
  for (let g = 1; g <= G; g++){
    const next = [];
    for (const s of gens[g - 1]){
      const f = parentFamily(P(s.pid)); if (!f) continue;
      if (f.husb) next.push(s.fa = {pid: f.husb, n: 2 * s.n, g, kid: s, fa: null, mo: null});
      if (f.wife) next.push(s.mo = {pid: f.wife, n: 2 * s.n + 1, g, kid: s, fa: null, mo: null});
    }
    count += next.length;
    if (!next.length) break;
    if (count > SLOT_CAP){ for (const s of gens[g - 1]) s.fa = s.mo = null; break; }
    gens.push(next);
  }
  return {top, gens};
}
const branchOf = s => { if (s.g === 0) return 0; if (s.g === 1) return s.n === 2 ? 1 : 3; while (s.g > 2) s = s.kid; return s.n - 3; };
const chainOf = s => { const out = []; for (; s; s = s.kid) out.push(s.pid); return out.reverse(); }; // root first

/* ---------- pedigree view ---------- */
// Ancestors in columns, one per generation. Each person is as tall as their known ancestry, and their
// name stays inside the visible part of their block, so the way back to the start is always on screen.
const PED = {col: 190, row: 24, head: 44, max: 50};
let pedState = null;
function renderPed(opts = {}){
  const {top, gens} = slotTree(state.root, PED.max), times = new Map();
  for (const gen of gens) for (const s of gen) times.set(s.pid, (times.get(s.pid) || 0) + 1);
  for (let g = gens.length - 1; g >= 0; g--) for (const s of gens[g]){
    s.rows = (s.fa ? s.fa.rows : 0) + (s.mo ? s.mo.rows : 0) + (!s.fa !== !s.mo ? 1 : 0) || 1;
    s.deep = Math.max(s.g, s.fa ? s.fa.deep : 0, s.mo ? s.mo.deep : 0);
  }
  top.y = 0;
  for (const gen of gens) for (const s of gen){ if (s.fa) s.fa.y = s.y; if (s.mo) s.mo.y = s.y + (s.fa ? s.fa.rows : 1); }
  pedState = {top, gens, times, pids: new Set(times.keys())};
  lastBounds = {x1: 0, y1: 0, x2: gens.length * PED.col, y2: top.rows * PED.row};
  const base = genOf(state.root);
  genHead.innerHTML = gens.map((gen, g) => { const yrs = yearSpan(gen.map(s => s.pid)); return `<button data-g="${g}" title="${esc(genText(base + g))} · ${gen.length.toLocaleString()} of ${(2 ** g).toLocaleString()} known${yrs ? ' · born ' + yrs : ''}"><b>${genTag(base + g)}</b><span>${gen.length.toLocaleString()} of ${(2 ** g).toLocaleString()}</span><i>${yrs}</i></button>`; }).join('');
  $('#pedOut').textContent = `${(pedState.pids.size - 1).toLocaleString()} ancestors · ${gens.length} generations`;
  hoverSlot = null;
  renderLegend([...pedState.pids]);
  applyHL(); applyTT();
  if (opts.fit) animateCam(fitBounds(lastBounds));
  else if (opts.initial || opts.reroot || opts.refit){
    const s = slotOf(state.focus) || top, {w, h} = viewSize(), all = fitBounds(lastBounds), k = state.focus === state.root ? all.k : Math.max(all.k, .75); // everyone at first, or the selected person up close
    const at = k === all.k ? all : {x: 20, y: h / 2 - (s.mo && s.fa ? s.mo.y : s.y + s.rows / 2) * PED.row * k, k};
    const right = at.x + (s.g + 1) * PED.col * kxOf(k); if (right > w - 60) at.x -= right - w + 60;
    animateCam(at, 0);
  }
  flushCam();
}
function slotOf(pid){ if (!pedState || !pedState.pids.has(pid)) return null; for (const gen of pedState.gens) for (const s of gen) if (s.pid === pid) return s; return null; }
const pedFill = s => {
  const L = lens(), pct = Math.max(16, 38 - s.g * 1.5);
  if (L.keyOf) return `color-mix(in oklab,${L.color(P(s.pid)) || 'var(--u)'} 34%,var(--card))`;
  return s.g ? `color-mix(in oklab,var(--b${branchOf(s)}) ${s.n % 2 ? pct - 5 : pct}%,var(--card))` : 'color-mix(in oklab,var(--brand) 30%,var(--card))';
};
function drawPed(){
  const {w, h} = paintFrame(); if (!pedState) return;
  const k = cam.k, kx = kxOf(k), cw = PED.col * kx, rh = PED.row * k, X = g => cam.x + g * cw, Y = r => cam.y + r * rh;
  const ink = rc('var(--ink)'), muted = rc('var(--muted)'), line = new Set();
  const outline = [];
  if (pedState.selFor !== state.focus){ pedState.selFor = state.focus; pedState.sel = slotOf(state.focus); }
  for (let s = pedState.sel; s; s = s.kid) line.add(s);
  const hov = new Set(); for (let s = hoverSlot && hoverSlot.slot; s; s = s.kid) hov.add(s);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const stack = [pedState.top];
  while (stack.length){
    const s = stack.pop(), y1 = Y(s.y), y2 = Y(s.y + s.rows), x1 = X(s.g), bh = y2 - y1;
    if (y2 < 0 || y1 > h || x1 > w) continue;
    const fill = s.fill && s.fk === prefs.lens ? s.fill : (s.fk = prefs.lens, s.fill = pedFill(s));
    if (bh < 1.2 && s.deep > s.g){ // too thin to tell apart: one strip for the whole line
      ctx.globalAlpha = .8; ctx.fillStyle = rc(fill); ctx.fillRect(x1, y1, X(s.deep + 1) - x1, Math.max(.6, bh)); continue;
    }
    if (s.fa) stack.push(s.fa); if (s.mo) stack.push(s.mo);
    if (!s.fa !== !s.mo && rh > 11){
      const uy = Y(s.fa ? s.y + s.rows - 1 : s.y), ux = X(s.g + 1);
      if (ux < w && uy < h && uy + rh > 0){ ctx.globalAlpha = state.hl ? .3 : .75; ctx.fillStyle = muted; ctx.font = `italic 400 12px ${FF}`; ctx.fillText(s.fa ? 'mother unknown' : 'father unknown', ux + 10, uy + rh / 2); }
    }
    if (x1 + cw < 0) continue;
    const p = P(s.pid), sel = s.pid === state.focus, gap = bh > 5 ? 1 : 0;
    ctx.globalAlpha = sel ? 1 : nodeAlpha(s.pid);
    ctx.fillStyle = rc(sel ? 'var(--brand)' : fill);
    ctx.beginPath(); ctx.roundRect(x1 + 1, y1 + gap, cw - 2, Math.max(.8, bh - 2 * gap), Math.min(6, bh / 4)); ctx.fill();
    if (line.has(s) || hov.has(s)) outline.push([x1, y1, bh, gap]);
    if (bh < 11.5) continue;
    // the label sits in the middle of whatever part of the block is visible
    const top = Math.max(y1, PED.head), bot = Math.min(y2, h), room = bot - top; if (room < 11) continue;
    const tw = cw - 18, wk = Math.round(cw), tall = room >= 34, tx = x1 + 10;
    if (s.wk !== wk || s.tall !== tall){
      s.wk = wk; s.tall = tall;
      const mark = (pedState.times.get(s.pid) > 1 ? '↺ ' : '') + (quick.isStar(s.pid) ? '★ ' : ''), yrs = lifespan(p);
      if (tall) s.t = [mark + fitName(p, `600 13px ${FF}`, tw - (mark ? 16 : 0)), fitText(yrs, `400 12px ${FF}`, tw)];
      else {
        const nm = mark + fitName(p, `600 12px ${FF}`, tw - (mark ? 16 : 0)); mctx.font = `600 12px ${FF}`;
        const nw = mctx.measureText(nm).width, y = byYear(p); s.nw = nw; s.t = [nm, y && tw - nw > 38 ? String(y) : ''];
      }
    }
    const cy = (top + bot) / 2;
    ctx.fillStyle = sel ? '#fff' : ink; ctx.font = `600 ${tall ? 13 : 12}px ${FF}`; ctx.fillText(s.t[0], tx, tall ? cy - 8 : cy + .5);
    if (s.t[1]){ ctx.fillStyle = sel ? 'rgb(255 255 255 / .8)' : muted; ctx.font = `400 ${tall ? 12 : 11.5}px ${FF}`; tall ? ctx.fillText(s.t[1], tx, cy + 9) : ctx.fillText(s.t[1], tx + s.nw + 6, cy + .5); }
  }
  drawPedMeets(X, Y, w, h);
  ctx.globalAlpha = 1; ctx.strokeStyle = rc('var(--brand-ink)'); ctx.lineWidth = 2;
  for (const [x, y, bh, gap] of outline){ ctx.beginPath(); ctx.roundRect(x + 2, y + gap + 1, cw - 4, Math.max(1, bh - 2 * gap - 2), Math.min(5, bh / 4)); ctx.stroke(); }
}
function hitPed(px, py){
  if (!pedState || py < PED.head) return null;
  const g = Math.floor((px - cam.x) / (PED.col * kxOf(cam.k))), r = (py - cam.y) / (PED.row * cam.k);
  let s = g >= 0 && r >= 0 && r < pedState.top.rows ? pedState.top : null;
  while (s && s.g < g) s = [s.fa, s.mo].find(c => c && r >= c.y && r < c.y + c.rows) || null;
  if (!s) return null;
  return hoverSlot && hoverSlot.slot === s ? hoverSlot : {slot: s, pid: s.pid, n: s.n};
}
function pedVisible(pid){ // bring someone's column and block into view, moving as little as possible
  const s = slotOf(pid); if (!s) return;
  const {w, h} = viewSize(), kx = PED.col * kxOf(cam.k), rh = PED.row * cam.k, to = {...cam};
  const x1 = cam.x + s.g * kx, y1 = cam.y + s.y * rh, y2 = y1 + s.rows * rh;
  if (x1 < 10) to.x += 10 - x1; else if (x1 + kx > w - 60) to.x -= x1 + kx - w + 60;
  if (y2 < PED.head + 20 || y1 > h - 80) to.y += h / 2 - (y1 + y2) / 2;
  if (to.x !== cam.x || to.y !== cam.y) animateCam(to);
}
function pedSVG(){
  const {gens, times} = pedState, base = genOf(state.root); let out = '';
  gens.forEach((gen, g) => {
    const x = g * PED.col;
    out += `<text x="${x + 10}" y="-10" style="font:600 13px var(--sans);fill:var(--ink)">${genTag(base + g)} <tspan style="font-weight:400;fill:var(--muted)">${gen.length} of ${2 ** g}</tspan></text>`;
    for (const s of gen){
      const p = P(s.pid), y = s.y * PED.row, bh = s.rows * PED.row, sel = s.pid === state.focus;
      out += `<g opacity="${nodeAlpha(s.pid)}"><rect x="${x + 1}" y="${y + 1}" width="${PED.col - 2}" height="${bh - 2}" rx="5" style="fill:${sel ? 'var(--brand)' : pedFill(s)}"/><text x="${x + 10}" y="${y + bh / 2 + 4}" style="font:600 12px var(--sans);fill:${sel ? '#fff' : 'var(--ink)'}">${times.get(s.pid) > 1 ? '↺ ' : ''}${esc(fitName(p, `600 12px ${FF}`, PED.col - 62))}${byYear(p) ? ` <tspan style="font-weight:400;fill:${sel ? '#fff' : 'var(--muted)'}">${byYear(p)}</tspan>` : ''}</text></g>`;
    }
  });
  return out + meetSVG(pedMeets(g => g * PED.col, r => r * PED.row), p => p, .9);
}

/* ---------- fan view ---------- */
const mctx = document.createElement('canvas').getContext('2d');
function fitText(t, font, max){
  if (max <= 8 || !t) return '';
  mctx.font = font;
  if (mctx.measureText(t).width <= max) return t;
  let lo = 0, hi = t.length;
  while (lo < hi){ const mid = (lo + hi + 1) >> 1; if (mctx.measureText(t.slice(0, mid) + '…').width <= max) lo = mid; else hi = mid - 1; }
  return lo > 1 ? t.slice(0, lo).trimEnd() + '…' : '';
}
function fitName(p, font, max){
  mctx.font = font;
  const cands = [p.name, [p.given.split(' ')[0], p.surname].filter(Boolean).join(' '), p.given ? p.given[0] + '. ' + p.surname : '', p.surname || p.given];
  for (const c of cands) if (c && mctx.measureText(c).width <= max) return c;
  return fitText(cands[1] || p.name, font, max);
}
const polar = (r, t) => [+(r * Math.sin(t)).toFixed(2), +(-r * Math.cos(t)).toFixed(2)];
function ringPath(r1, r2, t1, t2){
  const big = t2 - t1 > Math.PI ? 1 : 0;
  const [x1, y1] = polar(r2, t1), [x2, y2] = polar(r2, t2), [x3, y3] = polar(r1, t2), [x4, y4] = polar(r1, t1);
  return `M${x1},${y1}A${r2},${r2} 0 ${big} 1 ${x2},${y2}L${x3},${y3}A${r1},${r1} 0 ${big} 0 ${x4},${y4}Z`;
}
const FAN_W = [0, 84, 84, 84, 140, 134, 120, 106, 94], FAN_MAX = 20;
const fanW = g => FAN_W[g] || 88;
const FF = 'Figtree, system-ui, sans-serif';
function fitFs(t, weight, max, min, w){
  if (!t) return max;
  mctx.font = `${weight} ${max}px ${FF}`;
  const m = mctx.measureText(t).width;
  return m <= w ? max : Math.max(min, Math.floor(max * w / m * 10) / 10);
}
function fitGiven(t, font, max){
  mctx.font = font;
  if (mctx.measureText(t).width <= max) return t;
  const parts = t.split(/\s+/);
  if (parts.length > 1){
    const short = parts[0] + ' ' + parts.slice(1).map(x => x[0] + '.').join(' ');
    if (mctx.measureText(short).width <= max) return short;
    if (mctx.measureText(parts[0]).width <= max) return parts[0];
  }
  return fitText(t, font, max);
}
function relation(n){
  const g = Math.floor(Math.log2(n) + 1e-9), male = n % 2 === 0;
  const base = male ? 'father' : 'mother';
  let label = g === 1 ? base : g === 2 ? 'grand' + base : g === 3 ? 'great-grand' + base : `${g - 2}× great-grand${base}`;
  label = label[0].toUpperCase() + label.slice(1);
  if (g >= 2) label += (Math.floor(n / 2 ** (g - 1)) & 1) ? ' · maternal' : ' · paternal';
  return label;
}
// Where every segment sits: {n, g, pid, t1, t2}, plus empty ones (pid null) beside a known person.
// Even: every position gets the same angle. Fitted: angle follows how much ancestry is known, which
// keeps generation 10 and beyond readable because unknown lines take no room.
function fanSegs(focus, G, a0, span, fitted, deco){
  const segs = [];
  if (deco){
    for (let g = 1; g <= G; g++){ const da = span / 2 ** g; for (let i = 0; i < 2 ** g; i++){ const n = 2 ** g + i, on = deco(n, g); if (on || g === 1 || deco(n >> 1, g - 1)) segs.push({n, g, pid: on ? 1 : null, t1: a0 + i * da, t2: a0 + (i + 1) * da}); } }
    return segs;
  }
  const {top, gens} = slotTree(focus, G);
  for (let g = gens.length - 1; g >= 0; g--) for (const s of gens[g]){
    const a = s.fa ? s.fa.w : 0, b = s.mo ? s.mo.w : 0;
    s.lone = !s.fa !== !s.mo; s.w = Math.max(1, a + b + (s.lone ? .5 : 0));
  }
  top.t1 = a0; top.t2 = a0 + span;
  for (const gen of gens) for (const s of gen){
    if (s.g === G) continue;
    const known = s.fa || s.mo, mid = !fitted || !known ? (s.t1 + s.t2) / 2 : s.t1 + (s.t2 - s.t1) * (s.fa ? s.fa.w : .5) / ((s.fa ? s.fa.w : .5) + (s.mo ? s.mo.w : .5));
    if (fitted && !known) continue;
    [[s.fa, s.t1, mid, 2 * s.n], [s.mo, mid, s.t2, 2 * s.n + 1]].forEach(([c, t1, t2, n]) => {
      if (c){ c.t1 = t1; c.t2 = t2; segs.push(c); } else segs.push({n, g: s.g + 1, pid: null, t1, t2, kid: s});
    });
  }
  return segs;
}
/* The lower half: descendants, eldest on the left. Each gets as much room as the last generation below them needs.
   k: 'd1', 'd2'… (ancestors go by number), kid of: up; col: which branch, counted from where the family first divides */
let fanUpOf = new Map(); // segment → the one it hangs from
function descSegs(root, G){
  const top = {pid: root, g: 0, kids: [], col: 0}, all = []; let gen = [top];
  for (let g = 1; g <= G && gen.length && all.length < 20000; g++){
    const next = []; for (const s of gen){ const seen = new Set(); childrenOf(P(s.pid)).forEach(c => { if (seen.has(c.id)) return; seen.add(c.id); for (let u = s; u; u = u.up) if (u.pid === c.id) return; const o = {pid: c.id, g, kids: [], up: s, n: 'd' + (all.length + 1), down: true}; s.kids.push(o); all.push(o); next.push(o); }); }
    gen = next;
  }
  for (const s of all) s.col = s.up.col || (s.up.kids.length > 1 ? s.up.kids.indexOf(s) % 4 + 1 : 0);
  for (const s of [...all].reverse().concat(top)) s.w = Math.max(1, s.kids.reduce((a, c) => a + c.w, 0));
  return {top, all};
}
function placeDesc({top, all}, span){
  top.t1 = Math.PI - span / 2; top.t2 = Math.PI + span / 2;
  for (const s of [top, ...all]){ let t = s.t2; for (const c of s.kids){ c.t2 = t; t -= (s.t2 - s.t1) * c.w / s.w; c.t1 = t; } }
  return all;
}
// both halves share the circle by how much there is to show, with a gap on either side
function fanShare(root, G, down){
  const up = G ? slotTree(root, G).gens.flat().filter(s => !s.fa && !s.mo).length : 0, w = down.top.w, none = !G || !hasParents(P(root));
  const d = G ? clamp(344 * w / (w + (none ? 0 : up)), 64, none ? 254 : 230) : 344; return {up: G ? 344 - d : 0, down: d};
}
function fanSVG(focus, G, spanDeg, deco, fitted, Gd = 0){
  const desc = Gd ? descSegs(focus, Gd) : null, share = desc && desc.all.length ? fanShare(focus, G, desc) : null; if (share) spanDeg = share.up;
  const span = spanDeg * Math.PI / 180, a0 = -span / 2, dspan = share ? share.down * Math.PI / 180 : 0;
  const upper = fanSegs(focus, G, a0, span, fitted, deco), lower = share ? placeDesc(desc, dspan) : []; if (!deco) fanUpOf = new Map(lower.map(s => [s.n, s.up.n || '1']));
  const R = [62]; for (let g = 1; g <= Math.max(G, Gd); g++) R[g] = R[g - 1] + fanW(g);
  const towns = !deco && placesOn(); let defs = '', out = ''; const spots = [], pids = new Set(focus ? [focus] : []), L = deco ? null : lens();
  for (const s of [...upper, ...lower]){
    const {n, g, pid, t1, t2} = s, r1 = R[g - 1], r2 = R[g], rm = (r1 + r2) / 2, da = t2 - t1;
    if (da * r2 < 1.6) continue; // too thin to see or click
    spots.push([rm * Math.sin((t1 + t2) / 2), -rm * Math.cos((t1 + t2) / 2), Math.max(r2 - r1, Math.min(da, Math.PI) * r2) / 2 + 12]);
    if (!pid){ out += `<path class="fempty" d="${ringPath(r1, r2, t1, t2)}"/>`; continue; }
    const branch = deco ? (g === 1 ? (n === 2 ? 1 : 3) : (n >> (g - 2)) - 3) : s.down ? s.col : branchOf(s);
    const pct = Math.max(18, 100 - (g - 1) * 12), dark = pct >= 64;
    if (deco){ out += `<g class="fseg"><path class="f" d="${ringPath(r1, r2, t1, t2)}" style="fill:color-mix(in oklab,var(--b${branch}) ${pct}%,var(--fanbase))"/></g>`; continue; }
    const p = P(pid), lc = L.color(p);
    const fill = lc ? `fill:color-mix(in oklab,${lc} ${Math.max(30, pct)}%,var(--fanbase))` : L.keyOf ? `fill:color-mix(in oklab,var(--u) 22%,var(--fanbase))` : `fill:color-mix(in oklab,var(--${branch ? 'b' + branch : 'line'}) ${pct}%,var(--fanbase))`;
    let label = ''; pids.add(pid);
    const tm = (t1 + t2) / 2, yrs = lifespan(p), sur = surnameOf(p), giv = p.given || (sur ? '' : p.name), town = towns ? townText(p) : '';
    if (g <= 3 && da * rm > 74){
      const flip = Math.abs(((tm + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) > Math.PI / 2;
      const fs = [0, 14.5, 13.5, 12.5][g], big = da > Math.PI ? 1 : 0;
      const lines = [[giv, 500, 1], [sur, 700, 1], [yrs, 500, .86], [town, 500, .86]].filter(l => l[0]);
      const ls = fs + 2.5, nl = lines.length;
      lines.forEach(([t, w, k], i) => {
        const off = ((nl - 1) / 2 - i) * ls, c = flip ? rm - off : rm + off;
        const r = +(flip ? c + fs * .35 : c - fs * .35).toFixed(2);
        const [ax, ay] = polar(r, flip ? t2 : t1), [bx, by] = polar(r, flip ? t1 : t2);
        defs += `<path id="fa${n}_${i}" d="M${ax},${ay}A${r},${r} 0 ${big} ${flip ? 0 : 1} ${bx},${by}"/>`;
        const maxW = da * r - 12;
        let f = fs * k;
        if (w === 700) f = fitFs(t, 700, f, f * .72, maxW);
        const txt = w === 500 && k === 1 ? fitGiven(t, `500 ${f}px ${FF}`, maxW) : fitText(t, `${w} ${f}px ${FF}`, maxW);
        if (txt) label += `<text style="font-size:${f.toFixed(1)}px;font-weight:${w}"${k < 1 ? ' class="y"' : ''}><textPath href="#fa${n}_${i}" startOffset="50%" text-anchor="middle">${esc(txt)}</textPath></text>`;
      });
    } else {
      const room = da * rm, len = fanW(g) - 14, deg = tm * 180 / Math.PI - 90, flip = Math.sin(tm) < 0;
      const rot = `rotate(${deg.toFixed(2)})` + (flip ? ` rotate(180 ${rm} 0)` : '');
      let lines = [], fs = 0;
      if (town && room >= 54){ fs = Math.min(12.5, room / 4.6); lines = [[giv, 500, 1], [sur, 700, 1], [yrs, 500, .86], [town, 500, .86]]; }
      else if (room >= 40){ fs = Math.min(12.5, room / 3.5); lines = [[giv, 500, 1], [sur, 700, 1], [town || yrs, 500, .86]]; }
      else if (room >= 25){ fs = Math.min(12, room / 2.3); lines = [[sur, 700, 1], [giv, 500, .9]]; }
      else if (room >= 8){ fs = Math.min(11.5, room * .78); lines = [[sur || giv, 700, 1]]; }
      lines = lines.filter(l => l[0]);
      const ls = fs * 1.15, nl = lines.length;
      label = lines.map(([t, w, k], i) => {
        let f = fs * k;
        if (w === 700) f = fitFs(t, 700, f, f * .72, len);
        const txt = w === 500 && k === 1 ? fitGiven(t, `500 ${f}px ${FF}`, len) : fitText(t, `${w} ${f}px ${FF}`, len);
        const y = (i - (nl - 1) / 2) * ls + fs * .35;
        return txt ? `<text transform="${rot}" text-anchor="middle" x="${rm}" y="${y.toFixed(1)}" style="font-size:${f.toFixed(1)}px;font-weight:${w}"${k < 1 ? ' class="y"' : ''}>${esc(txt)}</text>` : '';
      }).join('');
    }
    // a tick on the outer rim: this line goes further back than the chart shows
    const more = (s.down ? g === Gd && hasChildren(p) : g === G && hasParents(p)) ? `<path class="fmore" d="${ringPath(r2 + 3, r2 + 7, t1 + Math.min(da * .2, 3 / r2), t2 - Math.min(da * .2, 3 / r2))}"/>` : '';
    out += `<g class="fseg${dark ? ' dk' : ''}" data-pid="${esc(pid)}" data-n="${n}"><path class="f" d="${ringPath(r1, r2, t1, t2)}" style="${fill}"/>${town ? `<path class="fpl${town[0] === '~' ? ' guess' : ''}" d="${ringPath(r2 - 8, r2 - 1, t1 + Math.min(da / 4, 1 / r2), t2 - Math.min(da / 4, 1 / r2))}" style="fill:${placeCol(p)}"/>` : ''}${label}${more}</g>`;
  }
  if (deco) out += `<g class="fcenter"><circle r="${R[0]}"/></g>`;
  else {
    const p = P(focus);
    const sur = surnameOf(p), giv = p.given || (sur ? '' : p.name);
    // surname: shrink first; if still too wide, break a double name over two lines
    let sl = sur ? [sur] : [], sfs = 17;
    if (sur){
      mctx.font = `600 17px Fraunces, Georgia`;
      sfs = Math.max(11, Math.min(17, 17 * 108 / mctx.measureText(sur).width));
      if (sfs < 13.5 && /[\s-]/.test(sur)){
        const cut = sur.search(/[\s-][^\s-]*$/);
        sl = [sur.slice(0, cut + (sur[cut] === '-' ? 1 : 0)).trim(), sur.slice(cut + 1).trim()];
        mctx.font = `600 15px Fraunces, Georgia`;
        sfs = Math.max(11, Math.min(15, 15 * 104 / Math.max(...sl.map(x => mctx.measureText(x).width))));
      }
      sl = sl.map(x => fitText(x, `600 ${sfs}px Fraunces, Georgia`, 110));
    }
    const gv = giv ? fitGiven(giv, `500 13px ${FF}`, 100) : '';
    const rows = [...(gv ? [[gv, `font:500 13px ${FF};opacity:.9`, 15]] : []), ...sl.map(x => [x, `font:600 ${sfs.toFixed(1)}px var(--serif)`, sfs + 2]), [fitText(lifespan(p), `500 12px ${FF}`, 100), 'font-size:12px;opacity:.8', 16]];
    const total = rows.reduce((a, r) => a + r[2], 0);
    let y = -total / 2;
    out += `<g class="fseg fcenter" data-pid="${esc(focus)}" data-n="1"><circle r="${R[0]}"/>` +
      rows.map(([t, st, h]) => { y += h; return `<text text-anchor="middle" x="0" y="${(y - 4).toFixed(1)}" style="${st}">${esc(t)}</text>`; }).join('') + '</g>';
    out = out.replace(/<g class="fseg fcenter"/, () => fanMeets(focus, upper, R) + '<g class="fseg fcenter"');
  }
  // how far a sector reaches to the side and past the middle
  const side = (h, r) => h >= Math.PI / 2 ? r : r * Math.sin(h), past = (h, r) => Math.max(R[0], h > Math.PI / 2 ? -r * Math.cos(h) : 0), hu = span / 2, hd = dspan / 2, ru = R[G], rd = dspan ? R[Math.max(...lower.map(s => s.g))] : R[0];
  const xr = Math.max(R[0], side(hu, ru), dspan ? side(hd, rd) : 0);
  const grid = !deco && prefs.fanGrid ? fanGrid(focus, R, G, dspan ? Math.max(...lower.map(s => s.g)) : 0, span, dspan) : {back: '', front: ''};
  return {html: `<g><defs>${defs}</defs>${grid.back}</g>${out}${grid.front}`, pids, spots, both: !!share, bounds: {x1: -xr, x2: xr, y1: -Math.max(ru, dspan ? past(hd, rd) : 0), y2: Math.max(past(hu, ru), dspan ? rd : 0)}};
}
// years of birth of everyone n generations up (n > 0) or down (n < 0)
function yearsAt(id, n){ const m = memo('yearsAt:' + id, () => { const o = new Map(), add = (g, pid) => (o.get(g) || o.set(g, []).get(g)).push(pid); for (const [pid, v] of ancestorsDist(id)) add(v.d, pid); for (const [pid, d] of descDist(id)) if (d) add(-d, pid); return new Map([...o].map(([g, l]) => [g, yearSpan(l)])); }); return m.get(n) || ''; }
const genMark = (x, y, n, wide = true) => { const t = genTag(genOf(state.root) + n), yr = wide ? yearsAt(state.root, n) : ''; return `<g class="flab" data-n="${n}" data-at="${f1(x)} ${f1(y)}" transform="translate(${f1(x)} ${f1(y)})">${yr ? `<g class="full"><rect x="-38" y="-17" width="76" height="34" rx="8"/><text y="-2" text-anchor="middle">${t}</text><text class="y" y="11.5" text-anchor="middle">${yr}</text></g>` : ''}<g class="slim"${yr ? ' style="display:none"' : ''}><rect x="-17" y="-10" width="34" height="20" rx="8"/><text y="4.5" text-anchor="middle">${t}</text></g></g>`; };
// the labels stay readable when zoomed out: never smaller than on a button, without years below k .7, and only as many as fit side by side
let marksAt = null;
function sizeMarks(k = cam.k){
  if (marksAt === k) return; marksAt = k; const z = Math.max(1, 1 / k); let last = null, up = null;
  for (const el of [...fanLayer.querySelectorAll('.flab')].sort((a, b) => (b.dataset.n > 0) - (a.dataset.n > 0) || Math.abs(b.dataset.n) - Math.abs(a.dataset.n))){
    const [x, y] = el.dataset.at.split(' ').map(Number), full = el.querySelector('.full'), years = !!full && k >= .7, w = (years ? 80 : 38) * z, h = (years ? 38 : 24) * z; if (up !== el.dataset.n > 0){ up = el.dataset.n > 0; last = null; }
    const on = !last || Math.abs(x - last[0]) >= (w + last[2]) / 2 || Math.abs(y - last[1]) >= (h + last[3]) / 2; el.style.display = on ? '' : 'none'; if (!on) continue;
    last = [x, y, w, h]; el.setAttribute('transform', `translate(${x} ${y})${z > 1 ? ` scale(${z.toFixed(3)})` : ''}`); if (full){ full.style.display = years ? '' : 'none'; full.nextSibling.style.display = years ? 'none' : ''; }
  }
}
/* Generations as rings all the way round, also where nobody is known. They lie behind the people and change neither the chart nor its size */
function fanGrid(root, R, G, Gd, span, dspan){
  // an open fan ends on both sides in one straight line, EDGE below its own edge; where the two lines meet, the rings close
  const EDGE = 60, top = Math.max(G, Gd), open = !dspan && span < 2 * Math.PI - .01, h0 = span / 2, meet = open && h0 > Math.PI / 2 + .01 ? EDGE / Math.sin(Math.PI - h0) : 0, end = r => open && r > meet ? h0 + Math.asin(Math.min(1, EDGE / r)) : Math.PI, full = r => end(r) >= Math.PI - 1e-6;
  const ring = r => ringPath(0, r, -Math.PI, 0).replace(/L.*/, '') + `A${r},${r} 0 0 1 ${polar(r, Math.PI)}Z`, corner = polar(meet, Math.PI);
  const arc = r => full(r) ? ring(r) : `M${polar(r, -end(r))}A${r},${r} 0 ${end(r) > Math.PI / 2 ? 1 : 0} 1 ${polar(r, end(r))}`;
  let back = '', front = ''; const gap = (2 * Math.PI - span - dspan) / 4; // half of the gap on either side, when there are two halves
  for (let g = 1; g <= top; g++){
    const r1 = R[g - 1], r2 = R[g], d = full(r2) ? ring(r2) + ring(r1) : full(r1) ? `${arc(r2)}L${corner}Z${ring(r1)}` : `${arc(r2)}L${polar(r1, end(r1))}A${r1},${r1} 0 ${end(r1) > Math.PI / 2 ? 1 : 0} 0 ${polar(r1, -end(r1))}Z`;
    back += `<path class="fband${g % 2 ? ' odd' : ''}" fill-rule="evenodd" d="${d}"/><path class="fring" d="${arc(r2)}"/>`;
  }
  if (open && top) for (const z of [-1, 1]) back += `<path class="fring fend" d="M${full(R[0]) ? corner : polar(R[0], z * end(R[0]))}L${polar(R[top], z * end(R[top]))}"/>`;
  const put = (g, n, t, room) => { const [x, y] = polar((R[g - 1] + R[g]) / 2, t); front += genMark(x, y, n, room > 60); };
  for (let g = 1; g <= G; g++){ const rm = (R[g - 1] + R[g]) / 2, room = dspan ? 2 * gap * rm : (2 * Math.PI - span) * rm; put(g, g, dspan ? -span / 2 - gap : room < 90 ? -Math.PI : -span / 2 - Math.asin(EDGE / 2 / rm), room); }
  for (let g = 1; g <= Gd; g++) put(g, -g, span / 2 + gap, 2 * gap * (R[g - 1] + R[g]) / 2);
  return {back, front};
}
let fanPids = new Set(), fanSpots = [];
// segments outside the window are switched off, so a big fan pans smoothly when zoomed in
function cullFan(){
  sizeMarks();
  const [x1, y1, x2, y2] = worldView(60);
  for (const s of fanSpots){
    const on = s[0] + s[2] > x1 && s[0] - s[2] < x2 && s[1] + s[2] > y1 && s[1] - s[2] < y2;
    if (on !== s.on){ s.on = on; s.el.style.display = on ? '' : 'none'; }
  }
}
// generations down to every descendant
let descMemo = null;
function descDist(root){
  if (descMemo?.D === D && descMemo.root === root) return descMemo.m;
  const m = new Map([[root, 0]]); let gen = [root]; for (let d = 1; gen.length; d++){ const next = []; for (const id of gen) for (const c of childrenOf(P(id))) if (!m.has(c.id)){ m.set(c.id, d); next.push(c.id); } gen = next; }
  descMemo = {D, root, m}; return m;
}
const fanDownMax = () => Math.min(FAN_MAX, Math.max(...descDist(state.root).values()));
const fanDownDepth = () => clamp(prefs.fanDown ?? 99, prefs.fanGens < 1 ? 1 : 0, fanDownMax()); // never both halves gone
const fanDepth = () => Math.max(fanDownMax() ? 0 : 1, Math.min(prefs.fanGens, FAN_MAX, reach(state.root).g || 1));
const fanFitted = () => prefs.fanFit ?? fanDepth() > 7;
function renderFan(opts = {}){
  if (shaped()) return renderLeaf(opts);
  const {html, bounds, pids, spots, both} = fanSVG(state.root, fanDepth(), prefs.fanSpan, null, fanFitted(), fanDownDepth()); $('#spanSeg').hidden = both;
  fanLayer.innerHTML = html; fanPids = pids; marksAt = null;
  spots.forEach((s, i) => { s.el = fanLayer.children[i + 1]; s.on = true; }); fanSpots = spots; // child 0 holds <defs> and whatever lies behind the people
  lastBounds = bounds;
  if (opts.initial || opts.refit || opts.reroot || opts.fit) animateCam(fitBounds(bounds, 1.2), opts.initial ? 0 : MOVE);
  renderLegend([...pids]);
  markFan(); applyHL(); applyTT();
}
// outline the selected ancestor and everyone between them and the centre
function markFan(n){
  if (shaped()) return markLeaf(n);
  const segs = new Map([...fanLayer.querySelectorAll('.fseg[data-pid]')].map(g => [g.dataset.n, g])), of = id => { for (const [k, g] of segs) if (g.dataset.pid === id) return k; }, next = k => k[0] === 'd' ? fanUpOf.get(k) : k === '1' ? null : String(k >> 1);
  for (const g of segs.values()) g.classList.remove('sel', 'lin');
  n = n ? String(n) : of(state.focus); let first = true;
  if (n === '1' && state.home !== state.root){ n = of(state.home); first = false; } // from an ancestor in the middle: the way down to the home person
  for (; n && n !== '1'; n = next(n), first = false) segs.get(n)?.classList.add(first ? 'sel' : 'lin');
}
fanLayer.addEventListener('click', e => {
  if (dragDist > 5) return;
  const g = e.target.closest('.fseg[data-pid]'); if (!g) return;
  hideTip();
  if (g.dataset.pid === state.focus){ setPanel(true); return; }
  select(g.dataset.pid, {slot: g.dataset.n});
});
fanLayer.addEventListener('dblclick', e => { const g = e.target.closest('.fseg[data-pid]'); if (g && g.dataset.pid !== state.root) reroot(g.dataset.pid); });
fanLayer.addEventListener('pointermove', e => {
  if (drag && dragDist > 4) return;
  const g = e.target.closest('.fseg[data-pid]'), mt = e.target.closest('.mt'); if (mt){ const l = meetsOf(state.root).loops[mt.dataset.meetgo - 1]; showTip(e, `<b>${esc(meetTops(l))}</b><span>${l.tops.length > 1 ? 'the same couple' : 'the same person'}, reached by two lines that meet in ${esc(P(l.m.pid).name)}</span>`); return; }
  if (!g){ hideTip(); return; }
  showTip(e, personTip(P(g.dataset.pid), g.dataset.n[0] === 'd' ? descTip(g.dataset.pid) : +g.dataset.n > 1 ? relation(+g.dataset.n) : ''));
});
const descTip = id => { const p = P(id), mates = p.fams.map(f => spouseIn(F(f), id)).filter(Boolean).map(x => P(x).name); return cap(bloodKin(id, state.root)?.label || 'descendant') + (mates.length ? ` · with ${listJoin(mates.slice(0, 3))}` : ''); };
function hideTip(){ tip.hidden = true; }

/* ---------- details panel ---------- */
const rowHTML = (p, rel) => `<button class="pr s-${p.sex}" data-go="${esc(p.id)}">${avatar(p, 'sm')}<span class="t"><span class="n">${esc(p.name)}</span><span class="y">${esc(lifespan(p))}</span></span>${rel ? `<span class="rel">${esc(rel)}</span>` : ''}</button>`;
// everything that happened in someone's life, in order, including births and deaths around them
function lifeItems(p){
  const bd = p.birth?.date || p.birthAlt?.date, dd = p.death?.date || p.deathAlt?.date;
  const items = p.events.map((e, i) => ({...e, i}));
  const inLife = d => d && d.sort != null && (!bd || d.sort >= bd.sort) && (!dd || d.sort <= dd.sort + 10000);
  let i = 1000;
  for (const fid of p.fams){
    const f = F(fid), sp = spouseIn(f, p.id);
    for (const e of f.events) items.push({...e, with: sp, i: i++});
    for (const cid of f.children){
      const c = P(cid), d = c.birth?.date;
      if (inLife(d)) items.push({tag: '_CB', label: `Birth of ${word(c, 'son', 'daughter', 'child')}`, who: cid, date: d, place: c.birth.place, minor: true, i: i++});
    }
  }
  for (const [par, w] of [[fatherOf(p), 'father'], [motherOf(p), 'mother']]){
    const d = par?.death?.date;
    if (par && inLife(d) && par.death.tag === 'DEAT') items.push({tag: '_PD', label: `Death of ${w}`, who: par.id, date: d, place: par.death.place, minor: true, i: i++});
  }
  // undated events inherit the previous dated key so the original order is kept
  let last = -Infinity;
  for (const it of items.filter(x => !x.minor)){ if (it.date?.sort != null) last = it.date.sort; it.k = it.date?.sort ?? (it.tag === 'BIRT' ? -Infinity : last); }
  for (const it of items) if (it.k === undefined) it.k = it.date?.sort ?? Infinity;
  const rank = t => t === 'BIRT' ? 0 : (t === 'CHR' || t === 'BAPM') ? 1 : t === 'DEAT' ? 8 : (t === 'BURI' || t === 'CREM') ? 9 : 5;
  items.sort((a, b) => a.k - b.k || rank(a.tag) - rank(b.tag) || a.i - b.i);
  return items;
}
const srcsOf = p => [...new Set([...p.sources, ...p.gods.flatMap(g => g.sources), ...p.events.flatMap(e => e.sources), ...p.fams.flatMap(id => F(id).events.flatMap(e => e.sources))])];
const placeBtn = pl => `<button class="plc" data-place="${esc(placeKey(pl))}" title="Everyone in ${esc(shortPlace(pl))}">${esc(pl)}</button>`;
const srcBtn = (t, label) => `<button class="${label ? 'cite' : 'plc'}" data-src="${esc(D.cites.get(t)?.id || t)}" title="${esc(t)}">${esc(label || t)}</button>`;
function timeline(p){
  const bd = p.birth?.date || p.birthAlt?.date, items = lifeItems(p), srcs = srcsOf(p);
  return items.map(e => {
    const age = bd && e.date && e.tag !== 'BIRT' ? ageBetween(bd, e.date) : null;
    const who = e.who ? P(e.who) : e.with ? P(e.with) : null;
    const whoTxt = who ? `${e.with ? ' with ' : ' '}<button class="link" data-go="${esc(who.id)}">${esc(who.name)}</button>` : '';
    return `<li class="ev${e.minor ? ' minor' : ''}"><div class="when">${e.date ? esc(e.date.text) : ''}</div><div class="what">` +
      `<b>${esc(e.label)}</b>${e.value ? `<span class="val">: ${esc(e.value)}</span>` : ''}${whoTxt}` +
      `${age && age.y >= 0 ? `<span class="age">${age.approx ? 'c. ' : ''}age ${age.y}</span>` : ''}` +
      `${(e.sources || []).map(t => srcBtn(t, String(srcs.indexOf(t) + 1))).join('')}${e.docs?.length ? docBtn(p, e.docs) : ''}` +
      `${e.place ? `<div class="where">${placeBtn(e.place)}</div>` : ''}${e.cause ? `<div class="where">Cause: ${esc(e.cause)}</div>` : ''}` +
      `${e.note ? `<div class="note">${esc(e.note)}</div>` : ''}</div></li>`;
  }).join('');
}
const HINT_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-dasharray="3.2 3.4" aria-hidden="true"><path d="M12 21.5C7 16 5 13 5 9.5a7 7 0 0 1 14 0c0 3.5-2 6.5-7 12z"/><circle cx="12" cy="9.5" r="1.6" fill="currentColor" stroke="none"/></svg>'; // a dashed pin: near, not certain
function bornHTML(p){ // the birthplace, else the place that says most about it: marked by the icon, which says on pointing what it is
  const b = bestPlace(p); if (!b) return '';
  const g = gmapsURL(b.key);
  return `<div class="born"><button class="plc" data-place="${esc(b.key)}" ${b.sure ? `title="Everyone in ${esc(shortPlace(b.place))}">${esc(b.how)}` : `title="${esc(b.how)}" aria-label="${esc(b.how)}">${HINT_IC}${esc(b.place)}`}</button>${g ? ` <a href="${esc(g)}" target="_blank" rel="noopener noreferrer" title="Open ${esc(shortPlace(b.place))} in Google Maps">Google Maps</a>` : ''}</div>`;
}
function renderPanel(){
  const p = P(state.focus); if (!p) return;
  const bd = p.birth?.date || p.birthAlt?.date, dd = p.death?.date || p.deathAlt?.date;
  const age = ageBetween(bd, dd);
  const sub = [lifespan(p), age ? `${age.approx ? 'about ' : ''}${age.y} years` : ''].filter(Boolean).join(' · ');
  const aka = p.names.slice(1).map(n => n.full + (n.type ? ` (${n.type.toLowerCase()})` : '')).concat(p.nick ? [`“${p.nick}”`] : []);
  const starred = quick.isStar(p.id);
  let h = `<button class="btn icon star" data-star aria-pressed="${starred}" title="${starred ? 'Unstar' : 'Star'} (S)" aria-label="${starred ? 'Unstar' : 'Star'} ${esc(p.name)}">${STAR_IC}</button><div class="ph s-${p.sex}">${avatar(p, 'xl')}<div><h2>${esc(p.name)}</h2><div class="sub">${esc(sub)}</div>${bornHTML(p)}${aka.length ? `<div class="aka">also ${esc(aka.join(', '))}</div>` : ''}</div></div>`;
  if (state.root && state.focus !== state.root){
    const k = kinship(state.focus, state.root);
    if (k) h += `<div class="kin"><b>${esc(k.text[0].toUpperCase() + k.text.slice(1))}${k.side ? ` <span class="side">${esc(k.side)}</span>` : ''}</b>` +
      (k.path ? `<button class="link" data-showkin>Show the connection</button>` : '') + `<button class="link" data-relate>Compare with someone…</button></div>`;
  }
  h += `<p class="place">${esc(placeLine(p.id))}${homeSlots(state.home).by.get(p.id)?.slots.length > 1 ? ' · <button class="link" data-meetgo="' + meetNo(p.id) + '">Where these lines meet</button>' : ''}</p>`;
  const acts = `<button class="btn primary" data-profile="${esc(p.id)}" title="Open the full profile (P)">Open profile</button>` + (state.focus !== state.root ? `<button class="btn" data-reroot><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>Start from here</button>` : '') + (state.focus !== state.home ? `<button class="btn" data-home>Set as home person</button>` : '');
  h += `<div class="pact">${acts}</div>`;
  const story = storyOf(p);
  if (story) h += `<section class="psec story"><h3>Story</h3>${story}</section>`;
  const tl = timeline(p);
  if (tl) h += `<section class="psec"><h3>Life</h3><ol class="tl">${tl}</ol></section>`;
  // parents
  const par = [];
  for (const fc of p.famc){
    const f = F(fc.id), pre = fc.pedi && fc.pedi !== 'birth' ? fc.pedi[0].toUpperCase() + fc.pedi.slice(1) + ' ' : '';
    if (f.husb) par.push(rowHTML(P(f.husb), pre + (pre ? 'father' : 'Father')));
    if (f.wife) par.push(rowHTML(P(f.wife), pre + (pre ? 'mother' : 'Mother')));
  }
  if (par.length) h += `<section class="psec"><h3>Parents</h3>${par.join('')}</section>`;
  // siblings incl. half-siblings
  const full = siblingsOf(p), fullIds = new Set(full.map(s => s.id));
  const half = [];
  const pf = parentFamily(p);
  for (const par2 of [fatherOf(p), motherOf(p)]) if (par2) for (const fid of par2.fams){
    if (pf && fid === pf.id) continue;
    for (const cid of F(fid).children) if (cid !== p.id && !fullIds.has(cid) && !half.some(x => x.id === cid)) half.push(P(cid));
  }
  if (full.length || half.length){
    h += `<section class="psec"><h3>Siblings <span>${full.length + half.length}</span></h3>` +
      full.map(s => rowHTML(s, word(s, 'Brother', 'Sister', 'Sibling'))).join('') +
      half.map(s => rowHTML(s, word(s, 'Half-brother', 'Half-sister', 'Half-sibling'))).join('') + '</section>';
  }
  // families
  if (p.fams.length){
    h += `<section class="psec"><h3>${p.fams.length > 1 ? 'Partners & children' : 'Partner & children'}</h3>`;
    for (const fid of p.fams){
      const f = F(fid), sid = spouseIn(f, p.id), sp = sid && P(sid);
      const m = f.marriage;
      const meta = [m ? `Married${m.date ? ' ' + m.date.text : ''}${m.place ? ' in ' + shortPlace(m.place) : ''}` : '', f.divorced ? 'divorced' : ''].filter(Boolean).join(' · ');
      h += `<div class="fam">${meta ? `<div class="fh">${esc(meta)}</div>` : ''}` +
        (sp ? rowHTML(sp, (f.divorced ? 'Former ' : '') + (f.divorced ? word(sp, 'husband', 'wife', 'partner') : word(sp, 'Husband', 'Wife', 'Partner'))) : '<div class="fh">Unknown partner</div>') +
        (f.children.length ? `<div class="kids">${f.children.map(c => { const cp = P(c); return rowHTML(cp, word(cp, 'Son', 'Daughter', 'Child')); }).join('')}</div>` : '') + '</div>';
    }
    h += '</section>';
  }
  const notes = p.notes.concat(p.fams.flatMap(fid => F(fid).notes));
  if (notes.length) h += `<section class="psec notes"><h3>Notes</h3>${notes.map(n => `<p>${esc(n)}</p>`).join('')}</section>`;
  const srcs = srcsOf(p);
  if (srcs.length) h += `<section class="psec"><h3>Sources <span>${srcs.length}</span></h3><ol class="srcs">${srcs.map(s => `<li>${srcBtn(s)}</li>`).join('')}</ol></section>`;
  if (p.media.length){
    const shown = p.media.map(m => ({u: isImage(m) ? mediaURL(m.file) : null, t: m.title})).filter(m => m.u), miss = p.media.length - shown.length;
    h += `<section class="psec"><h3>Photos <span>${p.media.length}</span></h3>` +
      (shown.length ? `<div class="gal">${shown.map(s => `<img src="${esc(s.u)}" alt="${esc(s.t || '')}" title="${esc(s.t || '')}" loading="lazy">`).join('')}</div>` : '') + (miss ? picHint(miss) : '') + '</section>';
  }
  const docs = docsOf(p);
  if (docs.length) h += `<section class="psec"><h3>Documents <span>${docs.length}</span></h3>${docsHTML(p, docs)}</section>`;
  h += `<div class="pfoot">${esc(p.id.replace(/@/g, ''))}${p.uid ? ' · ' + esc(p.uid) : ''}</div>`;
  panelBody.innerHTML = h;
  panel.scrollTop = 0;
}
panel.addEventListener('click', e => {
  const go = e.target.closest('[data-go]');
  if (go){ goTo(go.dataset.go, {keepPanel: true}); return; }
  if (e.target.closest('[data-reroot]')){ reroot(state.focus); return; }
  if (e.target.closest('[data-home]')){ setHome(state.focus); return; }
  if (e.target.closest('[data-showkin]')){ const k = kinship(state.focus, state.root), p = P(state.focus); if (k && k.path) showPath(k.path, `${p.given || p.name} is ${k.text}`); return; }
  if (e.target.closest('[data-relate]')){ openRelate(state.root, state.focus); return; }
  if (e.target.closest('[data-star]')){ quick.toggle(state.focus); return; }
  zoomImage(e);
});
function zoomImage(e){
  const img = e.target.closest('.gal img');
  if (img){ const lb = document.createElement('div'); lb.className = 'lightbox'; lb.innerHTML = `<img src="${esc(img.src)}" alt="">`; lb.onclick = () => lb.remove(); document.body.appendChild(lb); }
}
function setPanel(open){
  prefs.panel = open; savePrefs();
  app.classList.toggle('no-panel', !open);
  $('#panelBtn').setAttribute('aria-pressed', open);
}
$('#panelClose').onclick = () => setPanel(false);
$('#panelBtn').onclick = () => setPanel(!prefs.panel);

/* ---------- navigation: back, overview and the trail ---------- */
// Every step (someone selected, a branch opened, another view…) leaves a snapshot to return to.
// Expansion sets are never changed in place, so a snapshot can simply keep a reference to them.
const nav = {id: '', list: [], i: -1, deep: 0};
const sameStep = (a, b) => a && a.view === b.view && a.root === b.root && a.focus === b.focus && a.exp === b.exp && a.hl === b.hl && samePage(a.page, b.page) && a.dlg === b.dlg && (a.tt == null) === (b.tt == null) && sameMap(a.map, b.map);
const sameMap = (a, b) => a === b || !!(a && b && a.sel === b.sel && a.yr === b.yr);
const snapNow = () => ({view: prefs.view, root: state.root, focus: state.focus, exp: state.exp, hl: state.hl, page: state.page, cam: camGoal(), dlg: dlg.open ? state.dlg || null : null, tt: state.tt?.year ?? null, map: mapOn() ? mapSpot() : null});
const keepSpot = () => { const s = nav.list[nav.i]; if (s){ s.cam = camGoal(); s.scroll = pageEl.scrollTop; if (s.tt != null && state.tt) s.tt = state.tt.year; if (s.map && mapOn()) s.map.cam = {...mp.cam}; } };
function resetNav(){
  syncPage();
  nav.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7); nav.list = D ? [snapNow()] : []; nav.i = nav.list.length - 1; nav.deep = 0;
  if (D) try { history.replaceState({kn: nav.id, i: 0}, '', hashFor()); } catch (e) {}
  drawTrail();
}
const hashFor = () => '#' + linkNow();
/* A link for everything one can look at: what is after the # says which view, page, dialog or place on the map.
   Letters, digits and hyphens only, and no names: people go by their record id, places and surnames by a short code. */
const code = t => { let h = 2166136261; for (const c of String(t)) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return h.toString(36); };
const uncode = (keys, c) => { for (const k of keys) if (code(k) === c) return k; };
const LISTS = {places: () => placeIndex().keys(), surnames: () => surnameIndex().keys(), sources: () => sourceIndex().keys()};
function linkNow(){
  const t = id => state.tok.get(id), g = state.page, [d, a, b] = dlg.open && state.dlg ? state.dlg.split('\n') : [];
  if (d === 'doc') return `doc-${t(a)}-${b}`;
  if (d === 'crest') return `crest-${t(a)}`;
  if (d) return d === 'related' ? `related-${t(a)}-and-${t(b)}` : d === 'lines' || d === 'list' ? `${d}-${t(state.root)}` : d;
  if (!g){ const y = prefs.view === 'film' ? (film.D === D ? film.year : null) : prefs.view === 'time' ? null : state.tt?.year; return `${prefs.view}-${t(state.focus)}${state.root === state.focus ? '' : `-from-${t(state.root)}`}${y > 0 ? `-y${Math.round(y)}` : ''}`; }
  if (g.k === 'day') return `day-${g.key}-${t(g.id)}`; if (g.k === 'dna') return `dna-${g.tab}-${t(g.id)}`; if (g.k === 'cal') return `cal-${g.key}`; if (g.k === 'clues') return `clues-${g.tab}`;
  const from = counting(g) ? `${g.wide ? '-wide' : ''}${hub() === state.home ? '' : `-from-${t(hub())}`}` : '';
  if (g.k === 'stats') return `stats${g.tab ? `-${g.tab}` : ''}${g.key !== 'overview' ? `-${g.key}` : ''}${from}`;
  if (g.k !== 'browse') return g.id ? `${g.k}-${t(g.id)}` : g.k; if (g.tab === 'start') return 'browse';
  if (g.film) return `map-film${from}`;
  if (g.tab === 'map'){ const sel = mp.sel?.items.length === 1 ? mp.sel.items[0].s.key : null, pid = mapPerson(g.key); return `map${pid ? `-p-${t(pid)}` : g.key?.startsWith('l:') ? `-l-${code(g.key.slice(2))}` : ''}${sel ? `-at-${code(sel)}` : ''}${mp.yr != null && !pid ? `-y${mp.yr}` : ''}${from}`; }
  return g.tab === 'find' ? 'people' : g.tab + (g.key != null && LISTS[g.tab] ? '-' + code(g.key) : '');
}
function readLink(h){ // the other way round; null if it means nothing in this file
  const id = t => state.untok.get(t), page = (k, more) => ({page: {k, ...more}}); let m;
  if (id(h)) return {focus: id(h)}; // links from before there were views in them
  if ((m = /^(tree|leaf|sky|rings|river|fan|time|ped|film)-(.+?)(?:-from-(.+?))?(?:-y(\d{1,4}))?$/.exec(h)) && id(m[2])) return {view: m[1], focus: id(m[2]), root: id(m[3]) || id(m[2]), year: m[4] ? +m[4] : null};
  if ((m = /^(person|chain|book|poster)-(.+)$/.exec(h)) && id(m[2])) return {...page(m[1], {id: id(m[2])}), ...m[1] === 'person' ? {focus: id(m[2])} : {}};
  if ((m = /^dna-(all|y|mt|x)-(.+)$/.exec(h)) && id(m[2])) return page('dna', {id: id(m[2]), tab: m[1]});
  if ((m = /^day-(\d{5,8})-(.+)$/.exec(h)) && id(m[2]) && lifeRange(P(id(m[2])))) return page('day', {id: id(m[2]), key: +m[1]});
  if ((m = /^cal-(\d+)$/.exec(h)) && m[1] >= 1 && m[1] <= 12) return page('cal', {key: +m[1]});
  if ((m = /^clues-(\w+)$/.exec(h)) && Object.hasOwn(CASES, m[1])) return page('clues', {tab: m[1]});
  if (h === 'notes' || h === 'meet') return page(h);
  if ((m = /^map-film(-wide)?(?:-from-(.+))?$/.exec(h))) return page('browse', {tab: 'map', key: null, film: true, id: id(m[2]) || state.home, wide: !!m[1]});
  if (m = /^map(?:-p-(.+?)|-l-([a-z0-9]+))?(-anc)?(?:-at-([a-z0-9]+))?(?:-y(\d{1,4}))?(-wide)?(?:-from-(.+))?$/.exec(h)){ // -anc: from older links, now the usual
    const pid = m[1] && id(m[1]), pl = m[2] && uncode(LISTS.places(), m[2]), at = m[4] && uncode(placeFix().spots.keys(), m[4]);
    return {...page('browse', {tab: 'map', key: pid ? 'p:' + pid : pl ? 'l:' + pl : null, ...pid ? {} : {id: id(m[7]) || state.home, wide: !!m[6]}}), map: {sel: at || '', yr: m[5] ? +m[5] : null}};
  }
  if (h === 'browse') return page('browse', {tab: 'start', key: null}); if (Object.hasOwn(PAGE_TABS, h) && h !== 'start') return page('browse', {tab: h, key: null});
  if (m = /^(places|surnames|sources)-([a-z0-9]+)$/.exec(h)){ const key = uncode(LISTS[m[1]](), m[2]); return page('browse', {tab: m[1], key: key ?? null}); }
  if (m = new RegExp(`^stats(?:-([1-4]|all))?(?:-(${Object.keys(ST_SECS).join('|')}))?(-wide)?(?:-from-(.+))?$`).exec(h)) return page('stats', {tab: m[1] === 'all' ? 'all' : +m[1] || 0, key: m[2] || 'overview', id: id(m[4]) || state.home, wide: !!m[3]});
  if (['checks', 'keys', 'share', 'export'].includes(h)) return {dlg: h};
  if ((m = /^(lines|list)-(.+)$/.exec(h)) && id(m[2])) return {dlg: m[1], root: id(m[2])};
  if ((m = /^doc-(.+)-([a-z0-9]+)$/.exec(h)) && id(m[1]) && docsOf(P(id(m[1]))).some(x => code(x.file) === m[2])) return {dlg: `doc\n${id(m[1])}\n${m[2]}`};
  if ((m = /^crest-(.+)$/.exec(h)) && id(m[1])) return {dlg: `crest\n${id(m[1])}`};
  if ((m = /^related-(.+)-and-(.+)$/.exec(h)) && id(m[1]) && id(m[2])) return {dlg: `related\n${id(m[1])}\n${id(m[2])}`};
  return null;
}
const DIALOGS = {checks: () => showChecks(), keys: () => showKeys(), share: () => openShare(), export: () => openExport(), lines: () => showLines(), list: () => showAncestors(), related: (a, b) => openRelate(a, b), doc: (a, b) => openDoc(a, b), crest: a => openCrest(a)};
const reopen = d => { const [k, a, b] = d.split('\n'); DIALOGS[k](a, b); };
const quietly = fn => { nav.deep++; try { return fn(); } finally { nav.deep--; } }; // moves around without leaving a step
function followLink(l, start){ // start: this is where the history begins
  if (!start) keepSpot();
  quietly(() => {
    if (dlg.open) dlg.close(); state.page = null;
    if (l.view && l.view !== prefs.view) setView(l.view);
    if (l.root && l.root !== state.root) reroot(l.root); if (l.focus && l.focus !== state.focus) goTo(l.focus, {chart: true});
    if (l.view && l.view !== 'time'){ if (l.view === 'film'){ if (l.year) filmYear(l.year); } else if (l.year){ state.tt = {year: l.year}; setTT(true); } else if (state.tt) setTT(false); }
    state.page = l.page || null; syncPage(); if (l.map) mapRestore({...l.map}); if (l.dlg) reopen(l.dlg);
  });
  saveSpot(); if (start){ resetNav(); return; }
  nav.list.length = ++nav.i; nav.list.push(snapNow()); try { history.replaceState({kn: nav.id, i: nav.i}, '', hashFor()); } catch (e) {} drawTrail();
}
function relink(){ if (!D || nav.i < 0) return; try { history.replaceState({kn: nav.id, i: nav.i}, '', hashFor()); } catch (e) {} } // same step, but the link should say more
// run something that moves around, as one step that Back can undo
function step(fn, always){
  if (nav.deep++ === 0 && nav.i >= 0) keepSpot();
  try { return fn(); }
  finally {
    if (--nav.deep === 0 && D){
      syncPage(); const s = snapNow();
      if (always || !sameStep(nav.list[nav.i], s)){
        nav.list.length = ++nav.i; nav.list.push(s);
        if (nav.i >= 200) nav.list[nav.i - 200] = null;
        try { history.pushState({kn: nav.id, i: nav.i}, '', hashFor()); } catch (e) {}
      }
      saveSpot(); drawTrail(); if (dive.on && !diveFits()) endDive(true);
    }
  }
}
// what each file's views looked like: open branches, and where each chart was
let viewMem = {cams: {}}, viewTimer = 0;
function camSpot(){ const {w, h} = viewSize(); return {x: (w / 2 - cam.x) / kxOf(cam.k), y: (h / 2 - cam.y) / cam.k, k: cam.k, ax: cam.ax, root: state.root, focus: state.focus}; }
function rememberView(){
  clearTimeout(viewTimer); viewTimer = 0; if (!D || !state.fileKey) return;
  if (!camTo && !onFan()) viewMem.cams[prefs.view] = camSpot();
  if (film.D === D) viewMem.year = film.on ? null : film.year;
  const who = {}; for (const id of [state.home, state.root, state.focus, ...quick.stars()]) who[id] = P(id).name;
  ls.set('kindred.view.' + state.fileKey, {...viewMem, root: state.root, exp: {up: [...state.exp.up], down: [...state.exp.down], sib: [...state.exp.sib]}, who});
}
const rememberSoon = () => { if (!viewTimer && D) viewTimer = setTimeout(rememberView, 500); };
addEventListener('pagehide', rememberView);
function restoreCam(){ // only if the chart still starts from the same person, with the same one selected
  const c = viewMem.cams[prefs.view]; if (!c || c.root !== state.root || c.focus !== state.focus || onFan()) return;
  stopCam(); if (c.ax) cam.ax = c.ax; Object.assign(cam, camFor(c.x, c.y, clampK(c.k))); flushCam();
}
// a newer copy of a file with the same name carries on where the last one was, as far as the people are the same
function recallFile(){
  const files = ls.get('kindred.files', []), old = files.find(f => f.name === state.fileName && f.key !== state.fileKey), at = k => 'kindred.' + k + '.';
  let v = ls.get(at('view') + state.fileKey, null);
  if (!v && old && !files.some(f => f.key === state.fileKey)){
    v = ls.get(at('view') + old.key, null); const same = id => id && v?.who?.[id] && P(id)?.name === v.who[id];
    for (const k of ['home', 'root', 'focus']){ const id = ls.get(at(k) + old.key, null); if (same(id)) ls.set(at(k) + state.fileKey, id); }
    const stars = ls.get(at('stars') + old.key, []).filter(same); if (stars.length) ls.set(at('stars') + state.fileKey, stars);
    if (v && !same(v.root)) v = null;
  }
  const keep = [{name: state.fileName, key: state.fileKey}, ...files.filter(f => f.key !== state.fileKey)];
  for (const f of keep.splice(12)) try { localStorage.removeItem(at('view') + f.key); } catch (e) {}
  ls.set('kindred.files', keep);
  viewMem = {cams: v?.cams || {}, year: v?.year ?? null, map: v?.map || null}; return v;
}
function saveSpot(){ ls.set('kindred.focus.' + state.fileKey, state.focus); ls.set('kindred.root.' + state.fileKey, state.root); }
function restoreStep(i){
  const s = nav.list[i]; if (!s || i === nav.i || !D) return;
  if (nav.i >= 0) keepSpot();
  const same = s.view === prefs.view && s.root === state.root && s.exp === state.exp, onPage = samePage(s.page, state.page);
  nav.i = i; 
  if (s.view !== prefs.view){ prefs.view = s.view; savePrefs(); hideTip(); clearLayers(); }
  state.root = s.root; state.focus = s.focus; state.exp = s.exp; state.hl = s.hl; state.page = s.page;
  if (counting(s.page) && !!prefs.kinWide !== !!s.page.wide){ prefs.kinWide = !!s.page.wide; savePrefs(); }
  render({instant: true});
  animateCam(s.cam, same ? MOVE : 0);
  renderPanel(); saveSpot(); syncPage(s.scroll);
  quietly(() => {
    if ((s.tt ?? null) !== (state.tt?.year ?? null)){ state.tt = s.tt == null ? null : {year: s.tt}; setTT(s.tt != null); }
    if (s.map && mapOn()) mapRestore(s.map, onPage ? MOVE : 0);
    if (s.dlg && !(dlg.open && state.dlg === s.dlg)) reopen(s.dlg); else if (!s.dlg && dlg.open) dlg.close();
  });
  drawTrail();
}
let backTimer = 0;
function goBack(){
  if (nav.i < 1 || !nav.list[nav.i - 1]) return;
  const st = history.state, to = nav.i - 1;
  // step through the browser's own history when it is in sync, so its Back button agrees with ours
  if (st && st.kn === nav.id && st.i === nav.i){ history.back(); clearTimeout(backTimer); backTimer = setTimeout(() => { if (nav.i > to) restoreStep(to); }, 200); }
  else restoreStep(to);
}
addEventListener('popstate', e => {
  if (!D) return;
  const st = e.state;
  if (nav.closing){ nav.closing = false; if (st?.i !== nav.i) relink(); return; } // our own step out of a dialog; if something else came in between, that stays
  if (st && st.kn === nav.id && nav.list[st.i]){ clearTimeout(backTimer); restoreStep(st.i); return; }
  const l = readLink(location.hash.slice(1)); if (l) followLink(l, !!st); else relink(); // typed or pasted: one more step; from before a reload: the history begins again there
});
// everyone between the home person and the selected one
const trailPath = () => { const k = D && kinship(state.focus, state.home); return k && k.path ? k.path : D ? [state.focus] : []; };
// the next person on the way back to the home person
function towardHome(){ const t = trailPath(); return t.length > 1 ? t[t.length - 2] : null; }
function overview(){
  if (!D) return;
  step(() => {
    state.page = null; state.hl = null; state.root = state.focus = state.home; state.exp = autoExpansion(state.root);
    render({fit: true}); renderPanel();
  });
}
const DLG_NAMES = {checks: 'research checks', keys: 'shortcuts', share: 'safe sharing', export: 'image', lines: 'direct lines', list: 'ancestor list', related: 'how related', doc: 'document', crest: 'crest'};
function drawTrail(){
  const bar = $('#trail'); bar.hidden = !D; if (!D) return;
  const prev = nav.i > 0 && nav.list[nav.i - 1], b = $('#backBtn'), hp = P(state.home);
  b.disabled = !prev;
  b.title = prev ? `Back to ${P(prev.focus).name}${prev.dlg || prev.page ? ` (${prev.dlg ? DLG_NAMES[prev.dlg.split('\n')[0]] : pageName(prev.page)})` : prev.view !== prefs.view || state.page ? ` (${VIEW_NAMES[prev.view]})` : ''} — Backspace or Alt+←` : 'Nothing to go back to yet';
  for (const x of pageEl.querySelectorAll('[data-navback]')){ x.disabled = b.disabled; x.title = b.title; }
  $('#homeBtn').title = `Return to the overview of ${hp.name}’s family (H)`;
  const t = trailPath(), next = towardHome(), nb = $('#downBtn');
  let g = 1;
  $('#crumbs').innerHTML = t.map((id, i) => {
    if (i) g -= stepWord(t[i - 1], id).dl;
    const p = P(id), last = i === t.length - 1;
    return `<button data-go="${esc(id)}"${last ? ' aria-current="true"' : ''} title="${esc(p.name)}${lifespan(p) ? ', ' + esc(lifespan(p)) : ''}"><i>${genTag(g)}</i>${esc(last ? p.name : (p.given || p.name).split(' ')[0])}</button>`;
  }).join('<span aria-hidden="true">›</span>');
  nb.hidden = !next;
  if (next){
    const dl = stepWord(state.focus, next).dl, n = P(next);
    $('#downText').textContent = `${dl > 0 ? 'Down' : dl < 0 ? 'Up' : 'Over'} to ${(n.given || n.name).split(' ')[0]}`;
    nb.title = `${n.name}: one step back toward ${hp.name} (↓)`; nb.dataset.dl = dl;
  }
  $('#crumbs').scrollLeft = 1e6;
}
$('#backBtn').onclick = goBack;
$('#homeBtn').onclick = overview;
$('#downBtn').onclick = () => { const n = towardHome(); if (n) goTo(n); };
$('#crumbs').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) goTo(b.dataset.go); });
$('#crumbs').addEventListener('wheel', e => { e.preventDefault(); $('#crumbs').scrollLeft += e.deltaY || e.deltaX; }, {passive: false});

/* ---------- navigation ---------- */
const VIEW_NAMES = {tree: 'tree', leaf: 'botanical tree', sky: 'night sky', rings: 'tree rings', river: 'river', fan: 'fan chart', time: 'timeline', ped: 'pedigree', film: 'lights'};
function buildTokens(){
  state.tok.clear(); state.untok.clear();
  for (const id of D.people.keys()){
    const t = id.replace(/^@|@$/g, '').replace(/[^A-Za-z0-9-]/g, '-') || 'p';
    let u = t, i = 2; while (state.untok.has(u)) u = t + '-' + i++;
    state.tok.set(id, u); state.untok.set(u, id);
  }
}
// select: highlight and show details — never rebuilds or hides anything
function select(pid, opts = {}){
  if (!D || !D.people.has(pid)) return;
  step(() => {
    const changed = pid !== state.focus;
    state.focus = pid;
    if (changed) quick.visit(pid);
    if (prefs.view === 'tree'){
      decorateAll();
      const c = cardEls.get(opts.key) || cardEls.get(pid), {W, H} = LAY;
      if (c && cam.k < FAR) animateCam(camFor(c.x, c.y, .8));
      else if (c) ensureVisible({x1: c.x - W / 2, x2: c.x + W / 2, y1: c.y - H / 2, y2: c.y + H / 2}, null);
    } else if (prefs.view === 'time') showBar(pid);
    else if (onFan()) markFan(opts.slot);
    else if (prefs.view === 'film') filmVisible(pid);
    else pedVisible(pid);
    applyCam();
    if (changed) renderPanel();
  });
  if (innerWidth <= 720 && prefs.panel && !opts.keepPanel) setPanel(false);
}
// open a branch a few generations at a time, or all of it
const EXPAND_GENS = 4;
const copyExp = () => ({up: new Set(state.exp.up), down: new Set(state.exp.down), sib: new Set(state.exp.sib)});
function expandFrom(ex, pid, kind, gens){
  const set = ex[kind];
  if (kind === 'sib'){ set.add(pid); return; }
  let gen = [pid], n = 0;
  const seen = new Set(gen);
  for (let g = 0; gen.length && g < gens && n < TREE_MAX; g++){
    const next = [];
    for (const id of gen){
      const p = P(id);
      if (kind === 'up'){
        const f = parentFamily(p); if (!f) continue;
        set.add(id);
        for (const x of [f.husb, f.wife]) if (x && !seen.has(x)){ seen.add(x); next.push(x); n++; }
      } else {
        if (!p.fams.length) continue;
        set.add(id);
        for (const fid of p.fams) for (const c of F(fid).children) if (!seen.has(c)){ seen.add(c); next.push(c); n += 2; }
      }
    }
    gen = next;
  }
}
function expand(pid, kind, key, all){ step(() => { const ex = copyExp(); expandFrom(ex, pid, kind, all ? Infinity : EXPAND_GENS); state.exp = ex; render({anchor: key, reveal: true}); }); }
function collapse(pid, kind, key){
  step(() => {
    const ex = copyExp(); ex[kind].delete(pid); state.exp = ex;
    render({anchor: key});
    if (!cardEls.has(state.focus)){ state.focus = pid; decorateAll(); renderPanel(); } // never leave a hidden person selected
  });
}
function reroot(pid, opts = {}){
  if (!D || !D.people.has(pid)) return;
  step(() => {
    const changed = pid !== state.focus;
    state.page = null; state.root = state.focus = pid;
    state.exp = autoExpansion(pid);
    if (changed) quick.visit(pid);
    render({anchor: cardEls.has(pid) ? pid : null, reroot: true, refit: true});
    renderPanel();
  });
}
function resetTree(){ prefs.depth = null; savePrefs(); step(() => { state.exp = autoExpansion(state.root); if (!shows(state.focus)) state.focus = state.root; render({fit: true}); renderPanel(); }); }
function relationKind(p, pid){
  const f = parentFamily(p);
  if (f && (f.husb === pid || f.wife === pid)) return 'up';
  if (p.fams.some(fid => { const ff = F(fid); return ff.children.includes(pid) || spouseIn(ff, p.id) === pid; })) return 'down';
  if (f && f.children.includes(pid)) return 'sib';
  return null;
}
const shows = pid => prefs.view === 'tree' ? cardEls.has(pid) : onFan() ? fanPids.has(pid) : prefs.view === 'ped' ? !!pedState && pedState.pids.has(pid) : prefs.view === 'film' ? filmData().by.has(pid) : true;
// opens as many rings as someone needs to be in the fan; false if they are not in this family line or too far out
function fanOpen(pid){ const a = fanNeeds(pid), d = descDist(state.root).get(pid); if (a) prefs.fanGens = Math.max(prefs.fanGens, a); else if (d && d <= FAN_MAX) prefs.fanDown = Math.max(prefs.fanDown ?? 99, d); else return false; savePrefs(); return true; }
// rings the fan chart needs to include an ancestor, 0 if they are not one or too far out
const fanNeeds = pid => { const v = ancestorsDist(state.root).get(pid); return v && v.d <= FAN_MAX ? v.d : 0; };
// go to a relative: open just the line that leads to them, and only re-centre if there is none
function goTo(pid, opts = {}){
  if (!D || !D.people.has(pid)) return;
  const paged = state.page && !opts.chart; // while reading, a name leads to that person's profile
  step(() => {
    state.page = null;
    if (!shows(pid)){
      if (prefs.view === 'tree'){
        const k = kinship(pid, state.root);
        if (k && k.path && k.path.length <= 60){ state.exp = openPath(k.path, copyExp()); render({anchor: cardEls.has(state.focus) ? state.focus : null}); }
      }
      else if (onFan() && fanOpen(pid)) render({refit: true});
      if (!shows(pid)) reroot(pid, opts);
    }
    select(pid, opts);
    if (paged) state.page = {k: 'person', id: pid};
  });
}
// how many generations up and down are open, out of how many there are
let depthMemo = {};
function treeDepth(root){
  if (depthMemo.root === root && depthMemo.D === D) return depthMemo;
  let gen = [root], down = 0; const seen = new Set(gen);
  while (gen.length){ const next = []; for (const id of gen) for (const c of childrenOf(P(id))) if (!seen.has(c.id)){ seen.add(c.id); next.push(c.id); } if (next.length) down++; gen = next; }
  return depthMemo = {root, D, up: reach(root).g, down};
}
function openDepth(){ let up = 0, down = 0; for (const r of treeRows.keys()){ up = Math.max(up, -r); down = Math.max(down, r); } return {up, down}; }
function setDepth(kind, d){ // d: -1, +1 or 'all'
  const have = treeDepth(state.root), now = openDepth(), want = {up: now.up, down: now.down};
  if (kind === 'all') want.up = want.down = Infinity; else want[kind] = clamp(now[kind] + d, 0, have[kind]);
  prefs.depth = {up: want.up >= have.up ? 99 : want.up, down: want.down >= have.down ? 99 : want.down}; savePrefs(); // 99: all there are
  step(() => {
    state.exp = expansionTo(state.root, want.up, want.down, TREE_MAX);
    if (prefs.view === 'time'){ render({refit: true}); return; }
    const keep = kind !== 'all';
    render(keep ? {anchor: state.root} : {fit: true});
    if (!cardEls.has(state.focus)){ state.focus = state.root; decorateAll(); renderPanel(); }
  });
}
function showDepth(){
  const have = treeDepth(state.root);
  const now = prefs.view === 'tree' ? openDepth() : (() => { let up = 0, down = 0; for (const it of tlState?.items || []){ up = Math.max(up, -it.g); down = Math.max(down, it.g); } return {up, down}; })();
  for (const o of document.querySelectorAll('[data-depth-out]')){ const k = o.dataset.depthOut; o.textContent = `${Math.min(now[k], have[k])}/${have[k]}`; }
  for (const b of document.querySelectorAll('[data-depth]')){
    const [k, d] = b.dataset.depth.split(':');
    b.disabled = k === 'all' ? now.up >= have.up && now.down >= have.down : d < 0 ? now[k] <= 0 : now[k] >= have[k];
  }
}
for (const b of document.querySelectorAll('[data-depth]')) b.onclick = () => { const [k, d] = b.dataset.depth.split(':'); setDepth(k, +d); };
function render(opts = {}){
  app.dataset.view = prefs.view;
  markViews();
  for (const [id, v] of [['genTree', 'tree'], ['genFan', 'fan'], ['genTime', 'time'], ['genPed', 'ped'], ['genFilm', 'film'], ['filmHud', 'film']]) $('#' + id).hidden = v === 'fan' ? !onFan() : prefs.view !== v;
  for (const b of document.querySelectorAll('[data-shape]')) b.setAttribute('aria-pressed', prefs.view === b.dataset.shape);
  $('#lensSel').value = prefs.lens || 'default';
  for (const b of document.querySelectorAll('#spanSeg button')) b.setAttribute('aria-selected', +b.dataset.span === prefs.fanSpan);
  if (prefs.view === 'tree'){
    renderTree(opts);
    $('#shownOut').textContent = `${new Set(lastNodes.map(n => n.pid)).size.toLocaleString()} of ${D.people.size.toLocaleString()} people`;
  } else if (prefs.view === 'time') renderTimeline(opts);
  else if (prefs.view === 'ped') renderPed(opts);
  else if (prefs.view === 'film') renderFilm(opts);
  else {
    renderFan(opts);
    const d = fanDepth(), max = Math.max(1, Math.min(FAN_MAX, reach(state.root).g));
    $('#fanOut').textContent = `${d}/${max}`; $('#fanFit').setAttribute('aria-pressed', fanFitted()); $('#fanGrid').setAttribute('aria-pressed', !!prefs.fanGrid);
    const dd = fanDownDepth(), dm = fanDownMax(); $('#fanDownBox').hidden = !dm; $('#fanDownOut').textContent = `${dd}/${dm}`;
    for (const b of document.querySelectorAll('[data-step]')){ const [k, x] = b.dataset.step.split(':'), up = k === 'fanGens', v = (up ? d : dd) + +x; b.disabled = v < (up ? dd ? 0 : 1 : d ? 0 : 1) || v > (up ? max : dm); }
  }
  if (prefs.view === 'tree' || prefs.view === 'time') showDepth(); showMeetBtn();
  updateAxis();
  if (prefs.view === 'time') applyTT();
  applyCam();
}
function clearLayers(){
  dropCards(); cardEls = new Map(); treeRows = new Map(); treeLinks = []; railRows = []; pedState = leafNow = leafSel = leafPic = leafAll = null; playFilm(false); fanLayer.innerHTML = ''; fanSpots = [];
  tlLayer.innerHTML = ''; tlState = null; hoverSlot = null; stage.style.cursor = '';
  state.hover = null; hideScrub(); tlAxis.hidden = true;
  scheduleMinimap(); applyCam();
}
function setView(v){
  if (!D) return;
  if (v === prefs.view){ closePage(); return; }
  rememberView();
  step(() => {
    state.page = null; prefs.view = v; savePrefs();
    hideTip(); clearLayers();
    // the ancestor charts start from the selected person unless they already contain them
    if ((onFan(v) || v === 'ped') && !ancestorsDist(state.root).has(state.focus) && !(onFan(v) && descDist(state.root).has(state.focus))){ state.root = state.focus; state.exp = autoExpansion(state.root); }
    render({initial: true});
    if (v !== 'film' && !shows(state.focus)) v === 'tree' ? goTo(state.focus) : onFan(v) ? fanOpen(state.focus) && render({initial: true}) : (prefs.fanGens = fanNeeds(state.focus), savePrefs(), render({initial: true}));
    restoreCam(); renderPanel();
  });
}
const markViews = () => { for (const b of document.querySelectorAll('#viewSeg button')) b.setAttribute('aria-selected', b.dataset.view ? !state.page && b.dataset.view === (shaped() ? 'tree' : prefs.view) : !!D && mapOn()); };
for (const b of document.querySelectorAll('#viewSeg [data-view]')) b.onclick = () => b.dataset.view === 'tree' ? openTree() : setView(b.dataset.view);
// the tree comes back in the shape last chosen; whatever opens the tree to show something on it calls setView('tree') for the cards
const openTree = () => setView(shaped(prefs.shape) ? prefs.shape : 'tree');
for (const b of document.querySelectorAll('[data-shape]')) b.onclick = () => { prefs.shape = prefs.view === b.dataset.shape ? 'tree' : b.dataset.shape; setView(prefs.shape); };
for (const b of document.querySelectorAll('[data-step]')) b.onclick = () => { const [k, x] = b.dataset.step.split(':'); if (k === 'fanGens') prefs.fanGens = clamp(fanDepth() + +x, 0, FAN_MAX); else { const v = clamp(fanDownDepth() + +x, 0, FAN_MAX); prefs.fanDown = v >= fanDownMax() ? 99 : v; } savePrefs(); render({refit: true}); };
// the selected person in the middle, with ancestors on one side and descendants on the other
function bothWays(pid = state.focus){
  if (!D) return;
  step(() => {
    state.page = null; if (prefs.view !== 'tree' && !onFan()) setView('tree');
    if (onFan()){ if (prefs.fanGens < 1) prefs.fanGens = 6; prefs.fanDown = 99; savePrefs(); reroot(pid); return; }
    if (pid !== state.root) reroot(pid); else state.focus = pid; state.exp = expansionTo(pid, Infinity, Infinity, TREE_MAX); render({fit: true}); renderPanel();
    const c = cardEls.get(pid), f = fitBounds(lastBounds, 1.1); if (c && f.k < .3) animateCam(camFor(c.x, c.y, .3)); // too big to read at once: the person in the middle instead
  });
}
for (const b of document.querySelectorAll('[data-both]')) b.onclick = () => bothWays();
$('#fanGrid').onclick = () => { prefs.fanGrid = !prefs.fanGrid; savePrefs(); render(); };
$('#fanFit').onclick = () => { prefs.fanFit = !fanFitted(); savePrefs(); render({refit: true}); };
$('#resetBtn').onclick = () => resetTree();
for (const b of document.querySelectorAll('#spanSeg button')) b.onclick = () => { prefs.fanSpan = +b.dataset.span; savePrefs(); render({refit: true}); };
const fitView = () => { if (lastBounds) animateCam(fitBounds(lastBounds, onFan() ? 1.2 : 1.1)); };
$('#zoomCtl').addEventListener('click', e => {
  const b = e.target.closest('[data-zoom]'); if (!b) return;
  const z = b.dataset.zoom;
  if (z === 'in') zoomBy(1.3); else if (z === 'out') zoomBy(1 / 1.3);
  else if (z === 'fit') fitView();
  else if (z === 'focus'){
    if (prefs.view === 'fan') fitView();
    else if (shaped()) leafSel && state.focus !== state.root ? animateCam(camFor(...leafSel.p, Math.max(cam.k, .9))) : fitView();
    else if (prefs.view === 'time') showBar(state.focus);
    else if (prefs.view === 'film') filmVisible(state.focus, true);
    else if (prefs.view === 'ped'){ const s = slotOf(state.focus) || pedState.top, k = Math.max(cam.k, .75); animateCam(camFor((s.g + .5) * PED.col, (s.y + s.rows / 2) * PED.row, k)); }
    else { const c = cardEls.get(state.focus) || cardEls.get(state.root); if (c) animateCam(camFor(c.x, c.y, Math.max(cam.k, .8))); }
  }
});

/* ---------- search ---------- */
let hits = [], sel = 0;
function search(text){
  const toks = norm(text).split(/[\s,]+/).filter(Boolean);
  if (!toks.length) return [];
  const out = [];
  for (const e of D.index){
    let score = 0, ok = true;
    for (const t of toks){
      const i = e.key.indexOf(t);
      if (i < 0){ ok = false; break; }
      score += (i === 0 || /[\s\-(]/.test(e.key[i - 1])) ? 3 : 1;
      if (e.name.startsWith(t)) score += 1;
    }
    if (ok) out.push({score, id: e.id});
  }
  out.sort((a, b) => b.score - a.score || P(a.id).name.localeCompare(P(b.id).name));
  return out.slice(0, 60).map(x => P(x.id));
}
function hl(text, toks){
  let h = esc(text);
  for (const t of toks){
    if (t.length < 2) continue;
    const n = norm(text), i = n.indexOf(t);
    if (i >= 0 && n.length === text.length) return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + t.length)) + '</mark>' + esc(text.slice(i + t.length));
  }
  return h;
}
function showResults(){
  const toks = norm(q.value).split(/[\s,]+/).filter(Boolean);
  if (!q.value.trim()){ if (D) showQuick(); else results.hidden = true; return; }
  const people = search(q.value), extra = searchLists(toks);
  hits = [...people.slice(0, 5), ...extra, ...searchText(toks, people.map(p => p.id)), ...people.slice(5)]; sel = 0;
  results.innerHTML = hits.length ? hits.map((p, i) => { const at = `class="res${p.open ? ' lst' : ` s-${p.sex}`}" role="option" data-i="${i}" aria-selected="${i === 0}"`;
    return p.open ? `<button ${at}><span class="av sm">${p.icon}</span><span class="t"><span class="n">${hl(p.name, toks)}</span><span class="y">${esc(p.sub)}</span></span></button>`
      : `<button ${at}>${avatar(p, 'sm')}<span class="t"><span class="n">${hl(p.name, toks)}</span><span class="y">${esc([lifespan(p), shortPlace(p.birth?.place)].filter(Boolean).join(' · '))}</span></span></button>`; }).join('')
    : `<div class="empty">Nothing matches “${esc(q.value)}”.</div>`;
  results.hidden = false;
}
function choose(i){
  const p = hits[i]; if (!p) return;
  results.hidden = true; q.value = ''; q.blur();
  if (p.open) p.open(); else goTo(p.id);
}
q.addEventListener('input', showResults);
q.addEventListener('focus', () => showResults());
q.addEventListener('click', () => { if (results.hidden) showResults(); });
q.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){
    e.preventDefault(); if (!hits.length) return;
    sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length;
    results.querySelectorAll('.res').forEach((r, i) => r.setAttribute('aria-selected', i === sel));
    results.querySelector(`[data-i="${sel}"]`)?.scrollIntoView({block: 'nearest'});
  } else if (e.key === 'Enter'){ e.preventDefault(); choose(sel); }
  else if (e.key === 'Escape'){ q.value = ''; results.hidden = true; q.blur(); }
});
results.addEventListener('mousedown', e => e.preventDefault());
results.addEventListener('click', e => { const r = e.target.closest('.res'); if (r) choose(+r.dataset.i); });
document.addEventListener('click', e => { if (!e.target.closest('#searchBox')) results.hidden = true; if (!e.target.closest('.menu-wrap')) closeMenu(); });

/* ---------- statistics & dialogs ---------- */
let dlgApp = null;
// body: a Vue component, or HTML for the dialogs not moved to Vue yet
function openDialog(body, cls, key){ step(() => { dlgApp?.unmount(); dlgApp = null; state.dlg = key; dlg.className = cls || ''; if (typeof body === 'string') $('#dlgBody').innerHTML = body; else (dlgApp = createApp(body).use(i18n)).mount('#dlgBody'); if (!dlg.open) dlg.showModal(); $('#dlgBody').scrollTop = 0; }); }
dlg.addEventListener('close', () => { // closed by hand: go back to the step before it, rather than adding one
  const cur = nav.list[nav.i], prev = nav.list[nav.i - 1], st = history.state; if (dlg.open || !D || !cur?.dlg) return;
  if (!prev || !sameStep({...cur, dlg: null}, prev)){ step(() => {}); return; }
  nav.i--; drawTrail(); if (st && st.kn === nav.id && st.i === nav.i + 1){ nav.closing = true; history.back(); } else relink();
});
$('#dlgClose').onclick = () => dlg.close();
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
const bars = (entries, max) => `<div class="bars">${entries.map(([l, v]) => `<div class="barrow"><span class="lb">${esc(l)}</span><span class="tr"><i style="width:${(v / max * 100).toFixed(1)}%"></i></span><span class="v">${v.toLocaleString()}</span></div>`).join('')}</div>`;
/* Statistics of everyone (b = 0) or of one of the four branches: its ancestors and everyone descended from them, as on the map.
   'all' puts the branches side by side */
/* A branch at a glance: a half circle with a ring per generation, filled where the ancestor is known. b = 0: all four */
function miniFan(b, W = 300){
  const slots = branchSlots(b), g0 = b ? 2 : 1, G = Math.min(g0 + 8, Math.max(g0, ...slots.map(s => s.g))), r0 = 20, dr = 16, R = g => r0 + (g - g0) * dr, paths = new Map(), top = R(G + 1);
  for (const s of slots){ if (s.g > G) continue; const n = 2 ** (s.g - (b ? 2 : 0)), i = s.n - (b ? (b + 3) * n : n), w = Math.PI / n, t = -Math.PI / 2 + i * w, k = `${branchOf(s)} ${s.g}`; paths.set(k, (paths.get(k) || '') + ringPath(R(s.g), R(s.g + 1) - 1.2, t, t + w)); }
  let bg = ''; for (let g = g0; g <= G; g++) bg += ringPath(R(g), R(g + 1) - 1.2, -Math.PI / 2, Math.PI / 2);
  return `<svg class="mfan" viewBox="${-top} ${-top} ${2 * top} ${top + 1}" style="max-width:${W}px" role="img" aria-label="Known ancestors, a ring for each generation"><path class="bg" d="${bg}"/>${[...paths].map(([k, d]) => { const [c, g] = k.split(' '); return `<path d="${d}" style="fill:color-mix(in oklab,var(--b${c}) ${Math.max(45, 100 - (g - g0) * 7)}%,var(--card))"/>`; }).join('')}<path d="${ringPath(.01, r0 - 1.5, -Math.PI / 2, Math.PI / 2)}" style="fill:${b ? `var(--b${b})` : 'var(--brand)'}"/></svg>`;
}
/* Births through time, one band for each branch; whoever belongs to several counts in part for each */
function riverSVG(ppl, only = 0){
  const ys = ppl.filter(byYear), W = 640, H = 120, N = 25; if (ys.length < 8) return '';
  const [y1, y2] = minMax(ys.map(byYear)), a = Math.floor(y1 / N) * N, n = Math.floor((y2 - a) / N) + 1; if (n < 3) return ''; const bands = [1, 2, 3, 4, 0], v = bands.map(() => Array(n).fill(0));
  for (const p of ys){ const k = Math.floor((byYear(p) - a) / N); if (only){ v[only - 1][k]++; continue; } const bits = branchBits(p.id), on = bits ? [0, 1, 2, 3].filter(i => bits & 1 << i) : [4]; for (const i of on) v[i][k] += 1 / on.length; }
  const sum = v[0].map((_, k) => v.reduce((t, b) => t + b[k], 0)), max = Math.max(...sum), X = k => (k + .5) / n * W, Y = t => H - t / max * (H - 8); let base = Array(n).fill(0), out = '';
  const line = l => l.slice(1).map((y, k) => { const m = (X(k) + X(k + 1)) / 2; return `C${m.toFixed(1)},${Y(l[k]).toFixed(1)} ${m.toFixed(1)},${Y(y).toFixed(1)} ${X(k + 1).toFixed(1)},${Y(y).toFixed(1)}`; }).join('');
  const back = l => { let d = ''; for (let k = n - 1; k > 0; k--){ const m = (X(k) + X(k - 1)) / 2; d += `C${m.toFixed(1)},${Y(l[k]).toFixed(1)} ${m.toFixed(1)},${Y(l[k - 1]).toFixed(1)} ${X(k - 1).toFixed(1)},${Y(l[k - 1]).toFixed(1)}`; } return d; };
  bands.forEach((c, i) => { if (!v[i].some(Boolean)) return; const to = base.map((t, k) => t + v[i][k]); out += `<path d="M${X(0)},${Y(base[0])}L${X(0)},${Y(to[0])}${line(to)}L${X(n - 1)},${Y(base[n - 1])}${back(base)}Z" style="fill:${c ? `var(--b${c})` : 'var(--u)'}"/>`; base = to; });
  const every = Math.ceil(n * N / 7 / 50) * 50; let ax = ''; for (let y = Math.ceil(a / every) * every; y < a + n * N; y += every){ const x = (y - a) / N / n * W; if (x > 14 && x < W - 14) ax += `<path class="ax" d="M${x},0V${H}"/><text x="${x}" y="${H + 16}" text-anchor="middle">${y}</text>`; }
  return `<figure class="rv"><svg viewBox="0 0 ${W} ${H + 20}" role="img" aria-label="Births through time">${out}${ax}</svg><figcaption>Births through time${only ? '' : ', by branch'}${!only && v[4].some(Boolean) ? '; grey: not related by blood' : ''}</figcaption></figure>`;
}
const countOf = arr => { const m = new Map(); for (const v of arr) if (v) m.set(v, (m.get(v) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
const branchSlots = i => homeSlots().gens.slice(1).flat().filter(s => i ? s.g > 1 && branchOf(s) === i : true);
const around = p => (p.birth?.date || p.birthAlt?.date)?.qual ? 'about ' : '';
function statsOf(b){
  const ppl = statIds(b).map(P), has = new Set(ppl.map(p => p.id)), slots = branchSlots(b), anc = new Set(slots.map(s => s.pid)), avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const fams = [...D.families.values()].filter(f => has.has(f.husb) || has.has(f.wife)), NOW = new Date().getFullYear();
  const lived = ppl.map(p => ({p, a: ageBetween(p.birth?.date, p.death?.date)})).filter(x => x.a && x.a.y >= 1), big = fams.reduce((m, f) => f.children.length > (m?.children.length || 0) ? f : m, null);
  const wed = sex => ppl.filter(p => p.sex === sex).map(p => { const m = p.fams.map(id => F(id).marriage?.date).filter(d => d?.y).sort((x, z) => x.sort - z.sort)[0], a = m && ageBetween(p.birth?.date || p.birthAlt?.date, m); return a && a.y >= 12 ? a.y : null; }).filter(Boolean);
  const kids = fams.filter(f => { const y = f.marriage?.date?.y || Math.min(...f.children.map(c => byYear(P(c)) || 9999)); return f.children.length && y < NOW - 45; }).map(f => f.children.length); // families that are complete by now
  const rows = []; for (const s of slots) rows[s.g] = (rows[s.g] || 0) + 1;
  const born = [...anc].map(P).filter(byYear).sort((x, y) => byYear(x) - byYear(y));
  return {b, ppl, anc, fams, big, sur: countOf(ppl.map(p => p.surname)), giv: countOf(ppl.map(p => (p.given || '').split(' ')[0])), sex: countOf(ppl.map(p => p.sex)),
    years: yearsText(ppl.flatMap(p => [p.birth?.date?.y, p.death?.date?.y]).filter(y => y > 0)), places: countOf(ppl.flatMap(p => p.events.map(e => countryOf(e.place)))),
    jobs: countOf(ppl.flatMap(p => [...new Set(p.events.filter(e => e.tag === 'OCCU' && e.value).map(e => cap(e.value.trim())))])),
    life: avg(lived.map(x => x.a.y)), oldest: lived.map(x => ({p: x.p, a: exactAge(x.p.birth.date, x.p.death.date)})).reduce((m, x) => !m || x.a.v > m.a.v ? x : m, null), wm: wed('M'), wf: wed('F'), kids: avg(kids), first: born[0], back: Math.max(0, ...slots.map(s => s.g)),
    cent: countOf(ppl.map(p => p.birth?.date?.y > 0 ? Math.floor(p.birth.date.y / 100) * 100 : null)).sort((a, b) => a[0] - b[0]).map(([c, v]) => [`${c}s`, v]),
    pc: {rows: rows.map((known, g) => ({g, known, total: 2 ** (g - (b ? 2 : 0))})).filter(Boolean)}};
}
/* The statistics page: {k: 'stats', tab: b, key: section}. Everything is worked out for the people of the scope b and kept per file */
const ST_SECS = {overview: 'Overview', records: 'Records', chains: 'Longest chains', life: 'Ages and seasons', people: 'People', couples: 'Couples', surnames: 'Surnames', given: 'First names', places: 'Places', jobs: 'Occupations'};
const statScopes = () => branchInfo().filter(x => branchSlots(x.i).length);
function showStats(b = 0, key = state.page?.k === 'stats' ? state.page.key : 'overview', from = countFrom()){
  if (!D) return; step(() => {
    state.page = {k: 'stats', tab: 0, key, ...from}; const got = statScopes(); b = b === 'all' ? got.length > 1 ? b : 0 : got.some(x => x.i === +b) ? +b : 0;
    state.page = {...state.page, tab: b, key: b === 'all' ? 'overview' : key};
  });
}
const hubBtn = cls => hub() === state.home ? '' : `<button class="${cls}" data-hubhome title="Count from the home person">Count from ${esc(firstName(P(state.home)))}</button>`;
const statIds = b => b ? ofBranch(kinScope(), b) : [...kinScope()];
pageEl.addEventListener('click', e => { const g = state.page; if (!counting(g)) return; if (e.target.closest('[data-kinwide]')){ if (stT.by.people) stT.by.people.pick.who = ''; setWide(!g.wide); pageEl.querySelector('[data-kinwide]')?.focus({preventScroll: true}); } else if (e.target.closest('[data-hubhome]')) setHub(state.home); });
const stMemo = (name, b, make) => memo(`st:${name}:${b}:${state.page?.wide ? 'wide' : ''}:${hub()}`, make);
// an age in years with the part of a year behind the point where both days are known, so that close ages rank rightly
function exactAge(a, b){
  const g = ageBetween(a, b); if (!g) return null; if (g.approx || !a.d || !b.d) return {v: g.y, y: g.y, approx: g.approx};
  let m = b.m - a.m - (b.d < a.d ? 1 : 0); if (m < 0) m += 12; return {v: g.y + (m + ((b.d - a.d + 31) % 31) / 31) / 12, y: g.y, m};
}
const ageText = a => `${a.approx ? 'about ' : ''}${plural(a.y, 'year')}${a.m ? `, ${plural(a.m, 'month')}` : ''}`;
const today = () => { const t = new Date(); return {y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate()}; };
const statPeople = b => stMemo('people', b, () => {
  const ppl = statIds(b).map(P), living = livingPeople(), slots = homeSlots().by, down = descDist(hub()), now = today(), big = D.people.size > 30000;
  const kidsOf = p => [...new Set(childrenOf(p))].filter(c => c.id !== p.id);
  const below = p => { const seen = new Set([p.id]), q = [p]; while (q.length) for (const c of childrenOf(q.pop())) if (!seen.has(c.id)){ seen.add(c.id); q.push(c); } return seen.size - 1; };
  return ppl.map(p => {
    const bd = birthOf(p), dd = deathOf(p), kids = kidsOf(p), wed = p.fams.map(id => F(id).marriage?.date).filter(d => d?.y).sort((x, y) => x.sort - y.sort)[0], fa = fatherOf(p), mo = motherOf(p), o = slots.get(p.id);
    const at2 = (c, q) => (q.sex === 'F' ? motherOf(c) : q.sex === 'M' ? fatherOf(c) : null)?.id === q.id && bd && birthOf(c) ? exactAge(bd, birthOf(c)) : null, at = x => x && bd && birthOf(x) ? exactAge(birthOf(x), bd) : null, age = exactAge(bd, dd), wa = wed && exactAge(bd, wed), alive = !dd && !p.deceased && living.has(p.id);
    return {p, bd, dd, age, raised: kids.map(c => ({c, a: at2(c, p)})).filter(x => x.a), alive, now: alive && bd ? exactAge(bd, now) : null, kids: kids.length, grand: new Set(kids.flatMap(k => childrenOf(k).map(c => c.id))).size, desc: big ? null : kids.length ? below(p) : 0, weds: p.fams.filter(id => spouseIn(F(id), p.id)).length, wed, wa: wa && wa.y >= 12 ? wa : null, moAge: at(mo), faAge: at(fa), fa, mo, gen: o ? o.slots[0].g : down.has(p.id) ? -down.get(p.id) : null, bits: branchBits(p.id)};
  });
});
const statCouples = b => stMemo('couples', b, () => {
  const has = new Set(statPeople(b).map(x => x.p.id)), living = livingPeople(), now = today(), out = [];
  for (const f of D.families.values()){
    if (!f.husb || !f.wife || !(has.has(f.husb) || has.has(f.wife))) continue; const h = P(f.husb), w = P(f.wife), wed = f.marriage?.date?.y ? f.marriage.date : null, hb = birthOf(h), wb = birthOf(w), ends = [deathOf(h), deathOf(w)].filter(d => d?.y).sort((x, y) => x.sort - y.sort);
    const ys = f.children.map(c => byYear(P(c))).filter(Boolean), both = !f.divorced && living.has(h.id) && living.has(w.id), last = deathOf(ends[0] === deathOf(h) ? w : h);
    out.push({f, h, w, wed, place: f.marriage?.place, ha: wed && hb ? exactAge(hb, wed) : null, wa: wed && wb ? exactAge(wb, wed) : null, gap: hb?.y && wb?.y ? Math.abs(hb.y - wb.y) : null, len: wed && !f.divorced ? ends.length ? exactAge(wed, ends[0]) : both ? exactAge(wed, now) : null : null, sofar: both && !ends.length, widow: ends.length > 1 && has.has((ends[0] === deathOf(h) ? w : h).id) ? {a: exactAge(ends[0], last), p: ends[0] === deathOf(h) ? w : h} : null, kids: f.children.length, span: ys.length > 1 ? Math.max(...ys) - Math.min(...ys) : null, first: ys.length ? Math.min(...ys) : null});
  } return out;
});
const kmApart = (a, b) => { const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(h))); };

/* ---- records ---- */
function statRecords(b){
  const L = statPeople(b), C = statCouples(b), {fix} = placeFix(), top = (list, val, ok = v => v > 0, dir = 1) => list.map(x => ({x, v: val(x)})).filter(o => o.v != null && ok(o.v)).sort((p, q) => (q.v - p.v) * dir).slice(0, 5);
  const one = (o, val, sub = '') => ({p: o.x.p, name: o.x.p.name, val, sub: sub || lifespan(o.x.p)}), two = (o, val, sub = '') => ({p: o.x.h, name: `${o.x.h.name} and ${o.x.w.name}`, val, sub: sub || (o.x.wed ? `married ${o.x.wed.y}` : '')});
  const yrs = a => ageText(a), parent = (list, k, dir, lo, hi) => list.filter(x => x.p.sex === (k === 'moAge' ? 'F' : 'M')).map(x => ({p: x.p, o: x.raised.filter(o => o.a.y >= lo && o.a.y <= hi).sort((p, q) => (q.a.v - p.a.v) * dir)[0]})).filter(x => x.o).sort((p, q) => (q.o.a.v - p.o.a.v) * dir).slice(0, 5).map(({p, o}) => ({p, name: p.name, val: yrs(o.a), sub: `at the birth of ${firstName(o.c)}${byYear(o.c) ? `, ${byYear(o.c)}` : ''}`}));
  const far = L.map(x => { const a = x.p.birth?.place && fix.get(placeKey(x.p.birth.place)), z = x.p.death?.place && fix.get(placeKey(x.p.death.place)); return {x, v: a && z && a !== z && a.how !== 'area' && z.how !== 'area' ? kmApart(a, z) : 0, a, z}; }).filter(o => o.v >= 1).sort((p, q) => q.v - p.v).slice(0, 5);
  const who = new Set(statIds(b)), sibs = [...D.families.values()].filter(f => f.children.length > 1 && (who.has(f.husb) || who.has(f.wife))).map(f => { const k = f.children.map(P).filter(byYear).sort((x, y) => birthOf(x).sort - birthOf(y).sort); return {k, f, v: k.length > 1 ? byYear(k.at(-1)) - byYear(k[0]) : 0}; }).filter(o => o.v > 0 && o.v < 45).sort((p, q) => q.v - p.v).slice(0, 5);
  return [
    ['Long lives', [
      ['Oldest person', 'by age at death', top(L, x => x.age?.v).map(o => one(o, yrs(o.x.age)))],
      ['Oldest living', 'no death recorded', top(L, x => x.now?.v).map(o => one(o, yrs(o.x.now)))],
      ['Earliest birth', '', L.filter(x => x.bd?.y > 0).sort((p, q) => p.bd.sort - q.bd.sort).slice(0, 5).map(x => ({p: x.p, name: x.p.name, val: around(x.p) + x.bd.y, sub: shortPlace(x.p.birth?.place) || lifespan(x.p)}))],
      ['Longest widowed', 'years after the partner’s death', top(C, x => x.widow?.a?.v, v => v >= 1).map(o => ({p: o.x.widow.p, name: o.x.widow.p.name, val: yrs(o.x.widow.a), sub: `after ${firstName(o.x.widow.p === o.x.h ? o.x.w : o.x.h)}`}))]]],
    ['Families', [
      ['Most children', 'with one partner', top(C, x => x.kids, v => v > 1).map(o => two(o, plural(o.v, 'child', 'children')))],
      ['Most grandchildren', '', top(L, x => x.grand, v => v > 1).map(o => one(o, o.v.toLocaleString()))],
      ['Most descendants', 'known in this file', top(L, x => x.desc, v => v > 1).map(o => one(o, o.v.toLocaleString()))],
      ['Eldest to youngest', 'years between a couple’s children', sibs.map(o => { const [a, z] = [o.f.husb, o.f.wife].filter(Boolean).map(P); return {p: a, name: z ? `${a.name} and ${z.name}` : a.name, val: plural(o.v, 'year'), sub: `${firstName(o.k[0])}, ${byYear(o.k[0])}, to ${firstName(o.k.at(-1))}, ${byYear(o.k.at(-1))}`}; })],
      ['Youngest mothers', '', parent(L, 'moAge', -1, 12, 60)], ['Oldest mothers', '', parent(L, 'moAge', 1, 12, 60)], ['Youngest fathers', '', parent(L, 'faAge', -1, 12, 90)], ['Oldest fathers', '', parent(L, 'faAge', 1, 12, 90)]]],
    ['Marriages', [
      ['Longest marriage', 'until the first death', top(C, x => x.len?.v, v => v >= 1).map(o => two(o, yrs(o.x.len) + (o.x.sofar ? ' so far' : '')))],
      ['Largest age difference', '', top(C, x => x.gap, v => v > 1 && v < 60).map(o => two(o, plural(o.v, 'year')))],
      ['Youngest at marriage', '', top(L, x => x.wa?.v, v => v > 0, -1).map(o => one(o, yrs(o.x.wa), `in ${o.x.wed.y}`))], ['Oldest at first marriage', '', top(L, x => x.wa?.v).map(o => one(o, yrs(o.x.wa), `in ${o.x.wed.y}`))],
      ['Most partners', '', top(L, x => x.weds, v => v > 1).map(o => one(o, String(o.v)))]]],
    ['On the move', [['Furthest from birth to death', 'as the crow flies', far.map(o => ({p: o.x.p, name: o.x.p.name, val: `${Math.round(o.v).toLocaleString()} km`, sub: `${o.a.name} to ${o.z.name}`}))],
      ['Most places in one life', '', L.map(x => ({x, v: new Set((journeys().get(x.p.id) || []).filter(s => s.s.how !== 'area').map(s => s.s)).size})).filter(o => o.v > 2).sort((p, q) => q.v - p.v).slice(0, 5).map(o => one(o, plural(o.v, 'place')))]]]
  ];
}
const recordsHTML = b => { const all = statRecords(b), nil = '<li class="nil" aria-hidden="true"><button tabindex="-1"><b>–</b><span>–</span><small>–</small></button></li>'; // every card is there, with room for five, whoever counts
  return !all.some(x => x[1].some(c => c[2].length)) ? '<p class="missing">There are not enough dates in this file.</p>' : all.map(([t, l]) => `<h2>${t}</h2><div class="recs">${l.map(([title, note, [a, ...rest]]) => `<section class="rec"><h3>${title}${note ? ` <small>${note}</small>` : ''}</h3>${a ? `<button class="rec1 s-${a.p.sex}" data-go="${esc(a.p.id)}">${avatar(a.p)}<span><strong>${esc(a.val)}</strong><b title="${esc(a.name)}">${esc(a.name)}</b><small>${esc(a.sub) || '&nbsp;'}</small></span></button>` : '<div class="rec1 nil"><span class="av"></span><span><strong>–</strong><b>None known</b><small>&nbsp;</small></span></div>'}<ol start="2">${rest.map(o => `<li><button data-go="${esc(o.p.id)}"><b title="${esc(o.name)}">${esc(o.name)}</b><span>${esc(o.val)}</span><small>${esc(o.sub) || '&nbsp;'}</small></button></li>`).join('')}${nil.repeat(4 - rest.length)}</ol></section>`).join('')}</div>`).join(''); };

/* ---- chains: the longest runs from parent to child in which something holds ---- */
const statChains = b => stMemo('chains', b, () => {
  const L = statPeople(b), by = new Map(L.map(x => [x.p.id, x])), out = [], both = p => [fatherOf(p), motherOf(p)].filter(Boolean);
  const run = (title, note, ok, ups, min) => {
    const best = new Map(), go = p => { if (best.has(p.id)) return best.get(p.id); best.set(p.id, null); const x = by.get(p.id); if (!x || !ok(x)) return null; let u = null; for (const q of ups(p)){ const r = go(q); if (r && (!u || r.n > u.n)) u = r; } const r = {n: u ? u.n + 1 : 1, id: p.id, up: u}; best.set(p.id, r); return r; };
    for (const x of L) go(x.p); const used = new Set(), found = [];
    for (const r of [...best.values()].filter(r => r && r.n >= min).sort((x, y) => y.n - x.n)){ const ids = []; for (let q = r; q; q = q.up) ids.unshift(q.id); if (ids.some(id => used.has(id))) continue; ids.forEach(id => used.add(id)); found.push(ids); if (found.length === 3) break; }
    if (found.length) out.push({title, note, runs: found});
  };
  const town = p => p.birth?.place && placeParts(p.birth.place).length > 1 ? placeKey(p.birth.place) : null, firstborn = x => { const f = parentFamily(x.p), k = f && f.children.map(P).filter(byYear); return !!k && k.length > 1 && byYear(x.p) && k.every(c => c === x.p || birthOf(c).sort > birthOf(x.p).sort); };
  run('Longest known line', 'From parent to child, through fathers and mothers alike.', () => true, both, 3);
  run('Father to son', 'The longest unbroken male line.', x => x.p.sex === 'M', p => [fatherOf(p)].filter(Boolean), 3);
  run('Mother to daughter', 'The longest unbroken female line. Mitochondrial DNA travels this way.', x => x.p.sex === 'F', p => [motherOf(p)].filter(Boolean), 3);
  run('Born in the same town', 'Parent and child born in the same place, again and again.', x => town(x.p), p => both(p).filter(q => town(q) === town(p)), 3);
  run('Long lives in a row', 'Everyone in the line reached 70.', x => x.age?.y >= 70, both, 3);
  run('First-born of first-born', 'Each the eldest of several children with known births.', firstborn, both, 3);
  run('Big families', 'Everyone in the line had five children or more.', x => x.kids >= 5, both, 3);
  const pt = patternsOf(), keep = l => l.filter(x => x.ids.every(id => by.has(id))).slice(0, 3);
  const names = keep(pt.names), jobs = keep(pt.trades); if (names.length) out.push({title: 'The same first name', note: 'Handed on from a parent or grandparent.', runs: names.map(x => x.ids)}); if (jobs.length) out.push({title: 'The same trade', note: 'The occupation passed from parent to child.', runs: jobs.map(x => x.ids), tags: jobs.map(x => cap(x.k))});
  return out;
});
function chainsHTML(b){
  const l = statChains(b), step1 = !b && hub() === state.home && handSteps().at(-1), hand = step1 && kinScope().has(step1.id) ? step1 : null;
  const strip = ids => `<div class="pt-l"><div>${ids.map(id => { const p = P(id); return `<button class="s-${p.sex}" data-go="${esc(id)}"><b>${esc(firstName(p))} ${esc(p.surname)}</b><span>${esc(lifespan(p))}</span></button>`; }).join('')}</div></div>`;
  return `${hand ? `<section class="chn"><h2>Chain of hands</h2><p class="hint">Close relatives whose lives overlapped, so that each could have met the next.</p><p class="big"><b>${plural(hand.d, 'handshake')}</b> from ${plink(P(chainStart()))} back to ${plink(P(hand.id))}, born about ${hand.y}. <button class="link" data-chain="${esc(hand.id)}">See the chain</button></p></section>` : ''}
    ${l.map((c, i) => `<section class="chn"><h2>${c.title}</h2><p class="hint">${c.note}</p>${c.runs.map((ids, k) => { const ys = yearsText(ids.map(id => byYear(P(id)))), head = `<b>${plural(ids.length, /name/.test(c.title) ? 'time' : 'generation')}</b>${c.tags ? `, ${esc(c.tags[k])}` : ''}${ys ? `, born ${ys}` : ''} <button class="link" data-stpath="${i}:${k}">Show in the tree</button>`; return k ? `<details><summary>${k + 1}. ${plural(ids.length, 'generation')}${c.tags ? `, ${esc(c.tags[k])}` : ''}: ${esc(P(ids[0]).name)} to ${esc(P(ids.at(-1)).name)}</summary><p>${head}</p>${strip(ids)}</details>` : `<p class="big">${head}</p>${strip(ids)}`; }).join('')}</section>`).join('')}${l.length || hand ? '' : '<p class="missing">No line of three generations or more.</p>'}`;
}

/* ---- ages and seasons ---- */
const colsHTML = (title, note, entries, tip) => { const max = Math.max(...entries.map(e => e[1])), n = entries.reduce((a, e) => a + e[1], 0); return `<section><h3>${title}</h3><p class="hint">${n < 5 ? 'Too few dates.' : note}</p><figure class="hist pt-m"><div>${entries.map(([l, v]) => `<i style="height:${v ? Math.max(2, v / max * 100).toFixed(1) : 0}%" data-tip="${esc(tip(l, v))}"></i>`).join('')}</div><figcaption>${entries.map(([l]) => `<span>${esc(String(l))}</span>`).join('')}</figcaption></figure></section>`; };
function lifeHTML(b){
  const L = statPeople(b), C = statCouples(b), ages = L.filter(x => x.age), bin = (vals, st, a, z, last) => { const n = Array(Math.floor((z - a) / st) + 1).fill(0); for (const v of vals) if (v >= a) n[Math.min(n.length - 1, Math.floor((v - a) / st))]++; return n.map((v, i) => [last && i === n.length - 1 ? `${a + i * st}+` : a + i * st, v]); }, mon = ds => MN.slice(1).map((m, i) => [m, ds.filter(d => d?.m === i + 1 && !d.qual).length]), most = l => { const t = l.reduce((x, y) => y[1] > x[1] ? y : x); return MONTH_FULL[MN.indexOf(t[0])]; };
  const cent = new Map(), at = y => { const c = Math.floor(y / 100) * 100; return cent.get(c) || cent.set(c, {c, age: [], adult: [], wm: [], wf: []}).get(c); }; for (const x of L){ if (!x.bd?.y || x.bd.y < 1) continue; const e = at(x.bd.y); if (x.age && x.bd.y < today().y - 100){ e.age.push(x.age.y); if (x.age.y >= 20) e.adult.push(x.age.y); } if (x.wa) (x.p.sex === 'M' ? e.wm : x.p.sex === 'F' ? e.wf : []).push(x.wa.y); }
  const cs = [...cent.values()].sort((x, y) => x.c - y.c), mid = a => a.length >= 5 ? median(a) : null, by = (title, note, k) => { const l = cs.map(e => [`${e.c}s`, mid(e[k])]).filter(e => e[1] != null); return l.length > 1 ? `<section><h3>${title}</h3><p class="hint">${note}</p>${bars(l, Math.max(...l.map(e => e[1])))}</section>` : ''; };
  const births = mon(L.map(x => x.bd)), deaths = mon(L.map(x => x.dd)), weds = mon(C.map(x => x.wed)), kids = bin(C.filter(x => x.kids && (x.first || 9999) < today().y - 45).map(x => x.kids), 1, 1, 12, true), pt = (l, w) => `${most(l)} has the most ${w}.`;
  const html = [colsHTML('Age at death', `The middle is ${median(ages.map(x => x.age.y)) ?? '–'} years, of ${plural(ages.length, 'person', 'people')} with both dates.`, bin(ages.map(x => x.age.y), 10, 0, 100, true), (l, v) => `${String(l).includes('+') ? l : `${l} to ${l + 9}`} years: ${plural(v, 'person', 'people')}`),
    colsHTML('Age at first marriage', 'Women and men together.', bin(L.filter(x => x.wa).map(x => x.wa.y), 5, 15, 60, true), (l, v) => `${String(l).includes('+') ? l : `${l} to ${l + 4}`} years: ${plural(v, 'person', 'people')}`), colsHTML('Children per couple', 'Couples with children, complete by now.', kids, (l, v) => `${l} ${l === 1 ? 'child' : 'children'}: ${plural(v, 'couple')}`),
    colsHTML('Births by month', pt(births, 'births'), births, (l, v) => `${l}: ${plural(v, 'birth')}`), colsHTML('Marriages by month', pt(weds, 'marriages'), weds, (l, v) => `${l}: ${plural(v, 'marriage')}`), colsHTML('Deaths by month', pt(deaths, 'deaths'), deaths, (l, v) => `${l}: ${plural(v, 'death')}`),
    by('Lifespan by century of birth', 'Middle age at death, children included, where at least five are known.', 'age'), by('Lifespan of those who reached 20', 'The same without early deaths.', 'adult'), by('Women marry at', 'Middle age at first marriage, by century of birth.', 'wf'), by('Men marry at', 'Middle age at first marriage, by century of birth.', 'wm')].join('');
  return ages.length + births.reduce((a, e) => a + e[1], 0) ? `<div class="stgrid">${html}</div>` : '<p class="missing">There are not enough dates in this file.</p>';
}

/* ---- tables: every column sorts, and the filters stay while one looks around ---- */
let stT = {D: null, by: {}};
const yCell = d => d?.y ? `<span title="${esc(d.text || '')}">${d.qual ? 'c. ' : ''}${d.y}</span>` : '', aCell = a => a ? `${a.approx ? 'c. ' : ''}${a.y}` : '', dotsOf = bits => [1, 2, 3, 4].filter(i => bits & 1 << i - 1).map(i => `<i class="bd" style="--c:var(--b${i})" title="${esc(branchInfo()[i - 1].name)}"></i>`).join(''), bitNames = bits => branchInfo().filter(x => bits & 1 << x.i - 1).map(x => x.name).join('; ');
// a column: k, label, v: what it sorts by, h: how it shows, t: what goes into the CSV file, n: a number
const col = (k, label, v, h, o = {}) => ({k, label, v, h: h || (x => `<span title="${esc(String(v(x) ?? ''))}">${esc(String(v(x) ?? ''))}</span>`), t: o.t || v, n: o.n, w: Math.max(o.w || (o.n ? 78 : 150), label.length * 7.6 + 42)}); // w: its width, whatever is in it
const numCol = (k, label, v, o = {}) => col(k, label, v, x => v(x) ? v(x).toLocaleString() : v(x) === 0 && !o.blank ? '<span class="missing">0</span>' : '', {n: true, ...o}), dateCol = (k, label, d) => col(k, label, x => d(x)?.sort ?? null, x => yCell(d(x)), {n: true, t: x => d(x)?.text || d(x)?.y}), ageCol = (k, label, a) => col(k, label, x => a(x)?.v ?? null, x => aCell(a(x)), {n: true, t: x => a(x)?.y}), pCol = (k, label, p) => col(k, label, x => norm(`${p(x).surname} ${p(x).given}`), x => `<button class="link" data-go="${esc(p(x).id)}">${esc(p(x).name)}</button>`, {t: x => p(x).name, w: 200}), plCol = (k, label, pl) => col(k, label, x => pl(x) ? norm(placeKey(pl(x))) : null, x => pl(x) ? `<button class="link q" data-place="${esc(placeKey(pl(x)))}" title="${esc(pl(x))}">${esc(shortPlace(pl(x)))}</button>` : '', {t: pl, w: 190});
const groupRows = (list, keyOf, more) => { const m = new Map(); for (const x of list) for (const k of keyOf(x)) if (k){ const g = m.get(k); g ? g.push(x) : m.set(k, [x]); } return [...m].map(([k, l]) => { const ys = minMax(l.map(x => x.bd?.y)), ages = l.filter(x => x.age?.y >= 1).map(x => x.age.y); return {k, l, n: l.length, a: ys?.[0] ?? null, z: ys?.[1] ?? null, life: ages.length >= 3 ? median(ages) : null, bits: l.reduce((s, x) => s | x.bits, 0), ...more?.(l, k)}; }); };
const topOf = a => countOf(a)[0]?.[0] || null;
const branchCol = col('branch', 'Branch', x => x.bits || null, x => dotsOf(x.bits), {t: x => bitNames(x.bits), w: 90}), nameCols = [numCol('a', 'First birth', x => x.a, {blank: true}), numCol('z', 'Last birth', x => x.z, {blank: true}), numCol('life', 'Usual age at death', x => x.life, {blank: true})];
for (const c of nameCols.slice(0, 2)) c.h = x => c.v(x) ?? '';
const ST_TABLES = {
  people: {what: ['person', 'people'], sort: ['born', 1], rows: statPeople, find: x => `${x.p.name} ${x.p.birth?.place || ''} ${x.p.death?.place || ''}`, year: x => x.bd?.y, yl: 'Born',
    cols: () => [pCol('name', 'Name', x => x.p), dateCol('born', 'Born', x => x.bd), plCol('where', 'Birthplace', x => x.p.birth?.place), dateCol('died', 'Died', x => x.dd), ageCol('age', 'Age', x => x.age || x.now), ageCol('wed', 'Married at', x => x.wa), numCol('kids', 'Children', x => x.kids), numCol('grand', 'Grandchildren', x => x.grand), numCol('desc', 'Descendants', x => x.desc), ageCol('mo', 'Mother’s age', x => x.moAge), ageCol('fa', 'Father’s age', x => x.faAge), col('gen', 'Generation', x => x.gen, x => x.gen == null ? '' : genTag(genOf(hub()) + x.gen), {n: true}), branchCol],
    picks: [['sex', 'Women and men', [['F', 'Women'], ['M', 'Men']], (x, v) => x.p.sex === v], ['who', 'Everyone', [['anc', 'Ancestors'], ['desc', 'Descendants'], ['blood', 'Related by blood', true], ['in', 'Not related by blood', true], ['alive', 'Presumably living'], ['full', 'Birth and death known']], (x, v) => v === 'anc' ? x.gen > 0 : v === 'desc' ? x.gen < 0 : v === 'blood' ? x.bits > 0 : v === 'in' ? !x.bits : v === 'alive' ? x.alive : !!x.age], ['kids', 'Any number of children', [['0', 'No children'], ['1', '1 to 4 children'], ['5', '5 or more']], (x, v) => v === '0' ? !x.kids : v === '1' ? x.kids > 0 && x.kids < 5 : x.kids > 4]]},
  couples: {what: ['couple', 'couples'], sort: ['len', -1], rows: statCouples, find: x => `${x.h.name} ${x.w.name} ${x.place || ''}`, year: x => x.wed?.y, yl: 'Married',
    cols: () => [pCol('h', 'Husband', x => x.h), pCol('w', 'Wife', x => x.w), dateCol('wed', 'Married', x => x.wed), plCol('where', 'Place', x => x.place), ageCol('ha', 'His age', x => x.ha), ageCol('wa', 'Her age', x => x.wa), numCol('gap', 'Age difference', x => x.gap), col('len', 'Years married', x => x.len?.v ?? null, x => aCell(x.len) + (x.sofar && x.len ? ' so far' : ''), {n: true, t: x => x.len?.y}), numCol('kids', 'Children', x => x.kids), numCol('span', 'First to last child', x => x.span, {blank: true})],
    picks: [['kids', 'Any number of children', [['0', 'No children'], ['1', '1 to 4 children'], ['5', '5 or more']], (x, v) => v === '0' ? !x.kids : v === '1' ? x.kids > 0 && x.kids < 5 : x.kids > 4], ['end', 'All marriages', [['div', 'Divorced'], ['long', '50 years or more']], (x, v) => v === 'div' ? !!x.f.divorced : x.len?.y >= 50]]},
  surnames: {what: ['surname', 'surnames'], sort: ['n', -1], rows: b => stMemo('sur', b, () => groupRows(statPeople(b), x => [x.p.surname], l => ({pl: topOf(l.map(x => x.p.birth?.place)), g: topOf(l.map(x => x.p.given && firstName(x.p)))}))), find: x => x.k, year: x => x.a, yl: 'First birth',
    cols: () => [col('k', 'Surname', x => norm(x.k), x => `<button class="link" data-sur="${esc(x.k)}">${esc(x.k)}</button>`, {t: x => x.k}), numCol('n', 'People', x => x.n), ...nameCols, plCol('pl', 'Most often born in', x => x.pl), col('g', 'Top first name', x => x.g), branchCol]},
  given: {what: ['name', 'names'], sort: ['n', -1], rows: b => stMemo('giv', b, () => groupRows(statPeople(b), x => x.p.given ? [firstName(x.p)] : [], l => ({f: l.filter(x => x.p.sex === 'F').length, m: l.filter(x => x.p.sex === 'M').length, s: topOf(l.map(x => x.p.surname))}))), find: x => x.k, year: x => x.a, yl: 'First birth',
    cols: () => [col('k', 'First name', x => norm(x.k), x => `<b>${esc(x.k)}</b>`, {t: x => x.k}), numCol('n', 'People', x => x.n), numCol('f', 'Women', x => x.f), numCol('m', 'Men', x => x.m), ...nameCols, col('s', 'Top surname', x => x.s), branchCol], picks: [['sex', 'Women and men', [['F', 'Women'], ['M', 'Men']], (x, v) => v === 'F' ? x.f > x.m : x.m > x.f]]},
  places: {what: ['place', 'places'], sort: ['n', -1], rows: b => stMemo('pla', b, () => { const by = new Map(statPeople(b).map(x => [x.p.id, x])), m = new Map(); for (const e of allEvents()){ if (!e.e.place) continue; const on = [e.pid, e.pid2].filter(id => by.has(id)); if (!on.length) continue; const k = placeKey(e.e.place), g = m.get(k) || m.set(k, {k, ids: new Set(), ev: 0, births: 0, weds: 0, deaths: 0, ys: []}).get(k); g.ev++; on.forEach(id => g.ids.add(id)); if (e.e.date?.y) g.ys.push(e.e.date.y); if (e.e.tag === 'BIRT') g.births++; if (e.e.tag === 'MARR') g.weds++; if (e.e.tag === 'DEAT') g.deaths++; } return [...m.values()].map(g => { const r = minMax(g.ys); return {...g, n: g.ids.size, a: r?.[0] ?? null, z: r?.[1] ?? null, s: topOf([...g.ids].map(id => P(id).surname)), bits: [...g.ids].reduce((t, id) => t | branchBits(id), 0), c: countryOf(g.k)}; }); }), find: x => x.k, year: x => x.a, yl: 'First event',
    cols: () => [col('k', 'Place', x => norm(x.k), x => `<button class="link" data-place="${esc(x.k)}" title="${esc(x.k)}">${esc(placeParts(x.k)[0])}</button>`, {t: x => x.k}), col('c', 'Country or region', x => x.c), numCol('n', 'People', x => x.n), numCol('ev', 'Events', x => x.ev), numCol('births', 'Births', x => x.births), numCol('weds', 'Marriages', x => x.weds), numCol('deaths', 'Deaths', x => x.deaths), col('a', 'First', x => x.a, null, {n: true}), col('z', 'Last', x => x.z, null, {n: true}), col('s', 'Top surname', x => x.s), branchCol]},
  jobs: {what: ['occupation', 'occupations'], sort: ['n', -1], rows: b => stMemo('job', b, () => groupRows(statPeople(b), x => [...new Set(x.p.events.filter(e => e.tag === 'OCCU' && e.value).map(e => cap(e.value.trim())))], l => ({f: l.filter(x => x.p.sex === 'F').length, m: l.filter(x => x.p.sex === 'M').length, s: topOf(l.map(x => x.p.surname))}))), find: x => x.k, year: x => x.a, yl: 'First birth',
    cols: () => [col('k', 'Occupation', x => norm(x.k), x => `<b>${esc(x.k)}</b>`, {t: x => x.k}), numCol('n', 'People', x => x.n), numCol('f', 'Women', x => x.f), numCol('m', 'Men', x => x.m), ...nameCols, col('s', 'Top surname', x => x.s), branchCol]}
};
const tState = k => { if (stT.D !== D) stT = {D, by: {}}; return stT.by[k] ??= {sort: ST_TABLES[k].sort[0], dir: ST_TABLES[k].sort[1], q: '', from: '', to: '', pick: {}, n: 100}; };
function tRows(k, b){
  const T = ST_TABLES[k], s = tState(k), c = T.cols().find(c => c.k === s.sort) || T.cols()[0], words = norm(s.q).split(/\s+/).filter(Boolean), from = +s.from || null, to = +s.to || null;
  const l = T.rows(b).filter(x => (!words.length || (t => words.every(w => t.includes(w)))(norm(T.find(x)))) && (!from && !to || (y => y != null && (!from || y >= from) && (!to || y <= to))(T.year(x))) && (T.picks || []).every(([id, , , ok]) => !s.pick[id] || ok(x, s.pick[id])));
  return l.map(x => [x, c.v(x)]).sort(([, p], [, q]) => p == null || q == null ? (p == null) - (q == null) : (typeof p === 'string' ? p.localeCompare(q) : p - q) * s.dir).map(x => x[0]); // the unknown always come last
}
function tableBody(k, b){
  const T = ST_TABLES[k], s = tState(k), cols = T.cols(), l = tRows(k, b), all = T.rows(b).length, on = s.q || s.from || s.to || Object.values(s.pick).some(Boolean);
  return `<p class="hint tn" role="status">${l.length === all ? plural(all, ...T.what) : `${l.length.toLocaleString()} of ${plural(all, ...T.what)}`}${on ? ' <button class="link" data-stclear>Clear filters</button>' : ''}${l.length ? '<button class="link csv" data-stcsv>Save as CSV</button>' : ''}</p>
    ${l.length ? `<div class="stw"><table class="sts" style="min-width:${Math.round(56 + cols.reduce((a, c) => a + c.w, 0))}px"><colgroup><col style="width:56px">${cols.map(c => `<col style="width:${Math.round(c.w)}px">`).join('')}</colgroup><thead><tr><td></td>${cols.map(c => `<th scope="col"${c.n ? ' class="n"' : ''} aria-sort="${s.sort === c.k ? s.dir > 0 ? 'ascending' : 'descending' : 'none'}"><button data-stsort="${c.k}">${c.label}<i>${s.sort === c.k ? s.dir > 0 ? '▲' : '▼' : ''}</i></button></th>`).join('')}</tr></thead><tbody>${l.slice(0, s.n).map((x, i) => `<tr><td>${(i + 1).toLocaleString()}</td>${cols.map(c => `<td${c.n ? ' class="n"' : ''}>${c.h(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${l.length > s.n ? `<button class="btn" data-stmore>Show ${Math.min(200, l.length - s.n)} more (${(l.length - s.n).toLocaleString()} left)</button>` : ''}` : '<p class="missing">Nothing matches these filters.</p>'}`;
}
function tableHTML(k, b){
  const T = ST_TABLES[k], s = tState(k), opt = (v, l, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`;
  return `<div class="lh stl"><input type="search" data-stf="q" value="${esc(s.q)}" placeholder="Filter ${T.what[1]}…" aria-label="Filter ${T.what[1]}" autocomplete="off" spellcheck="false">${(T.picks || []).map(([id, any, os]) => `<select data-stp="${id}" aria-label="${any}">${opt('', any, s.pick[id] || '')}${os.map(([v, l, far]) => far && !state.page.wide ? opt(v, l, s.pick[id]).replace('<option', '<option disabled') : opt(v, l, s.pick[id])).join('')}</select>`).join('')}<span class="yr"><label>${T.yl} <input type="number" data-stf="from" value="${esc(s.from)}" placeholder="from" aria-label="${T.yl} from year"></label><label>to <input type="number" data-stf="to" value="${esc(s.to)}" placeholder="year" aria-label="${T.yl} to year"></label></span></div><div id="stBody">${tableBody(k, b)}</div>`;
}
const drawTable = () => { const g = state.page; $('#stBody').innerHTML = tableBody(g.key, g.tab); };

function statsHTML(b, sec){
  const info = branchInfo(), got = statScopes(); if (b !== 'all' && b && !got.some(x => x.i === b) || b === 'all' && got.length < 2) b = 0; if (!ST_SECS[sec]) sec = 'overview';
  const tab = (k, label, c, title) => `<button data-stats="${k}" aria-pressed="${k === b}"${c ? ` style="--c:var(--b${c})"` : ''} title="${esc(title)}">${c ? '<i></i>' : ''}${esc(label)}</button>`;
  const tabs = got.length ? `<div class="sttabs">${tab(0, 'All branches', 0, 'Everyone who counts')}${got.map(x => tab(x.i, x.name, x.i, `${cap(x.role)} of ${P(hub()).name}`)).join('')}${got.length > 1 ? tab('all', 'Side by side', 0, 'Compare the branches') : ''}</div>` : '';
  const x = b && b !== 'all' && info[b - 1], home = esc(firstName(P(hub()))), who = p => `<button class="link" data-go="${esc(p.id)}">${esc(p.name)}</button>`;
  const body = b === 'all' ? `${riverSVG([...kinScope()].map(P).filter(p => branchBits(p.id)))}${statsTable(got)}` : sec === 'overview' ? overviewHTML(b) : sec === 'records' ? recordsHTML(b) : sec === 'chains' ? chainsHTML(b) : sec === 'life' ? lifeHTML(b) : tableHTML(sec, b);
  const wide = !!state.page.wide, up = ancestorsDist(hub()).size - 1, down = descDist(hub()).size - 1, rest = D.people.size - connected(hub()).size, me = who(P(hub()));
  const lead = b === 'all' ? `The four branches of ${me} compared.` : b ? `Through ${x.id ? `${who(P(x.id))}, ${home}’s ${x.role}` : `${home}’s ${x.role}`}.` : `Counted from ${me}: ${plural(up, 'ancestor')}, ${plural(down, 'descendant')}, ${(connected(hub()).size - directLine(hub()).size).toLocaleString()} indirectly related.`;
  const foot = rest ? `<p class="missing">${plural(rest, 'person', 'people')} in this file ${rest === 1 ? 'has' : 'have'} no known connection to ${home} and never count${rest === 1 ? 's' : ''}.</p>` : '';
  const from = `<div class="stw0"><label class="chk"><input type="checkbox" data-kinwide${wide ? ' checked' : ''}><span>Include indirectly related people <small>brothers and sisters, cousins, partners and their families</small></span></label>${hubBtn('link')}</div>`;
  return `<nav class="pnav top"><div class="wrap"><div class="chips tabs">${Object.entries(ST_SECS).map(([k, l]) => `<button data-stsec="${k}" aria-current="${b !== 'all' && k === sec}">${l}</button>`).join('')}</div>${closeBtn()}</div></nav><div class="wrap body stp${b !== 'all' && ST_TABLES[sec] ? ' wide' : ''}${b && b !== 'all' ? ' stb' : ''}"${b && b !== 'all' ? ` style="--c:var(--b${b})"` : ''}><h1>Statistics</h1>${tabs}${from}<p class="lead">${lead}</p>${body}${foot}</div>`;
}
function overviewHTML(b){
  const t = statsOf(b), home = esc(firstName(P(hub()))), who = p => `<button class="link" data-go="${esc(p.id)}">${esc(p.name)}</button>`, all = sec => `<button class="link" data-stsec="${sec}">See all</button>`;
  const pad = k => '<div class="barrow nil" aria-hidden="true"><span class="lb">–</span><span class="tr"></span><span class="v">0</span></div>'.repeat(Math.max(0, k)); // room for all of them, so that nothing moves when who counts changes
  const box = (title, a, n, none, sec) => `<div><h3>${title}${sec ? ` ${all(sec)}` : ''}</h3>${bars(a.slice(0, n), Math.max(1, ...a.map(e => e[1]))).replace(/<\/div>$/, () => (n < 99 ? pad(n - a.length) : '') + '</div>')}${a.length ? '' : `<p class="missing">${none}</p>`}</div>`, kpi = (v, l) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`, shared = b ? t.ppl.filter(p => branchBits(p.id) !== 1 << b - 1).length : 0, line = statChains(b)[0];
  const facts = [['Earliest known ancestor', t.first && `${who(t.first)}, born ${around(t.first)}${byYear(t.first)}`], ['Longest life', t.oldest && `${who(t.oldest.p)}, ${t.oldest.a.approx ? 'about ' : ''}${t.oldest.a.y} years`], ['Most children', t.big && (t.big.husb || t.big.wife) && `${[t.big.husb, t.big.wife].filter(Boolean).map(id => who(P(id))).join(' and ')}, ${t.big.children.length}`, 2],
    ['Longest line', line && `${plural(line.runs[0].length, 'generation')}, ${who(P(line.runs[0][0]))} to ${who(P(line.runs[0].at(-1)))}`, 2], ['Usual age at marriage', (t.wf.length >= 5 || t.wm.length >= 5) && [t.wf.length >= 5 && `women ${median(t.wf)}`, t.wm.length >= 5 && `men ${median(t.wm)}`].filter(Boolean).join(', ')], ['Children per couple', t.kids && `${t.kids.toFixed(1)} on average`]];
  return `<div class="st-top">${t.anc.size ? `<figure>${miniFan(b, 440)}<figcaption>${b ? 'Known ancestors in this branch' : `${home}’s known ancestors`}, up to nine generations</figcaption></figure>` : ''}<div><div class="kpis">${kpi(t.ppl.length.toLocaleString(), b ? `people (${pct(t.ppl.length / kinScope().size)})` : 'people')}${kpi(t.anc.size.toLocaleString(), 'direct ancestors')}${kpi(t.years || '—', 'years covered')}${kpi(t.life ? Math.round(t.life) : '—', 'average lifespan')}</div>
      ${facts.some(x => x[1]) ? `<dl class="stf">${facts.map(([l, v, two]) => `<dt>${l}</dt><dd${two ? ' class="d2"' : ''}>${v || '<span class="missing">–</span>'}</dd>`).join('')}</dl><p><button class="link" data-stsec="records">All records</button> · <button class="link" data-stsec="chains">Longest chains</button></p>` : ''}</div></div>${riverSVG(t.ppl, b)}
    <div class="stgrid">${box('Most common surnames', t.sur, 10, 'None recorded.', 'surnames')}${box('Most common first names', t.giv, 10, 'None recorded.', 'given')}${box('Births by century', t.cent, 99, 'No birth dates.')}${box('Countries and regions', t.places, 8, 'No places.', 'places')}${box('Occupations', t.jobs, 8, 'None recorded.', 'jobs')}${t.anc.size ? `<div><h3>How far back ${b ? 'this branch' : `${home}’s ancestry`} is known</h3>${completenessHTML(t.pc)}</div>` : ''}</div>
    ${b ? '' : onThisDay(kinScope())}${migrationSVG(t.ppl)}
    ${b ? `<div class="pa"><button class="btn sm" data-statsdo="tree">Show in the tree</button><button class="btn sm" data-statsdo="map">Show on the map</button></div>` : ''}
    <p class="missing">${t.sex.map(([s, v]) => `${v.toLocaleString()} ${s === 'M' ? 'male' : s === 'F' ? 'female' : 'unknown'}`).join(' · ')}${shared ? ` · ${shared.toLocaleString()} also belong to another branch` : ''}${!b && D.source ? ` · exported by ${esc(D.source)}` : ''}${!b && D.version ? ` · GEDCOM ${esc(D.version)}` : ''}</p>`;
}
function statsTable(got){
  const ts = got.map(x => statsOf(x.i)), none = '<span class="missing">–</span>', top = a => a.length ? esc(a[0][0]) : none, mid = a => a.length >= 5 ? median(a) : none;
  const rows = [['People', t => t.ppl.length.toLocaleString(), t => t.ppl.length], ['Direct ancestors', t => t.anc.size.toLocaleString(), t => t.anc.size], ['Generations back', t => t.back, t => t.back], ['Earliest known birth', t => t.first ? cap(around(t.first)) + byYear(t.first) : none], ['Average lifespan', t => t.life ? Math.round(t.life) : none, t => t.life], ['Women marry at', t => mid(t.wf)], ['Men marry at', t => mid(t.wm)], ['Children per couple', t => t.kids ? t.kids.toFixed(1) : none, t => t.kids], ['Top surname', t => top(t.sur)], ['Top given name', t => top(t.giv)], ['Main country or region', t => top(t.places)], ['Top occupation', t => top(t.jobs)]];
  return `<div class="stt"><table><thead><tr><td></td>${got.map(x => `<th scope="col"><button data-stats="${x.i}" style="--c:var(--b${x.i})">${miniFan(x.i, 110)}<i></i>${esc(x.name)}<small>${x.role}</small></button></th>`).join('')}</tr></thead><tbody>${rows.map(([l, f, n]) => { const max = n && Math.max(...ts.map(t => n(t) || 0)); return `<tr><th scope="row">${l}</th>${ts.map(t => `<td style="--c:var(--b${t.b})">${f(t)}${max ? `<u style="width:${((n(t) || 0) / max * 100).toFixed(0)}%"></u>` : ''}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div><p class="missing">A branch is one grandparent and that grandparent’s ancestors${state.page.wide ? ', with everyone descended from them' : ''}, so ${esc(firstName(P(hub())))} ${state.page.wide ? 'and close family count' : 'counts'} in more than one. Ages at marriage are the middle value, shown where at least five are known.</p>`;
}
async function saveTable(k, b){
  const cell = v => { let t = String(v ?? ''); if (/^[=+\-@]/.test(t)) t = "'" + t; return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }, cols = ST_TABLES[k].cols(), l = tRows(k, b);
  if (await download(new Blob(['\ufeff' + [cols.map(c => c.label), ...l.map(x => cols.map(c => c.t(x)))].map(r => r.map(cell).join(',')).join('\r\n')], {type: 'text/csv'}), `${ST_SECS[k]}${b ? ` ${branchInfo()[b - 1].name}` : ''}.csv`)) toast(`Saved ${plural(l.length, ...ST_TABLES[k].what)}`);
}
pageEl.addEventListener('click', e => {
  const g = state.page, b = e.target.closest('button'); if (g?.k !== 'stats' || !b) return; const d = b.dataset, again = s => pageEl.querySelector(s)?.focus({preventScroll: true});
  if (d.stats){ const y = pageEl.scrollTop; showStats(d.stats); pageEl.scrollTop = y; again(`.sttabs [data-stats="${d.stats}"]`); } else if (d.stsec){ showStats(g.tab === 'all' ? 0 : g.tab, d.stsec); again(`.tabs [data-stsec="${d.stsec}"]`); }
  else if (d.statsdo) d.statsdo === 'map' ? branchOnMap(g.tab) : branchInTree(g.tab);
  else if (d.stpath){ const [i, k] = d.stpath.split(':'), c = statChains(g.tab)[i], ids = c.runs[k]; showPath(ids, `${c.title}: ${P(ids[0]).name} to ${P(ids.at(-1)).name}`); }
  else if (d.stsort){ const s = tState(g.key), c = ST_TABLES[g.key].cols().find(c => c.k === d.stsort); if (s.sort === c.k) s.dir = -s.dir; else { s.sort = c.k; s.dir = c.n && c.k !== 'born' && c.k !== 'a' ? -1 : 1; } const x = $('.stw').scrollLeft; drawTable(); $('.stw').scrollLeft = x; again(`[data-stsort="${c.k}"]`); }
  else if (d.stmore != null){ tState(g.key).n += 200; drawTable(); } else if (d.stcsv != null) saveTable(g.key, g.tab);
  else if (d.stclear != null){ Object.assign(tState(g.key), {q: '', from: '', to: '', pick: {}, n: 100}); refreshPage(); }
});
pageEl.addEventListener('input', e => { const g = state.page, d = e.target.dataset; if (g?.k !== 'stats' || !(d.stf || d.stp)) return; const s = tState(g.key); if (d.stf) s[d.stf] = e.target.value; else s.pick[d.stp] = e.target.value; s.n = 100; drawTable(); });
function branchInTree(b){ const ids = ofBranch(counting(state.page) ? kinScope() : D.people.keys(), b); showIn(ids, `${branchInfo()[b - 1].name}’s branch: ${plural(ids.length, 'person', 'people')}`); }
function showIn(ids, label){ const from = hub(); step(() => { state.page = null; if (prefs.view !== 'tree') setView('tree'); if (state.root !== from) reroot(from); lightUp(ids, label, 400); }); }
function branchOnMap(b){ openBrowse('map', null, {...countFrom(), id: hub()}); mp.pin = b; litCard(); mapSoon(); }
const showKeys = () => openDialog(KeysDialog, '', 'keys');

/* ---------- files ---------- */
const idb = {
  open(){ return new Promise((res, rej) => { const r = indexedDB.open('kindred', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
  async run(mode, fn){ try { const db = await this.open(); return await new Promise((res, rej) => { const tx = db.transaction('files', mode); const r = fn(tx.objectStore('files')); tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error); }); } catch (e) { return null; } },
  put(v){ return this.run('readwrite', s => s.put(v, 'last')); },
  get(){ return this.run('readonly', s => s.get('last')); },
  del(){ return this.run('readwrite', s => s.delete('last')); },
  putDir(name, dir){ return this.run('readwrite', s => s.put(dir, 'pics:' + name)); },
  getDir(name){ return this.run('readonly', s => s.get('pics:' + name)); },
};
let busyTimer = 0;
function busy(text){ clearTimeout(busyTimer); if (text == null){ $('#busy').hidden = true; return; } $('#busyText').textContent = text; busyTimer = setTimeout(() => { $('#busy').hidden = false; }, 120); }
let toastTimer = 0;
function toast(msg){ const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, 4200); }
const frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
const fmtBytes = n => n < 1024 * 1024 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB';

async function loadText(text, name, opts = {}){
  busy(`Building the tree for ${name}…`);
  await frame();
  let data;
  try { data = buildData(parseTree(text)); }
  catch (e){ busy(null); toast('Could not read this file: ' + e.message); return false; }
  if (!data.people.size){ busy(null); toast('No people found — is this a GEDCOM file?'); return false; }
  const link = D ? null : location.hash.slice(1); rememberView(); D = data; cmp = null; state.page = null;
  if (state.fileName !== name) clearPics();
  state.text = text; state.fileName = name; state.fileKey = name + ':' + text.length;
  buildTokens();
  if (opts.save !== false && text.length < 80e6) idb.put({name, text});
  const recalled = recallFile();
  const l = link ? readLink(link) : null, fromHash = l?.focus; if (l?.view) prefs.view = l.view;
  const saved = ls.get('kindred.focus.' + state.fileKey, null);
  state.focus = fromHash || (saved && D.people.has(saved) ? saved : D.home);
  const savedRoot = ls.get('kindred.root.' + state.fileKey, null);
  state.root = l?.root || (savedRoot && D.people.has(savedRoot) ? savedRoot : state.focus);
  const savedHome = ls.get('kindred.home.' + state.fileKey, null);
  state.home = savedHome && D.people.has(savedHome) ? savedHome : D.home;
  nav.i = -1; nav.list = [];
  if (!savedRoot && fromHash && !l.root && ancestorsDist(state.home).has(fromHash)) state.root = state.home;
  state.exp = autoExpansion(state.root);
  if (recalled?.exp && recalled.root === state.root){ const set = a => new Set((a || []).filter(id => D.people.has(id))); state.exp = {up: set(recalled.exp.up), down: set(recalled.exp.down), sib: set(recalled.exp.sib)}; }
  $('#fileName').textContent = name;
  $('#fileCount').textContent = `${D.people.size.toLocaleString()} people`;
  for (const id of ['fileChip', 'browseBtn', 'statsBtn', 'searchBox', 'viewSeg', 'panelBtn', 'zoomCtl', 'lensBox', 'trail']) $('#' + id).hidden = false;
  $('#welcome').hidden = true;
  lensCache = null; state.hl = null; state.tt = null;
  clearLayers();
  setPanel(prefs.panel && innerWidth > 720);
  nav.deep = 1; // opening a file is where the history starts, not a step in it
  try { render({initial: true}); if (!shows(state.focus)) goTo(state.focus); restoreCam(); renderPanel(); } finally { nav.deep = 0; }
  if (l) followLink(l, true); else resetNav();
  busy(null);
  recallPics();
  return true;
}
async function loadFile(file){
  if (!file) return;
  busy(`Reading ${file.name} (${fmtBytes(file.size)})…`);
  try { const text = decode(await file.arrayBuffer()); await loadText(text, file.name); }
  catch (e){ busy(null); toast('Could not open this file: ' + e.message); }
}
function closeFile(){
  cmp = null;
  rememberView();
  D = null; state.text = ''; state.focus = null; state.page = null; resetNav();
  idb.del();
  state.hl = null; lensCache = null; clearLayers(); setTT(false);
  stage.classList.remove('dimmed'); rail.hidden = genHead.hidden = true;
  for (const id of ['fileChip', 'browseBtn', 'statsBtn', 'searchBox', 'viewSeg', 'panelBtn', 'zoomCtl', 'genTree', 'genFan', 'genTime', 'genPed', 'genFilm', 'filmHud', 'lensBox', 'legend', 'hlPill']) $('#' + id).hidden = true;
  app.classList.add('no-panel');
  $('#welcome').hidden = false;
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
}
function loadSample(){ loadText($('#sample-ged').textContent.trim(), 'Lindqvist sample family.ged'); }
$('#fileIn').addEventListener('change', e => { loadFile(e.target.files[0]); e.target.value = ''; });
/* The folder with the pictures. Where the browser can remember a folder (Chromium), it is kept per file name and only what the file mentions is opened;
   elsewhere it is chosen again each time. Either way only read. */
$('#dirIn').addEventListener('change', e => {
  const fs = [...e.target.files].filter(f => IMG_EXT.test(f.name)); e.target.value = '';
  if (!D || !fs.length) { if (D) toast('No pictures in this folder'); return; }
  clearPics(); pics.name = fs[0].webkitRelativePath.split('/')[0]; for (const f of fs) addPic(f.webkitRelativePath || f.name, f);
  showPics();
});
const allMedia = () => [...[...D.people.values()].flatMap(p => [...p.media, ...p.docs, ...p.events.flatMap(e => e.docs)]), ...[...D.families.values()].flatMap(f => f.events.flatMap(e => e.docs))];
function showPics(quiet){
  if (!quiet){ const fs = new Set(allMedia().filter(m => isImage(m) && !/^(https?|data|blob):/i.test(m.file)).map(m => m.file)), n = [...fs].filter(findPic).length; toast(fs.size ? `${n.toLocaleString()} of ${plural(fs.size, 'picture')} found in “${pics.name}”` : 'This file does not mention any pictures'); }
  render({instant: true}); renderPanel(); refreshPage(); if (dlg.open && state.dlg?.startsWith('doc\n')) drawDoc();
}
async function choosePics(){
  if (!window.showDirectoryPicker){ $('#dirIn').click(); return; }
  let dir; try { dir = await showDirectoryPicker({id: 'kindred-pics', mode: 'read'}); } catch (e) { if (e.name !== 'AbortError') $('#dirIn').click(); return; } // not allowed inside a frame
  if (!D) return; idb.putDir(state.fileName, dir); await usePics(dir);
}
async function usePics(dir, quiet){
  const d = D, want = new Set(allMedia().filter(isImage).flatMap(m => [m.file, unpercent(m.file)]).map(t => picPath(t).at(-1))), found = [];
  const walk = async (h, path, deep) => { for await (const [name, x] of h.entries()){ if (name[0] === '.') continue; if (x.kind === 'directory'){ if (deep < 12) await walk(x, `${path}/${name}`, deep + 1); } else if (want.has(picPath(name)[0])) found.push([`${path}/${name}`, await x.getFile()]); } };
  if (!quiet) busy(`Looking for pictures in ${dir.name}…`);
  try { await walk(dir, dir.name, 0); } catch (e) { if (D === d && !quiet) toast('Could not read this folder: ' + e.message); return; } finally { if (!quiet) busy(null); }
  if (D !== d) return; // another file was opened meanwhile
  clearPics(); pics.name = dir.name; for (const [path, f] of found) addPic(path, f);
  showPics(quiet);
}
async function recallPics(){ // the folder linked last time, if the browser still allows it; else a button asks
  const d = D, dir = await idb.getDir(state.fileName); if (!dir || D !== d) return;
  let ok = ''; try { ok = await dir.queryPermission({mode: 'read'}); } catch (e) { return; }
  if (D !== d) return; if (ok === 'granted') await usePics(dir, true); else if (ok === 'prompt' && !pics.n){ pics.wait = dir; showPics(true); }
}
async function allowPics(){
  const dir = pics.wait; if (!dir){ choosePics(); return; }
  let ok = ''; try { ok = await dir.requestPermission({mode: 'read'}); } catch (e) {}
  if (ok === 'granted') await usePics(dir); else toast('The pictures stay hidden until you allow access');
}
let dragDepth = 0;
addEventListener('dragenter', e => { if ([...e.dataTransfer.types].includes('Files')){ dragDepth++; $('#drop').hidden = false; } });
addEventListener('dragleave', () => { if (--dragDepth <= 0){ dragDepth = 0; $('#drop').hidden = true; } });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); dragDepth = 0; $('#drop').hidden = true; const f = e.dataTransfer.files[0]; if (f) loadFile(f); });

/* ---------- menu & actions ---------- */
const menu = $('#menu'), menuBtn = $('#menuBtn');
function closeMenu(){ menu.hidden = true; menuBtn.setAttribute('aria-expanded', 'false'); }
menuBtn.onclick = e => {
  e.stopPropagation();
  const open = menu.hidden;
  for (const b of menu.querySelectorAll('[data-need=file]')) b.hidden = !D;
  for (const g of menu.querySelectorAll('.mg')) g.hidden = !g.querySelector('button:not([hidden])');
  menu.classList.toggle('bare', !D); if (D) $('#mgWho').textContent = P(state.focus).name;
  menu.hidden = !open; menuBtn.setAttribute('aria-expanded', open);
  menu.style.maxHeight = innerHeight - menuBtn.getBoundingClientRect().bottom - 14 + 'px';
};
menu.addEventListener('keydown', e => { // arrows walk through the entries, Escape leaves
  const all = [...menu.querySelectorAll('button')].filter(b => b.offsetParent), i = all.indexOf(document.activeElement), to = {ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: all.length - 1}[e.key];
  if (to != null){ e.preventDefault(); e.stopPropagation(); all[(to + all.length) % all.length].focus(); } else if (e.key === 'Escape'){ e.stopPropagation(); closeMenu(); menuBtn.focus(); }
});
menuBtn.addEventListener('keydown', e => { if (e.key !== 'ArrowDown') return; e.preventDefault(); e.stopPropagation(); if (menu.hidden) menuBtn.click(); [...menu.querySelectorAll('button')].find(b => b.offsetParent).focus(); });
function act(a){
  closeMenu();
  if (a === 'open') $('#fileIn').click();
  else if (a === 'photos' && D) choosePics();
  else if (a === 'pics' && D) allowPics();
  else if (a === 'stats' && D) showStats();
  else if (a === 'relate' && D) openRelate();
  else if (a === 'dive' && D) openDive();
  else if (a === 'without' && D) showWithout(state.page?.k === 'person' ? state.page.id : state.focus);
  else if (a === 'crest' && D) openCrest(state.page?.k === 'person' ? state.page.id : state.focus);
  else if (a === 'chain' && D) openChain();
  else if (a === 'meet' && D) openMeets();
  else if (a === 'file' && D) openBrowse('file');
  else if (a === 'compare' && D) openCompare();
  else if (a === 'map' && D) openBrowse('map');
  else if (a === 'migration' && D) openMigration();
  else if (a === 'day' && D) openDay(state.page?.k === 'person' ? state.page.id : state.focus);
  else if (a === 'clues' && D) openClues();
  else if (a === 'poster' && D) openPoster();
  else if (a === 'cal' && D) openCal();
  else if (a === 'dna' && D) openDNA(state.page?.k === 'person' ? state.page.id : state.focus);
  else if (a === 'notes' && D) openNotes();
  else if (a === 'patterns' && D) openBrowse('patterns');
  else if (a === 'book' && D) openBook();
  else if (a === 'film' && D) startFilm();
  else if (shaped(a) && D){ prefs.shape = a; savePrefs(); setView(a); }
  else if (a === 'checks' && D) showChecks();
  else if (a === 'lines' && D) showLines();
  else if (a === 'browse' && D) openBrowse();
  else if (a === 'profile' && D) openProfile(state.focus);
  else if (a === 'list' && D) showAncestors();
  else if (a === 'export' && D) openExport();
  else if (a === 'share' && D) openShare();
  else if (a === 'sample') loadSample();
  else if (a === 'keys') showKeys();
  else if (a === 'close') closeFile();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) act(b.dataset.act); });
$('#fileChip').onclick = () => showStats();
$('#brand').onclick = e => { e.preventDefault(); overview(); };

/* ---------- keyboard ---------- */
document.addEventListener('keydown', e => {
  const typing = e.target.closest && e.target.closest('input,textarea,select,[contenteditable]');
  if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)){ if (D){ e.preventDefault(); q.focus(); q.select(); } return; }
  if (typing || dlg.open || e.metaKey || e.ctrlKey) return;
  if (e.key === 'Escape'){ closeMenu(); if (dive.on){ endDive(); return; } if (mapOn() && mapKey(e)) return; if (closePage()) return; if (clearHL()) return; if (state.tt){ setTT(false); return; } if (innerWidth <= 980 && prefs.panel) setPanel(false); return; }
  if (e.key === 'o' || e.key === 'O'){ $('#fileIn').click(); return; }
  if (e.key === '?'){ showKeys(); return; }
  if (!D || e.altKey) return;
  if (mapOn() && mapKey(e)) return; if (dive.on && diveKey(e)) return;
  // on a page the arrows scroll, and keys that only steer the chart do nothing
  if (state.page && (/^Arrow/.test(e.key) || e.key === 'Enter' || 'fFcCmMtTrRiIeE+=-_'.includes(e.key))) return;
  const p = P(state.focus);
  const go = x => { if (x){ e.preventDefault(); goTo(x.id); } };
  switch (e.key){
    case 'ArrowUp': e.preventDefault(); go(e.shiftKey ? (motherOf(p) || fatherOf(p)) : (fatherOf(p) || motherOf(p))); break;
    case 'ArrowDown': e.preventDefault(); { const n = towardHome(); go(n && childrenOf(p).some(c => c.id === n) ? P(n) : childrenOf(p)[0]); } break;
    case 'ArrowLeft': case 'ArrowRight': {
      e.preventDefault();
      const f = parentFamily(p); if (!f) break;
      const i = f.children.indexOf(p.id) + (e.key === 'ArrowLeft' ? -1 : 1);
      if (i >= 0 && i < f.children.length) go(P(f.children[i]));
      break;
    }
    case '+': case '=': zoomBy(1.3); break;
    case '-': case '_': zoomBy(1 / 1.3); break;
    case 'f': case 'F': fitView(); break;
    case 'Backspace': e.preventDefault(); goBack(); break;
    case 'h': case 'H': overview(); break;
    case 'l': case 'L': showLines(); break;
    case 'p': case 'P': state.page?.k === 'person' ? closePage() : openProfile(state.focus); break;
    case ' ': if (prefs.view === 'film' && !state.page && document.activeElement?.tagName !== 'BUTTON'){ e.preventDefault(); playFilm(!film.on); } break;
    case 'k': case 'K': state.page?.k === 'chain' ? closePage() : openChain(); break;
    case 'b': case 'B': state.page?.k === 'browse' && !mapOn() ? closePage() : openBrowse(); break;
    case 'a': case 'A': showAncestors(); break;
    case 'c': case 'C': $('[data-zoom=focus]').click(); break;
    case 'm': case 'M': toggleMinimap(); break;
    case 'i': case 'I': setPanel(!prefs.panel); break;
    case 's': case 'S': quick.toggle(state.focus); break;
    case 'e': case 'E': openExport(); break;
    case '1': openTree(); break;
    case 'Enter': if (state.focus !== state.root && !e.target.closest('button,a')) reroot(state.focus); break;
    case 'v': case 'V': bothWays(); break;
    case 'r': case 'R': if (prefs.view === 'tree') resetTree(); break;
    case '2': setView('fan'); break;
    case '3': setView('time'); break;
    case '4': setView('ped'); break;
    case '5': setView('film'); break;
    case '6': if (!mapOn()) openBrowse('map'); break;
    case '7': state.page?.k === 'stats' ? closePage() : showStats(); break;
    case 't': case 'T': if (prefs.view !== 'time' && prefs.view !== 'film') setTT(!state.tt); break;
  }
});

/* =====================================================================
   Kinship — how is X related to R?
   ===================================================================== */
function ancestorsDist(pid, max = 60){
  const m = new Map([[pid, {d: 0, prev: null}]]);
  let gen = [pid];
  for (let d = 1; d <= max && gen.length; d++){
    const next = [];
    for (const id of gen){
      const f = parentFamily(P(id)); if (!f) continue;
      for (const x of [f.husb, f.wife]) if (x && !m.has(x)){ m.set(x, {d, prev: id}); next.push(x); }
    }
    gen = next;
  }
  return m;
}
const ORD = n => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const greats = n => n <= 0 ? '' : n === 1 ? 'great-' : `${n}× great-`;
function bloodLabel(a, b, sex, half){
  const g = (m, f, u) => sex === 'M' ? m : sex === 'F' ? f : u;
  if (b === 0) return a === 1 ? g('father', 'mother', 'parent') : greats(a - 2) + g('grandfather', 'grandmother', 'grandparent');
  if (a === 0) return b === 1 ? g('son', 'daughter', 'child') : greats(b - 2) + g('grandson', 'granddaughter', 'grandchild');
  const h = half ? 'half-' : '';
  if (a === 1 && b === 1) return h + g('brother', 'sister', 'sibling');
  const hw = half ? 'half ' : '';
  if (a === 1) return (b === 2 ? h : hw + greats(b - 3) + 'grand') + g('nephew', 'niece', 'niece or nephew');
  if (b === 1) return (a === 2 ? h : hw + greats(a - 2)) + g('uncle', 'aunt', 'aunt or uncle');
  const c = Math.min(a, b) - 1, r = Math.abs(a - b);
  return `${half ? 'half ' : ''}${ORD(c)} cousin${r ? ' ' + (r === 1 ? 'once' : r === 2 ? 'twice' : r + ' times') + ' removed' : ''}`;
}
function bloodKin(xId, rId){
  if (xId === rId) return null;
  const A = ancestorsDist(rId), B = ancestorsDist(xId);
  let best = null;
  for (const [id, av] of A){ const bv = B.get(id); if (!bv) continue; const s = av.d + bv.d; if (!best || s < best.s) best = {id, a: av.d, b: bv.d, s}; }
  if (!best) return null;
  const chain = (M, from) => { const out = []; let cur = from; while (cur){ out.push(cur); cur = M.get(cur).prev; } return out; };
  const rUp = chain(A, best.id).reverse(), xDown = chain(B, best.id);
  let half = false;
  if (best.a >= 1 && best.b >= 1){
    const fr = parentFamily(P(rUp[rUp.length - 2])), fx = parentFamily(P(xDown[1]));
    half = !!(fr && fx && fr.id !== fx.id);
  }
  let side = null;
  if (best.a >= 2){ const f = parentFamily(P(rId)); side = f && rUp[1] === f.husb ? 'paternal' : 'maternal'; }
  return {label: bloodLabel(best.a, best.b, P(xId).sex, half), side, path: [...rUp, ...xDown.slice(1)], kind: 'blood', a: best.a, b: best.b, ca: best.id};
}
function graphPath(from, to, limit = 200000){
  const prev = new Map([[from, null]]), queue = [from];
  for (let i = 0; i < queue.length && queue.length < limit; i++){
    const id = queue[i];
    if (id === to){ const out = []; let c = to; while (c){ out.unshift(c); c = prev.get(c); } return out; }
    const p = P(id), nb = [];
    for (const fc of p.famc){ const f = F(fc.id); if (f.husb) nb.push(f.husb); if (f.wife) nb.push(f.wife); }
    for (const fid of p.fams){ const f = F(fid); const s = spouseIn(f, id); if (s) nb.push(s); nb.push(...f.children); }
    for (const n of nb) if (!prev.has(n)){ prev.set(n, id); queue.push(n); }
  }
  return null;
}
function kinship(xId, rId){
  if (!xId || !rId) return null;
  const X = P(xId), R = P(rId), poss = `${R.given || R.name}’s`;
  const g = (m, f, u) => X.sex === 'M' ? m : X.sex === 'F' ? f : u;
  if (xId === rId) return {label: 'same person', text: 'the same person', path: [rId], kind: 'self'};
  const bk = bloodKin(xId, rId);
  if (bk) return {...bk, text: `${poss} ${bk.label}`};
  for (const fid of R.fams){ const f = F(fid); if (spouseIn(f, rId) === xId){ const l = (f.divorced ? 'former ' : '') + g('husband', 'wife', 'partner'); return {label: l, text: `${poss} ${l}`, path: [rId, xId], kind: 'marriage'}; } }
  for (const fid of R.fams){
    const sid = spouseIn(F(fid), rId); if (!sid) continue;
    const k = bloodKin(xId, sid); if (!k) continue;
    const sw = word(P(sid), 'husband', 'wife', 'partner');
    let l;
    if (k.a === 1 && k.b === 0) l = g('father', 'mother', 'parent') + '-in-law';
    else if (k.a === 1 && k.b === 1) l = g('brother', 'sister', 'sibling') + '-in-law';
    else if (k.a === 0 && k.b === 1) l = g('stepson', 'stepdaughter', 'stepchild');
    else l = `${sw}’s ${k.label}`;
    return {label: l, text: `${poss} ${l}`, path: [rId, ...k.path], kind: 'marriage'};
  }
  for (const fid of X.fams){
    const yid = spouseIn(F(fid), xId); if (!yid) continue;
    const k = bloodKin(yid, rId); if (!k) continue;
    let l, text;
    if (k.a === 0 && k.b === 1) l = g('son', 'daughter', 'child') + '-in-law';
    else if (k.a === 1 && k.b === 1) l = g('brother', 'sister', 'sibling') + '-in-law';
    else if (k.a === 1 && k.b === 0) l = g('stepfather', 'stepmother', 'step-parent');
    else if (k.b === 1 && k.a >= 2) l = bloodLabel(k.a, 1, X.sex, false) + ' by marriage';
    if (l) text = `${poss} ${l}`;
    else { l = `${g('husband', 'wife', 'partner')} of ${R.given || R.name}’s ${k.label}`; text = `the ${g('husband', 'wife', 'partner')} of ${poss} ${k.label}, ${P(yid).name}`; }
    return {label: l, text, path: [...k.path, xId], kind: 'marriage', side: k.side};
  }
  const path = graphPath(rId, xId);
  if (path) return {label: 'relative by marriage', text: `connected to ${poss} family by marriage, ${path.length - 2} steps away`, path, kind: 'distant'};
  return {label: 'not connected', text: `not connected to ${R.given || R.name} in this file`, path: null, kind: 'none'};
}
function stepWord(u, v){
  const pu = P(u), pv = P(v), f = parentFamily(pu);
  if (pu.famc.some(fc => { const ff = F(fc.id); return ff.husb === v || ff.wife === v; })) return {w: word(pv, 'father', 'mother', 'parent'), dl: -1};
  if (pu.fams.some(fid => F(fid).children.includes(v))) return {w: word(pv, 'son', 'daughter', 'child'), dl: 1};
  if (pu.fams.some(fid => spouseIn(F(fid), u) === v)) return {w: word(pv, 'husband', 'wife', 'partner'), dl: 0};
  if (f && f.children.includes(v)) return {w: word(pv, 'brother', 'sister', 'sibling'), dl: 0};
  return {w: '', dl: 0};
}
function pathDiagram(path, room = 660){ // room: the width there is
  // generations run top to bottom; partners and siblings sit side by side
  const NW = 156, NH = 52, SY = 86;
  const lv = [0], words = [], dls = [];
  for (let i = 0; i < path.length - 1; i++){ const s = stepWord(path[i], path[i + 1]); words.push(s.w); dls.push(s.dl); lv.push(lv[i] + s.dl); }
  // a long line climbs more steeply, so that it fits; where it turns, both sides stay clear of each other
  const FULL = Math.round(NW * .52), turn = i => dls[i] && (dls[i - 1] === -dls[i] || dls[i + 1] === -dls[i]), wide = dls.map((d, i) => d === 0 ? NW + 44 : turn(i) ? FULL : 0), free = wide.filter(w => !w).length;
  const lean = free ? clamp(Math.floor((room - NW - 8 - wide.reduce((a, b) => a + b, 0)) / free), 0, FULL) : 0, xs = [0];
  for (const w of wide) xs.push(xs.at(-1) + (w || lean));
  const minL = Math.min(...lv), maxL = Math.max(...lv);
  const W = xs[xs.length - 1] + NW + 8, H = (maxL - minL) * SY + NH + 8;
  const pos = path.map((id, i) => ({x: 4 + xs[i], y: 4 + (lv[i] - minL) * SY}));
  let edges = '', nodes = '';
  for (let i = 0; i < path.length - 1; i++){
    const a = pos[i], b = pos[i + 1];
    let d, lx, ly, anc = 'middle';
    if (dls[i] === 0){
      const x1 = a.x + NW, y1 = a.y + NH / 2, x2 = b.x, y2 = b.y + NH / 2;
      d = `M${x1},${y1}L${x2},${y2}`; lx = (x1 + x2) / 2; ly = y1 - 7;
    } else {
      const [t, u] = dls[i] > 0 ? [a, b] : [b, a];
      const x1 = t.x + NW / 2, y1 = t.y + NH, x2 = u.x + NW / 2, y2 = u.y, my = (y1 + y2) / 2;
      d = `M${x1},${y1}C${x1},${my} ${x2},${my} ${x2},${y2}`;
      // label on the open side of the curve: upper left when climbing, upper right when descending
      const up = dls[i] < 0;
      lx = (x1 + x2) / 2 + (up ? -10 : 10); ly = my - 2; anc = up ? 'end' : 'start';
    }
    edges += `<path class="kd-e" style="--i:${i}" d="${d}"/><text class="kd-w" style="--i:${i}" x="${lx}" y="${ly}" text-anchor="${anc}">${esc(words[i])}</text>`;
  }
  path.forEach((id, i) => {
    const p = P(id), {x, y} = pos[i], end = i === 0 || i === path.length - 1;
    nodes += `<g class="kd-n${end ? ' end' : ''} s-${p.sex}" style="--i:${i}" data-go="${esc(id)}" transform="translate(${x},${y})"><rect width="${NW}" height="${NH}" rx="12"/>` +
      `<text x="12" y="22" class="kd-nm">${esc(fitText(p.name, `600 13px ${FF}`, NW - 22))}</text><text x="12" y="39" class="kd-yr">${esc(fitText(lifespan(p), `500 12px ${FF}`, NW - 22))}</text></g>`;
  });
  return `<div class="scroll kd-wrap"><svg class="kd" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${nodes}${edges}</svg></div>`;
}

/* ---------- relationship dialog ---------- */
const relPair = {a: null, b: null};
function openRelate(a, b){
  relPair.a = a || state.root; relPair.b = b || state.focus;
  openDialog(`<h2>How are they related?</h2><div class="rpicks"><div class="rpick" data-slot="a"></div><button class="btn icon" data-swap title="Swap" aria-label="Swap people"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7h13l-4-4M17 17H4l4 4"/></svg></button><div class="rpick" data-slot="b"></div></div><div id="relOut"></div>`, 'wide', `related\n${relPair.a}\n${relPair.b}`);
  drawRelPick('a'); drawRelPick('b'); drawRelOut();
}
const relNow = () => { state.dlg = `related\n${relPair.a}\n${relPair.b}`; const s = nav.list[nav.i]; if (s?.dlg) s.dlg = state.dlg; relink(); }; // someone else was picked: the same step, another pair
function drawRelPick(slot){
  const el = $(`#dlgBody .rpick[data-slot=${slot}]`), p = P(relPair[slot]);
  el.innerHTML = `<div class="rp-card s-${p.sex}">${avatar(p, 'sm')}<span class="t"><span class="n">${esc(p.name)}</span><span class="y">${esc(lifespan(p))}</span></span></div>` +
    `<input type="search" placeholder="Pick someone else…" aria-label="Pick a person" autocomplete="off" spellcheck="false"><div class="rp-res"></div>`;
  const inp = el.querySelector('input'), res = el.querySelector('.rp-res');
  inp.addEventListener('input', () => {
    const hs = inp.value.trim() ? search(inp.value).slice(0, 6) : [];
    res.innerHTML = hs.map(h => `<button class="res s-${h.sex}" data-pick="${esc(h.id)}">${avatar(h, 'sm')}<span class="t"><span class="n">${esc(h.name)}</span><span class="y">${esc(lifespan(h))}</span></span></button>`).join('');
  });
  res.addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (!b) return; relPair[slot] = b.dataset.pick; drawRelPick(slot); drawRelOut(); relNow(); });
}
function drawRelOut(){
  const out = $('#relOut'); if (!out) return;
  const k = kinship(relPair.b, relPair.a), B = P(relPair.b), A = P(relPair.a);
  if (!k){ out.innerHTML = ''; return; }
  let h = `<p class="kin-big"><b>${esc(B.name)}</b> is ${esc(k.text)}${k.side ? ` <span class="side">${esc(k.side)} side</span>` : ''}.</p>`;
  if (k.kind === 'blood' && k.a && k.b){
    const ca = P(k.ca), sp = ca.fams.map(fid => spouseIn(F(fid), ca.id)).filter(s => s && k.path.length > 2).map(P).find(s => ancestorsDist(relPair.a).has(s.id) && ancestorsDist(relPair.b).has(s.id));
    h += `<p class="missing">Closest common ancestor${sp ? 's' : ''}: <button class="link" data-go="${esc(ca.id)}">${esc(ca.name)}</button>${sp ? ` and <button class="link" data-go="${esc(sp.id)}">${esc(sp.name)}</button>` : ''} — ${k.a} generation${k.a > 1 ? 's' : ''} above ${esc(A.given || A.name)}, ${k.b} above ${esc(B.given || B.name)}.</p>`;
  }
  if (k.path && k.path.length > 1) h += pathDiagram(k.path, out.clientWidth - 20) + `<div class="acts2"><button class="btn primary" data-showpath>Show in tree</button></div>`;
  out.innerHTML = h;
  out.querySelector('[data-showpath]')?.addEventListener('click', () => { dlg.close(); showPath(k.path, `${B.given || B.name} is ${k.text}`); });
}

/* ---------- highlights: a path, a legend group, or the hovered person's line ---------- */
function applyHL(){
  const h = state.hl;
  stage.classList.toggle('dimmed', !!h);
  decorateAll();
  for (const el of document.querySelectorAll('#fanLayer .fseg[data-pid], #tlLayer .tlbar')) el.classList.toggle('hl', !!h && h.pids.has(el.dataset.pid));
  $('#hlPill').hidden = !h;
  if (h?.gone) $('#hlText').innerHTML = withoutHTML(h); else $('#hlText').textContent = h ? h.label : ''; $('#hlAgain').hidden = !h?.gone; $('#hlPill').classList.toggle('without', !!h?.gone); stage.classList.toggle('missing-one', !!h?.gone);
  for (const b of document.querySelectorAll('#legend .lg')) b.classList.toggle('on', !!h && h.lk === b.dataset.lk);
  scheduleMinimap(); applyCam();
}
function clearHL(){ if (!state.hl) return false; step(() => { state.hl = null; applyHL(); }); return true; }
function fitPids(pids){
  const {W, H} = LAY, b = {x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity};
  for (const id of pids){ const c = cardEls.get(id); if (!c) continue; b.x1 = Math.min(b.x1, c.x - W / 2); b.x2 = Math.max(b.x2, c.x + W / 2); b.y1 = Math.min(b.y1, c.y - H / 2); b.y2 = Math.max(b.y2, c.y + H / 2); }
  if (b.x1 === Infinity) return null;
  b.y1 -= 50 / fitBounds(b, 1).k; // room for the label at the top
  return fitBounds(b, 1);
}
// add to an expansion exactly what it takes to show a chain of relatives
function openPath(path, ex){
  for (let i = 0; i < path.length - 1; i++){
    const u = path[i], v = path[i + 1], kind = relationKind(P(u), v);
    if (kind) ex[kind].add(u);
    if (i > 0 && kind === 'down'){ const w = path[i - 1], fw = parentFamily(P(w)); if (fw && (fw.husb === u || fw.wife === u) && fw.children.includes(v)) ex.sib.add(w); }
  }
  return ex;
}
function revealPath(path, only){
  const none = () => ({up: new Set(), down: new Set(), sib: new Set()});
  state.exp = openPath(path, only ? none() : copyExp());
  if (only && !path.includes(state.root)) state.root = path[0];
  render({anchor: cardEls.has(state.focus) ? state.focus : null});
  if (path.some(id => !cardEls.has(id))){
    // re-root on the highest person of the path so both ends hang below them
    let lv = 0, best = 0, top = path[0];
    for (let i = 0; i < path.length - 1; i++){ lv += stepWord(path[i], path[i + 1]).dl; if (lv < best){ best = lv; top = path[i + 1]; } }
    state.root = top; state.exp = openPath(path, only ? none() : autoExpansion(top)); render({reroot: true});
  }
}
// only: hide everyone who is not on the path (or married into it)
function showPath(path, label, opts = {}){
  if (!path || path.length < 2) return;
  step(() => {
    state.page = null;
    if (prefs.view !== 'tree') setView('tree');
    state.hover = null; state.hl = null;
    revealPath(path, opts.only);
    if (!cardEls.has(state.focus)){ state.focus = path[path.length - 1]; renderPanel(); }
    state.hl = {pids: new Set(path), pairs: path.slice(1).map((v, i) => [path[i], v]), label};
    applyHL();
    // the whole route if names stay readable, otherwise the person at the end of it
    const to = fitPids(path), end = cardEls.get(path[path.length - 1]);
    if (to) animateCam(to.k >= .2 || !end ? to : camFor(end.x, end.y, .8));
  });
}
$('#hlClose').onclick = () => clearHL();

// hover a card for a moment: its direct line is drawn stronger
let hoverTimer = 0;
cardsEl.addEventListener('pointerover', e => {
  if (e.pointerType !== 'mouse' || state.hl) return;
  const el = e.target.closest('.card'); if (!el) return;
  clearTimeout(hoverTimer);
  hoverTimer = setTimeout(() => setLineage(el.dataset.pid), 420);
});
cardsEl.addEventListener('pointerout', e => {
  const el = e.target.closest('.card'); if (!el || (e.relatedTarget && el.contains(e.relatedTarget))) return;
  clearTimeout(hoverTimer); hoverTimer = setTimeout(() => setLineage(null), 140);
});
function setLineage(pid){
  if (pid && ((drag && dragDist > 4) || prefs.view !== 'tree')) return;
  if (!pid){ if (!state.hover) return; state.hover = null; }
  else {
    const set = new Set([pid]), pairs = [];
    let gen = [pid];
    while (gen.length){ const next = []; for (const id of gen){ const f = parentFamily(P(id)); if (!f) continue; for (const x of [f.husb, f.wife]) if (x && cardEls.has(x) && !set.has(x)){ set.add(x); pairs.push([x, id]); next.push(x); } } gen = next; }
    gen = [pid];
    while (gen.length){ const next = []; for (const id of gen) for (const c of childrenOf(P(id))) if (cardEls.has(c.id) && !set.has(c.id)){ set.add(c.id); pairs.push([id, c.id]); next.push(c.id); } gen = next; }
    state.hover = set.size < 2 ? null : {pids: set, pairs};
  }
  decorateAll(); applyCam();
}

/* =====================================================================
   Colour lenses
   ===================================================================== */
const LENS_NAMES = {default: 'Family', century: 'Birth century', country: 'Birthplace', surname: 'Surname', lifespan: 'Lifespan', complete: 'Record completeness'};
const HUES = [150, 222, 38, 322, 268, 95, 8, 188, 290, 62];
const catColor = i => `oklch(0.64 0.13 ${HUES[i % HUES.length]})`;
const rampColor = (t, a = 'var(--b2)', b = 'var(--b3)') => `color-mix(in oklab, ${a} ${Math.round((1 - t) * 100)}%, ${b})`;
const byYear = p => (p.birth?.date || p.birthAlt?.date)?.y || null;
const countryOf = pl => pl ? pl.split(',').map(s => s.trim()).filter(Boolean).pop() || null : null;
function completeness(p){
  const c = [!!p.given, !!p.surname, p.sex !== 'U', !!(p.birth?.date || p.birthAlt?.date), !!p.birth?.place, hasParents(p), p.sources.length + p.events.reduce((s, e) => s + e.sources.length, 0) > 0];
  if (p.deceased) c.push(!!(p.death?.date || p.deathAlt?.date), !!p.death?.place);
  return c.filter(Boolean).length / c.length;
}
let lensCache = null;
function lens(){
  const id = prefs.lens || 'default';
  if (lensCache && lensCache.id === id && lensCache.D === D) return lensCache;
  const ppl = [...D.people.values()];
  let keyOf = null, legend = [];
  const tops = fn => { const m = new Map(); for (const p of ppl){ const k = fn(p); if (k) m.set(k, (m.get(k) || 0) + 1); } return [...m].sort((a, b) => b[1] - a[1]).slice(0, 8).map(x => x[0]); };
  if (id === 'country' || id === 'surname'){
    const fn = id === 'country' ? (p => countryOf(p.birth?.place)) : (p => p.surname || null);
    const t = tops(fn), idx = new Set(t);
    legend = t.map((k, i) => ({key: k, label: k, color: catColor(i)})).concat([{key: '_other', label: 'Other', color: 'var(--u)'}, {key: '_none', label: 'Unknown', color: null}]);
    keyOf = p => { const k = fn(p); return !k ? '_none' : idx.has(k) ? k : '_other'; };
  } else if (id === 'century'){
    const cs = [...new Set(ppl.map(byYear).filter(Boolean).map(y => Math.floor(y / 100) * 100))].sort((a, b) => a - b);
    legend = cs.map((c, i) => ({key: String(c), label: `${c}s`, color: rampColor(cs.length > 1 ? i / (cs.length - 1) : 0)})).concat([{key: '_none', label: 'Unknown', color: null}]);
    keyOf = p => { const y = byYear(p); return y ? String(Math.floor(y / 100) * 100) : '_none'; };
  } else if (id === 'lifespan'){
    legend = ['Under 20', '20–39', '40–59', '60–79', '80 and over'].map((l, i) => ({key: String(i), label: l, color: rampColor(i / 4)})).concat([{key: '_none', label: 'Unknown or living', color: null}]);
    keyOf = p => { const a = ageBetween(p.birth?.date || p.birthAlt?.date, p.death?.date || p.deathAlt?.date); return a ? String(Math.min(4, Math.floor(a.y / 20))) : '_none'; };
  } else if (id === 'complete'){
    legend = ['Sparse', 'Partial', 'Good', 'Complete'].map((l, i) => ({key: String(i), label: l, color: rampColor(i / 3, 'var(--b3)', 'var(--b1)')}));
    keyOf = p => { const s = completeness(p); return String(s >= .999 ? 3 : s >= .7 ? 2 : s >= .4 ? 1 : 0); };
  }
  const byKey = new Map(legend.map(l => [l.key, l]));
  lensCache = {id, D, keyOf, legend, color: p => keyOf ? (byKey.get(keyOf(p))?.color ?? null) : null};
  return lensCache;
}
let legendPids = [];
function renderLegend(pids){
  legendPids = pids;
  const L = lens(), box = $('#legend');
  const pb = $('#placesBtn'), on = placesOn(); pb.hidden = prefs.view !== 'tree' && prefs.view !== 'fan'; pb.setAttribute('aria-pressed', on);
  const river = prefs.view === 'river'; if (!L.keyOf && !on && !river){ box.hidden = true; return; }
  const list = (legend, keyOf) => { const counts = new Map();
  for (const id of pids){ const k = keyOf(P(id)); counts.set(k, (counts.get(k) || 0) + 1); }
  return legend.filter(l => counts.get(l.key)).map(l =>
    `<button class="lg${state.hl && state.hl.lk === l.key ? ' on' : ''}" data-lk="${esc(l.key)}" title="${esc(l.title ? l.title + ': highlight these people' : 'Highlight these people')}">${l.dash != null ? `<svg viewBox="0 0 26 12" aria-hidden="true"><path d="M2 6h22" stroke-dasharray="${l.dash}"/></svg>` : `<i${l.color ? ` style="background:${l.color}"` : ' class="none"'}></i>`}<span>${esc(l.label)}</span><b>${counts.get(l.key)}</b></button>`).join(''); };
  box.innerHTML = (L.keyOf ? list(L.legend, L.keyOf) : '') + (river ? `${L.keyOf ? '' : `<h4>Where they come from</h4>${list(riverLegend(), riverKey)}`}<h4>Sources for the parents</h4>${list(linkLegend(), linkKey)}` : '') + (on ? `<h4>Places</h4>${list(placeLegend(), placeGroup)}<p>Paler, with ~: no birthplace recorded, taken from another event or a relative</p>` : '');
  box.hidden = false;
}
$('#legend').addEventListener('click', e => {
  const b = e.target.closest('.lg'); if (!b) return;
  const lk = b.dataset.lk, L = lens();
  if (state.hl && state.hl.lk === lk){ clearHL(); return; }
  const [name, legend, keyOf] = lk.startsWith('pl:') ? ['Place', placeLegend(), placeGroup] : lk.startsWith('rv:') ? ['Region', riverLegend(), riverKey] : lk.startsWith('ln:') ? ['Parents', linkLegend(), linkKey] : [LENS_NAMES[L.id], L.legend, L.keyOf], item = legend.find(l => l.key === lk);
  state.hl = {pids: new Set(legendPids.filter(id => keyOf(P(id)) === lk)), pairs: null, lk, label: `${name}: ${item ? item.label : ''}`};
  applyHL();
});
$('#lensSel').addEventListener('change', e => {
  prefs.lens = e.target.value; savePrefs(); lensCache = null;
  if (state.hl && state.hl.lk) state.hl = null;
  render({instant: true});
});

/* =====================================================================
   Places — where someone belongs, as a layer in the tree and the fan chart
   ===================================================================== */
// The birthplace or christening (sure), else the best hint: own events, the earliest first; then where brothers and sisters, children, parents or partners were born
function bestPlace(p){
  const m = memo('best', () => new Map()); if (m.has(p.id)) return m.get(p.id);
  const at = e => !!e?.place && !!placeKey(e.place), birth = x => ['BIRT', 'CHR', 'BAPM'].map(t => x.events.find(e => e.tag === t && at(e))).find(Boolean), VERB = {BIRT: 'born', CHR: 'christened', BAPM: 'baptised'};
  const made = (e, how, sure = false) => ({place: e.place, key: placeKey(e.place), how, sure}), y0 = byYear(p);
  const kin = (l, a, b, c) => { const o = l.map(x => ({x, e: birth(x)})).filter(o => o.e); return o.length ? (({x, e}) => made(e, `${word(x, a, b, c)} ${firstName(x)} ${VERB[e.tag]} in ${e.place}`))(o[0]) : null; };
  const own = () => { const late = e => ['DEAT', 'BURI', 'CREM', 'PROB', 'WILL', 'IMMI'].includes(e.tag) ? 1 : 0, l = [...p.events, ...p.fams.flatMap(id => F(id).events)].filter(at).sort((a, b) => late(a) - late(b) || (a.date?.sort ?? Infinity) - (b.date?.sort ?? Infinity) || 0), e = l[0]; return e ? made(e, `${e.label} in ${e.place}${e.date?.y ? ` (${e.date.short})` : ''}`) : null; };
  const near = l => { const far = x => y0 && byYear(x) ? Math.abs(byYear(x) - y0) : 999; return l.slice().sort((a, b) => far(a) - far(b)); }, e = birth(p), pf = parentFamily(p), wed = pf?.events.find(e => e.tag === 'MARR' && at(e));
  const b = e ? made(e, `${cap(VERB[e.tag])} in ${e.place}`, true) : own() || kin(near(siblingsOf(p)), 'Brother', 'Sister', 'Sibling') || kin(childrenOf(p), 'Son', 'Daughter', 'Child') || (wed ? made(wed, `Parents married in ${wed.place}`) : null) || kin([motherOf(p), fatherOf(p)].filter(Boolean), 'Father', 'Mother', 'Parent') || kin(p.fams.map(id => spouseIn(F(id), p.id)).filter(Boolean).map(P), 'Husband', 'Wife', 'Partner');
  if (b){ const s = placeFix().fix.get(b.key); b.spot = s && s.how !== 'area' ? s.key : b.key; b.town = placeParts(b.spot)[0]; } // spellings of one place count as one
  m.set(p.id, b); return b;
}
const townText = p => { const b = bestPlace(p); return b ? (b.sure ? '' : '~ ') + b.town : ''; };
const placesOn = () => !!prefs.places && (prefs.view === 'tree' || prefs.view === 'fan');
// ten places of the home person's direct line have a colour, the others share a neutral one. Every generation has the same say, or the many far ancestors would leave none for the family's own towns
const placeTops = () => memo('tops:' + state.home, () => {
  const m = new Map(), add = (id, d) => { const k = bestPlace(P(id))?.spot; if (k) m.set(k, (m.get(k) || 0) + 2 ** -d); };
  for (const [id, v] of ancestorsDist(state.home)) add(id, v.d); for (const [id, d] of descDist(state.home)) if (d) add(id, d);
  return new Map([...m].sort((x, y) => y[1] - x[1]).slice(0, HUES.length).map(([k], i) => [k, catColor(i)]));
});
const placeCol = p => { const b = bestPlace(p); return b ? placeTops().get(b.spot) || 'var(--u)' : null; };
const placeGroup = p => { const b = bestPlace(p); return !b ? 'pl:none' : placeTops().has(b.spot) ? 'pl:' + b.spot : 'pl:other'; };
const placeLegend = () => [...[...placeTops()].map(([k, color]) => ({key: 'pl:' + k, label: placeParts(k)[0], title: k, color})), {key: 'pl:other', label: 'Other places', color: 'var(--u)'}, {key: 'pl:none', label: 'No place known', color: null}];
// Islands behind the tree: everyone on the ground of their place, joined along the lines while the family stays there. [colour, strong, cards, links]
function placeGround(cards, links){
  const m = new Map(), get = p => { const b = p && bestPlace(p); if (!b) return null; const k = b.spot + (b.sure ? '|' : '~'); return m.get(k) || m.set(k, {col: placeCol(p), sure: b.sure, cards: [], links: []}).get(k); };
  for (const c of cards) get(P(c.pid))?.cards.push(c);
  const who = k => { const c = k && cardEls.get(k); return c && P(c.pid); };
  for (const l of links){
    const all = [l.a, l.b, ...(l.kids || [])].filter(who), of = new Map(); for (const k of all){ const s = bestPlace(who(k))?.spot; if (s) (of.get(s) || of.set(s, []).get(s)).push(k); }
    for (const ks of of.values()) if (ks.length > 1){ const on = k => ks.includes(k) ? k : null, part = {...l, a: on(l.a), b: on(l.b), kids: l.kids?.filter(on)}; if (l.kids && l.kind !== 'sibs' && (!part.a && !part.b || !part.kids.length)) continue; (ks.every(k => bestPlace(who(k)).sure) ? get(who(ks[0])) : get(who(ks.find(k => !bestPlace(who(k)).sure)))).links.push(part); }
  }
  return [...m.values()].sort((a, b) => a.sure - b.sure);
}
const GROUND = 10, groundCol = g => `color-mix(in oklab,${g.col} ${g.sure ? 38 : 17}%,var(--bg))`;
function paintGround(cards, links){
  const {W, H} = LAY, k = cam.k, pad = Math.max(GROUND, 3 / k), all = placeGround(cards, links);
  ctx.globalAlpha = state.hl ? .35 : 1; ctx.setLineDash([]);
  for (const g of all){ if (!g.links.length) continue; ctx.strokeStyle = rc(groundCol(g)); ctx.lineWidth = Math.max(18, 4 / k); ctx.beginPath(); for (const l of g.links) traceLink(l, ctx); ctx.stroke(); }
  for (const g of all){ ctx.fillStyle = rc(groundCol(g)); ctx.beginPath(); for (const c of g.cards) ctx.roundRect(c.x - W / 2 - pad, c.y - H / 2 - pad, W + 2 * pad, H + 2 * pad, 22); ctx.fill(); }
  ctx.globalAlpha = 1;
}
function groundSVG(){
  const {W, H} = LAY, all = placeGround(cardEls.values(), treeLinks);
  return all.map(g => { const pen = svgPen(); for (const l of g.links) traceLink(l, pen); return pen.d ? `<path d="${pen.d}" style="fill:none;stroke:${groundCol(g)};stroke-width:18;stroke-linecap:round;stroke-linejoin:round"/>` : ''; }).join('') +
    all.map(g => g.cards.map(c => `<rect x="${c.x - W / 2 - GROUND}" y="${c.y - H / 2 - GROUND}" width="${W + 2 * GROUND}" height="${H + 2 * GROUND}" rx="22" style="fill:${groundCol(g)}"/>`).join('')).join('');
}
$('#placesBtn').onclick = () => { prefs.places = !prefs.places; savePrefs(); if (state.hl?.lk?.startsWith('pl:')) state.hl = null; render({instant: true}); };

/* =====================================================================
   Timeline view
   ===================================================================== */
const tlLayer = $('#tlLayer'), tlAxis = $('#tlAxis'), tlScrub = $('#tlScrub');
const TLC = {yr: 10, row: 30, top: 40};
const ERAS = [[1914, 1918, 'First World War'], [1939, 1945, 'Second World War']];
let tlState = null;
function genLabel(g){
  const r = P(state.root), rn = r.given || r.name;
  if (g === 0) return `${rn}’s generation`;
  const n = Math.abs(g);
  const base = g < 0 ? (n === 1 ? 'parents' : `${greats(n - 2)}grandparents`) : (n === 1 ? 'children' : `${greats(n - 2)}grandchildren`);
  return base[0].toUpperCase() + base.slice(1);
}
function lifeRange(p){
  const NOW = new Date().getFullYear();
  const b = byYear(p), d = (p.death?.date || p.deathAlt?.date)?.y || null;
  if (b && d && d >= b) return {s: b, e: d};
  if (b && !d){ if (!p.deceased && b > NOW - 105) return {s: b, e: NOW, open: true}; return {s: b, e: b + 60, estE: true}; }
  if (!b && d) return {s: d - 60, e: d, estS: true};
  return null;
}
// Only the lives on screen exist as elements; from far away they lose their names and marks.
function barHTML(it, plain){
  const p = it.p, X = tlState.X, x1 = X(it.s), x2 = Math.max(X(it.e), x1 + 8), w = x2 - x1, bh = 20, by = it.y, L2 = lens();
  const col = L2.keyOf ? (L2.color(p) || 'var(--u)') : sexVar(p);
  const open = `<g class="tlbar${p.id === state.focus ? ' sel' : ''}${state.hl && state.hl.pids.has(p.id) ? ' hl' : ''}" data-pid="${esc(p.id)}" style="--bc:${col}">`;
  if (plain) return `${open}<rect class="b" x="${x1}" y="${by}" width="${w}" height="${bh}"/></g>`;
  const mask = it.open || it.estE ? ' mask="url(#tlFadeR)"' : it.estS ? ' mask="url(#tlFadeL)"' : '';
  const nm = p.name, fits = (mctx.font = `600 12.5px ${FF}`, mctx.measureText(nm).width + 16 < w);
  let marks = '';
  for (const fid of p.fams){
    const f = F(fid), m = f.marriage?.date?.y;
    for (const cid of f.children){ const cy = byYear(P(cid)); if (cy && cy > it.s && cy < it.e) marks += `<line class="tk" x1="${X(cy)}" y1="${by + 3}" x2="${X(cy)}" y2="${by + bh - 3}"/>`; }
    if (m && m >= it.s && m <= it.e) marks += `<circle class="mr" cx="${X(m)}" cy="${by + bh / 2}" r="4"/>`;
  }
  return `${open}<rect class="b${it.estS || it.estE ? ' est' : ''}" x="${x1}" y="${by}" width="${w}" height="${bh}" rx="${bh / 2}"${mask}/>${marks}` +
    (fits ? `<text class="in" x="${x1 + 10}" y="${by + 14.5}">${esc(nm)}</text>` : `<text class="out" x="${x2 + 8}" y="${by + 14.5}">${esc(nm)} <tspan class="yrs">${esc(lifespan(p))}</tspan></text>`) + '</g>';
}
function syncBars(all){
  if (!tlState) return;
  const its = tlState.items, {h} = viewSize(), plain = !all && cam.k < .3, pad = all ? Infinity : 10 * TLC.row;
  const from = v => { let lo = 0, hi = its.length; while (lo < hi){ const m = (lo + hi) >> 1; if (its[m].y < v) lo = m + 1; else hi = m; } return lo; };
  const a = from(-cam.y / cam.k - TLC.row), b = from((h - cam.y) / cam.k + TLC.row), d = tlState.drawn;
  if (!all && d && d.plain === plain && d.a <= a && d.b >= b) return;
  const n = all ? {a: 0, b: its.length, plain} : {a: from(-cam.y / cam.k - pad), b: from((h - cam.y) / cam.k + pad), plain};
  tlState.drawn = n;
  tlLayer.querySelector('.tl-bars').innerHTML = its.slice(n.a, n.b).map(it => barHTML(it, plain)).join('');
}
function showBar(pid){
  for (const g of tlLayer.querySelectorAll('.tlbar')) g.classList.toggle('sel', g.dataset.pid === pid);
  const it = tlState && tlState.items.find(i => i.p.id === pid); if (!it) return;
  const {w, h} = viewSize(), k = cam.k < .3 ? .9 : cam.k, x = cam.x + tlState.X(it.s) * k, y = cam.y + it.y * k, to = {x: cam.x, y: cam.y, k};
  if (k !== cam.k || x < 20 || x > w - 200) to.x = w / 3 - tlState.X(it.s) * k;
  if (k !== cam.k || y < 90 || y > h - 100) to.y = h / 2 - it.y * k;
  if (to.x !== cam.x || to.y !== cam.y || k !== cam.k) animateCam(to);
  scheduleMinimap();
}
function renderTimeline(opts = {}){
  const L = layoutTree(state.root, state.exp), ROW = LAY.H + LAY.GY;
  const rowOf = new Map();
  for (const n of L.nodes) if (!rowOf.has(n.pid)) rowOf.set(n.pid, Math.round(n.y / ROW));
  const items = []; let skipped = 0;
  for (const [pid, g] of rowOf){ const r = lifeRange(P(pid)); if (r) items.push({p: P(pid), g, ...r}); else skipped++; }
  const grouped = prefs.tlGroup !== false;
  $('#tlGroup').setAttribute('aria-pressed', grouped);
  $('#tlOut').textContent = `${items.length.toLocaleString()} lives${skipped ? ` · ${skipped} without dates` : ''}`;
  if (!items.length){ tlLayer.innerHTML = ''; tlState = null; updateAxis(); renderLegend([]); return; }
  items.sort((a, b) => (grouped ? a.g - b.g : 0) || a.s - b.s || a.e - b.e);
  const y0 = Math.floor(Math.min(...items.map(i => i.s)) / 10) * 10 - 10, y1 = Math.ceil(Math.max(...items.map(i => i.e)) / 10) * 10 + 10;
  const X = yr => (yr - y0) * TLC.yr, W = X(y1);
  const base = genOf(state.root);
  let y = TLC.top, lastG = null, heads = '';
  for (const it of items){
    if (grouped && it.g !== lastG){
      if (lastG !== null) y += 18;
      heads += `<text class="tlh" x="${X(it.s) - 4}" y="${y + 14}">${genTag(base - it.g)} · ${esc(genLabel(it.g))}</text>`;
      y += 26; lastG = it.g;
    }
    it.y = y; y += TLC.row;
  }
  const H = y + 24, NOW = new Date().getFullYear();
  let grid = '';
  for (let yr = y0; yr <= y1; yr += 10) grid += `<line class="tg${yr % 50 === 0 ? ' mj' : ''}" x1="${X(yr)}" y1="0" x2="${X(yr)}" y2="${H}"/>`;
  let eras = '';
  for (const [a, b, name] of ERAS) if (b >= y0 && a <= y1) eras += `<rect class="era" x="${X(a)}" y="0" width="${X(b + 1) - X(a)}" height="${H}"/><text class="era-t" transform="translate(${X(a) + 13},10) rotate(90)">${name}</text>`;
  eras += `<line class="now" x1="${X(NOW)}" y1="0" x2="${X(NOW)}" y2="${H}"/>`;
  const defs = `<defs><linearGradient id="tlgR" x1="0" x2="1"><stop offset=".72" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><linearGradient id="tlgL" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".28" stop-color="#fff"/></linearGradient>` +
    `<mask id="tlFadeR" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#tlgR)"/></mask><mask id="tlFadeL" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#tlgL)"/></mask></defs>`;
  tlLayer.innerHTML = `${defs}<g class="tl-bg">${eras}${grid}</g>${heads}<g class="tl-bars"></g><line class="scrub" id="tlLine" x1="0" y1="0" x2="0" y2="${H}" visibility="hidden"/>`;
  tlState = {X, y0, y1, items, W, H, toYear: x => y0 + x / TLC.yr};
  lastBounds = {x1: 0, y1: 0, x2: W + 200, y2: H};
  if (opts.initial || opts.refit){
    // readable rather than whole: start at the oldest generation, just below the floating controls
    const {w} = viewSize(), k = clamp((w - 60) / (W + 120), .9, 1.1);
    const lb = $('#lensBox'), top = lb.hidden ? 40 : lb.offsetTop + lb.offsetHeight + 12;
    animateCam({x: 20, y: top - (TLC.top - 14) * k, k}, opts.initial ? 0 : MOVE);
  }
  syncBars(); updateAxis(); scheduleMinimap();
  renderLegend(items.map(i => i.p.id));
  applyHL();
}
function updateAxis(){
  if (prefs.view !== 'time' || !tlState){ tlAxis.hidden = true; return; }
  tlAxis.hidden = false;
  const w = stage.clientWidth, px10 = cam.k * TLC.yr * 10;
  const step = px10 >= 44 ? 10 : px10 * 5 >= 44 ? 50 : 100;
  const a = Math.ceil(tlState.toYear(-cam.x / cam.k) / step) * step, b = tlState.toYear((w - cam.x) / cam.k);
  let h = '';
  for (let yr = a; yr <= b; yr += step) h += `<span style="left:${(cam.x + tlState.X(yr) * cam.k).toFixed(1)}px"${yr % 50 === 0 ? ' class="mj"' : ''}>${yr}</span>`;
  tlAxis.innerHTML = h;
}
let scrubRaf = 0;
stage.addEventListener('pointermove', e => {
  if (prefs.view !== 'time' || !tlState || (drag && dragDist > 4) || e.target.closest('.ctl')){ return; }
  cancelAnimationFrame(scrubRaf);
  scrubRaf = requestAnimationFrame(() => {
    const r = stage.getBoundingClientRect(), wx = (e.clientX - r.left - cam.x) / cam.k;
    const yr = Math.round(tlState.toYear(wx));
    if (yr < tlState.y0 || yr > tlState.y1){ hideScrub(); return; }
    const line = $('#tlLine'); if (!line) return;
    line.setAttribute('x1', tlState.X(yr)); line.setAttribute('x2', tlState.X(yr)); line.setAttribute('visibility', 'visible');
    let n = 0;
    const alive = new Set();
    for (const it of tlState.items) if (it.s <= yr && it.e >= yr){ n++; alive.add(it.p.id); }
    for (const g of tlLayer.querySelectorAll('.tlbar')) g.classList.toggle('alive', alive.has(g.dataset.pid));
    tlLayer.classList.add('scrubbing');
    tlScrub.hidden = false;
    tlScrub.style.left = (cam.x + tlState.X(yr) * cam.k) + 'px';
    tlScrub.textContent = `${yr} · ${n} alive`;
    state.scrubYear = yr;
  });
});
function hideScrub(){ tlScrub.hidden = true; tlLayer.classList.remove('scrubbing'); $('#tlLine')?.setAttribute('visibility', 'hidden'); state.scrubYear = null; }
stage.addEventListener('pointerleave', () => { if (prefs.view === 'time') hideScrub(); });
tlLayer.addEventListener('pointermove', e => {
  if (drag && dragDist > 4) return;
  const g = e.target.closest('.tlbar'); if (!g){ hideTip(); return; }
  const p = P(g.dataset.pid), yr = state.scrubYear, b = byYear(p);
  const age = yr && b && yr >= b ? yr - b : null;
  tip.innerHTML = `<b>${esc(p.name)}</b><span>${esc(lifespan(p))}</span>${age != null && lifeRange(p) && lifeRange(p).e >= yr ? `<span>In ${yr}: about ${age}</span>` : ''}${p.birth?.place ? `<span>${esc(p.birth.place)}</span>` : ''}`;
  tip.hidden = false;
  tip.style.left = Math.min(innerWidth - tip.offsetWidth - 8, e.clientX + 14) + 'px';
  tip.style.top = Math.min(innerHeight - tip.offsetHeight - 8, e.clientY + 16) + 'px';
});
tlLayer.addEventListener('pointerleave', () => hideTip());
tlLayer.addEventListener('click', e => {
  if (dragDist > 5) return;
  const g = e.target.closest('.tlbar'); if (!g) return;
  if (g.dataset.pid === state.focus){ setPanel(true); return; }
  select(g.dataset.pid);
});
$('#tlGroup').onclick = () => { prefs.tlGroup = prefs.tlGroup === false; savePrefs(); render({refit: false}); };

/* =====================================================================
   Research checks
   ===================================================================== */
function researchChecks(){
  const NOW = new Date().getFullYear(), odd = [];
  const push = (p, msg) => odd.push({p, msg});
  for (const p of D.people.values()){
    const bd = p.birth?.date || p.birthAlt?.date, dd = p.death?.date || p.deathAlt?.date;
    if (bd && dd && bd.sort != null && dd.sort != null && bd.qual !== 'before' && dd.qual !== 'after' && dd.sort < bd.sort) push(p, 'Death date is before the birth date');
    const age = ageBetween(bd, dd); if (age && age.y > 110) push(p, `Lived ${age.y} years`);
    if (bd?.y && bd.y > NOW) push(p, 'Birth date is in the future');
    const f = parentFamily(p);
    if (f && bd?.y) for (const [pid, w] of [[f.husb, 'father'], [f.wife, 'mother']]){
      if (!pid) continue;
      const par = P(pid), pb = byYear(par);
      if (pb){
        const d = bd.y - pb;
        if (d < 0) push(p, `Born before ${w} ${par.name} was born`);
        else if (d < 13) push(p, `Born when ${w} ${par.name} was ${d}`);
        else if (w === 'mother' && d > 55) push(p, `Born when mother ${par.name} was ${d}`);
        else if (w === 'father' && d > 80) push(p, `Born when father ${par.name} was ${d}`);
      }
      const pd = par.death?.tag === 'DEAT' ? par.death.date : null;
      if (pd && pd.y && !pd.qual && !bd.qual){
        if (w === 'mother' && pd.m && bd.m && bd.sort > pd.sort) push(p, `Born after mother ${par.name} died`);
        if (w === 'father' && bd.y > pd.y + 1) push(p, `Born more than a year after father ${par.name} died`);
      }
    }
    for (const fid of p.fams){ const a = ageBetween(bd, F(fid).marriage?.date); if (a && a.y < 14) push(p, `Married at ${a.y}`); }
  }
  const A = ancestorsDist(state.root), ends = [];
  for (const [id, v] of A) if (v.d > 0 && !hasParents(P(id))) ends.push({p: P(id), d: v.d});
  ends.sort((a, b) => a.d - b.d || a.p.name.localeCompare(b.p.name));
  const groups = new Map();
  for (const p of D.people.values()){
    if (!p.given || !p.surname) continue;
    const k = norm(p.given.split(' ')[0] + ' ' + p.surname);
    (groups.get(k) || groups.set(k, []).get(k)).push(p);
  }
  const dups = [];
  for (const arr of groups.values()) for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++){
    const a = byYear(arr[i]), b = byYear(arr[j]);
    if (a && b && Math.abs(a - b) <= 2 && arr[i].sex === arr[j].sex) dups.push([arr[i], arr[j]]);
  }
  const ppl = [...D.people.values()], n = ppl.length;
  const miss = [
    ['No birth date', ppl.filter(p => !(p.birth?.date || p.birthAlt?.date)).length],
    ['No birthplace', ppl.filter(p => !p.birth?.place).length],
    ['No parents recorded', ppl.filter(p => !hasParents(p)).length],
    ['No sources cited', ppl.filter(p => !p.sources.length && !p.events.some(e => e.sources.length)).length],
    ['Sex unknown', ppl.filter(p => p.sex === 'U').length],
  ];
  return {odd, ends, dups, miss, n};
}
// how much of each generation of ancestors is known (Ahnentafel slots), and who appears twice
function pedigreeCompleteness(root, G = PED.max){
  const {gens} = slotTree(root, G), seen = new Map();
  const rows = gens.slice(1).map((gen, i) => ({g: i + 1, known: gen.length, total: 2 ** (i + 1)}));
  for (const s of gens.slice(1).flat()) seen.set(s.pid, (seen.get(s.pid) || 0) + 1);
  const twice = [...seen].filter(([, n]) => n > 1).map(([id, n]) => ({p: P(id), n}));
  return {rows, twice, distinct: seen.size};
}
const genName = g => g === 1 ? 'Parents' : g === 2 ? 'Grandparents' : g === 3 ? 'Great-grandparents' : `${g - 2}× great-grandparents`;
function completenessHTML(pc){
  if (!pc.rows.length) return '<p class="missing">No ancestors recorded yet.</p>';
  return `<div class="bars pc">${pc.rows.map(r => { const t = r.known / r.total;
    return `<div class="barrow"><span class="lb">${genName(r.g)}</span><span class="tr"><i style="width:${(t * 100).toFixed(1)}%;--t:${t.toFixed(3)}"></i></span><span class="v"><b>${t > 0 && t < .01 ? '&lt;1' : Math.round(t * 100)}%</b> ${r.known.toLocaleString()} of ${r.total.toLocaleString()}</span></div>`; }).join('')}</div>`;
}
function showChecks(){
  const r = researchChecks(), rp = P(state.root), pc = pedigreeCompleteness(state.root);
  const row = (p, msg) => `<button class="pr s-${p.sex}" data-go="${esc(p.id)}">${avatar(p, 'sm')}<span class="t"><span class="n">${esc(p.name)}</span><span class="y">${esc(msg)}</span></span></button>`;
  const list = (arr, fn, max = 60) => arr.slice(0, max).map(fn).join('') + (arr.length > max ? `<p class="missing">and ${arr.length - max} more</p>` : '');
  openDialog(`<h2>Research checks</h2>
    <p class="missing" style="margin-top:-8px">Things in this file worth a second look. Click anyone to go to them.</p>
    <div class="kpis">
      <div class="kpi"><b>${pc.distinct}</b><span>ancestors known</span></div>
      <div class="kpi"><b>${r.odd.length}</b><span>possible errors</span></div>
      <div class="kpi"><b>${r.ends.length}</b><span>end-of-line ancestors</span></div>
      <div class="kpi"><b>${r.dups.length}</b><span>possible duplicates</span></div>
    </div>
    <h3>How far back ${esc(rp.name)}’s ancestry is known</h3>${completenessHTML(pc)}
    ${pc.twice.length ? `<p class="missing" style="margin-top:-12px">${pc.twice.length} ancestor${pc.twice.length > 1 ? 's appear' : ' appears'} more than once, a sign of cousin marriage: ${pc.twice.slice(0, 6).map(t => `<button class="link" data-go="${esc(t.p.id)}">${esc(t.p.name)}</button> (${t.n}×)`).join(', ')}.</p>` : ''}
    <h3>Possible errors</h3>${r.odd.length ? list(r.odd, o => row(o.p, o.msg)) : '<p class="missing">No impossible dates or ages found.</p>'}
    <h3 style="margin-top:20px">End-of-line ancestors of ${esc(rp.name)}</h3>
    <p class="missing" style="margin-top:-4px">The next people to research: their parents are not in the file yet.</p>
    ${r.ends.length ? list(r.ends, e => row(e.p, `${bloodLabel(e.d, 0, e.p.sex)} · ${lifespan(e.p) || 'no dates'}`)) : '<p class="missing">None — every ancestor shown has parents recorded.</p>'}
    <h3 style="margin-top:20px">Possible duplicates</h3>
    ${r.dups.length ? r.dups.slice(0, 40).map(([a, b]) => `<div class="duprow">${row(a, lifespan(a) + (a.birth?.place ? ' · ' + shortPlace(a.birth.place) : ''))}${row(b, lifespan(b) + (b.birth?.place ? ' · ' + shortPlace(b.birth.place) : ''))}</div>`).join('') : '<p class="missing">No people share a name and birth year.</p>'}
    <h3 style="margin-top:20px">Missing details</h3>${bars(r.miss, r.n)}`, '', 'checks');
}
dlg.addEventListener('click', e => {
  const go = e.target.closest('#dlgBody [data-go]'); if (!go) return;
  dlg.close(); goTo(go.dataset.go);
});

/* ---------- statistics extras: migration and anniversaries ---------- */
function migrationSVG(ppl){
  const flows = new Map(), lt = new Map(), rt = new Map();
  for (const p of ppl){
    const a = countryOf(p.birth?.place), b = countryOf(p.death?.place);
    if (!a || !b) continue;
    lt.set(a, (lt.get(a) || 0) + 1); rt.set(b, (rt.get(b) || 0) + 1);
  }
  const topL = [...lt].sort((x, y) => y[1] - x[1]).slice(0, 6).map(x => x[0]), topR = [...rt].sort((x, y) => y[1] - x[1]).slice(0, 6).map(x => x[0]);
  const kl = c => topL.includes(c) ? c : 'Other', kr = c => topR.includes(c) ? c : 'Other';
  let total = 0;
  for (const p of ppl){
    const a = countryOf(p.birth?.place), b = countryOf(p.death?.place);
    if (!a || !b) continue;
    const k = kl(a) + '\u0000' + kr(b); flows.set(k, (flows.get(k) || 0) + 1); total++;
  }
  if (total < 3 || flows.size < 2) return '';
  const sum = (side) => { const m = new Map(); for (const [k, v] of flows){ const s = k.split('\u0000')[side]; m.set(s, (m.get(s) || 0) + v); } return [...m].sort((x, y) => y[1] - x[1]); };
  const L = sum(0), R = sum(1), gap = 8, H = Math.max(180, Math.max(L.length, R.length) * 34), W = 600, x0 = 150, x1 = W - 150, nw = 10;
  const scale = (H - gap * (Math.max(L.length, R.length) - 1)) / total;
  const place = arr => { let y = 0; const m = new Map(); for (const [k, v] of arr){ m.set(k, {y, h: v * scale, off: 0}); y += v * scale + gap; } return m; };
  const LP = place(L), RP = place(R), color = new Map(L.map(([k], i) => [k, k === 'Other' ? 'var(--u)' : catColor(i)]));
  let rib = '';
  const fl = [...flows].sort((a, b) => b[1] - a[1]);
  fl.forEach(([k, v], i) => {
    const [a, b] = k.split('\u0000'), A = LP.get(a), B = RP.get(b), t = v * scale;
    const ya = A.y + A.off, yb = B.y + B.off; A.off += t; B.off += t;
    const mx = (x0 + nw + x1) / 2;
    rib += `<path class="rib" style="fill:${color.get(a)};--i:${i}" d="M${x0 + nw},${ya}C${mx},${ya} ${mx},${yb} ${x1},${yb}V${yb + t}C${mx},${yb + t} ${mx},${ya + t} ${x0 + nw},${ya + t}Z"><title>${esc(a)} → ${esc(b)}: ${v}</title></path>`;
  });
  let nodes = '';
  for (const [k, v] of L){ const n = LP.get(k); nodes += `<rect x="${x0}" y="${n.y}" width="${nw}" height="${Math.max(2, n.h)}" rx="3" style="fill:${color.get(k)}"/><text class="sk-l" x="${x0 - 8}" y="${n.y + n.h / 2 + 4}" text-anchor="end">${esc(k)} <tspan class="sk-n">${v}</tspan></text>`; }
  for (const [k, v] of R){ const n = RP.get(k); nodes += `<rect x="${x1}" y="${n.y}" width="${nw}" height="${Math.max(2, n.h)}" rx="3" class="sk-r"/><text class="sk-l" x="${x1 + nw + 8}" y="${n.y + n.h / 2 + 4}">${esc(k)} <tspan class="sk-n">${v}</tspan></text>`; }
  return `<h3>Born → died <span class="missing">· ${total} people with both places</span></h3><div class="scroll"><svg class="sankey" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${rib}${nodes}</svg></div>`;
}
function onThisDay(who){
  const t = new Date(), m = t.getMonth() + 1, d = t.getDate(), out = [];
  for (const p of [...who].map(P)) for (const e of p.events){
    if (!['BIRT', 'DEAT', 'CHR', 'BAPM', 'BURI'].includes(e.tag) || !e.date || e.date.qual || e.date.m !== m || e.date.d !== d) continue;
    out.push({y: e.date.y, p, what: `${e.label} of`});
  }
  for (const f of D.families.values()){
    const md = f.marriage?.date;
    if (md && !md.qual && md.m === m && md.d === d && (who.has(f.husb) || who.has(f.wife))){ const a = f.husb && P(f.husb), b = f.wife && P(f.wife); if (a || b) out.push({y: md.y, p: a || b, what: 'Marriage of', extra: a && b ? ` and ${b.name}` : ''}); }
  }
  out.sort((a, b) => a.y - b.y);
  if (!out.length) return '';
  return `<h3>On this day, ${t.getDate()} ${MN[m]}</h3><div class="otd">${out.slice(0, 10).map(o => `<button class="pr s-${o.p.sex}" data-go="${esc(o.p.id)}">${avatar(o.p, 'sm')}<span class="t"><span class="n">${o.y}</span><span class="y">${esc(o.what)} ${esc(o.p.name)}${esc(o.extra || '')}</span></span></button>`).join('')}</div>`;
}


/* =====================================================================
   Life story — a short written biography from the records
   ===================================================================== */
const MONTH_FULL = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const NUMW = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const numw = n => NUMW[n] || String(n);
const ORDW = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const listJoin = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const article = w => /^[aeiou]/i.test(w) ? 'an' : 'a';
function when(d){
  if (!d || d.y == null) return '';
  const y = d.y < 0 ? `${-d.y} BC` : d.y;
  switch (d.qual){
    case null: case undefined: case '': return d.d ? `on ${d.d} ${MONTH_FULL[d.m]} ${y}` : d.m ? `in ${MONTH_FULL[d.m]} ${y}` : `in ${y}`;
    case 'before': return `before ${y}`;
    case 'after': return `after ${y}`;
    case 'range': return `between ${d.text.replace(' – ', ' and ')}`;
    case 'from': return `from ${y}`;
    case 'until': return `until ${y}`;
    default: return `around ${y}`;
  }
}
const at = pl => pl ? ` in ${esc(pl)}` : '';
const plink = p => `<button class="link" data-go="${esc(p.id)}">${esc(p.name)}</button>`;
function storyOf(p, hide){ // hide: living people whose weddings are not told
  const NOW = new Date().getFullYear();
  const first = (p.given || '').split(' ')[0] || p.name;
  const he = p.sex === 'M' ? 'he' : p.sex === 'F' ? 'she' : first;
  const his = p.sex === 'M' ? 'his' : p.sex === 'F' ? 'her' : `${first}’s`;
  const bd = p.birth?.date || p.birthAlt?.date, dd = p.death?.date || p.deathAlt?.date;
  const ageAt = d => { const a = ageBetween(bd, d); return a && a.y >= 0 ? a.y : null; };
  const atAge = d => { const a = ageAt(d); return a != null ? (a === 0 ? 'as a baby' : `at ${a}`) : ''; };
  const out = [];
  // birth and parents
  const f = parentFamily(p), fa = fatherOf(p), mo = motherOf(p);
  let s = `${esc(p.name)} was born${bd ? ' ' + when(bd) : ''}${at(p.birth?.place || p.birthAlt?.place)}`;
  if (fa || mo){
    const kids = f ? f.children.length : 1, idx = f ? f.children.indexOf(p.id) : 0;
    const par = [fa, mo].filter(Boolean).map(plink);
    s += kids <= 1 ? `, the only child of ${listJoin(par)}` : `, the ${idx === 0 ? 'eldest' : idx === kids - 1 ? 'youngest' : ORDW[idx + 1] || ORD(idx + 1)} of ${numw(kids)} children of ${listJoin(par)}`;
  }
  out.push(s + '.');
  const chr = p.events.find(e => e.tag === 'CHR' || e.tag === 'BAPM');
  if (chr && (chr.date || chr.place)) out.push(`${cap(he)} was ${chr.tag === 'CHR' ? 'christened' : 'baptised'}${chr.date ? ' ' + when(chr.date) : ''}${at(chr.place)}.`);
  // childhood losses
  for (const [par, w] of [[fa, 'father'], [mo, 'mother']]){
    if (!par || par.death?.tag !== 'DEAT') continue;
    const a = ageAt(par.death.date);
    if (a != null && a < 18) out.push(`${cap(his)} ${w} ${plink(par)} died when ${he} was ${a === 0 ? 'still a baby' : a}.`);
  }
  out.push(null); // paragraph break: adult life
  // work, education
  const occ = [...new Set(p.events.filter(e => e.tag === 'OCCU' && e.value).map(e => e.value.trim().toLowerCase()))];
  if (occ.length) out.push(`${cap(he)} worked as ${occ.map(o => `${article(o)} ${esc(o)}`).join(' and later as ')}.`);
  const grad = p.events.find(e => (e.tag === 'GRAD' || e.tag === 'EDUC') && (e.value || e.place));
  if (grad) out.push(`${cap(he)} ${grad.tag === 'GRAD' ? 'graduated' : 'studied'}${grad.value ? ` (${esc(grad.value.toLowerCase())})` : ''}${grad.date ? ' ' + when(grad.date) : ''}${at(grad.place)}.`);
  // moves and marriages are told in the order they happened
  const adult = [];
  const em = p.events.find(e => e.tag === 'EMIG'), im = p.events.find(e => e.tag === 'IMMI');
  if (em || im){
    const d = (em || im).date, a = atAge(d);
    let m = `${a ? cap(a) + ', ' + he : cap(he)} ${em ? 'emigrated' : 'immigrated'}`;
    if (em) m += em.place ? ` from ${esc(em.place)}` : '';
    if (em && im) m += `${im.place ? `, arriving in ${esc(im.place)}` : ''}${im.date ? ' ' + when(im.date) : ''}`;
    else if (im) m += `${im.place ? ` to ${esc(im.place)}` : ''}${d ? ' ' + when(d) : ''}`;
    else if (d) m += ' ' + when(d);
    adult.push({k: d?.sort ?? 0, t: m + '.'});
  }
  // partners and children
  const fams = p.fams.map(F).sort((a, b) => (a.marriage?.date?.sort ?? 9e9) - (b.marriage?.date?.sort ?? 9e9));
  fams.forEach((fm, i) => {
    const sp = spouseIn(fm, p.id) ? P(spouseIn(fm, p.id)) : null, md = fm.marriage?.date;
    let t = '';
    const priv = sp && hide && hide.has(sp.id);
    if (priv) t = `${cap(he)} was married${i ? ' again' : ''}.`;
    else if (sp){
      const a = atAge(md);
      t = `${i ? 'Later, ' + (a ? a + ', ' : '') + he : (a ? cap(a) + ', ' + he : cap(he))} married ${plink(sp)}${md ? ' ' + when(md) : ''}${at(fm.marriage?.place)}.`;
    }
    const kids = fm.children.map(P);
    if (kids.length){
      const who = sp ? 'They' : cap(he);
      t += ` ${who} had ${numw(kids.length)} ${kids.length === 1 ? 'child' : 'children'}${kids.length <= 6 ? (kids.length === 1 ? ', ' : ': ') + listJoin(kids.map(plink)) : ''}.`;
    }
    if (fm.divorced && !priv){ const dv = fm.events.find(e => e.tag === 'DIV' || e.tag === 'ANUL'); t += ` The marriage ended in ${dv?.tag === 'ANUL' ? 'annulment' : 'divorce'}${dv?.date ? ' ' + when(dv.date) : ''}.`; }
    else if (sp && sp.death?.date && (!dd || sp.death.date.sort < dd.sort)){
      const a = ageAt(sp.death.date);
      t += ` ${esc((sp.given || sp.name).split(' ')[0])} died ${when(sp.death.date)}${a != null ? `, when ${he} was ${a}` : ''}.`;
    }
    if (t) adult.push({k: md?.sort ?? (adult.length ? adult[adult.length - 1].k : 0), t: t.trim()});
  });
  out.push(...adult.sort((a, b) => a.k - b.k).map(x => x.t));
  // children who died first
  if (dd){
    const kids = fams.flatMap(fm => fm.children.map(P));
    const lost = kids.filter(c => c.death?.date && c.death.date.sort != null && c.death.date.sort < dd.sort);
    if (lost.length) out.push(`${cap(he)} outlived ${lost.length === kids.length ? (kids.length === 1 ? 'that child' : `all ${numw(kids.length)} of ${his} children`) : `${numw(lost.length)} of ${his} ${numw(kids.length)} children`}.`);
  }
  const r = lifeRange(p);
  if (r && !r.estS && !r.estE && r.s < 1914 && r.e > 1945) out.push(`${cap(he)} lived through both World Wars.`);
  out.push(null); // paragraph break: the end
  // death
  if (p.death){
    const a = ageAt(dd), bur = p.events.find(e => e.tag === 'BURI' || e.tag === 'CREM');
    let t = `${cap(he)} died${dd ? ' ' + when(dd) : ''}${at(p.death.place)}${a != null ? `${p.death.place ? ',' : ''} at the age of ${a}` : ''}`;
    if (bur?.place && bur.place !== p.death.place) t += `, and was ${bur.tag === 'CREM' ? 'cremated' : 'buried'} in ${esc(bur.place)}`;
    out.push(t + '.');
  } else if (bd?.y && bd.y > NOW - 105){
    const a = NOW - bd.y;
    if (a >= 0) out.push(`${cap(he)} would be about ${a} today.`);
  }
  const paras = out.map(x => x ?? '\u0001').join(' ').split('\u0001').map(x => x.trim()).filter(Boolean);
  return out.filter(Boolean).length > 1 || fa || mo || bd ? paras.map(x => `<p>${x}</p>`).join('') : '';
}

/* =====================================================================
   Time travel — who was alive in a given year
   ===================================================================== */
const ttBar = $('#ttBar'), ttRange = $('#ttRange'), ttPlay = $('#ttPlay');
let ttRaf = 0;
function ttBounds(){
  const NOW = new Date().getFullYear();
  let lo = Infinity;
  for (const p of D.people.values()){ const r = lifeRange(p); if (r && !r.estS) lo = Math.min(lo, r.s); }
  return {lo: lo === Infinity ? NOW - 300 : Math.floor(lo / 10) * 10, hi: NOW};
}
function setTT(on){ step(() => {
  stopTT();
  if (on && D){
    const b = ttBounds(), r = lifeRange(P(state.focus));
    const y = state.tt?.year ?? (r ? Math.min(r.s + 25, r.e) : Math.round((b.lo + b.hi) / 2));
    state.tt = {year: clamp(y, b.lo, b.hi)};
    ttRange.min = b.lo; ttRange.max = b.hi; ttRange.value = state.tt.year;
  } else state.tt = null;
  applyTT();
}); }
function applyTT(){
  const on = !!state.tt && prefs.view !== 'time' && prefs.view !== 'film';
  stage.classList.toggle('tt', on);
  ttBar.hidden = !on;
  for (const b of document.querySelectorAll('[data-tt]')) b.setAttribute('aria-pressed', on);
  const segs = document.querySelectorAll('#fanLayer .fseg[data-pid]');
  decorateAll(); applyCam();
  for (const el of segs){ el.classList.remove('tt-alive', 'tt-unborn', 'tt-gone', 'tt-unk'); if (on) el.classList.add('tt-' + ttState(el.dataset.pid)); }
  if (!on) return;
  const y = state.tt.year, pids = prefs.view === 'tree' ? new Set(lastNodes.map(n => n.pid)) : onFan() ? fanPids : pedState ? pedState.pids : [];
  let alive = 0;
  for (const pid of pids) if (ttState(pid) === 'alive') alive++;
  const era = ERAS.find(([a, b]) => y >= a && y <= b);
  $('#ttYear').textContent = y;
  $('#ttOut').textContent = `${alive} alive${era ? ' · ' + era[2] : ''}`;
  ttRange.value = y;
  ttRange.style.setProperty('--p', ((y - ttRange.min) / (ttRange.max - ttRange.min) * 100).toFixed(2) + '%');
}
function stopTT(){ cancelAnimationFrame(ttRaf); ttRaf = 0; ttPlay.classList.remove('on'); ttPlay.setAttribute('aria-label', 'Play'); }
function playTT(){
  if (ttRaf){ stopTT(); return; }
  if (+ttRange.value >= +ttRange.max) state.tt.year = +ttRange.min;
  ttPlay.classList.add('on'); ttPlay.setAttribute('aria-label', 'Pause');
  let last = performance.now(), acc = 0;
  const step = now => {
    acc += (now - last) / 1000 * 9; last = now; // nine years a second
    if (acc >= 1){
      state.tt.year = Math.min(+ttRange.max, state.tt.year + Math.floor(acc)); acc %= 1;
      applyTT();
      if (state.tt.year >= +ttRange.max){ stopTT(); return; }
    }
    ttRaf = requestAnimationFrame(step);
  };
  ttRaf = requestAnimationFrame(step);
}
ttRange.addEventListener('input', () => { stopTT(); state.tt.year = +ttRange.value; applyTT(); });
ttRange.addEventListener('change', relink); ttPlay.onclick = () => playTT();
$('#ttClose').onclick = () => setTT(false);
for (const b of document.querySelectorAll('[data-tt]')) b.onclick = () => setTT(!state.tt);

/* =====================================================================
   Minimap — where am I in a big tree or timeline?
   ===================================================================== */
const mm = $('#minimap'), mmc = mm.querySelector('canvas'), mmx = mmc.getContext('2d');
let mmRaf = 0, mmGeo = null, mmDrag = false, mmDirty = true;
const mmBase = document.createElement('canvas'), mbx = mmBase.getContext('2d'); // the people; redrawn only when they change
const colCache = new Map(), colProbe = document.createElement('i');
colProbe.style.display = 'none'; document.body.appendChild(colProbe);
function rc(c){ // resolve any CSS colour (vars, color-mix) to something canvas understands
  let v = colCache.get(c); if (v) return v;
  colProbe.style.color = ''; colProbe.style.color = c;
  v = getComputedStyle(colProbe).color; colCache.set(c, v); return v;
}
const recolour = () => { colCache.clear(); if (mapOn()) mapSoon(); scheduleMinimap(); applyCam(); };
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', recolour);
new MutationObserver(recolour).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme', 'class']});
function scheduleMinimap(){ mmDirty = true; if (!mmRaf) mmRaf = requestAnimationFrame(drawMinimap); }
function mmItems(){
  const L = lens();
  const col = p => p.id === state.focus ? 'var(--brand)' : L.keyOf ? (L.color(p) || 'var(--u)') : sexVar(p);
  const dim = pid => (state.hl && !state.hl.pids.has(pid)) ? .22 : 1;
  if (prefs.view === 'tree'){
    const {W, H} = LAY;
    return [...cardEls.values()].map(c => { const p = P(c.pid); return {x: c.x - W / 2, y: c.y - H / 2, w: W, h: H, c: col(p), a: dim(p.id)}; });
  }
  if (prefs.view === 'ped' && pedState)
    return pedState.gens.flat().map(s => ({x: s.g * PED.col, y: s.y * PED.row, w: PED.col, h: s.rows * PED.row, c: s.pid === state.focus ? 'var(--brand)' : L.keyOf ? L.color(P(s.pid)) || 'var(--u)' : s.g ? `var(--b${branchOf(s)})` : 'var(--brand)', a: dim(s.pid) * Math.max(.35, 1 - s.g * .05)}));
  if (prefs.view === 'film'){ const F0 = filmData(); return F0.ps.map(o => ({x: o.x * F0.W, y: (o.s - F0.y0) * FILM_Y, w: 1, h: 1, c: filmCol(o), a: dim(o.pid)})); }
  if (prefs.view === 'time' && tlState)
    return tlState.items.map(it => { const x = tlState.X(it.s); return {x, y: it.y, w: Math.max(8, tlState.X(it.e) - x), h: 20, c: col(it.p), a: dim(it.p.id)}; });
  return [];
}
function drawMinimap(){
  cancelAnimationFrame(mmRaf); mmRaf = 0;
  const b = lastBounds, any = D && (prefs.view === 'tree' ? cardEls.size : prefs.view === 'time' ? tlState?.items.length : prefs.view === 'ped' ? pedState?.pids.size : prefs.view === 'film' ? filmData().ps.length : 0) > 1;
  const {w, h} = viewSize();
  const kx = kxOf(cam.k), v = {x1: -cam.x / kx, y1: -cam.y / cam.k, x2: (w - cam.x) / kx, y2: (h - cam.y) / cam.k};
  const fits = b && v.x1 <= b.x1 + 2 && v.y1 <= b.y1 + 2 && v.x2 >= b.x2 - 2 && v.y2 >= b.y2 - 2;
  const show = prefs.minimap !== false && any && b && !fits && prefs.view !== 'fan' && !(prefs.view === 'film' && film.follow) && innerWidth > 720;
  mm.hidden = !show;
  for (const btn of document.querySelectorAll('[data-mm]')) btn.setAttribute('aria-pressed', prefs.minimap !== false);
  if (!show) return;
  const PAD = 8, bw = b.x2 - b.x1, bh = b.y2 - b.y1;
  // people keep their proportions, except in the pedigree and in very long or tall views
  let s = Math.min((210 - 2 * PAD) / bw, (130 - 2 * PAD) / bh), t = s;
  if (prefs.view === 'ped'){ s = 150 / bw; t = 114 / bh; } else { s = Math.max(s, Math.min(60, bw) / bw); t = Math.max(t, 30 / bh); }
  const cw = Math.round(bw * s + 2 * PAD), ch = Math.round(bh * t + 2 * PAD), dpr = devicePixelRatio || 1;
  if (mmc.width !== Math.round(cw * dpr) || mmc.height !== Math.round(ch * dpr)){ mmc.width = mmBase.width = Math.round(cw * dpr); mmc.height = mmBase.height = Math.round(ch * dpr); mmc.style.width = cw + 'px'; mmc.style.height = ch + 'px'; mmDirty = true; }
  const ox = PAD - b.x1 * s, oy = PAD - b.y1 * t;
  mmGeo = {s, t, ox, oy};
  if (mmDirty){
    mmDirty = false;
    mbx.setTransform(dpr, 0, 0, dpr, 0, 0); mbx.clearRect(0, 0, cw, ch);
    for (const it of mmItems()){ mbx.globalAlpha = it.a; mbx.fillStyle = rc(it.c); mbx.fillRect(ox + it.x * s, oy + it.y * t, Math.max(1.5, it.w * s), Math.max(prefs.view === 'ped' ? .3 : 1.5, it.h * t)); }
  }
  mmx.setTransform(1, 0, 0, 1, 0, 0); mmx.clearRect(0, 0, mmc.width, mmc.height); mmx.drawImage(mmBase, 0, 0);
  mmx.setTransform(dpr, 0, 0, dpr, 0, 0);
  mmx.globalAlpha = 1;
  const x1 = clamp(ox + v.x1 * s, 1, cw - 1), y1 = clamp(oy + v.y1 * t, 1, ch - 1), x2 = clamp(ox + v.x2 * s, 1, cw - 1), y2 = clamp(oy + v.y2 * t, 1, ch - 1);
  mmx.fillStyle = rc('color-mix(in oklab, var(--brand) 12%, transparent)'); mmx.fillRect(x1, y1, x2 - x1, y2 - y1);
  mmx.strokeStyle = rc('var(--brand-ink)'); mmx.lineWidth = 1.5; mmx.strokeRect(x1, y1, x2 - x1, y2 - y1);
}
function mmMove(e){
  if (!mmGeo) return;
  const r = mmc.getBoundingClientRect();
  stopCam();
  Object.assign(cam, camFor((e.clientX - r.left - mmGeo.ox) / mmGeo.s, (e.clientY - r.top - mmGeo.oy) / mmGeo.t, cam.k)); applyCam();
}
mmc.addEventListener('pointerdown', e => { e.stopPropagation(); mmc.setPointerCapture(e.pointerId); mmDrag = true; mm.classList.add('drag'); mmMove(e); });
mmc.addEventListener('pointermove', e => { if (mmDrag) mmMove(e); });
mmc.addEventListener('pointerup', () => { mmDrag = false; mm.classList.remove('drag'); });
mmc.addEventListener('pointercancel', () => { mmDrag = false; mm.classList.remove('drag'); });
function toggleMinimap(){ prefs.minimap = prefs.minimap === false; savePrefs(); scheduleMinimap(); if (prefs.minimap && mm.hidden && D) toast('The minimap appears when the view does not fit on screen'); }
for (const btn of document.querySelectorAll('[data-mm]')) btn.onclick = toggleMinimap;
addEventListener('resize', scheduleMinimap);

/* =====================================================================
   Quick access — starred and recently viewed people
   ===================================================================== */
const STAR_IC = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>';
const quick = {
  _k: null, _s: [],
  stars(){
    if (!D) return [];
    if (this._k !== state.fileKey){ this._k = state.fileKey; this._s = ls.get('kindred.stars.' + state.fileKey, []).filter(id => D.people.has(id)); }
    return this._s;
  },
  recent(){ return D ? ls.get('kindred.recent.' + state.fileKey, []).filter(id => D.people.has(id)) : []; },
  isStar(id){ return this.stars().includes(id); },
  toggle(id){
    const s = this.stars(), on = !s.includes(id);
    this._s = on ? [id, ...s] : s.filter(x => x !== id);
    ls.set('kindred.stars.' + state.fileKey, this._s);
    for (const c of live.values()) if (c.pid === id) c.el.innerHTML = cardHTML(c.n, P(id));
    if (pedState) for (const s of pedState.gens.flat()) if (s.pid === id) s.wk = 0;
    applyCam();
    renderPanel(); refreshPage();
    toast(on ? `Starred ${P(id).name} — find them under search` : `Removed ${P(id).name} from starred`);
  },
  visit(id){
    if (!D) return;
    const r = this.recent().filter(x => x !== id);
    ls.set('kindred.recent.' + state.fileKey, [id, ...r].slice(0, 12));
  },
};
function showQuick(){
  const st = quick.stars(), rc = quick.recent().filter(id => !st.includes(id) && id !== state.focus).slice(0, 8);
  if (!st.length && !rc.length){ results.innerHTML = `<div class="empty">Type a name, place or year. People you star or visit will show up here.</div>`; results.hidden = false; hits = []; return; }
  hits = [...st, ...rc].map(P); sel = 0;
  const row = (p, i) => `<button class="res s-${p.sex}" role="option" data-i="${i}" aria-selected="${i === 0}">${avatar(p, 'sm')}<span class="t"><span class="n">${esc(p.name)}</span><span class="y">${esc([lifespan(p), kinship(p.id, state.root)?.label].filter(x => x && x !== 'same person').join(' · '))}</span></span></button>`;
  results.innerHTML = (st.length ? `<div class="rh">Starred</div>` + st.map((id, i) => row(P(id), i)).join('') : '') +
    (rc.length ? `<div class="rh">Recently viewed</div>` + rc.map((id, i) => row(P(id), st.length + i)).join('') : '');
  results.hidden = false;
}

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
async function download(blob, name){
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
const DPI = 300;
async function svgToPNG(ex, k = 2, {progress, signal} = {}){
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
function openExport(){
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

/* =====================================================================
   Home person, direct lines and the ancestor list
   ===================================================================== */
function setHome(pid){
  state.home = pid; ls.set('kindred.home.' + state.fileKey, pid);
  buildRail(); if (prefs.view === 'ped') renderPed(); renderPanel(); refreshPage(); drawTrail(); applyCam();
  toast(`${P(pid).name} is now the home person — Overview returns here`);
}
// every ancestor of the home person: their numbers and how much of the ancestry they make up
const homeSlots = (id = hub()) => memo('slots:' + id, () => {
  const {gens} = slotTree(id, PED.max), by = new Map();
  for (const gen of gens) for (const s of gen){ const o = by.get(s.pid); if (o){ o.share += 2 ** -s.g; o.slots.push(s); } else by.set(s.pid, {share: 2 ** -s.g, slots: [s]}); }
  return {gens, by};
});
const pct = v => v >= .01 ? `${+(v * 100).toFixed(1)}%` : `${+(v * 100).toPrecision(1)}%`;
function placeLine(pid){ // "Generation 9 · ancestor no. 312 · about 0.4% of Maja's ancestry"
  const g = genOf(pid), o = homeSlots(state.home).by.get(pid), hp = P(state.home), bits = [g >= 1 ? `Generation ${g}` : `${1 - g} generation${g < 0 ? 's' : ''} after ${hp.given || hp.name}`];
  if (o && pid !== state.home){ bits.push(`ancestor no. ${o.slots[0].n.toLocaleString()}`, `about ${pct(o.share)} of ${hp.given || hp.name}’s ancestry`); if (o.slots.length > 1) bits.push(`appears ${o.slots.length} times`); }
  return bits.join(' · ');
}
function directLines(root){
  const {gens} = slotTree(root, PED.max), slots = gens.slice(1).flat(), out = [];
  if (!slots.length) return out;
  const add = (title, s, note) => { if (s && s.g) out.push({title, slot: s, path: chainOf(s), note}); };
  const follow = side => { let s = gens[0][0]; while (s[side]) s = s[side]; return s; };
  add('Father’s line', follow('fa'), 'father to father'); add('Mother’s line', follow('mo'), 'mother to mother');
  add('Longest line', gens[gens.length - 1][0], `${gens.length} generations`);
  const best = (score, dir = 1) => slots.reduce((m, s) => { const v = score(P(s.pid)); return v != null && (!m || (v - m.v) * dir > 0) ? {s, v} : m; }, null);
  const old = best(byYear, -1); if (old) add('Earliest birth', old.s, `born ${old.v}`);
  const age = best(p => ageBetween(p.birth?.date, p.death?.date)?.y); if (age) add('Longest life', age.s, `reached ${age.v}`);
  const kids = best(p => childrenOf(p).length); if (kids) add('Most children', kids.s, `${kids.v} children`);
  return out;
}
function showLines(){
  const rp = P(state.root), L = directLines(state.root);
  openDialog(`<h2>Direct lines of ${esc(rp.name)}</h2>${L.length ? `<p class="missing" style="margin-top:-8px">Follow one line through the generations, with everyone else out of the way. Back returns to where you were.</p>
    <div class="dlines">${L.map((l, i) => { const p = P(l.slot.pid), names = [...new Set(l.path.map(id => P(id).surname).filter(Boolean))];
      return `<button data-line="${i}"><b>${l.title}</b><span class="t">${esc(p.name)} <em>${esc(lifespan(p))}</em></span><span class="y">${esc(l.note)} · ${esc(bloodLabel(l.slot.g, 0, p.sex))} · ${esc(names.slice(0, 5).join(', '))}${names.length > 5 ? '…' : ''}</span></button>`; }).join('')}</div>` : '<p class="missing">No ancestors recorded for this person yet.</p>'}`, 'wide', 'lines');
  $('#dlgBody .dlines')?.addEventListener('click', e => { const b = e.target.closest('[data-line]'); if (!b) return; const l = L[b.dataset.line]; dlg.close(); showPath(l.path, `${l.title}: ${rp.given || rp.name} to ${P(l.slot.pid).name}`, {only: true}); });
}
function showAncestors(){
  const rp = P(state.root), {gens} = slotTree(state.root, PED.max), base = genOf(state.root);
  const total = new Set(gens.slice(1).flat().map(s => s.pid)).size;
  const rows = gen => gen.map(s => { const p = P(s.pid); return `<button class="pr s-${p.sex}" data-go="${esc(s.pid)}"><span class="no">${s.n.toLocaleString()}</span><span class="t"><span class="n">${esc(p.name)}</span><span class="y">${esc([lifespan(p), shortPlace(p.birth?.place)].filter(Boolean).join(' · '))}</span></span></button>`; }).join('');
  openDialog(`<h2>Ancestors of ${esc(rp.name)}</h2><div class="alhead"><p class="missing">${total.toLocaleString()} people in ${gens.length - 1} generation${gens.length === 2 ? '' : 's'}, by Ahnentafel number: a father has twice his child’s number, a mother one more.</p><button class="btn" data-csv>Download CSV</button></div>
    ${gens.slice(1).map((gen, i) => `<details data-gen="${i + 1}"><summary><b>${genTag(base + i + 1)}</b> ${genName(i + 1)}<span>${gen.length.toLocaleString()} of ${(2 ** (i + 1)).toLocaleString()} · ${yearSpan(gen.map(s => s.pid)) || 'no dates'}</span></summary><div></div></details>`).join('')}`, 'wide', 'list');
  // a generation is only written out when it is opened
  for (const d of document.querySelectorAll('#dlgBody details')) d.addEventListener('toggle', () => { const box = d.lastElementChild; if (d.open && !box.childNodes.length) box.innerHTML = rows(gens[d.dataset.gen]); });
  $('#dlgBody [data-csv]').onclick = async () => {
    const cell = v => { let t = String(v ?? ''); if (/^[=+\-@]/.test(t)) t = "'" + t; return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    const out = [['Number', 'Generation', 'Relationship', 'Given name', 'Surname', 'Born', 'Birthplace', 'Died', 'Place of death']];
    for (const gen of gens) for (const s of gen){ const p = P(s.pid); out.push([s.n, base + s.g, s.g ? bloodLabel(s.g, 0, p.sex) : '', p.given, surnameOf(p), (p.birth?.date || p.birthAlt?.date)?.text, p.birth?.place, (p.death?.date || p.deathAlt?.date)?.text, p.death?.place]); }
    if (await download(new Blob(['\ufeff' + out.map(r => r.map(cell).join(',')).join('\r\n')], {type: 'text/csv'}), `Ancestors of ${rp.name}.csv`)) toast(`Saved ${out.length - 1} people`);
  };
}

/* =====================================================================
   Pages — a profile for everyone, and lists to browse the file by
   A page lies over the chart and is part of the history like any other step.
   ===================================================================== */
const samePage = (a, b) => a === b || !!(a && b && a.k === b.k && a.id === b.id && a.tab === b.tab && a.key === b.key && !a.wide === !b.wide && !a.film === !b.film);
/* Statistics and the map count from one person: the root of the chart they were opened from, kept in the page (id), so that links and Back know it.
   Everywhere else branches are those of the home person. kinScope(): who counts. The direct line, or with page.wide everyone connected by blood or marriage */
const counting = g => !!g && (g.k === 'stats' || g.k === 'browse' && g.tab === 'map' && !mapPerson(g.key)), hub = () => counting(state.page) && D.people.has(state.page.id) ? state.page.id : state.home;
const countFrom = () => counting(state.page) ? {id: hub(), wide: !!state.page.wide} : {id: state.root, wide: !!prefs.kinWide};
const connected = id => memo('connected:' + id, () => { const out = new Set([id]), g = [id]; while (g.length){ const p = P(g.pop()); for (const x of [...childrenOf(p).map(c => c.id), ...p.famc.flatMap(f => [F(f.id).husb, F(f.id).wife, ...F(f.id).children]), ...p.fams.map(f => spouseIn(F(f), p.id))]) if (x && D.people.has(x) && !out.has(x)){ out.add(x); g.push(x); } } return out; });
const directLine = id => memo('direct:' + id, () => new Set([...ancestorsDist(id).keys(), ...descDist(id).keys()]));
const kinScope = () => state.page?.wide ? connected(hub()) : directLine(hub());
const stayPut = fn => { const y = pageEl.scrollTop; step(fn); pageEl.scrollTop = y; }; // the page changes, but nothing jumps
const setWide = on => { prefs.kinWide = on; savePrefs(); stayPut(() => { state.page = {...state.page, wide: on}; }); };
const setHub = id => stayPut(() => { state.page = {...state.page, id}; });
const PAGE_TABS = {start: 'Highlights', patterns: 'Patterns', people: 'People', surnames: 'Surnames', places: 'Places', sources: 'Sources', file: 'The file'};
const pageName = g => g.tab === 'map' ? 'map' : g.k === 'day' ? 'day' : g.k === 'clues' ? 'open questions' : g.k === 'poster' ? 'poster' : g.k === 'cal' ? 'calendar' : g.k === 'dna' ? 'DNA' : g.k === 'notes' ? 'notebook' : g.k === 'meet' ? 'where lines meet' : g.k === 'stats' ? 'statistics' : g.k === 'person' ? 'profile' : g.k === 'chain' ? 'chain of hands' : g.k === 'book' ? 'family book' : g.k === 'compare' ? 'comparison' : g.key != null ? (g.tab === 'sources' ? sourceIndex().get(g.key)?.title : g.key) || PAGE_TABS[g.tab] : PAGE_TABS[g.tab].toLowerCase();
let shownPage = null, shownData = null;
function syncPage(scroll = 0){
  const g = state.page, changed = !samePage(g, shownPage) || shownData !== D;
  app.classList.toggle('paged', !!g); pageEl.hidden = !g;
  $('#browseBtn').setAttribute('aria-pressed', g?.k === 'browse' && g.tab !== 'map');
  $('#statsBtn').setAttribute('aria-pressed', g?.k === 'stats');
  app.classList.toggle('who', g?.k === 'person'); markViews();
  shownPage = g; shownData = D;
  if (!g){ if (changed) pageEl.innerHTML = ''; return; }
  if (changed){ hideTip(); drawPage(); pageEl.focus({preventScroll: true}); }
  // a long list first has to grow back to where it was
  while (scroll > pageEl.scrollHeight - pageEl.clientHeight && pageEl.querySelector('[data-more]')) moreRows();
  if (changed || scroll) pageEl.scrollTop = scroll;
}
function refreshPage(){ if (!state.page || !D) return; const y = pageEl.scrollTop; drawPage(); syncPage(y); }
const BACK_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>';
function drawPage(){ const g = state.page; pageEl.innerHTML = g.k === 'person' ? profileHTML(P(g.id)) : g.k === 'chain' ? chainHTML(g.id) : g.k === 'book' ? bookHTML(g.id) : g.k === 'compare' ? compareHTML(g.tab) : g.k === 'day' ? dayHTML(g.id, g.key) : g.k === 'clues' ? cluesHTML(g.tab) : g.k === 'poster' ? posterHTML(g.id) : g.k === 'cal' ? calHTML(g.key) : g.k === 'dna' ? dnaHTML(g.id, g.tab) : g.k === 'notes' ? notesHTML() : g.k === 'meet' ? meetHTML() : g.k === 'stats' ? statsHTML(g.tab, g.key) : browseHTML(g); if (g.k !== 'person') pageEl.querySelector('.pnav .wrap')?.insertAdjacentHTML('afterbegin', `<button class="tb" data-navback>${BACK_IC}Back</button>`); if (g.k === 'browse' && g.tab === 'people') drawPeople(); if (g.k === 'browse' && g.tab === 'map') mountMap(); watchMore(); const on = pageEl.querySelector('.tabs [aria-current=true]'); if (on){ const box = on.parentElement; box.scrollLeft = on.offsetLeft - box.offsetLeft - (box.clientWidth - on.offsetWidth) / 2; } }
function openProfile(pid){ if (D && D.people.has(pid)) step(() => { goTo(pid, {keepPanel: true}); state.page = {k: 'person', id: pid}; }); }
function openBrowse(tab = 'start', key = null, from = countFrom()){ if (D) step(() => { state.page = {k: 'browse', tab, key, ...tab === 'map' && !mapPerson(key) ? from : {}}; }); }
pageEl.addEventListener('click', e => { if (e.target.closest('[data-navback]')) goBack(); });
function closePage(){ if (!state.page) return false; step(() => { state.page = null; }); return true; }

// lists are worked out once per file
let bookD = null, bookMemo = {};
function memo(name, make){ if (bookD !== D){ bookD = D; bookMemo = {}; } return bookMemo[name] ??= make(); }
const placeParts = pl => pl.split(',').map(s => s.trim()).filter(Boolean);
const placeKey = pl => placeParts(pl).join(', ');
// every event with the people it belongs to
const allEvents = () => memo('events', () => {
  const out = [];
  for (const p of D.people.values()) for (const e of p.events) out.push({e, pid: p.id});
  for (const f of D.families.values()) for (const e of f.events){ const a = f.husb || f.wife; if (a) out.push({e, pid: a, pid2: f.husb && f.wife ? f.wife : null}); }
  return out;
});
const placeIndex = () => memo('places', () => {
  const m = new Map();
  for (const x of allEvents()){
    if (!x.e.place) continue;
    const parts = placeParts(x.e.place);
    for (let i = parts.length - 1, up = null; i >= 0; i--){
      const key = parts.slice(i).join(', ');
      let n = m.get(key); if (!n){ m.set(key, n = {key, name: parts[i], up, kids: new Set(), evs: [], pids: new Set()}); if (up) m.get(up).kids.add(key); }
      n.evs.push(x); n.pids.add(x.pid); if (x.pid2) n.pids.add(x.pid2);
      up = key;
    }
  }
  return m;
});
const surnameIndex = () => memo('surnames', () => { const m = new Map(); for (const p of D.people.values()) if (p.surname){ const a = m.get(p.surname); a ? a.push(p) : m.set(p.surname, [p]); } return m; });
const sourceIndex = () => memo('sources', () => {
  const m = new Map();
  for (const [id, s] of D.sources) m.set(id, {id, ...s, cites: []});
  const add = (t, pid, what) => { const c = D.cites.get(t), id = c?.id || t; let s = m.get(id); if (!s) m.set(id, s = {id, title: c?.title || t, cites: []}); s.cites.push({pid, what, page: c?.page || ''}); };
  for (const p of D.people.values()) { for (const t of p.sources) add(t, p.id, 'Person'); for (const g of p.gods) for (const t of g.sources) add(t, p.id, 'Godparent'); }
  for (const x of allEvents()) for (const t of x.e.sources) add(t, x.pid, x.e.label + (x.e.date ? ` ${x.e.date.short}` : ''));
  return m;
});
const plural = (n, one, many) => `${n.toLocaleString()} ${n === 1 ? one : many || one + 's'}`;
const firstName = p => (p.given || p.name).split(' ')[0];
const birthOf = p => p.birth?.date || p.birthAlt?.date, deathOf = p => p.death?.date || p.deathAlt?.date;
const minMax = ys => { let a = Infinity, b = -Infinity; for (const y of ys) if (y){ a = Math.min(a, y); b = Math.max(b, y); } return a === Infinity ? null : [a, b]; };
const yearsText = ys => { const r = minMax(ys); return r ? r[0] === r[1] ? String(r[0]) : `${r[0]}–${r[1]}` : ''; };
const countBy = arr => { const m = new Map(); for (const v of arr) if (v) m.set(v, (m.get(v) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };

/* ---------- lists that grow while scrolling ---------- */
let moreFn = null;
const PAGE_ROWS = 120;
function rowsHTML(items, row, from = 0){
  const rest = items.length - from - PAGE_ROWS;
  moreFn = rest > 0 ? () => rowsHTML(items, row, from + PAGE_ROWS) : null;
  return items.slice(from, from + PAGE_ROWS).map(row).join('') + (rest > 0 ? `<button class="btn more-btn" data-more>Show more (${rest.toLocaleString()} left)</button>` : '');
}
function moreRows(){ const b = pageEl.querySelector('[data-more]'); if (b && moreFn){ b.outerHTML = moreFn(); watchMore(); } else b?.remove(); }
const moreSeen = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) moreRows(); }, {root: pageEl, rootMargin: '600px'});
function watchMore(){ moreSeen.disconnect(); const b = pageEl.querySelector('[data-more]'); if (b) moreSeen.observe(b); }

/* ---------- small pictures ---------- */
// how many per decade (or per 50 years when the span is long)
function histogram(ys, what){
  ys = ys.filter(Boolean); const r = minMax(ys); if (!r || ys.length < 3) return '';
  const st = r[1] - r[0] > 320 ? 25 : 10, a = Math.floor(r[0] / st) * st, n = Math.floor((r[1] - a) / st) + 1, c = Array(n).fill(0);
  if (n < 3) return '';
  for (const y of ys) c[Math.floor((y - a) / st)]++;
  const max = Math.max(...c);
  return `<figure class="hist"><div>${c.map((v, i) => `<i style="height:${v ? Math.max(4, v / max * 100).toFixed(1) : 0}%" data-tip="${a + i * st}–${a + (i + 1) * st - 1}: ${plural(v, what)}"></i>`).join('')}</div><figcaption><span>${a}</span><span>${plural(ys.length, what)} by ${st === 10 ? 'decade' : 'quarter-century'}</span><span>${a + n * st}</span></figcaption></figure>`;
}
// someone's ancestors as rings, coloured by grandparent line
function ringsSVG(pid){
  const G = 6, R = g => 30 + (g - 1) * 25, span = Math.PI * 1.5, {gens} = slotTree(pid, G);
  if (gens.length < 2) return '';
  let out = '';
  for (let g = 1; g <= G; g++) for (let i = 0; i < (g < 5 ? 2 ** g : 0); i++) out += g < 4 ? `<path class="e" d="${ringPath(R(g), R(g + 1) - 2, -span / 2 + span * i / 2 ** g, -span / 2 + span * (i + 1) / 2 ** g)}"/>` : '';
  for (const s of gens.slice(1).flat()){ const w = span / 2 ** s.g, t = -span / 2 + (s.n - 2 ** s.g) * w; out += `<path d="${ringPath(R(s.g), R(s.g + 1) - 2, t, t + w)}" style="fill:color-mix(in oklab,var(--b${branchOf(s)}) ${100 - s.g * 9}%,var(--card))"/>`; }
  return `<button class="rings" data-fan title="Open the fan chart" aria-label="Open the fan chart"><svg viewBox="-184 -184 368 316" aria-hidden="true">${out}<circle r="25" style="fill:var(--brand)"/></svg></button>`;
}

/* ---------- profile ---------- */
const fcard = (p, rel, cls = '') => `<button class="fc s-${p.sex} ${cls}" data-go="${esc(p.id)}">${avatar(p, 'sm')}<span class="t"><span class="n">${esc(p.name)}</span><span class="y">${esc(lifespan(p))}</span>${rel ? `<span class="r">${esc(rel)}</span>` : ''}</span></button>`;
function familyHTML(p){
  const fa = fatherOf(p), mo = motherOf(p), gp = [fa, mo].flatMap(x => x ? [fatherOf(x), motherOf(x)] : [null, null]);
  const cell = (x, rel) => x ? fcard(x, rel) : `<span class="fc none">${rel} not recorded</span>`;
  const brk = on => `<span class="brk${on ? '' : ' off'}"></span>`;
  let h = '';
  if (fa || mo){
    if (gp.some(Boolean)) h += `<div class="fr g4">${gp.map((x, i) => (i < 2 ? fa : mo) ? cell(x, i % 2 ? 'Grandmother' : 'Grandfather') : '<span></span>').join('')}</div><div class="fr g2">${brk(gp[0] || gp[1])}${brk(gp[2] || gp[3])}</div>`;
    h += `<div class="fr g2">${cell(fa, 'Father')}${cell(mo, 'Mother')}</div><div class="fr g1">${brk(true)}</div>`;
  }
  h += `<div class="fr me">${fcard(p, '', 'self')}</div>`;
  for (const fid of p.fams){
    const f = F(fid), sp = spouseIn(f, p.id) && P(spouseIn(f, p.id)), m = f.marriage;
    const note = [m ? `Married${m.date ? ' ' + m.date.text : ''}${m.place ? ' in ' + shortPlace(m.place) : ''}` : '', f.divorced ? 'divorced' : ''].filter(Boolean).join(' · ');
    h += `<div class="union"><div class="uh">${sp ? fcard(sp, word(sp, 'Husband', 'Wife', 'Partner')) : '<span class="fc none">Partner not recorded</span>'}${note ? `<span class="un">${esc(note)}</span>` : ''}</div>${f.children.length ? `<div class="uk">${f.children.map(c => fcard(P(c), word(P(c), 'Son', 'Daughter', 'Child'))).join('')}</div>` : ''}</div>`;
  }
  const sib = siblingsOf(p);
  if (sib.length) h += `<h3>${plural(sib.length, 'sibling')}</h3><div class="uk">${sib.map(s => fcard(s, word(s, 'Brother', 'Sister', 'Sibling'))).join('')}</div>`;
  return fa || mo || p.fams.length ? h : '';
}
// the lives around this one on a shared scale
function lifetimesHTML(p){
  const me = lifeRange(p); if (!me) return '';
  const rows = [], seen = new Set([p.id]), add = (x, rel) => { if (x && !seen.has(x.id)){ seen.add(x.id); const r = lifeRange(x); if (r) rows.push({x, rel, ...r}); } };
  add(fatherOf(p), 'Father'); add(motherOf(p), 'Mother');
  for (const s of siblingsOf(p)) add(s, word(s, 'Brother', 'Sister', 'Sibling'));
  rows.sort((a, b) => a.s - b.s); const k = rows.length; rows.push({x: p, rel: '', ...me, self: true});
  for (const fid of p.fams){ const sp = spouseIn(F(fid), p.id); if (sp) add(P(sp), word(P(sp), 'Husband', 'Wife', 'Partner')); for (const c of F(fid).children) add(P(c), word(P(c), 'Son', 'Daughter', 'Child')); }
  if (rows.length < 2) return '';
  const a = Math.min(...rows.map(r => r.s)), b = Math.max(...rows.map(r => r.e)), w = Math.max(1, b - a), X = y => ((y - a) / w * 100).toFixed(2);
  const st = w > 160 ? 50 : w > 70 ? 20 : 10, ticks = []; for (let y = Math.ceil(a / st) * st; y <= b; y += st) ticks.push(y);
  return `<div class="lt"><div class="lt-row ax"><span></span><div class="lt-t">${ticks.map(y => `<i style="left:${X(y)}%">${y}</i>`).join('')}</div><span></span></div>` + rows.map(r => {
    const o = Math.min(r.e, me.e) - Math.max(r.s, me.s), sure = !r.estS && !r.estE && !me.estS && !me.estE;
    return `<button class="lt-row s-${r.x.sex}${r.self ? ' self' : ''}" data-go="${esc(r.x.id)}"><span class="lt-n">${esc(firstName(r.x))}<em>${esc(r.rel)}</em></span><div class="lt-t"><b style="left:${X(me.s)}%;width:${X(a + me.e - me.s)}%"></b><u class="${r.estS || r.estE ? 'est' : ''}" style="left:${X(r.s)}%;width:${Math.max(.8, (r.e - r.s) / w * 100).toFixed(2)}%"></u></div><span class="lt-o">${r.self ? esc(lifespan(p)) : sure ? (o > 0 ? `${plural(o, 'shared year')}` : 'no shared years') : ''}</span></button>`;
  }).join('') + '</div>';
}
// who stood godparent to whom; a bare name is never matched to anyone
const godkids = () => memo('godkids', () => { const m = new Map(); for (const c of D.people.values()) for (const g of c.gods) if (g.id) (m.get(g.id) || m.set(g.id, []).get(g.id)).push({c, g}); return m; });
function godHTML(p){
  const row = (l, h) => `<div><dt>${l}</dt><dd>${h}</dd></div>`;
  const more = g => `${g.as ? ` <small>recorded as “${esc(g.as)}”</small>` : ''}${g.note ? `<br>${esc(g.note)}` : ''}${g.sources.map(t => `<br>${srcBtn(t)}`).join('')}`;
  const mine = p.gods.map(g => { const x = g.id && P(g.id); return row(x ? word(x, 'Godfather', 'Godmother', 'Godparent') : 'Godparent', (x ? `${plink(x)} <small>${esc([lifespan(x), g.name && `“${g.name}”`].filter(Boolean).join(' · '))}</small>` : `${esc(g.name || 'Name not recorded')} <small>not linked to anyone in the file</small>`) + more(g)); });
  const year = ({c, g}) => (g.date || birthOf(c))?.y ?? Infinity;
  const to = (godkids().get(p.id) || []).slice().sort((a, b) => year(a) < year(b) ? -1 : year(a) > year(b) ? 1 : 0).map(({c, g}) => { const pa = [fatherOf(c), motherOf(c)].filter(Boolean); return row(g.date ? esc(g.date.text) : birthOf(c) ? `born ${esc(birthOf(c).text)}` : 'date not recorded', `${plink(c)}${pa.length ? `, child of ${listJoin(pa.map(plink))}` : ''}${more(g)}`); });
  return (mine.length ? `<dl class="exd">${mine.join('')}</dl>` : '') + (to.length ? `<h3>Godparent to</h3><dl class="exd">${to.join('')}</dl>` : '');
}
function journeyHTML(p){
  const stops = [];
  for (const e of lifeItems(p)){
    if (!e.place || e.minor) continue;
    const key = placeKey(e.place), last = stops[stops.length - 1], x = {l: e.label, y: e.date?.y};
    if (last && last.key === key) last.ev.push(x); else stops.push({key, ev: [x]});
  }
  if (new Set(stops.map(s => s.key)).size < 2) return '';
  return `<ol class="jy">${stops.map(s => { const pp = placeParts(s.key); return `<li><button data-place="${esc(s.key)}"><b>${esc(pp[0])}</b><span>${esc(pp.slice(1).join(', '))}</span><em>${esc([yearsText(s.ev.map(e => e.y)), [...new Set(s.ev.map(e => e.l))].join(', ')].filter(Boolean).join(' · '))}</em></button></li>`; }).join('')}</ol>`;
}
// things worth knowing that no single record says
function factsOf(p){
  const out = [], bd = birthOf(p), dd = deathOf(p), nm = esc(firstName(p)), fa = fatherOf(p), mo = motherOf(p), me = lifeRange(p);
  const ageThen = x => { const a = x && ageBetween(birthOf(x), bd); return a && a.y >= 12 ? a.y : null; };
  const af = ageThen(fa), am = ageThen(mo);
  if (af || am) out.push(`${[af && `Father ${plink(fa)} was ${af}`, am && `mother ${plink(mo)} was ${am}`].filter(Boolean).join(' and ').replace(/^m/, 'M')} when ${nm} was born.`);
  const gps = [fa, mo].filter(Boolean).flatMap(x => [fatherOf(x), motherOf(x)]).filter(Boolean).map(x => ({x, r: lifeRange(x)})).filter(o => o.r && !o.r.estS && !o.r.estE);
  if (bd?.y && gps.length > 1){ const n = gps.filter(o => o.r.e > bd.y).length; out.push(`${n === gps.length ? (n === 2 ? 'Both' : `All ${numw(n)}`) : cap(numw(n)) + ' of the ' + numw(gps.length)} grandparents with known dates ${n === 1 ? 'was' : 'were'} alive when ${nm} was born.`); }
  if (me && !me.estS && !me.estE && !me.open){
    const sib = siblingsOf(p).map(s => ({s, r: lifeRange(s)})).filter(o => o.r && !o.r.estS && !o.r.estE && !o.r.open), age = me.e - me.s;
    if (sib.length > 1 && sib.every(o => o.r.e - o.r.s < age)) out.push(`Lived the longest of ${numw(sib.length + 1)} brothers and sisters with known dates.`);
  }
  for (const fid of p.fams){ const sp = spouseIn(F(fid), p.id) && P(spouseIn(F(fid), p.id)), a = sp && !F(fid).divorced && deathOf(sp); if (a && dd && !a.qual && !dd.qual && dd.y - a.y > 1) out.push(`Outlived ${plink(sp)} by ${dd.y - a.y} years.`); }
  let gen = [p.id], g = 0, n = 0; const seen = new Set(gen);
  while (gen.length){ const next = []; for (const id of gen) for (const c of childrenOf(P(id))) if (!seen.has(c.id)){ seen.add(c.id); next.push(c.id); } if (next.length){ g++; n += next.length; } gen = next; }
  if (g > 1) out.push(`Has ${plural(n, 'descendant')} over ${numw(g)} generations in this file.`);
  const r = reach(p.id); if (r.g > 1) out.push(`${plural(r.n, 'ancestor')} known, going back ${plural(r.g, 'generation')}.`);
  let nk = null; const f1 = p.given && norm(firstName(p));
  if (f1) for (const [id, v] of ancestorsDist(p.id)) if (v.d > 1 && P(id).given && norm(firstName(P(id))) === f1 && (!nk || v.d < nk.d)) nk = {id, d: v.d};
  if (nk) out.push(`Shares a first name with ${plink(P(nk.id))}, ${nm}’s ${esc(bloodLabel(nk.d, 0, P(nk.id).sex))}.`);
  if (bd && bd.m && bd.d && !bd.qual){
    const same = (memo('birthdays', () => { const m = new Map(); for (const x of D.people.values()){ const d = x.birth?.date; if (d && d.m && d.d && !d.qual){ const k = d.m * 100 + d.d; m.has(k) ? m.get(k).push(x) : m.set(k, [x]); } } return m; }).get(bd.m * 100 + bd.d) || []).filter(x => x.id !== p.id);
    if (same.length) out.push(`Shares a birthday, ${bd.d} ${MONTH_FULL[bd.m]}, with ${listJoin(same.slice(0, 2).map(plink))}${same.length > 2 ? ` and ${same.length - 2} more` : ''}.`);
  }
  return out;
}
const PIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 21s7-6.2 7-11.500A7 7 0 0 0 5 9.500C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.4"/></svg>';
const TAG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M3 19c.6-3.5 3-5 6-5s5.4 1.5 6 5M16 5a3.5 3.5 0 0 1 0 6M18 14.500c1.6.7 2.6 2.2 3 4.5"/></svg>';
const XIC = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const closeBtn = () => `<button class="btn icon" data-close title="Back to the ${VIEW_NAMES[prefs.view]} (Esc)" aria-label="Close this page">${XIC}</button>`;
function profileHTML(p){
  const bd = birthOf(p), dd = deathOf(p), age = ageBetween(bd, dd), star = quick.isStar(p.id), occ = [...new Set(p.events.filter(e => e.tag === 'OCCU' && e.value).map(e => e.value))];
  const aka = p.names.slice(1).map(n => n.full + (n.type ? ` (${n.type.toLowerCase()})` : '')).concat(p.nick ? [`“${p.nick}”`] : []);
  const k = p.id !== state.home ? kinship(p.id, state.home) : null;
  const vital = [['Born', bd?.text, p.birth?.place || p.birthAlt?.place], ['Died', dd ? dd.text + (age ? `, ${age.approx ? 'about ' : ''}${age.y} years old` : '') : p.deceased ? 'date not recorded' : '', p.death?.place || p.deathAlt?.place], ['Occupation', occ.join(', '), '']].filter(v => v[1] || v[2]);
  const secs = [], add = (id, title, html, extra = '') => { if (html) secs.push({id, title, html: `<section class="sec" id="sec-${id}"><div class="sh"><h2>${title}</h2>${extra}</div>${html}</section>`}); };
  const facts = factsOf(p), story = storyOf(p), srcs = srcsOf(p), notes = p.notes.concat(p.fams.flatMap(id => F(id).notes));
  const side = facts.length ? `<aside class="facts"><h3>Worth knowing</h3><ul>${facts.map(f => `<li>${f}</li>`).join('')}</ul></aside>` : '';
  add('story', 'Story', story || side ? `<div class="two"><div class="prose">${story || '<p class="missing">Too little is recorded to tell a story yet.</p>'}</div>${side}</div>` : '', story ? '<button class="btn sm" data-copy>Copy text</button>' : '');
  add('family', 'Family', familyHTML(p));
  add('god', 'Godparents', godHTML(p), '<span class="hint">Often relatives, but not always</span>');
  const tl = timeline(p);
  add('life', 'Life', tl ? `<ol class="tl big">${tl}</ol>` : '');
  add('lifetimes', 'Lives around ' + esc(firstName(p)), lifetimesHTML(p), '<span class="hint">The shaded band is this life</span>');
  add('places', 'Journey', journeyHTML(p), journeys().has(p.id) ? `<button class="btn sm" data-map="p:${esc(p.id)}">Show on the map</button>` : '');
  if (p.media.length){ const im = p.media.map(m => ({u: isImage(m) ? mediaURL(m.file) : null, t: m.title})).filter(m => m.u);
    add('photos', 'Photos', im.length ? `<div class="gal wide">${im.map(m => `<img src="${esc(m.u)}" alt="${esc(m.t || '')}" title="${esc(m.t || '')}" loading="lazy">`).join('')}</div>` : picHint(p.media.length)); }
  const docs = docsOf(p); add('docs', 'Documents', docs.length ? docsHTML(p, docs) : '');
  add('notes', 'Notes', notes.length ? `<div class="prose nt">${notes.map(n => `<p>${esc(n)}</p>`).join('')}</div>` : '');
  add('sources', 'Sources', srcs.length ? `<ol class="srcs">${srcs.map(t => `<li>${srcBtn(t)}</li>`).join('')}</ol>` : '');
  add('mine', 'My notes', mineHTML(p), '<span class="hint">Only in this browser</span>');
  const open = casesOf(p); add('open', 'Still to find', open.map(c => caseHTML(c)).join(''));
  add('record', 'In the file', recordHTML(p));
  return `<header class="hero-p s-${p.sex}"><div class="wrap">
      ${avatar(p, 'xxl')}
      <div class="who"><h1>${esc(p.name)}</h1>${aka.length ? `<p class="aka">also ${esc(aka.join(', '))}</p>` : ''}
        <p class="rel">${p.id === state.home ? 'Home person' : k ? esc(cap(k.text)) + (k.side ? ` <span class="side">${esc(k.side)}</span>` : '') : ''}${p.id !== state.home ? `<small>${esc(placeLine(p.id))}</small>` : ''}</p>
        <dl>${vital.map(([l, a, b]) => `<div><dt>${l}</dt><dd>${esc(a || '')}${b ? `${a ? ' <span class="hint">·</span> ' : ''}${placeBtn(b)}` : ''}</dd></div>`).join('')}</dl>
        <div class="pa"><button class="btn sm primary" data-show>Show in ${VIEW_NAMES[prefs.view]}</button><button class="btn sm" data-pstar aria-pressed="${star}">${star ? 'Starred' : 'Star'}</button>${k && k.path ? '<button class="btn sm" data-conn>Show the connection</button>' : ''}${handsFromHome().get(p.id)?.d ? `<button class="btn sm" data-chain="${esc(p.id)}">Chain of hands</button>` : ''}${lifeRange(p) ? `<button class="btn sm" data-day="0" data-who="${esc(p.id)}">A day in this life</button>` : ''}<button class="btn sm" data-dnaof="${esc(p.id)}">DNA</button><button class="btn sm" data-crest="${esc(p.id)}">Family crest</button>${p.id !== state.home ? '<button class="btn sm" data-sethome>Set as home person</button>' : ''}</div></div>
      ${ringsSVG(p.id)}
    </div></header>
    <nav class="pnav"><div class="wrap"><div class="chips">${secs.map(x => `<button data-sec="${x.id}">${x.title}</button>`).join('')}</div>${closeBtn()}</div></nav>
    <div class="wrap body">${secs.map(x => x.html).join('')}<p class="pfoot">${esc(p.id.replace(/@/g, ''))}${p.uid ? ' · ' + esc(p.uid) : ''}</p></div>`;
}

/* ---------- browse ---------- */
const listQ = {people: '', surnames: '', places: '', sources: '', sort: {name: 1, given: 1, born: 1, young: 1, age: 1}[prefs.sort] ? prefs.sort : 'name', only: ''};
const FILTERS = {'': 'Everyone', anc: 'Ancestors of the home person', star: 'Starred', living: 'Possibly living', nodates: 'Without any dates'};
const SORTS = {name: 'Surname', given: 'Given name', born: 'Oldest first', young: 'Youngest first', age: 'Longest life'};
const personRow = (p, extra) => `<button class="row s-${p.sex}" data-go="${esc(p.id)}">${avatar(p, 'sm')}<span class="a"><b>${esc(p.name)}</b><small>${esc(lifespan(p) || 'no dates')}</small></span><span class="b">${esc(extra ?? shortPlace(p.birth?.place))}</span></button>`;
const linkRow = (attr, key, icon, name, sub, right) => `<button class="row" data-${attr}="${esc(key)}"><span class="av sm">${icon}</span><span class="a"><b>${esc(name)}</b><small>${esc(sub)}</small></span><span class="b">${esc(right)}</span></button>`;
const listBox = (tab, hint, extra = '') => `<div class="lh"><input type="search" id="listQ" data-tab="${tab}" value="${esc(listQ[tab])}" placeholder="${hint}" aria-label="${hint}" autocomplete="off" spellcheck="false">${extra}</div><div class="rows" id="rows"></div>`;
function browseHTML(g){
  if (askD !== D){ askD = D; Object.assign(ask, ASK0); listQ.people = listQ.surnames = listQ.places = listQ.sources = listQ.only = ''; } // another file, another question
  const n = {people: D.people.size, surnames: surnameIndex().size, places: placeIndex().size, sources: sourceIndex().size};
  const body = g.tab === 'map' ? mapHTML(g.key) : g.key != null ? (g.tab === 'find' ? findPage(g.key) : g.tab === 'surnames' ? surnamePage(g.key) : g.tab === 'places' ? placePage(g.key) : sourcePage(g.key)) : g.tab === 'start' ? startPage() : g.tab === 'patterns' ? patternsPage() : g.tab === 'file' ? filePage()
    : g.tab === 'people' ? listBox('people', 'Filter by name, place or year', `<select id="onlySel" aria-label="Show">${Object.entries(FILTERS).map(([v, l]) => `<option value="${v}"${v === listQ.only ? ' selected' : ''}>${l}</option>`).join('')}</select><select id="sortSel" aria-label="Sort by">${Object.entries(SORTS).map(([v, l]) => `<option value="${v}"${v === listQ.sort ? ' selected' : ''}>${l}</option>`).join('')}</select><span class="hint" id="listN"></span>`).replace('<div class="rows" id="rows">', () => askHTML() + '<div class="rows" id="rows">')
    : listBox(g.tab, `Filter ${g.tab}`).replace('<div class="rows" id="rows"></div>', () => `<div class="rows" id="rows">${listRows(g.tab)}</div>`);
  if (g.tab === 'map') return body; // the map is a view of its own and takes all the room
  return `<nav class="pnav top"><div class="wrap"><div class="chips tabs">${Object.entries(PAGE_TABS).map(([t, l]) => `<button data-tab="${t}" aria-current="${t === g.tab}">${l}${n[t] != null ? ` <i>${n[t].toLocaleString()}</i>` : ''}</button>`).join('')}</div>${closeBtn()}</div></nav><div class="wrap body">${body}</div>`;
}
function drawPeople(){
  const anc = listQ.only === 'anc' ? ancestorsDist(state.home) : null, NOW = new Date().getFullYear(), toks = norm(listQ.people).split(/[\s,]+/).filter(Boolean);
  const keys = toks.length ? new Set(D.index.filter(e => toks.every(t => e.key.includes(t))).map(e => e.id)) : null;
  const ok = {'': () => true, anc: p => anc.has(p.id) && p.id !== state.home, star: p => quick.isStar(p.id), living: p => !p.deceased && (byYear(p) || 0) > NOW - 105, nodates: p => !birthOf(p) && !deathOf(p)}[listQ.only];
  const lenOf = p => ageBetween(p.birth?.date, p.death?.date)?.y ?? -1, cmp = new Intl.Collator().compare;
  const by = {name: (a, b) => cmp(a.surname || '~', b.surname || '~') || cmp(a.given, b.given), given: (a, b) => cmp(a.given || '~', b.given || '~') || cmp(a.surname, b.surname),
    born: (a, b) => (byYear(a) || 9e9) - (byYear(b) || 9e9), young: (a, b) => (byYear(b) || -9e9) - (byYear(a) || -9e9), age: (a, b) => lenOf(b) - lenOf(a)}[listQ.sort];
  const more = asked() ? askFilter() : () => true, list = found = [...D.people.values()].filter(p => (!keys || keys.has(p.id)) && ok(p) && more(p)).sort(by);
  $('[data-found=clear]').hidden = !asked() && !listQ.people && !listQ.only;
  $('#rows').innerHTML = list.length ? rowsHTML(list, p => personRow(p, listQ.sort === 'age' && lenOf(p) >= 0 ? `${lenOf(p)} years` : undefined)) : '<p class="missing">No one matches.</p>';
  $('#listN').textContent = plural(list.length, 'person', 'people'); watchMore();
}
function listRows(tab){
  const t = norm(listQ[tab]), hit = x => !t || norm(x).includes(t);
  if (tab === 'surnames'){
    const a = [...surnameIndex()].filter(x => hit(x[0])).sort((x, y) => y[1].length - x[1].length || x[0].localeCompare(y[0]));
    return a.length ? rowsHTML(a, ([s, ps]) => linkRow('sur', s, TAG, s, [yearsText(ps.map(byYear)), countBy(ps.map(p => countryOf(p.birth?.place))).slice(0, 2).map(x => x[0]).join(', ')].filter(Boolean).join(' · '), plural(ps.length, 'person', 'people'))) : '<p class="missing">No surname matches.</p>';
  }
  if (tab === 'places'){
    const idx = placeIndex(), a = [...idx.values()].filter(n => t ? hit(n.key) : !n.up).sort((x, y) => y.pids.size - x.pids.size);
    return (t ? '' : '<p class="hint">Countries first. Open one to see its regions and towns.</p>') + (a.length ? rowsHTML(a, placeRow) : '<p class="missing">No place matches.</p>');
  }
  const a = [...sourceIndex().values()].filter(s => hit(s.title + ' ' + (s.author || '') + ' ' + (s.publ || ''))).sort((x, y) => y.cites.length - x.cites.length);
  return a.length ? rowsHTML(a, s => linkRow('src', s.id, BOOK, s.title, [s.author, s.publ].filter(Boolean).join(' · '), plural(s.cites.length, 'citation'))) : '<p class="missing">No sources in this file.</p>';
}
const BOOK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 4h12v16H7.500A1.5 1.5 0 0 1 6 18.500zM6 17h12"/></svg>';
const placeRow = n => linkRow('place', n.key, PIN, n.name, [n.up, yearsText(n.evs.map(x => x.e.date?.y))].filter(Boolean).join(' · '), plural(n.pids.size, 'person', 'people'));
const crumbTo = (tab, label, html = '') => `<p class="bc"><button class="link" data-tab="${tab}">${label}</button>${html}</p>`;
function surnamePage(s){
  const ps = (surnameIndex().get(s) || []).slice().sort((a, b) => (byYear(a) || 9e9) - (byYear(b) || 9e9)), first = ps.find(byYear);
  const places = countBy(ps.map(p => p.birth?.place && placeKey(p.birth.place))).slice(0, 8), given = countBy(ps.map(p => p.given && firstName(p))).slice(0, 8), anc = ancestorsDist(state.home), mine = ps.filter(p => anc.has(p.id) && p.id !== state.home);
  return `${crumbTo('surnames', 'Surnames')}<h1>${esc(s)}</h1><p class="lead">${plural(ps.length, 'person', 'people')}${first ? `, from ${plink(first)} (${esc(lifespan(first))}) onward` : ''}. ${mine.length ? `${plural(mine.length, 'is', 'are')} direct ancestor${mine.length > 1 ? 's' : ''} of ${esc(firstName(P(state.home)))}.` : ''}</p>${histogram(ps.map(byYear), 'birth')}
    <div class="two even"><div><h3>Birthplaces</h3><div class="tags">${places.map(([k, n]) => `<button data-place="${esc(k)}">${esc(shortPlace(k))} <i>${n}</i></button>`).join('') || '<span class="missing">None recorded.</span>'}</div></div><div><h3>Given names</h3><div class="tags">${given.map(([k, n]) => `<span>${esc(k)} <i>${n}</i></span>`).join('')}</div></div></div>
    <h3>Everyone, oldest first</h3><div class="rows">${rowsHTML(ps, p => personRow(p))}</div>`;
}
/* Which of the four branches (one for each grandparent of the home person, or of whom the page counts from, in the colours of the charts) someone belongs to, as bits.
   An ancestor belongs where the line goes through; others inherit it from their parents, so an uncle has two. 0: not related by blood */
let bitsMemo = null;
function branchBits(id){
  const from = hub(); if (bitsMemo?.D !== D || bitsMemo.from !== from){
    bitsMemo = {D, from, m: new Map()};
    for (const [pid, o] of homeSlots().by) bitsMemo.m.set(pid, o.slots.reduce((b, s) => b | (s.g === 0 ? 15 : s.g === 1 ? (s.n === 2 ? 3 : 12) : 1 << branchOf(s) - 1), 0));
  }
  const m = bitsMemo.m; if (m.has(id)) return m.get(id); m.set(id, 0); // meanwhile, should someone be their own ancestor
  const f = parentFamily(P(id)), b = f ? [f.husb, f.wife].reduce((b, x) => b | (x && D.people.has(x) ? branchBits(x) : 0), 0) : 0; m.set(id, b); return b;
}
const branchInfo = () => { const gens = homeSlots().gens; return [1, 2, 3, 4].map(i => { const s = gens[2]?.find(s => s.n === i + 3); return {i, id: s?.pid, name: s ? P(s.pid).name : cap(['father’s father', 'father’s mother', 'mother’s father', 'mother’s mother'][i - 1]), role: ['father’s father', 'father’s mother', 'mother’s father', 'mother’s mother'][i - 1]}; }); };
const ofBranch = (ids, i) => [...ids].filter(id => i ? branchBits(id) & 1 << i - 1 : !branchBits(id));
function branchesHTML(ids){ // ids: everyone from somewhere
  const all = [...ids], slots = homeSlots().by, rows = branchInfo().map(b => { const l = ofBranch(all, b.i); return {...b, n: l.length, anc: l.filter(id => slots.has(id) && id !== hub()).length}; }).filter(b => b.n).sort((a, b) => b.n - a.n), none = ofBranch(all, 0).length;
  return `<h3>Branches of ${esc(firstName(P(hub())))}’s tree</h3>${rows.length ? `<div class="brs">${rows.map(b => `<button data-branch="${b.i}" style="--c:var(--b${b.i});--w:${(b.n / all.length * 100).toFixed(1)}%" title="Show them in the tree"><i></i><b>${esc(b.name)}${b.id ? ` <small>${b.role}</small>` : ''}</b><span>${b.n.toLocaleString()}</span><u></u></button>`).join('')}</div>` : ''}<p class="hint">${rows.length ? `${plural(all.filter(id => slots.has(id) && id !== hub()).length, 'direct ancestor')}${none ? `, ${none.toLocaleString()} not related by blood` : ''}. <button class="link" data-branch="all">Show all in the tree</button>` : 'No one here is related by blood.'}</p>`;
}
// light people up in a chart, opening the branches that lead to them
function lightUp(ids, label, most = 60){
  step(() => {
    state.page = null;
    if (prefs.view === 'tree' && ids.length <= most){
      let ex = copyExp(), n = 0; for (const id of ids) if (!cardEls.has(id)){ const k = kinship(id, state.root); if (k?.path && k.path.length <= 60){ ex = openPath(k.path, ex); n++; } }
      if (n){ state.exp = ex; render({anchor: state.root}); }
    }
    state.hl = {pids: new Set(ids), pairs: null, label}; applyHL();
    const seen = ids.filter(shows), to = prefs.view === 'tree' && seen.length && fitPids(seen); if (to) animateCam(to); else if (prefs.view === 'film') animateCam(fitFilm());
    if (seen.length < ids.length) toast(`${seen.length.toLocaleString()} of ${ids.length.toLocaleString()} are in this chart. Lights shows everyone with dates.`);
  });
}
pageEl.addEventListener('click', e => { // a branch of a place, or of what is chosen on the map
  const b = e.target.closest('[data-branch]'); if (!b) return;
  const its = mapOn() ? mp.sel?.items : null, all = [...its ? new Set(its.flatMap(i => [...i.pids.keys()])) : placeIndex().get(state.page.key)?.pids || []], i = +b.dataset.branch, ids = i ? ofBranch(all, i) : all.filter(branchBits);
  const where = its ? its.length > 1 ? `${its[0].s.name} and ${plural(its.length - 1, 'place')} nearby` : its[0].s.name : placeIndex().get(state.page.key).name; if (!ids.length) return;
  showIn(ids, `${i ? branchInfo()[i - 1].name + ', ' : ''}${where}: ${plural(ids.length, 'person', 'people')}`);
});
function placePage(key){
  const n = placeIndex().get(key); if (!n) return `${crumbTo('places', 'Places')}<h1>${esc(key)}</h1><p class="missing">Nothing recorded here.</p>`;
  const up = []; for (let u = n.up; u; u = placeIndex().get(u).up) up.unshift(u);
  const kids = [...n.kids].map(k => placeIndex().get(k)).sort((a, b) => b.pids.size - a.pids.size), sur = countBy([...n.pids].map(id => P(id).surname)).slice(0, 10);
  const evs = n.evs.slice().sort((a, b) => (a.e.date?.sort ?? 9e9) - (b.e.date?.sort ?? 9e9));
  return `${crumbTo('places', 'Places', up.map(u => ` › <button class="link" data-place="${esc(u)}">${esc(placeIndex().get(u).name)}</button>`).join(''))}<h1>${esc(n.name)}</h1><p class="lead">${plural(n.pids.size, 'person', 'people')} and ${plural(n.evs.length, 'event')}${yearsText(n.evs.map(x => x.e.date?.y)) ? `, ${yearsText(n.evs.map(x => x.e.date?.y))}` : ''}.</p>${n.evs.some(x => placeFix().fix.has(placeKey(x.e.place))) ? `<div class="pa"><button class="btn sm" data-map="l:${esc(key)}">Show on the map</button>${gmapsBtn(key)}</div>` : ''}${histogram(n.evs.map(x => x.e.date?.y), 'event')}
    ${branchesHTML(n.pids)}
    ${kids.length ? `<h3>Within ${esc(n.name)}</h3><div class="tags">${kids.slice(0, 40).map(k => `<button data-place="${esc(k.key)}">${esc(k.name)} <i>${k.pids.size}</i></button>`).join('')}</div>` : ''}
    <h3>Families here</h3><div class="tags">${sur.map(([s, c]) => `<button data-sur="${esc(s)}">${esc(s)} <i>${c}</i></button>`).join('')}</div>
    <h3>What happened here</h3><div class="rows">${rowsHTML(evs, x => { const p = P(x.pid), q2 = x.pid2 && P(x.pid2); return `<button class="row ev-row s-${p.sex}" data-go="${esc(p.id)}"><span class="w">${esc(x.e.date?.text || 'undated')}</span><span class="a"><b>${esc(p.name)}${q2 ? ` and ${esc(q2.name)}` : ''}</b><small>${esc(x.e.label)}${x.e.value ? `: ${esc(x.e.value)}` : ''}</small></span><span class="b">${kids.length ? esc(placeParts(x.e.place)[0]) : ''}</span></button>`; })}</div>`;
}
function sourcePage(id){
  const s = sourceIndex().get(id); if (!s) return `${crumbTo('sources', 'Sources')}<p class="missing">This source is not in the file.</p>`;
  const cites = s.cites.slice().sort((a, b) => (byYear(P(a.pid)) || 9e9) - (byYear(P(b.pid)) || 9e9));
  return `${crumbTo('sources', 'Sources')}<h1>${esc(s.title)}</h1><p class="lead">${esc([s.author, s.publ].filter(Boolean).join('. '))}</p><p class="hint">Cited ${plural(cites.length, 'time')} for ${plural(new Set(cites.map(c => c.pid)).size, 'person', 'people')}.</p>
    <div class="rows">${rowsHTML(cites, c => personRow(P(c.pid), [c.what, c.page].filter(Boolean).join(' · ')))}</div>`;
}
/* ---------- highlights ---------- */
let meetAt = 0;
function startPage(){
  const now = new Date(), day = Math.floor(now / 864e5), recs = memo('records', recordsOf), NOW = now.getFullYear();
  const pool = memo('meet', () => { const a = [...ancestorsDist(state.home).keys()].map(P); const f = l => l.filter(p => p.deceased && birthOf(p) && p.events.length > 3); const x = f(a); return x.length ? x : f([...D.people.values()]); });
  const m = pool.length ? pool[(day * 7919 + meetAt * 104729) % pool.length] : null, ps = [...D.people.values()], span = minMax(ps.flatMap(p => [byYear(p), deathOf(p)?.y]));
  const soon = memo('days', () => { const out = []; for (const x of allEvents()){ const d = x.e.date; if (['BIRT', 'DEAT', 'MARR'].includes(x.e.tag) && d && d.m && d.d && !d.qual) out.push({...x, d}); } return out; })
    .map(x => { let t = Date.UTC(NOW, x.d.m - 1, x.d.d) - Date.UTC(NOW, now.getMonth(), now.getDate()), y = NOW; if (t < 0){ y++; t = Date.UTC(y, x.d.m - 1, x.d.d) - Date.UTC(NOW, now.getMonth(), now.getDate()); } return {...x, in: t / 864e5, n: y - x.d.y}; })
    .filter(x => x.in <= 30 && x.n > 0).sort((a, b) => a.in - b.in || (b.n % 50 === 0) - (a.n % 50 === 0) || a.n - b.n).slice(0, 8);
  const evName = {BIRT: 'born', DEAT: 'died', MARR: 'married'}, st = quick.stars().map(P), rc = quick.recent().map(P).slice(0, 6), k = m && m.id !== state.home ? kinship(m.id, state.home) : null;
  return `<h1>${esc(state.fileName.replace(/\.(ged|gedcom|txt)$/i, ''))}</h1><p class="lead">${plural(D.people.size, 'person', 'people')} in ${plural(D.families.size, 'family', 'families')}${span ? ` over ${span[1] - span[0]} years, ${span[0]} to ${span[1]}` : ''}.</p>${histogram(ps.map(byYear), 'birth')}
    <div class="pa" style="margin:0 0 26px"><button class="btn" data-act="film">Watch the family film</button><button class="btn" data-act="chain">Follow the chain of hands</button></div>
    ${m ? `<section class="meet s-${m.sex}">${avatar(m, 'xl')}<div><h3>Someone to meet</h3><h2>${esc(m.name)}</h2><p class="hint">${esc([lifespan(m), k ? k.text : ''].filter(Boolean).join(' · '))}</p><div class="prose">${storyOf(m).split('</p>')[0]}</p></div><div class="pa"><button class="btn primary" data-profile="${esc(m.id)}">Read the whole story</button><button class="btn" data-meet>Someone else</button></div></div></section>` : ''}
    <div class="two even">${recs.length ? `<div><h2>Records</h2><div class="rows">${recs.map(r => `<button class="row s-${r.p.sex}" data-go="${esc(r.p.id)}">${avatar(r.p, 'sm')}<span class="a"><small>${esc(r.t)}</small><b>${esc(r.p.name)}${r.q ? ` and ${esc(r.q.name)}` : ''}</b></span><span class="b">${esc(r.v)}</span></button>`).join('')}</div></div>` : ''}
    <div>${soon.length ? `<h2>Coming anniversaries</h2><div class="rows">${soon.map(x => `<button class="row s-${P(x.pid).sex}" data-go="${esc(x.pid)}"><span class="w">${x.in === 0 ? 'Today' : `${x.d.d} ${MN[x.d.m]}`}</span><span class="a"><b>${esc(P(x.pid).name)}${x.pid2 ? ` and ${esc(P(x.pid2).name)}` : ''}</b><small>${evName[x.e.tag]} ${x.d.y}</small></span><span class="b">${plural(x.n, 'year')} ago</span></button>`).join('')}</div>` : ''}
      ${st.length ? `<h2>Starred</h2><div class="rows">${st.map(p => personRow(p)).join('')}</div>` : ''}${rc.length ? `<h2>Recently viewed</h2><div class="rows">${rc.map(p => personRow(p)).join('')}</div>` : ''}</div></div>`;
}
function recordsOf(){
  const out = [], ps = [...D.people.values()], best = (t, arr, score, txt, dir = 1) => { let m = null; for (const x of arr){ const v = score(x); if (v != null && (!m || (v - m.v) * dir > 0)) m = {x, v}; } if (m) out.push({t, p: m.x.husb !== undefined ? P(m.x.husb || m.x.wife) : m.x, q: m.x.husb && m.x.wife ? P(m.x.wife) : null, v: txt(m.v)}); };
  best('Earliest birth', ps, byYear, v => String(v), -1);
  best('Longest life', ps, p => { const a = ageBetween(p.birth?.date, p.death?.date); return a && !a.approx ? a.y : null; }, v => `${v} years`);
  best('Largest family', ps, p => childrenOf(p).length || null, v => plural(v, 'child', 'children'));
  best('Longest marriage', [...D.families.values()], f => {
    const a = f.marriage?.date; if (!f.husb || !f.wife || !a?.y || a.qual || f.divorced) return null;
    const ends = [P(f.husb), P(f.wife)].map(deathOf).filter(Boolean); if (!ends.length || ends.some(d => d.qual || d.y == null) || [P(f.husb), P(f.wife)].some(p => p.deceased && !deathOf(p))) return null;
    const v = Math.min(...ends.map(d => d.y)) - a.y; return v > 0 && v < 90 ? v : null; }, v => `${v} years`);
  best('Most places in one life', ps, p => { const n = new Set(p.events.map(e => e.place).filter(Boolean)).size; return n > 1 ? n : null; }, v => plural(v, 'place'));
  best('Most marriages', ps, p => p.fams.length > 1 ? p.fams.length : null, v => plural(v, 'partner'));
  return out;
}
// places and surnames offered under the search box
const GO_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const ACT_WORDS = {photos: 'photos images documents scans media', meet: 'pedigree collapse ahnenschwund implex cousins shared common ancestors branches interconnected', map: 'world', cal: 'family birthdays anniversaries dates', dna: 'genetics test chromosome', notes: 'todo tasks my notes', clues: 'missing', checks: 'errors duplicates mistakes', export: 'png svg save picture', share: 'privacy living', book: 'print pdf report', poster: 'print', lines: 'paternal maternal', list: 'ahnentafel csv', keys: 'help', relate: 'relationship cousin', without: 'what if never born missing history', migration: 'map journey emigration animation moves play', dive: 'fly flight camera tour ancestors play', crest: 'coat of arms shield heraldry seal avatar', film: 'animation lights', leaf: 'leaves roots branches', sky: 'stars constellations nightsky', rings: 'wood years', river: 'flow regions sources documented sourced', stats: 'numbers branches compare grandparents records oldest longest chain table sort filter', compare: 'merge difference', photos: 'pictures images'};
function searchLists(toks){
  const all = x => { const n = norm(x); return toks.every(t => n.includes(t)); }, out = [];
  if (!toks.length || toks.join('').length < 2) return out;
  for (const [s, ps] of surnameIndex()) if (all(s)) out.push({w: ps.length, name: s, sub: `Surname · ${plural(ps.length, 'person', 'people')}`, icon: TAG, open: () => openBrowse('surnames', s)});
  const acts = toks.join('').length < 3 ? [] : [...menu.querySelectorAll('[data-act]')].filter(b => toks.every(t => norm(b.firstChild.textContent + ' ' + (ACT_WORDS[b.dataset.act] || '')).split(/[^a-z0-9]+/).some(w => w.startsWith(t)))).slice(0, 3).map(b => ({name: b.firstChild.textContent.trim(), sub: 'Go to', icon: GO_IC, open: () => act(b.dataset.act)}));
  const sur = out.sort((a, b) => b.w - a.w).slice(0, 2), pl = [];
  for (const n of placeIndex().values()) if (all(n.name)) pl.push({w: n.pids.size, name: n.name, sub: `Place${n.up ? ' in ' + n.up : ''} · ${plural(n.pids.size, 'person', 'people')}`, icon: PIN, open: () => openBrowse('places', n.key)});
  return acts.concat(sur, pl.sort((a, b) => b.w - a.w).slice(0, 3));
}

/* ---------- what clicks on pages do ---------- */
document.addEventListener('click', e => {
  if (!D) return;
  const b = e.target.closest('[data-map],[data-place],[data-sur],[data-src],[data-profile]'); if (!b) return;
  hideTip(); const d = b.dataset;
  if (d.map != null) openBrowse('map', d.map); else if (d.place != null) openBrowse('places', d.place); else if (d.sur != null) openBrowse('surnames', d.sur); else if (d.src != null) openBrowse('sources', d.src); else openProfile(d.profile);
});
pageEl.addEventListener('click', e => {
  const b = e.target.closest('button'); zoomImage(e); if (!b || !state.page) return;
  const d = b.dataset, pid = state.page.id;
  if (d.go){ hideTip(); if (d.go !== pid) goTo(d.go, {keepPanel: true}); }
  else if (d.chain) openChain(d.chain);
  else if (d.tab) openBrowse(d.tab);
  else if (d.close != null) closePage();
  else if (d.sec) $('#sec-' + d.sec).scrollIntoView({behavior: reduced ? 'auto' : 'smooth'});
  else if (d.show != null) goTo(pid, {chart: true});
  else if (d.fan != null){ if (prefs.view === 'fan' && state.root === pid) closePage(); else step(() => { reroot(pid); setView('fan'); }); }
  else if (d.pstar != null) quick.toggle(pid);
  else if (d.conn != null){ const k = kinship(pid, state.home); if (k?.path) showPath(k.path, `${firstName(P(pid))} is ${k.text}`); }
  else if (d.sethome != null) setHome(pid);
  else if (d.meet != null){ meetAt++; refreshPage(); }
  else if (d.more != null) moreRows();
  else if (d.copy != null) navigator.clipboard.writeText([P(pid).name, ...[...pageEl.querySelectorAll('#sec-story .prose p')].map(x => x.textContent)].join('\n\n')).then(() => toast('Story copied'), () => toast('The browser did not allow copying'));
});
pageEl.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'sortSel'){ listQ.sort = prefs.sort = t.value; savePrefs(); } else if (t.id === 'onlySel') listQ.only = t.value; else if (t.id === 'listQ') listQ[t.dataset.tab] = t.value; else return;
  if (state.page.tab === 'people') drawPeople(); else { $('#rows').innerHTML = listRows(state.page.tab); watchMore(); }
});
// rest the pointer on a name to see who it is
let peekTimer = 0;
for (const el of [panel, pageEl]){
  el.addEventListener('pointerover', e => {
    clearTimeout(peekTimer);
    const h = e.target.closest('[data-tip]'); if (h){ showTip(e, `<b>${esc(h.dataset.tip)}</b>`); return; }
    const b = e.target.closest('.link[data-go],.lt-row[data-go]'); if (!b || e.pointerType !== 'mouse'){ hideTip(); return; }
    peekTimer = setTimeout(() => { const p = P(b.dataset.go); if (!p || !b.isConnected) return; const k = p.id !== state.home && kinship(p.id, state.home), n = childrenOf(p).length;
      showTip(e, `<div class="peek s-${p.sex}">${avatar(p, 'sm')}<div>${personTip(p, k ? cap(k.text) : '')}${n ? `<span>${plural(n, 'child', 'children')}</span>` : ''}</div></div>`); }, 220);
  });
  el.addEventListener('pointerleave', () => { clearTimeout(peekTimer); hideTip(); });
}

/* =====================================================================
   Chain of hands — from the home person back through people who could have known each other
   ===================================================================== */
const KNOWN_AGE = 5; // old enough to remember someone
// close relatives: these can be expected to have met if they lived at the same time
function closeKin(p){
  const out = new Set(), add = x => { if (x && x.id !== p.id) out.add(x.id); }, par = x => [fatherOf(x), motherOf(x)].filter(Boolean);
  let up = [p]; for (let i = 0; i < 3; i++){ up = up.flatMap(par); up.forEach(add); if (i < 2) up.forEach(x => siblingsOf(x).forEach(add)); }
  let down = [p]; for (let i = 0; i < 3; i++){ down = down.flatMap(childrenOf); down.forEach(add); }
  const sib = siblingsOf(p); sib.forEach(add); const nib = sib.flatMap(childrenOf); nib.forEach(add); nib.flatMap(childrenOf).forEach(add);
  for (const fid of p.fams){ const s = spouseIn(F(fid), p.id); if (s){ add(P(s)); par(P(s)).forEach(add); } }
  for (const c of childrenOf(p)) for (const fid of c.fams){ const s = spouseIn(F(fid), c.id); if (s) add(P(s)); }
  return out;
}
const sureLife = p => { const r = lifeRange(p); return r && !r.estS && !r.estE ? r : null; };
// the chain starts with the home person, or without dates (often left out for the living) with the closest ancestor who has them
const chainStart = () => memo('chain0:' + state.home, () => sureLife(P(state.home)) ? state.home : [...ancestorsDist(state.home)].filter(([id]) => sureLife(P(id))).sort((a, b) => a[1].d - b[1].d || sureLife(P(b[0])).s - sureLife(P(a[0])).s)[0]?.[0] || state.home);
// fewest hands from there to everyone else; among equals the chain whose shortest acquaintance is longest
const handsFromHome = () => memo('hands:' + state.home, () => {
  const from = chainStart(), m = new Map([[from, {d: 0, prev: null, low: Infinity}]]); let gen = sureLife(P(from)) ? [from] : [];
  for (let d = 1; gen.length; d++){
    const next = new Set();
    for (const id of gen){
      const a = sureLife(P(id)), low = m.get(id).low;
      for (const o of closeKin(P(id))){
        const b = sureLife(P(o)); if (!b) continue;
        const both = Math.min(a.e, b.e) - Math.max(a.s, b.s); if (both < KNOWN_AGE) continue;
        const v = Math.min(low, both), old = m.get(o);
        if (!old || (old.d === d && v > old.low)){ m.set(o, {d, prev: id, low: v}); next.add(o); }
      }
    }
    gen = [...next];
  }
  return m;
});
// the earliest-born person each number of hands can reach
const handSteps = () => memo('steps:' + state.home, () => {
  const best = []; for (const [id, v] of handsFromHome()){ const y = sureLife(P(id))?.s; if (v.d && (!best[v.d] || y < best[v.d].y)) best[v.d] = {d: v.d, id, y}; }
  let low = Infinity; return best.filter(b => b && b.y < low && (low = b.y));
});
function openChain(pid){ if (D) step(() => { state.page = {k: 'chain', id: pid || handSteps().at(-1)?.id || chainStart()}; }); }
const CHAIN_WHAT = 'How few people stand between you and the distant past? Someone you knew had once met someone much older, who had met someone older still. This page finds the shortest such line in your family.';
function chainHTML(id){
  const m = handsFromHome(), hp = P(chainStart()), me = P(state.home), hn = esc(firstName(hp)), steps = handSteps(), t = P(id);
  const top = body => `<nav class="pnav top"><div class="wrap"><div class="chips"><b class="pt">Chain of hands</b></div>${closeBtn()}</div></nav><div class="wrap body">${body}</div>`;
  if (!steps.length) return top(`<h1>No chain yet</h1><p class="lead">${CHAIN_WHAT} For that the file must say when they lived: here the years are missing for ${plink(me)} and for close relatives. Choose another home person, or add the years to the file.</p>`);
  const path = []; for (let x = m.has(id) ? id : null; x; x = m.get(x).prev) path.unshift(x);
  const ladder = `<h3>How far back can hands reach?</h3><div class="steps">${steps.map(s => `<button data-chain="${esc(s.id)}" aria-current="${s.id === id}"><b>${s.y}</b><span>${plural(s.d, 'handshake')}</span><small>${esc(P(s.id).name)}</small></button>`).join('')}</div>`;
  if (path.length < 2) return top(`<h1>${id === hp.id ? `It starts with ${hn}` : `No chain to ${esc(t.name)}`}</h1><p class="lead">${id === hp.id ? 'Pick a year below.' : `The dates in the file do not link ${hn} to ${esc(firstName(t))} through relatives who lived at the same time.`}</p>${ladder}`);
  const ps = path.map(P), rs = ps.map(sureLife), a = Math.min(...rs.map(r => r.s)), b = Math.max(...rs.map(r => r.e)), X = y => ((y - a) / Math.max(1, b - a) * 100).toFixed(2), n = path.length - 1;
  const st = b - a > 260 ? 100 : b - a > 110 ? 50 : 20, ticks = []; for (let y = Math.ceil(a / st) * st; y <= b; y += st) ticks.push(y);
  const say = `${esc(firstName(ps[0]))} could have met ${plink(ps[1])}${n > 1 ? `, who could have met ${plink(ps[2])}` : ''}${n > 3 ? `, then ${ps.slice(3, -1).map(plink).join(', then ')}` : ''}${n > 2 ? ` and finally ${plink(ps[n])}` : ''}.`;
  const rows = ps.map((p, i) => {
    const r = rs[i], q = ps[i + 1], o = rs[i + 1]; let note = '', band = '';
    if (q){
      const s = Math.max(r.s, o.s), e = Math.min(r.e, o.e), young = r.s > o.s ? [p, r] : [q, o], old = r.s > o.s ? [q, o] : [p, r], rel = kinship(q.id, p.id).label;
      band = `<s style="left:${X(s)}%;width:${X(a + e - s)}%"></s>`;
      note = `<p class="ch-n"><b>${esc(cap(rel))}.</b> ${old[1].open && young[1].open ? `${plural(e - s, 'year')} of life in common so far.` : old[1].e <= young[1].e ? `${esc(firstName(young[0]))} was about ${old[1].e - young[1].s} when ${esc(firstName(old[0]))} died in ${old[1].e}.` : `${plural(e - s, 'year')} of life in common.`}</p>`;
    }
    return `<li class="s-${p.sex}">${fcard(p, i ? '' : hp === me ? 'Home person' : cap(kinship(hp.id, me.id).label), i ? '' : 'self')}<div class="ch-t">${band}<u style="left:${X(r.s)}%;width:${Math.max(.6, (r.e - r.s) / Math.max(1, b - a) * 100).toFixed(2)}%"></u></div>${note}</li>`;
  }).join('');
  return top(`<h1>${plural(n, 'handshake')} to ${Math.min(rs[n].s, a)}</h1><p class="lead">${CHAIN_WHAT}</p><p class="lead">From ${plink(hp)} to ${plink(t)}, ${esc(lifespan(t))}. ${hp === me ? '' : `The chain starts with ${esc(kinship(hp.id, me.id).text)}, because the file has no dates for ${esc(firstName(me))}. `}Each pair are close relatives whose lives overlapped by at least ${numw(KNOWN_AGE)} years, so they could have met; the file cannot say whether they did.</p>
    <div class="prose"><p>${say}</p></div>
    <div class="ch-ax"><div class="ch-t">${ticks.map(y => `<i style="left:${X(y)}%">${y}</i>`).join('')}</div></div><ol class="ch">${rows}</ol>${ladder}<p class="hint">Any profile has a button to show the chain to that person.</p>`);
}

/* =====================================================================
   Safe sharing — a copy of the file without the details of living people
   ===================================================================== */
const ALIVE_MAX = 110;
// Anyone not shown to have died counts as living, unless dates in the file make it impossible.
function livingPeople(NOW = new Date().getFullYear()){
  const latest = new Map(), cut = NOW - ALIVE_MAX; // latest possible birth year
  const cap = (id, y) => { if (y != null && y < (latest.get(id) ?? Infinity)){ latest.set(id, y); return true; } return false; };
  const sure = d => d && d.y != null && d.qual !== 'after' && d.qual !== 'from' && d.qual !== '?' ? d.y : null; // no later than about this year
  for (const p of D.people.values()){
    for (const e of p.events) if (e.date){ const y = e.date.qual === 'range' ? Math.max(e.date.y, ...(e.date.text.match(/\d{3,4}/g) || []).map(Number)) : sure(e.date); cap(p.id, y); }
    if (byYear(p) && !['before', 'after', 'range', '?'].includes(birthOf(p).qual)) cap(p.id, byYear(p));
  }
  for (const f of D.families.values()) for (const id of [f.husb, f.wife]) if (id){ const y = sure(f.marriage?.date); if (y != null) cap(id, y - 12); }
  // a parent is at least 12 years older than a child; a child is born by the year after either parent's death
  for (let again = true, i = 0; again && i < 60; i++){
    again = false;
    for (const f of D.families.values()) for (const c of f.children) for (const id of [f.husb, f.wife]) if (id){ const y = latest.get(c); if (y != null && cap(id, y - 12)) again = true; const d = sure(deathOf(P(id))); if (d != null && !P(c).famc.some(x => x.id === f.id && x.pedi && x.pedi !== 'birth') && cap(c, d + 1)) again = true; }
  }
  return new Set([...D.people.values()].filter(p => !p.deceased && (latest.get(p.id) ?? Infinity) > cut).map(p => p.id));
}
// does a text name one of these people?
function namesIn(living){
  // names to look for in free text: the first given name together with the surname
  const names = new Map();
  for (const id of living) for (const n of P(id).names){ const g = norm(n.given).split(/[\s.]+/)[0], s = norm(n.surname); if (g && s) (names.get(g) || names.set(g, new Set()).get(g)).add(s); }
  return t => { const x = norm(t); if (!names.size || !x) return false; for (const w of new Set(x.split(/[^\p{L}\p{N}]+/u))) if (names.has(w)) for (const s of names.get(w)) if (new RegExp(`(^|[^\\p{L}])${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'u').test(x)) return true; return false; };
}
const PRIVATE_TAGS = new Set(['NOTE', 'SNOTE', 'OBJE', 'TEXT']);
function safeCopy({mode = 'mask', notes = false} = {}){
  const recs = parseTree(state.text), living = livingPeople(), gone = new Set(), stats = {living: living.size, notes: 0, named: 0};
  const mentions = namesIn(living);
  const leaf = (tag, value) => ({tag, value, xref: null, kids: null}), ptr = k => isPtr(k.value) ? k.value.trim() : null, pub = new Set();
  const members = r => r.kids?.filter(k => ['HUSB', 'WIFE', 'CHIL'].includes(k.tag) && ptr(k)) || [];
  if (mode === 'drop'){ for (const id of living) gone.add(id);
    for (const r of recs) if (r.tag === 'FAM'){ const m = members(r), left = m.filter(k => !living.has(ptr(k))); if (m.length > left.length && left.length < 2) gone.add(r.xref); } }
  for (const r of recs) if (r.xref && (r.tag === 'SUBM' || r.tag === 'SUBN' || (!notes && PRIVATE_TAGS.has(r.tag)))) gone.add(r.xref);
  // shared notes and media that name a living person
  if (notes) for (const r of recs) if (r.xref && PRIVATE_TAGS.has(r.tag)){ const all = n => n.value + ' ' + (n.kids || []).map(all).join(' '); if (mentions(all(r))){ gone.add(r.xref); stats.named++; } }
  const clean = (k, inName) => {
    if (ptr(k) && gone.has(ptr(k))) return null;
    if (ptr(k) && living.has(ptr(k))) return leaf(k.tag, k.value.trim()); // the link only, not what is said about it
    if (!notes && PRIVATE_TAGS.has(k.tag)){ stats.notes++; return null; }
    if (['SUBM', 'SUBN', 'ANCI', 'DESI'].includes(k.tag)) return null;
    if (!inName && k.tag !== 'NAME' && k.tag !== 'PLAC' && !ptr(k) && k.value && mentions(k.value)){ stats.named++; return null; }
    const kids = k.kids && k.kids.map(c => clean(c, inName || k.tag === 'NAME')).filter(Boolean);
    if (k.tag === 'ASSO' && ptr(k) === '@VOID@' && !subNode({kids}, 'PHRASE')) return null; // nothing left of a bare name
    return {...k, kids};
  };
  const out = [];
  for (const r of recs){
    if (r.xref && gone.has(r.xref)) continue;
    if (r.tag === 'HEAD'){
      const v7 = sub(subNode(r, 'GEDC') || {}, 'VERS').startsWith('7'); stats.v7 = v7;
      const kids = [leaf('SOUR', 'KINDRED'), ...(r.kids || []).filter(k => ['GEDC', 'LANG', 'SCHMA'].includes(k.tag) || (/^_(ROOT|HOME|HOMEPERSON)$/.test(k.tag) && !gone.has(k.value.trim())))];
      if (!v7) kids.push(leaf('SUBM', '@KSUBM@'), leaf('CHAR', 'UTF-8'));
      out.push({...r, kids}); if (!v7) out.push({tag: 'SUBM', xref: '@KSUBM@', value: '', kids: [leaf('NAME', 'Not shared')]});
    } else if (r.tag === 'INDI' && living.has(r.xref)){
      const keep = (r.kids || []).filter(k => k.tag === 'SEX' || ((k.tag === 'FAMC' || k.tag === 'FAMS') && ptr(k))).map(k => leaf(k.tag, k.value.trim()));
      out.push({...r, kids: [leaf('NAME', 'Living //'), ...keep]});
    } else if (r.tag === 'FAM' && members(r).some(k => k.tag !== 'CHIL' && living.has(ptr(k))))
      out.push({...r, kids: members(r).filter(k => !gone.has(ptr(k))).map(k => leaf(k.tag, k.value.trim()))});
    else if (r.tag === 'SOUR' && r.xref){ // keep the source so that citations still lead somewhere
      const c = clean({...r, value: ''}); if (!sub(c, 'TITL') && sub(r, 'TITL')) c.kids = [leaf('TITL', 'Private source'), ...(c.kids || [])]; out.push(c);
    } else { const c = clean(r, r.tag === 'TRLR'); if (c) out.push(c); }
  }
  const isPl = r => ['_PLAC', '_PLAC_DEFN', '_LOC'].includes(r.tag), used = new Set(), see = k => { if (k.tag === 'PLAC') used.add(placeKey(k.value)); if (ptr(k)) used.add(ptr(k)); (k.kids || []).forEach(see); };
  for (const r of out) if (!isPl(r)) see(r);
  const kept = out.filter(r => !isPl(r) || used.has(r.xref) || used.has(placeKey(r.tag === '_PLAC' ? r.value : sub(r, r.tag === '_LOC' ? 'NAME' : 'PLAC') || ''))); out.length = 0; for (const r of kept) out.push(r);
  return {text: gedText(out, stats.v7), living, stats};
}
function gedText(recs, v7){ // records back to GEDCOM lines
  const lines = [], max = v7 ? Infinity : 200;
  const put = (lvl, k) => {
    const parts = String(k.value).split('\n');
    parts.forEach((t, i) => {
      let tag = i ? 'CONT' : k.tag, l = i ? lvl + 1 : lvl, head = i || !k.xref ? '' : k.xref + ' ';
      for (;;){
        let cut = t.length; // break long lines inside a word: spaces at either end tend to get lost
        if (cut > max){ cut = max; while (cut > 1 && (t[cut - 1] === ' ' || t[cut] === ' ' || /[\uDC00-\uDFFF]/.test(t[cut]))) cut--; }
        lines.push(`${l} ${head}${tag}${cut ? ' ' + t.slice(0, cut) : ''}`);
        t = t.slice(cut); if (!t) break; tag = 'CONC'; l = lvl + 1; head = '';
      }
    });
    for (const c of k.kids || []) put(lvl + 1, c);
  };
  for (const r of recs) put(0, r);
  return '\ufeff' + lines.join('\r\n') + '\r\n';
}
function openShare(){
  const ids = [...livingPeople()], ps = ids.map(P).sort((a, b) => (byYear(a) || 9e9) - (byYear(b) || 9e9)), unsure = ps.filter(p => !byYear(p)).length;
  openDialog(`<h2>Share safely</h2>
    <p class="missing" style="margin-top:-8px">Make a copy of your GEDCOM file without the details of living people. Your own file stays as it is.</p>
    <div class="kpis share"><div class="kpi"><b>${ps.length.toLocaleString()}</b><span>treated as living</span></div><div class="kpi"><b>${(D.people.size - ps.length).toLocaleString()}</b><span>shared in full</span></div></div>
    <p>Anyone without a recorded death counts as living, unless dates in the file show they would be over ${ALIVE_MAX}.${unsure ? ` ${plural(unsure, 'person', 'people')} without a birth year ${unsure === 1 ? 'is' : 'are'} included to be safe.` : ''}</p>
    ${ps.length ? `<details><summary>Who is treated as living</summary><div>${ps.slice(0, 300).map(p => rowHTML(p)).join('')}${ps.length > 300 ? `<p class="missing">and ${ps.length - 300} more</p>` : ''}</div></details>` : ''}
    <fieldset class="ex-size"><legend>Living people</legend><label><input type="radio" name="shm" value="mask" checked><b>Show as “Living”</b><span>Names, dates and everything else removed; their place in the tree and their sex stay.</span></label><label><input type="radio" name="shm" value="drop"><b>Leave them out</b><span>As if they were not in the file.</span></label></fieldset>
    <label class="chk"><input type="checkbox" id="shNotes" checked><span><b>Also leave out all notes, quoted text and photo links</b><br>Recommended. If you keep them, only passages with a living person’s first name and surname are removed; nicknames and descriptions like “her youngest son” are not recognised.</span></label>
    <p class="missing">The name and address of whoever made the file are always removed. Read the copy through before you pass it on.</p>
    <div class="acts2 ex-acts"><button class="btn" data-sh="look">Open the copy here</button><button class="btn primary" data-sh="save">Download safe copy</button></div>`, '', 'share');
  const box = $('#dlgBody');
  box.querySelector('.ex-acts').addEventListener('click', async e => {
    const b = e.target.closest('[data-sh]'); if (!b) return;
    const r = safeCopy({mode: box.querySelector('[name=shm]:checked').value, notes: !$('#shNotes').checked}), name = state.fileName.replace(/\.(ged|gedcom|txt)$/i, '') + ' (safe copy).ged';
    if (b.dataset.sh === 'look'){ dlg.close(); await loadText(r.text.slice(1), name, {save: false}); toast('This is the safe copy. Open your own file again to go on with it.'); return; }
    if (await download(new Blob([r.text], {type: 'text/plain'}), name)) toast(`Saved ${name}`);
  });
}

/* =====================================================================
   Lights — the whole family as a night sky, and the film of how it came to be
   ===================================================================== */
const film = {year: null, on: false, raf: 0, last: 0, rate: 1, D: null, follow: false, at: null}; // year null: everyone at once
const FILM_COL = ['#f4e7c1', '#7fd6a2', '#6fcfe0', '#ffa877', '#d79be0'], FILM_SPAN = 150, FILM_Y = 4.6; // years visible while the film plays, height of a year
function filmData(){
  return memo('film:' + state.root, () => {
    const ex = expansionTo(state.root, Infinity, Infinity, TREE_MAX), anc = ancestorsDist(state.root); for (const id of ex.up) ex.sib.add(id);
    const seen = new Map(), slots = homeSlots().by, NOW = new Date().getFullYear();
    let x1 = Infinity, x2 = -Infinity;
    for (const n of layoutTree(state.root, ex).nodes){
      if (n.dup || seen.has(n.pid)) continue;
      const r = lifeRange(P(n.pid)); if (!r) continue;
      seen.set(n.pid, {pid: n.pid, x: n.x, s: r.s, e: r.open ? Infinity : r.e, anc: anc.has(n.pid) || n.pid === state.root, col: slots.has(n.pid) ? branchOf(slots.get(n.pid).slots[0]) : -1});
      x1 = Math.min(x1, n.x); x2 = Math.max(x2, n.x);
    }
    // relatives the tree leaves out (cousins, their families) go next to their closest placed relative
    const gap = (x2 - x1) / Math.max(400, seen.size) || 1;
    for (let q = [...seen.keys()], i = 0; i < q.length; i++){
      const p = P(q[i]), at = seen.get(q[i]).x; let n = 0;
      const place = o => { if (!o || seen.has(o.id)) return; const r = lifeRange(o); if (!r) return; n++; const x = at + gap * (n % 2 ? 1 : -1) * Math.ceil(n / 2); seen.set(o.id, {pid: o.id, x, s: r.s, e: r.open ? Infinity : r.e, anc: false, col: -1}); q.push(o.id); x1 = Math.min(x1, x); x2 = Math.max(x2, x); };
      childrenOf(p).forEach(place); p.fams.forEach(f => { const s = spouseIn(F(f), p.id); if (s) place(P(s)); }); siblingsOf(p).forEach(place); place(fatherOf(p)); place(motherOf(p));
    }
    const ps = [...seen.values()].sort((a, b) => a.s - b.s);
    // relatives take the colour of the ancestor they belong to
    for (let i = 0, again = true; again && i < 40; i++){ again = false; for (const o of ps) if (o.col < 0){ const p = P(o.pid), k = [fatherOf(p), motherOf(p), ...siblingsOf(p), ...p.fams.map(f => spouseIn(F(f), p.id)).filter(Boolean).map(P), ...childrenOf(p)].filter(Boolean).map(x => seen.get(x.id)).find(x => x && x.col >= 0); if (k){ o.col = k.col; again = true; } } }
    const w = Math.max(1, x2 - x1); for (const o of ps){ o.x = (o.x - x1) / w; if (o.col < 0) o.col = 0; }
    const kids = [], weds = [], evs = [];
    for (const f of D.families.values()){
      const a = seen.get(f.husb), b = seen.get(f.wife);
      for (const c of f.children){ const k = seen.get(c); if (k && (a || b)) kids.push({k, a: a || b, b: b || a}); }
      if (a && b){ const y = f.marriage?.date?.y ?? null; weds.push({a, b, y: y ?? Math.min(Infinity, ...f.children.map(c => seen.get(c)?.s ?? Infinity))}); if (y && (a.anc || b.anc)) evs.push({y, t: `${P(f.husb).name} and ${P(f.wife).name} marry`}); }
    }
    for (const o of ps) if (o.anc && !lifeRange(P(o.pid)).estS){ const p = P(o.pid), pl = placeParts(p.birth?.place || '')[0]; evs.push({y: o.s, t: `${p.name} is born${pl ? ' in ' + pl : ''}`}); const em = p.events.find(e => e.tag === 'EMIG' && e.date?.y); if (em) evs.push({y: em.date.y, t: `${p.name} leaves ${placeParts(em.place || '')[0] || 'home'}`, big: true}); }
    evs.sort((a, b) => a.y - b.y || !!b.big - !!a.big);
    return {ps, kids, weds, evs, by: seen, W: clamp(1400 * Math.sqrt(ps.length / 900), 420, 6000), H: ((ps.length ? NOW - ps[0].s : 100) + 10) * FILM_Y, y0: ps.length ? ps[0].s - 5 : NOW - 100, y1: NOW};
  });
}
const FILM_VARS = {'--bg': '#0b171a', '--ink': '#eef4ee', '--muted': '#b8c9c0'};
function filmCol(o){
  const L = lens(); if (!L.keyOf) return FILM_COL[o.col];
  if (o.lk !== L.id){ o.lk = L.id; o.lc = `color-mix(in oklab,${L.color(P(o.pid)) || 'var(--u)'} 85%,white)`; }
  return rc(o.lc);
}
function renderFilm(opts = {}){
  if (film.D !== D){ film.D = D; film.year = viewMem.year ?? null; }
  film.rate = [.5, 1, 2, 4].includes(prefs.filmRate) ? prefs.filmRate : 1;
  const F0 = filmData(); lastBounds = {x1: 0, y1: 0, x2: F0.W, y2: F0.H};
  $('#fmRange').min = F0.y0; $('#fmRange').max = F0.y1; $('#fmRate').textContent = (film.rate === .5 ? '½' : film.rate) + '×';
  renderLegend([...F0.by.keys()]); applyHL(); applyTT(); filmState();
  if (opts.fit) animateCam(fitFilm()); else if (opts.initial || opts.reroot || opts.refit) animateCam(film.year == null ? fitFilm() : filmFollow(), 0);
  flushCam();
}
// the whole family fills the screen; while playing, the full width and the latest generations
function fitFilm(){ const {w, h} = viewSize(), F0 = filmData(), k = Math.max(.02, (h - 200) / F0.H), ax = (w - 90) / F0.W / k; return {x: 45, y: 110, k, ax}; }
function filmFollow(){ const {w, h} = viewSize(), F0 = filmData(), k = (h - 210) / (FILM_SPAN * FILM_Y), px = Math.min(45, w * .06); return {x: px, y: h - 160 - (film.year - F0.y0) * FILM_Y * k, k, ax: (w - 2 * px) / F0.W / k}; }
function filmState(){
  const F0 = filmData(), y = film.year;
  $('#fmPlay').textContent = film.on ? 'Pause' : y == null || y >= F0.y1 ? 'Play' : 'Resume'; $('#fmAll').setAttribute('aria-pressed', y == null);
}
function filmYear(y){ stopCam(); film.year = y; film.follow = true; Object.assign(cam, filmFollow()); filmState(); applyCam(); }
function startFilm(){ if (prefs.view !== 'film' || state.page) prefs.view === 'film' ? closePage() : setView('film'); film.year = null; playFilm(true); }
function playFilm(on){
  if (!on && !film.on) return;
  cancelAnimationFrame(film.raf); film.on = on;
  if (!on){ filmState(); return; }
  const F0 = filmData(); if (film.year == null || film.year >= F0.y1) film.year = F0.y0;
  stopCam(); hideTip(); film.follow = true; film.at = {...cam}; film.last = performance.now(); filmState();
  const run = t => {
    if (!film.on) return;
    if (prefs.view !== 'film' || state.page || !D){ playFilm(false); return; }
    const F1 = filmData(), dt = clamp(t - film.last, 0, 100), speed = clamp((F1.y1 - F1.y0) / 75, 2, 12) * film.rate; // about a minute and a quarter
    film.year = Math.min(F1.y1, film.year + dt / 1000 * speed); film.last = t;
    if (['x', 'y', 'k'].some(c => cam[c] !== film.at[c])) film.follow = false; // moved by hand: leave the camera alone
    if (film.follow){ const to = filmFollow(), e = reduced ? 1 : 1 - Math.exp(-dt / 60); for (const c in to) cam[c] += (to[c] - cam[c]) * e; film.at = {...cam}; }
    flushCam();
    if (film.year >= F1.y1) playFilm(false); else film.raf = requestAnimationFrame(run);
  };
  film.raf = requestAnimationFrame(run);
}
$('#fmPlay').onclick = () => playFilm(!film.on);
$('#fmRate').onclick = () => { prefs.filmRate = film.rate = {1: 2, 2: 4, 4: .5, .5: 1}[film.rate]; savePrefs(); $('#fmRate').textContent = (film.rate === .5 ? '½' : film.rate) + '×'; };
$('#fmRange').addEventListener('change', relink); $('#fmRange').oninput = e => { playFilm(false); filmYear(+e.target.value); };
$('#fmAll').onclick = () => { playFilm(false); film.year = null; film.follow = false; filmState(); animateCam(fitFilm()); };
function filmVisible(pid, close){ // bring someone's light into view
  const o = filmData().by.get(pid); if (!o) return;
  const F0 = filmData(), {w, h} = viewSize(), y = (o.s - F0.y0) * FILM_Y, px = cam.x + o.x * F0.W * kxOf(cam.k), py = cam.y + y * cam.k;
  if (close || px < 30 || px > w - 70 || py < 50 || py > h - 90) animateCam(camFor(o.x * F0.W, y, close ? Math.max(cam.k, 2) : cam.k));
}
function hitFilm(mx, my){
  const F0 = filmData(), kx = F0.W * kxOf(cam.k), yr = film.year ?? Infinity; let best = null, bd = 14;
  for (const o of F0.ps){ if (o.s > yr) break; const dy = cam.y + (o.s - F0.y0) * FILM_Y * cam.k - my; if (Math.abs(dy) > 14) continue; const d = Math.hypot(cam.x + o.x * kx - mx, dy); if (d < bd){ bd = d; best = o; } }
  return best && {pid: best.pid};
}
const filmGlow = new Map();
function glowOf(col){ // one soft light per colour, drawn once
  let c = filmGlow.get(col); if (c) return c;
  c = document.createElement('canvas'); const x = c.getContext('2d'); c.width = c.height = 64; x.fillStyle = col; x.fillRect(0, 0, 64, 64);
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, '#000'); g.addColorStop(.25, '#0006'); g.addColorStop(1, '#0000'); x.globalCompositeOperation = 'destination-in'; x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  filmGlow.set(col, c); return c;
}
let trailMemo = {};
function filmTrail(){ // from the selected person back to the home person, or the highlighted path
  if (state.hl) return state.hl.pairs || [];
  if (trailMemo.f !== state.focus || trailMemo.h !== state.home || trailMemo.D !== D){ const t = trailPath(); trailMemo = {f: state.focus, h: state.home, D, pairs: t.slice(1).map((v, i) => [t[i], v])}; }
  return trailMemo.pairs;
}
function drawFilm(){
  const {w, h} = paintFrame(), g = ctx, F0 = filmData(), all = film.year == null, yr = film.year ?? Infinity, kx = F0.W * kxOf(cam.k), ky = FILM_Y * cam.k;
  const X = o => cam.x + o.x * kx, Y = y => cam.y + (y - F0.y0) * ky, off = (x, y) => x < -40 || x > w + 40 || y < -40 || y > h + 40;
  const old = yr - FILM_SPAN * 1.15, faint = film.follow ? 0 : .5, dim = y => all ? 1 : clamp((y - old) / 50, faint, 1), grow = y => all ? 1 : clamp((yr - y) / 2.5, 0, 1);
  const lit = o => all || yr <= o.e, hl = state.hl && state.hl.pids, hi = o => hl && !hl.has(o.pid) ? .18 : 1;
  const vis = []; let alive = 0, near = 0;
  for (const o of F0.ps){ if (o.s > yr) break; const l = lit(o); if (l) alive++; if (off(X(o), Y(o.s)) || !dim(o.s)) continue; vis.push(o); if (l) near++; }
  const step = [10, 25, 50, 100, 200].find(q => q * ky > 44) || 500, last = Math.min(yr, F0.y1);
  g.font = `500 12px ${FF}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff';
  for (let y = Math.ceil(F0.y0 / step) * step; y <= last; y += step){ const py = Y(y); if (py < 0 || py > h) continue; g.globalAlpha = .1; g.fillRect(0, py, w, 1); if (py > 130){ g.globalAlpha = .5; g.fillText(y, 10, py - 5); } }
  const crowd = near > 500, paths = new Map(), pathFor = (col, al) => { const q = Math.ceil(al * 12), key = col + q; let e = paths.get(key); if (!e) paths.set(key, e = {col, al: q / 12, p: new Path2D()}); return e.p; };
  g.lineWidth = crowd ? 1 / g.getTransform().a : 1.2; g.lineCap = crowd ? 'butt' : 'round'; // hairlines are far cheaper to draw
  const apart = (x1, y1, x2, y2) => Math.max(x1, x2) < 0 || Math.min(x1, x2) > w || Math.max(y1, y2) < 0 || Math.min(y1, y2) > h;
  for (const {k, a, b} of F0.kids){
    if (k.s > yr || (crowd && !k.anc && !lit(k))) continue;
    const x1 = (X(a) + X(b)) / 2, y1 = Y(Math.max(a.s, b.s)), x2 = X(k), y2 = Y(k.s), al = dim(k.s) * grow(k.s) * (lit(k) ? .55 : .2) * (k.anc ? 1 : .6) * hi(k); if (!al || apart(x1, y1, x2, y2)) continue;
    const q = pathFor(filmCol(k), al), my = (y1 + y2) / 2; q.moveTo(x1, y1); crowd ? q.lineTo(x2, y2) : q.bezierCurveTo(x1, my, x2, my, x2, y2);
  }
  for (const {a, b, y} of F0.weds){
    if (y > yr || a.s > yr || b.s > yr) continue;
    const t = grow(y), ax = X(a), ay = Y(a.s), bx = X(b), by = Y(b.s), mx = (ax + bx) / 2, my = (ay + by) / 2, al = dim(Math.max(a.s, b.s)) * (lit(a) && lit(b) ? .7 : .25) * Math.min(hi(a), hi(b)); if (!al || apart(ax, ay, bx, by)) continue;
    const q = pathFor('#ffe9b0', al); q.moveTo(ax, ay); q.lineTo(ax + (mx - ax) * t, ay + (my - ay) * t); q.moveTo(bx, by); q.lineTo(bx + (mx - bx) * t, by + (my - by) * t);
  }
  for (const e of paths.values()){ g.globalAlpha = e.al; g.strokeStyle = e.col; g.stroke(e.p); }
  g.lineWidth = 2.4; g.strokeStyle = '#fff3cf'; g.globalAlpha = .9; g.beginPath();
  for (const [u, v] of filmTrail()){ const a = F0.by.get(u), b = F0.by.get(v); if (!a || !b || a.s > yr || b.s > yr || apart(X(a), Y(a.s), X(b), Y(b.s))) continue; const my = (Y(a.s) + Y(b.s)) / 2; g.moveTo(X(a), Y(a.s)); g.bezierCurveTo(X(a), my, X(b), my, X(b), Y(b.s)); }
  g.stroke();
  const size = clamp(.55 + cam.k * .75, .75, 2), halo = size * (near > 500 ? Math.max(.35, Math.sqrt(500 / near)) : 1), R = o => (o.pid === state.root ? 6 : o.anc ? 3.6 : 2.4) * size * (crowd ? .8 : 1); // smaller lights in a crowd
  for (const o of vis){
    const x = X(o), y = Y(o.s), out = lit(o) ? 1 : clamp(1 - (yr - o.e) / 4, 0, 1), born = all ? 0 : clamp(1 - (yr - o.s) / 3, 0, 1), a = dim(o.s) * hi(o), rr = R(o);
    if (out > 0){ const q = rr / size * (5.5 + born * 6) * halo; g.globalAlpha = a * out * .85; g.drawImage(glowOf(filmCol(o)), x - q, y - q, 2 * q, 2 * q); }
    g.globalAlpha = a * (.32 + .68 * out); g.fillStyle = out > .5 ? '#fffdf5' : filmCol(o);
    if (rr < 1.6) g.fillRect(x - rr, y - rr, 2 * rr, 2 * rr); else { g.beginPath(); g.arc(x, y, rr * (.6 + .4 * out), 0, 7); g.fill(); }
  }
  // names: the selected person always, everybody once there is room
  const F = F0.by.get(state.focus), named = film.on ? [] : vis.length < 160 ? [...vis].sort((a, b) => b.anc - a.anc || a.s - b.s) : [], taken = [];
  g.textAlign = 'center';
  if (F && F.s <= yr){ named.unshift(F); g.globalAlpha = 1; g.lineWidth = 2; g.strokeStyle = '#fff3cf'; g.beginPath(); g.arc(X(F), Y(F.s), R(F) + 5, 0, 7); g.stroke(); }
  for (const o of named){
    if (o === F && taken.length) continue;
    const p = P(o.pid), big = o === F, t = big || cam.k > 2.5 ? p.name : firstName(p), x = X(o), y = Y(o.s) + R(o) + 17; g.font = `${big || o.anc ? 600 : 500} ${big ? 14 : 12.5}px ${FF}`;
    const tw = g.measureText(t).width / 2 + 5, bx = [x - tw, y - 13, x + tw, y + (cam.k > 2.5 ? 19 : 5)]; if (taken.some(q => q[0] < bx[2] && q[2] > bx[0] && q[1] < bx[3] && q[3] > bx[1])) continue;
    taken.push(bx); g.globalAlpha = big ? 1 : (lit(o) ? .92 : .5) * hi(o); g.lineWidth = 3.5; g.lineJoin = 'round'; g.strokeStyle = '#0b171a'; g.strokeText(t, x, y); g.fillStyle = '#eef4ee'; g.fillText(t, x, y);
    if (cam.k > 2.5){ g.font = `400 11.5px ${FF}`; g.fillStyle = '#b8c9c0'; g.fillText(lifespan(p), x, y + 14); }
  }
  g.globalAlpha = 1; g.textAlign = 'left';
  const Yr = all ? F0.y1 : Math.floor(yr), said = []; if (!all) for (let i = F0.evs.length - 1; i >= 0 && said.length < 3; i--){ const e = F0.evs[i]; if (e.y <= Yr && e.y > Yr - 12) said.push(e); }
  const left = D.people.size - F0.ps.length;
  const set = (id, t) => { const el = $(id); if (el._t !== t){ el._t = t; el.innerHTML = t; } };
  set('#fmYear', all ? plural(F0.ps.length, 'life', 'lives') : String(Yr));
  set('#fmAlive', all ? (F0.ps.length ? `${F0.ps[0].s} to today` : '') + (left ? ` · ${left.toLocaleString()} not shown (no dates or not related)` : '') : `${plural(alive, 'person', 'people')} living`);
  set('#fmSay', said.reverse().map(e => `<p><i>${e.y}</i> ${esc(e.t)}</p>`).join(''));
  $('#fmRange').value = Yr;
}
function filmSVG(){ // what the view shows, at any size
  const F0 = filmData(), yr = film.year ?? Infinity, all = film.year == null, H = F0.H, W = Math.max(F0.W, H * 1.4), n = v => +v.toFixed(1), X = o => o.x * W, Y = y => (y - F0.y0) * FILM_Y, ids = new Map();
  const hl = state.hl && state.hl.pids, hi = o => hl && !hl.has(o.pid) ? .18 : 1, lit = o => all || yr <= o.e, glow = c => { if (!ids.has(c)) ids.set(c, 'gl' + ids.size); return ids.get(c); };
  let grid = '', lines = '', dots = '';
  for (let y = Math.ceil(F0.y0 / 50) * 50; y <= Math.min(yr, F0.y1); y += 50) grid += `<path d="M0 ${n(Y(y))}H${n(W)}" stroke="#fff" stroke-opacity=".12"/><text x="0" y="${n(Y(y) - 5)}" style="font:500 12px var(--sans);fill:#b8c9c0">${y}</text>`;
  for (const {k, a, b} of F0.kids) if (k.s <= yr){ const x1 = n((X(a) + X(b)) / 2), y1 = n(Y(Math.max(a.s, b.s))), x2 = n(X(k)), y2 = n(Y(k.s)), my = n((y1 + y2) / 2); lines += `<path d="M${x1} ${y1}C${x1} ${my} ${x2} ${my} ${x2} ${y2}" stroke="${filmCol(k)}" stroke-opacity="${n((lit(k) ? .6 : .3) * hi(k))}"/>`; }
  for (const {a, b, y} of F0.weds) if (y <= yr && a.s <= yr && b.s <= yr) lines += `<path d="M${n(X(a))} ${n(Y(a.s))}L${n(X(b))} ${n(Y(b.s))}" stroke="#ffe9b0" stroke-opacity="${n((lit(a) && lit(b) ? .7 : .3) * Math.min(hi(a), hi(b)))}"/>`;
  for (const o of F0.ps) if (o.s <= yr){ const r = o.pid === state.root ? 6 : o.anc ? 3.6 : 2.4, c = filmCol(o), x = n(X(o)), y = n(Y(o.s)); dots += `<g opacity="${hi(o)}">${lit(o) ? `<circle cx="${x}" cy="${y}" r="${n(r * 5.5)}" fill="url(#${glow(c)})"/>` : ''}<circle cx="${x}" cy="${y}" r="${r}" fill="${lit(o) ? '#fffdf5' : c}"${lit(o) ? '' : ' opacity=".4"'}/></g>`; }
  const defs = [...ids].map(([c, id]) => `<radialGradient id="${id}"><stop offset=".06" stop-color="${c}" stop-opacity=".85"/><stop offset=".25" stop-color="${c}" stop-opacity=".34"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`).join('');
  return {b: {x1: 0, y1: 0, x2: W, y2: H}, body: `<defs>${defs}</defs>${grid}<g fill="none" stroke-width="1.2">${lines}</g>${dots}`};
}

/* =====================================================================
   Family patterns — what repeats, and what changed, across the whole file
   ===================================================================== */
const median = a => { if (!a.length) return null; a = [...a].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2); };
const fullDate = d => d && d.y && d.m && d.d && !d.qual ? d : null;
const patternsOf = () => memo('patterns', () => {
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
function patternsPage(){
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
    list('Died on their birthday', 'Born and died on the same day of the year.', t.lastDay, p => row(p, `${birthOf(p).d} ${MONTH_FULL[birthOf(p).m]}`, `${deathOf(p).y - byYear(p)} years`))].filter(Boolean);
  const any = t.eras.length > 1 || t.names.length || t.trades.length || boxes.length;
  return `<h1>Family patterns</h1><p class="lead">${any ? 'What repeats across the generations, and what changed.' : 'There are not enough dates and names in this file to find patterns yet.'}</p>
    ${t.eras.length > 1 ? `<h2>How life changed</h2><p class="hint">The middle value for people in this file, by century of birth (children: by century of marriage). Shown where at least five are known.</p><div class="pt-e"><table><thead><tr><th>Born in</th>${cols.map(c => `<th>${c[1]}</th>`).join('')}<th>Died before age 5</th></tr></thead><tbody>${t.eras.map(e => `<tr><th>${e.c}s<small>${plural(e.n, 'person', 'people')}</small></th>${cols.map(([k]) => { const v = cell(e[k]); return `<td>${v == null ? '<span class="missing">–</span>' : `<b>${v}</b><i style="width:${(v / max[k] * 100).toFixed(0)}%"></i>`}</td>`; }).join('')}<td>${e.age.length >= 5 ? `<b>${Math.round(e.young / e.age.length * 100)}%</b>` : '<span class="missing">–</span>'}</td></tr>`).join('')}</tbody></table></div>` : ''}
    <div class="two even">${t.names.length ? `<div><h2>Names passed down</h2><p class="hint">First names handed from parent or grandparent to child.</p>${t.names.map(x => line(x.ids, `${esc(firstName(P(x.ids.at(-1))))}, ${plural(x.ids.length, 'time')}`)).join('')}</div>` : ''}
    ${t.trades.length ? `<div><h2>In the trade</h2><p class="hint">The same occupation from parent to child.</p>${t.trades.map(x => line(x.ids, `${esc(cap(x.k))}, ${plural(x.ids.length, 'generation')}`)).join('')}</div>` : ''}</div>
    ${nM >= 60 ? `<h2>Birthdays through the year</h2><p class="hint">${MONTH_FULL[hi]} has the most birthdays (${top}), ${MONTH_FULL[lo]} the fewest (${t.months[lo]}).</p><figure class="hist pt-m"><div>${t.months.slice(1).map((v, i) => `<i style="height:${(v / top * 100).toFixed(1)}%" data-tip="${MONTH_FULL[i + 1]}: ${plural(v, 'birthday')}"></i>`).join('')}</div><figcaption>${MN.slice(1).map(m => `<span>${m}</span>`).join('')}</figcaption></figure>` : ''}
    <div class="two even">${boxes.join('')}</div>`;
}

/* =====================================================================
   Family book — the ancestors, chapter by chapter, ready to print
   ===================================================================== */
const pageFrame = (title, body, extra = '') => `<nav class="pnav top"><div class="wrap"><div class="chips"><b class="pt">${title}</b></div>${extra}${closeBtn()}</div></nav>${body}`;
const book = {gens: prefs.bookGens || 6, hide: true, src: prefs.bookSrc !== false}, BOOK_MAX = 2000;
function openBook(id = state.focus){ if (D) step(() => { state.page = {k: 'book', id}; }); }
const elderWord = g => g === 0 ? 'Where it begins' : g === 1 ? 'Parents' : g === 2 ? 'Grandparents' : g === 3 ? 'Great-grandparents' : `${g - 2}× great-grandparents`;
function bookOf(id){
  const living = book.hide ? livingPeople() : new Set(), {gens} = slotTree(id, (book.use || book.gens) - 1), no = new Map(), srcs = new Map(), root = P(id);
  for (const gen of gens) for (const s of gen) if (!no.has(s.pid)) no.set(s.pid, s.n);
  const text = html => tidy(html.replace(/<button class="link" data-go="([^"]*)">([^<]*)<\/button>/g, (_, i, n) => { const pid = [i, i.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"')].find(x => D.people.has(x)); return living.has(pid) ? '(living)' : no.has(pid) && pid !== id ? `${n}<sup>${no.get(pid)}</sup>` : n; }));
  const tidy = t => t.replace(/(: |, )\(living\)((, | and )\(living\))*\./g, '.'); // nothing but living children: the number says enough
  const named = book.hide ? namesIn(living) : () => false;
  const cite = p => { if (!book.src) return ''; const t = [...new Set(srcsOf(p).map(x => sourceIndex().get(D.cites.get(x)?.id)?.title || x))].filter(x => !named(x)); for (const x of t) if (!srcs.has(x)) srcs.set(x, srcs.size + 1); return t.length ? `<p class="bk-s">Sources: ${t.map(x => srcs.get(x)).sort((a, b) => a - b).join(', ')}</p>` : ''; };
  let count = 0, hidden = 0;
  const chapters = gens.map((gen, g) => {
    const known = gen.length, yrs = yearsText(gen.filter(s => !living.has(s.pid)).map(s => byYear(P(s.pid))));
    const body = gen.map(s => {
      const p = P(s.pid), first = no.get(s.pid) === s.n;
      if (living.has(s.pid)){ hidden++; return `<section class="bk-p"><h3><i>${s.n}</i>Living</h3></section>`; }
      if (!first) return `<section class="bk-p"><h3><i>${s.n}</i>${esc(p.name)}</h3><p class="bk-s">Also number ${no.get(s.pid)}, where the story is told.</p></section>`;
      count++;
      const notes = book.hide ? '' : p.notes.map(n => `<p class="bk-n">${esc(n)}</p>`).join('');
      return `<section class="bk-p"><h3><i>${s.n}</i>${esc(p.name)}<span>${esc(lifespan(p))}</span></h3>${text(storyOf(p, living))}${notes}${cite(p)}</section>`;
    }).join('');
    return {g, title: elderWord(g), known, yrs, html: `<div class="bk-c" id="bk-${g}"><header><p>${g ? `Generation ${g + 1}` : ''}</p><h2>${elderWord(g)}</h2><p>${g ? `${known.toLocaleString()} of ${(2 ** g).toLocaleString()} known` : ''}${yrs && g ? `, born ${yrs}` : ''}</p></header>${body}</div>`};
  });
  const told = chapters.filter(c => !gens[c.g].every(s => living.has(s.pid)));
  const idx = [...no].filter(([pid]) => !living.has(pid)).map(([pid, n]) => ({p: P(pid), n})).sort((a, b) => (a.p.surname || '~').localeCompare(b.p.surname || '~') || a.p.given.localeCompare(b.p.given));
  const by = new Map(); for (const x of idx){ const k = x.p.surname || 'Without a surname'; (by.get(k) || by.set(k, []).get(k)).push(x); }
  const title = `The ancestors of ${root.name}`, all = yearsText(idx.map(x => byYear(x.p)));
  const html = `<div class="bk-cover"><p>A family history</p><h1>${esc(title)}</h1><p>${plural(gens.length, 'generation')}${all ? `, ${all}` : ''}</p><p class="bk-s">${new Date().toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric'})}</p></div>
    <div class="bk-toc"><h2>Contents</h2><ol>${told.map(c => `<li><a href="#bk-${c.g}">${c.title}</a><span>${c.g ? `${c.known.toLocaleString()} ${c.known === 1 ? 'person' : 'people'}${c.yrs ? ', ' + c.yrs : ''}` : ''}</span></li>`).join('')}<li><a href="#bk-idx">Index of names</a></li>${book.src && srcs.size ? '<li><a href="#bk-src">Sources</a></li>' : ''}</ol>
      <p class="bk-s">Everyone has a number. A person’s father has twice that number, and the mother twice plus one: the parents of 5 are 10 and 11. The small numbers after names lead to that person.${hidden ? ' The details of living people have been left out.' : ''}</p></div>
    ${told.map(c => c.html).join('')}
    <div class="bk-c bk-i" id="bk-idx"><header><h2>Index of names</h2></header><div>${[...by].map(([s, xs]) => `<p><b>${esc(s)}</b>${xs.map(x => `<span>${esc(x.p.given || x.p.name)} <em>${esc(lifespan(x.p))}</em> ${x.n}</span>`).join('')}</p>`).join('')}</div></div>
    ${book.src && srcs.size ? `<div class="bk-c" id="bk-src"><header><h2>Sources</h2></header><ol class="bk-src">${[...srcs.keys()].map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>` : ''}`;
  return {html, title, count, hidden};
}
function bookHTML(id){
  let max = 1, n = 1; for (const gen of slotTree(id, PED.max).gens.slice(1)){ n += gen.length; if (n > BOOK_MAX) break; max++; }
  book.use = clamp(book.gens, 1, Math.max(1, max)); const b = bookOf(id), alive = livingPeople().has(id);
  return pageFrame('Family book', `<div class="wrap body bk-tools"><h1>A book about ${esc(firstName(P(id)))}’s family</h1><p class="lead">${plural(b.count, 'life story', 'life stories')}, one chapter for each generation, with an index of names.</p>
      <div class="bk-o"><label>Generations <select id="bkGens">${Array.from({length: max}, (_, i) => `<option${i + 1 === book.use ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></label>
      <label class="chk"><input type="checkbox" id="bkHide"${book.hide ? ' checked' : ''}><span><b>Leave out the details of living people</b><br>${alive ? `Only ${esc(firstName(P(id)))}’s name on the cover stays. ` : ''}Notes are left out too, because they may mention someone living.</span></label>
      <label class="chk"><input type="checkbox" id="bkSrc"${book.src ? ' checked' : ''}><span><b>List sources</b></span></label></div>
      <div class="pa"><button class="btn primary" data-book="print">Print or save as PDF</button><button class="btn" data-book="save">Download as a web page</button></div></div><article class="book">${b.html}</article>`);
}
function bookDoc(id){ const b = bookOf(id); return {name: b.title.replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, '-') + '.html', text: `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(b.title)}</title><style>${$('#fonts').textContent}</style><style>:root{--serif:${getComputedStyle(document.documentElement).getPropertyValue('--serif')};--sans:${getComputedStyle(document.documentElement).getPropertyValue('--sans')}}body{margin:0;background:#e9ece8}${$('#bookcss').textContent}</style></head><body><article class="book">${b.html}</article></body></html>`}; }
pageEl.addEventListener('click', async e => {
  const a = e.target.closest('.book a'); if (a){ e.preventDefault(); pageEl.querySelector(a.getAttribute('href')).scrollIntoView(); return; }
  const b = e.target.closest('[data-book]'); if (!b) return;
  if (b.dataset.book === 'print'){ window.print(); return; }
  const d = bookDoc(state.page.id); if (await download(new Blob([d.text], {type: 'text/html'}), d.name)) toast(`Saved ${d.name}`);
});
pageEl.addEventListener('change', e => {
  if (e.target.id === 'bkGens') book.gens = +e.target.value; else if (e.target.id === 'bkHide') book.hide = e.target.checked; else if (e.target.id === 'bkSrc') book.src = e.target.checked; else return;
  prefs.bookGens = book.gens; prefs.bookSrc = book.src; savePrefs(); // hiding living people is always on to begin with
  const id = e.target.id; refreshPage(); $('#' + id).focus();
});

/* =====================================================================
   Explorer — everything that is in the file: original records, full text, questions, and the file itself
   ===================================================================== */
const TAGN = {...EV, NAME: 'Name', GIVN: 'Given name', SURN: 'Surname', SPFX: 'Surname prefix', NPFX: 'Name prefix', NSFX: 'Name suffix', NICK: 'Nickname', SEX: 'Sex', FAMC: 'Child in family', FAMS: 'Partner in family', HUSB: 'Husband', WIFE: 'Wife', CHIL: 'Child', NCHI: 'Number of children', NMR: 'Number of marriages',
  NOTE: 'Note', SNOTE: 'Shared note', OBJE: 'Media', FILE: 'File', FORM: 'Format', SOUR: 'Source', PAGE: 'Page', QUAY: 'Certainty of evidence', DATA: 'Data', TEXT: 'Quoted text', AUTH: 'Author', PUBL: 'Publication', ABBR: 'Short title', REPO: 'Archive', CALN: 'Call number', DATE: 'Date', TIME: 'Time', PLAC: 'Place', MAP: 'Map', LATI: 'Latitude', LONG: 'Longitude', TYPE: 'Type', CAUS: 'Cause', AGE: 'Age', AGNC: 'Agency', ADDR: 'Address', ADR1: 'Address line 1', ADR2: 'Address line 2', ADR3: 'Address line 3', CITY: 'City', STAE: 'State', POST: 'Postcode', CTRY: 'Country', PHON: 'Phone', EMAIL: 'Email', WWW: 'Website', FAX: 'Fax', PEDI: 'Kind of parentage', STAT: 'Status', ASSO: 'Association', RELA: 'Relationship', ROLE: 'Role', PHRASE: 'In words', ALIA: 'Possibly the same person', REFN: 'Reference number', RIN: 'Record number', RFN: 'Permanent record number', AFN: 'Ancestral File number', UID: 'Unique id', _UID: 'Unique id', EXID: 'External id', CHAN: 'Last changed', CREA: 'Created', RESN: 'Restriction', SUBM: 'Submitter', SUBN: 'Submission', ANCI: 'Research interest: ancestors', DESI: 'Research interest: descendants', HEAD: 'File header', LANG: 'Language', IDNO: 'Identity number', SSN: 'Social security number', RESI: 'Residence', BAPL: 'LDS baptism', CONL: 'LDS confirmation', ENDL: 'LDS endowment', SLGC: 'LDS sealing to parents', SLGS: 'LDS sealing to spouse', TEMP: 'LDS temple', _FREL: 'Relation to father', _MREL: 'Relation to mother', _PRIM: 'Main picture', _MARNM: 'Married name', _FSFTID: 'FamilySearch id', _APID: 'Ancestry id', TITL: 'Title', HUSB_: '', TRAN: 'Translation', LABL: 'Label', CROP: 'Crop', MIME: 'File type', NO: 'Did not happen', INIL: 'LDS initiatory', SDATE: 'Sort date'};
const tagName = t => TAGN[t] || (t[0] === '_' ? cap(t.slice(1).toLowerCase().replace(/_/g, ' ')) : t);
const rawIndex = () => memo('raw', () => { const by = new Map(), all = parseTree(state.text); for (const r of all) if (r.xref && !by.has(r.xref)) by.set(r.xref, r); return {all, by}; });
const famName = f => listJoin([f.husb, f.wife].filter(Boolean).map(id => P(id).name)) || 'unknown parents';
function rawValue(k){ // pointers become links to what they point at
  if (!isPtr(k.value)) return esc(k.value);
  const id = k.value.trim(), r = rawIndex().by.get(id);
  if (D.people.has(id)) return plink(P(id));
  if (D.families.has(id)) return esc(famName(F(id)));
  if (D.sources.has(id)) return `<button class="link" data-src="${esc(id)}">${esc(D.sources.get(id).title)}</button>`;
  return r ? esc(r.value || sub(r, 'NAME') || sub(r, 'TITL') || sub(r, 'FILE') || id) : `${esc(id)} <span class="missing">(not in the file)</span>`;
}
const rawTree = kids => kids && kids.length ? `<ul class="raw">${kids.map(k => `<li><code title="${esc(tagName(k.tag))}">${esc(k.tag)}</code><span><em>${esc(tagName(k.tag))}</em> ${rawValue(k)}</span>${rawTree(k.kids)}</li>`).join('')}</ul>` : '';
// what a record holds that no other part of the page shows
const SHOWN = {INDI: new Set(['NAME', 'SEX', 'FAMC', 'FAMS', 'NOTE', 'SNOTE', 'OBJE', 'SOUR', 'UID', '_UID', ...Object.keys(EV)]), FAM: new Set(['HUSB', 'WIFE', 'CHIL', 'NOTE', 'SNOTE', ...Object.keys(EV)]), EV: new Set(['TYPE', 'DATE', 'PLAC', 'CAUS', 'NOTE', 'SOUR', 'OBJE'])};
function extrasOf(rec, kind){
  const out = [], flat = k => [rawValue(k), ...(k.kids || []).map(c => `<small>${esc(tagName(c.tag))}:</small> ${flat(c)}`)].filter(x => x.trim()).join(' ');
  for (const k of rec?.kids || []){
    if (kind === 'INDI' && isGod(k)) continue;
    if (!SHOWN[kind].has(k.tag)) out.push({l: tagName(k.tag), h: flat(k)});
    else if (EV[k.tag]) for (const c of k.kids || []) if (!SHOWN.EV.has(c.tag) && !(kind === 'INDI' && isGod(c)) && !(c.tag === 'ADDR' && !subNode(k, 'PLAC'))) out.push({l: `${k.tag === 'EVEN' || k.tag === 'FACT' ? sub(k, 'TYPE') || tagName(k.tag) : tagName(k.tag)}: ${tagName(c.tag).toLowerCase()}`, h: flat(c)});
  }
  return out.filter(x => x.h);
}
function recordHTML(p){
  const {by} = rawIndex(), rec = by.get(p.id), ex = [...extrasOf(rec, 'INDI'), ...p.fams.flatMap(id => extrasOf(by.get(id), 'FAM').map(x => ({...x, l: `Family, ${x.l[0].toLowerCase() + x.l.slice(1)}`})))];
  return `${ex.length ? `<dl class="exd">${ex.map(x => `<div><dt>${esc(x.l)}</dt><dd>${x.h}</dd></div>`).join('')}</dl>` : ''}
    <details class="rawd" data-rec="${esc(p.id)}"><summary>Everything recorded about ${esc(firstName(p))}, line by line</summary></details>${p.fams.map(id => `<details class="rawd" data-rec="${esc(id)}"><summary>Family record: ${esc(famName(F(id)))}</summary></details>`).join('')}`;
}
pageEl.addEventListener('toggle', e => { const d = e.target; if (d.dataset?.rec && d.open && d.children.length === 1) d.insertAdjacentHTML('beforeend', rawTree(rawIndex().by.get(d.dataset.rec)?.kids) || '<p class="missing">Nothing recorded.</p>'); }, true);

/* ---------- words anywhere in the file ---------- */
const textIndex = () => memo('text', () => {
  const out = [], add = (pid, what, text) => { if (text && text.trim() && P(pid)) out.push({pid, what, text: text.trim(), key: norm(text)}); };
  const events = (pid, es) => { for (const e of es){ add(pid, e.label, e.value); add(pid, `${e.label}, note`, e.note); add(pid, `${e.label}, cause`, e.cause); } };
  for (const p of D.people.values()){ events(p.id, p.events); p.notes.forEach(n => add(p.id, 'Note', n)); p.gods.forEach(g => { add(p.id, 'Godparent', [g.name, g.as].filter(Boolean).join(', ')); add(p.id, 'Godparent, note', g.note); }); p.media.forEach(m => add(p.id, 'Photo', m.title)); docsOf(p).forEach(m => { add(p.id, 'Document', m.title); add(p.id, 'Document, note', m.note); }); add(p.id, 'Record', p.id.replace(/@/g, '')); }
  for (const f of D.families.values()){ const pid = f.husb || f.wife || f.children[0]; if (pid){ events(pid, f.events); f.notes.forEach(n => add(pid, 'Family note', n)); } }
  for (const [id, r] of rawIndex().by){ const kind = D.people.has(id) ? 'INDI' : D.families.has(id) ? 'FAM' : null; if (!kind) continue; const pid = kind === 'INDI' ? id : F(id).husb || F(id).wife; if (!pid) continue;
    const walk = (k, l) => { if (!isPtr(k.value) && k.tag !== 'DATE' && k.tag !== 'TIME') add(pid, l, k.value); (k.kids || []).forEach(c => walk(c, l)); };
    for (const k of r.kids || []) if (!SHOWN[kind].has(k.tag) && !(kind === 'INDI' && isGod(k)) && k.tag !== 'CHAN' && k.tag !== 'CREA') walk(k, tagName(k.tag)); }
  return out;
});
const textHits = toks => toks.length && toks.join('').length > 2 ? textIndex().filter(x => toks.every(t => x.key.includes(t))) : [];
function snippet(x, toks){ const i = Math.max(0, x.key.indexOf(toks[0]) - 45), a = i ? x.text.indexOf(' ', i) + 1 || i : 0, t = x.text.slice(a, a + 150); return (a ? '… ' : '') + hl(t.replace(/\s+/g, ' '), toks) + (a + 150 < x.text.length ? ' …' : ''); }
function searchText(toks, have){ // for the list under the search box
  const hs = textHits(toks), seen = new Set(have), out = [];
  for (const x of hs){ if (seen.has(x.pid)) continue; seen.add(x.pid); if (out.length < 3) out.push({name: P(x.pid).name, sub: `${x.what}: ${x.text.replace(/\s+/g, ' ').slice(0, 90)}`, icon: BOOK, open: () => goTo(x.pid)}); }
  if (hs.length > 3) out.push({name: `All ${hs.length.toLocaleString()} mentions of “${q.value.trim()}”`, sub: 'In notes, occupations, events and other text', icon: BOOK, open: (t => () => openBrowse('find', t))(q.value.trim())});
  return out;
}
function findPage(text){
  const toks = norm(text).split(/[\s,]+/).filter(Boolean), hs = textHits(toks);
  return `<h1>“${esc(text)}”</h1><p class="lead">${hs.length ? `${plural(hs.length, 'mention')} for ${plural(new Set(hs.map(x => x.pid)).size, 'person', 'people')}` : 'No mentions'} in notes, occupations, events and other text.</p>
    <div class="rows fx">${rowsHTML(hs, x => { const p = P(x.pid); return `<button class="row s-${p.sex}" data-go="${esc(p.id)}">${avatar(p, 'sm')}<span class="a"><b>${esc(p.name)}</b><small>${esc(lifespan(p) || 'no dates')}</small></span><span class="fx-t"><small>${esc(x.what)}</small>${snippet(x, toks)}</span></button>`; })}</div>`;
}

/* ---------- questions about people ---------- */
const ASK0 = {from: '', to: '', place: '', word: '', has: '', rel: '', miss: ''}, ask = {...ASK0}; let askD = null;
const RELS = {'': 'Any relation', anc: 'Ancestors of the home person', desc: 'Descendants of the home person', blood: 'Blood relatives of the home person', none: 'Not connected to the home person'};
const MISS = {'': 'Nothing in particular', born: 'A birth date', place: 'A birthplace', died: 'A death date', parents: 'Any parent', source: 'Any source', photo: 'A photo'};
// who has which kind of line in their own or their family's record
const tagIndex = () => memo('tags', () => {
  const m = new Map(), add = (t, pid) => (m.get(t) || m.set(t, new Set()).get(t)).add(pid);
  for (const [id, r] of rawIndex().by){ const who = D.people.has(id) ? [id] : D.families.has(id) ? [F(id).husb, F(id).wife].filter(Boolean) : []; if (!who.length) continue; const walk = k => { for (const w of who) add(k.tag, w); (k.kids || []).forEach(walk); }; (r.kids || []).forEach(walk); }
  return m;
});
const relatives = rel => memo(`rel:${rel}:${state.home}`, () => {
  const out = new Set(), flood = (start, next) => { const g = [...start]; g.forEach(x => out.add(x)); while (g.length) for (const id of next(g.pop())) if (!out.has(id)){ out.add(id); g.push(id); } }, kids = id => childrenOf(P(id)).map(c => c.id);
  if (rel === 'anc'){ for (const id of ancestorsDist(state.home).keys()) out.add(id); out.delete(state.home); }
  else if (rel === 'desc'){ flood([state.home], kids); out.delete(state.home); }
  else if (rel === 'blood'){ flood([state.home, ...ancestorsDist(state.home).keys()], kids); out.delete(state.home); }
  else { const inside = connected(state.home); for (const id of D.people.keys()) if (!inside.has(id)) out.add(id); }
  return out;
});
const asked = () => Object.keys(ask).filter(k => ask[k]).length;
function askFilter(){
  const a = +ask.from || -Infinity, b = +ask.to || Infinity, pl = norm(ask.place.trim()), w = norm(ask.word).split(/\s+/).filter(Boolean), rel = ask.rel && relatives(ask.rel), tag = ask.has && (tagIndex().get(ask.has) || new Set()), words = w.length && new Set(textHitsAny(w).map(x => x.pid));
  const placed = pl && new Set(allEvents().filter(x => x.e.place && norm(x.e.place).includes(pl)).flatMap(x => [x.pid, x.pid2]));
  const miss = {born: p => !birthOf(p), place: p => !p.birth?.place, died: p => !deathOf(p) && (p.deceased || (byYear(p) || 0) < new Date().getFullYear() - ALIVE_MAX), parents: p => !fatherOf(p) && !motherOf(p), source: p => !srcsOf(p).length, photo: p => !p.media.length}[ask.miss];
  return p => { if (ask.from || ask.to){ const y = byYear(p); if (!y || y < a || y > b) return false; } return (!rel || rel.has(p.id)) && (!tag || tag.has(p.id)) && (!words || words.has(p.id)) && (!placed || placed.has(p.id)) && (!miss || miss(p)); };
}
const textHitsAny = toks => textIndex().filter(x => toks.every(t => x.key.includes(t)));
function askHTML(){
  const opt = (o, v) => Object.entries(o).map(([k, l]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(l)}</option>`).join('');
  const tags = [...tagIndex()].filter(([t]) => (EV[t] && t !== 'EVEN' && t !== 'FACT') || ['ASSO', 'NOTE', 'OBJE', 'NICK', 'PEDI', '_MARNM'].includes(t) || t === ask.has).map(([t, s]) => [t, `${tagName(t)} (${s.size.toLocaleString()})`]).sort((a, b) => a[1].localeCompare(b[1]));
  return `<details class="ask"${asked() ? ' open' : ''}><summary>More filters</summary><div class="ask-g">
      <label>Born from<input data-ask="from" inputmode="numeric" maxlength="4" value="${esc(ask.from)}" placeholder="1800"></label><label>to<input data-ask="to" inputmode="numeric" maxlength="4" value="${esc(ask.to)}" placeholder="1850"></label>
      <label>Something happened in<input data-ask="place" value="${esc(ask.place)}" placeholder="Town, region or country"></label><label>Occupation, note or other text<input data-ask="word" value="${esc(ask.word)}" placeholder="farmer"></label>
      <label>Has<select data-ask="has"><option value="">Anything</option>${opt(Object.fromEntries(tags), ask.has)}</select></label><label>Is missing<select data-ask="miss">${opt(MISS, ask.miss)}</select></label><label class="wide">Relation<select data-ask="rel">${opt(RELS, ask.rel)}</select></label></div></details>
    <div class="ask-a"><button class="btn sm" data-found="show">Highlight in chart</button><button class="btn sm" data-found="csv">Save list as CSV</button><button class="btn sm" data-found="clear">Clear filters</button></div>`;
}
let found = [];
function csvBlob(rows){ const cell = v => { let t = String(v ?? ''); if (/^[=+\-@]/.test(t)) t = "'" + t; return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }; return new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n')], {type: 'text/csv'}); }
pageEl.addEventListener('input', e => { const k = e.target.dataset.ask; if (!k) return; ask[k] = e.target.value; drawPeople(); });
pageEl.addEventListener('click', async e => {
  if (e.target.closest('[data-tag],[data-missing]')) askD = D;
  const t = e.target.closest('[data-tag]'); if (t){ Object.assign(ask, ASK0, {has: t.dataset.tag}); listQ.people = listQ.only = ''; openBrowse('people'); return; }
  const m = e.target.closest('[data-missing]'); if (m){ Object.assign(ask, ASK0, {miss: m.dataset.missing}); listQ.people = listQ.only = ''; openBrowse('people'); return; }
  const b = e.target.closest('[data-found]'); if (!b) return;
  if (b.dataset.found === 'clear'){ Object.assign(ask, ASK0); listQ.people = listQ.only = ''; refreshPage(); return; }
  if (!found.length){ toast('No one matches'); return; }
  if (b.dataset.found === 'show'){
    const ids = found.map(p => p.id);
    lightUp(ids, `${plural(ids.length, 'person', 'people')} found`);
    return;
  }
  const rows = [['Name', 'Sex', 'Born', 'Birthplace', 'Died', 'Place of death', 'Occupation', 'Father', 'Mother', 'Record'], ...found.map(p => [p.name, p.sex, birthOf(p)?.text, p.birth?.place, deathOf(p)?.text, p.death?.place, p.events.filter(x => x.tag === 'OCCU').map(x => x.value).join('; '), fatherOf(p)?.name, motherOf(p)?.name, p.id.replace(/@/g, '')])];
  if (await download(csvBlob(rows), 'People.csv')) toast(`Saved ${plural(found.length, 'person', 'people')}`);
});

/* ---------- the file itself ---------- */
function filePage(){
  const {all} = rawIndex(), head = all.find(r => r.tag === 'HEAD') || {kids: []}, src = subNode(head, 'SOUR') || {value: '', kids: []}, subm = all.find(r => r.tag === 'SUBM'), ps = [...D.people.values()], n = ps.length || 1;
  const facts = [['Made with', [sub(src, 'NAME') || src.value, sub(src, 'VERS')].filter(Boolean).join(' ')], ['Saved on', [parseDate(sub(head, 'DATE'))?.text, sub(subNode(head, 'DATE') || {}, 'TIME')].filter(Boolean).join(', ')], ['Compiled by', subm && [sub(subm, 'NAME').replace(/\//g, ''), sub(subm, 'EMAIL') || sub(subm, 'EMAI')].filter(Boolean).join(', ')], ['GEDCOM version', sub(subNode(head, 'GEDC') || {}, 'VERS')], ['Text encoding', sub(head, 'CHAR')], ['Language', sub(head, 'LANG')], ['Copyright', sub(head, 'COPR')], ['Note', isPtr(sub(head, 'NOTE')) ? rawIndex().by.get(sub(head, 'NOTE'))?.value : sub(head, 'NOTE')]].filter(x => x[1]);
  const gone = p => p.deceased || (byYear(p) || 0) < new Date().getFullYear() - ALIVE_MAX, dead = ps.filter(gone), full = [['Birth date', ps, p => birthOf(p), 'born'], ['Birthplace', ps, p => p.birth?.place, 'place'], ['Death date', dead, p => deathOf(p), 'died'], ['At least one parent', ps, p => fatherOf(p) || motherOf(p), 'parents'], ['Sources', ps, p => srcsOf(p).length, 'source'], ['Photos', ps, p => p.media.length, 'photo']];
  const recs = countBy(all.map(r => ['HEAD', 'TRLR'].includes(r.tag) ? null : r.tag)), RN = {INDI: ['person', 'people'], FAM: ['family', 'families'], SOUR: ['source'], NOTE: ['shared note'], SNOTE: ['shared note'], OBJE: ['media file'], REPO: ['archive'], SUBM: ['submitter'], SUBN: ['submission'], _PLAC: ['place record'], _PLAC_DEFN: ['place record'], _LOC: ['place record']};
  const count = new Map(); for (const r of all) if (r.tag === 'INDI' || r.tag === 'FAM') for (const k of r.kids || []) count.set(k.tag, (count.get(k.tag) || 0) + 1);
  const known = t => SHOWN.INDI.has(t) || SHOWN.FAM.has(t), tags = [...count].sort((a, b) => b[1] - a[1]), row = ([t, c]) => `<button class="row" data-tag="${esc(t)}"><code>${esc(t)}</code><span class="a"><b>${esc(tagName(t))}</b></span><span class="b">${plural(c, 'line')}</span></button>`;
  const odd = tags.filter(x => !known(x[0]));
  return `<h1>${esc(state.fileName)}</h1><p class="lead">${recs.map(([t, c]) => plural(c, ...(RN[t] || [`${esc(tagName(t))} record`]))).join(', ')}.</p>
    <dl class="exd">${facts.map(([l, v]) => `<div><dt>${l}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    <div class="pa" style="margin:22px 0 0"><button class="btn" data-act="checks">Research checks</button><button class="btn" data-act="stats">Statistics</button><button class="btn" data-act="compare">Compare with another file…</button><button class="btn" data-act="share">Share safely…</button></div>
    <h2>How complete is it?</h2><p class="hint">Choose a line to see who is missing it.</p><div class="cmp">${full.map(([l, set, f, k]) => { const c = set.filter(f).length, v = set.length ? c / set.length : 0; return `<button data-missing="${k}"><span>${l}</span><i><u style="width:${(v * 100).toFixed(1)}%"></u></i><b>${v > 0 && v < .01 ? '<1' : v < 1 && v > .99 ? '>99' : Math.round(v * 100)}%</b><small>${(set.length - c).toLocaleString()} missing</small></button>`; }).join('')}</div>
    <div class="two even"><div><h2>What is recorded</h2><p class="hint">The lines in people’s and families’ records. Choose one to see who has it.</p><div class="rows">${tags.filter(x => known(x[0])).map(row).join('')}</div></div>
      <div><h2>Less common lines</h2><p class="hint">${odd.length ? 'Kindred does not use these in charts and stories. You find them on each profile under “In the file”.' : 'None. Everything in this file has a place in Kindred.'}</p><div class="rows">${odd.map(row).join('')}</div></div></div>`;
}

/* =====================================================================
   Compare two files — what a newer copy changed, or what a cousin's file adds
   ===================================================================== */
let cmp = null; // {A, B, name, pair: Map A id -> B id, back, diffs, only: {a, b}}
// run something as if another file were open; nothing drawn, nothing kept
function withData(d, fn){ const keep = [D, bookD, bookMemo]; D = d; try { return fn(); } finally { [D, bookD, bookMemo] = keep; } }
const flat = t => norm(String(t || '')).replace(/[\s,.;]+/g, ' ').trim();
function sumOf(p){ // everything the matching and the comparison need to know, read once
  const b = birthOf(p), d = deathOf(p), id = x => x && x.id, notes = p.notes.map(n => n.trim());
  return {id: p.id, p, name: p.name, life: lifespan(p), sex: p.sex, uid: p.uid, first: [...new Set(p.names.map(n => flat(n.given).split(' ')[0]).filter(Boolean))], given: flat(p.given), last: [...new Set(p.names.map(n => flat(n.surname)).filter(Boolean))], by: b?.y || null, dy: d?.y || null, bd: b && !b.qual && b.d ? b.sort : null, town: flat((p.birth?.place || '').split(',')[0]),
    fa: id(fatherOf(p)), mo: id(motherOf(p)), kids: childrenOf(p).map(id), mates: p.fams.map(f => ({id: spouseIn(F(f), p.id), evs: F(f).events})).filter(m => m.id || m.evs.length), notes, srcs: srcsOf(p), media: p.media.map(m => m.title || m.file.split(/[\\/]/).pop()), docs: docsOf(p).map(docName)};
}
const sameFirst = (a, b) => a.first.some(x => b.first.some(y => x === y || (Math.min(x.length, y.length) < 3 && x[0] === y[0]) || (Math.min(x.length, y.length) > 3 && (x.startsWith(y) || y.startsWith(x)))));
const yearsClash = (a, b) => (a.by && b.by && Math.abs(a.by - b.by) > 5) || (a.dy && b.dy && Math.abs(a.dy - b.dy) > 5) || (a.dy && b.by && a.dy < b.by - 1) || (b.dy && a.by && b.dy < a.by - 1);
const sexClash = (a, b) => a.sex !== 'U' && b.sex !== 'U' && a.sex !== b.sex;
function matchPeople(A, B){ // Maps id -> summary; only sure matches, the rest stays apart
  const pair = new Map(), back = new Map(), queue = [], join = (a, b) => { pair.set(a.id, b.id); back.set(b.id, a.id); queue.push([a, b]); };
  const free = (a, b) => a && b && !pair.has(a.id) && !back.has(b.id);
  const spread = () => { while (queue.length){ // relatives of matched people need less proof
    const [a, b] = queue.pop(), close = (x, y) => free(x, y) && !sexClash(x, y) && !yearsClash(x, y);
    for (const k of ['fa', 'mo']){ const x = A.get(a[k]), y = B.get(b[k]); if (close(x, y) && (sameFirst(x, y) || (x.by && y.by && Math.abs(x.by - y.by) <= 1 && x.last.some(l => y.last.includes(l))))) join(x, y); }
    for (const [xs, ys] of [[a.kids, b.kids], [a.mates.map(m => m.id), b.mates.map(m => m.id)]]) for (const i of xs){ const x = A.get(i); if (!x || pair.has(i)) continue; const c = ys.map(j => B.get(j)).filter(y => close(x, y) && sameFirst(x, y)).sort((y, z) => Math.abs((y.by || x.by) - x.by) - Math.abs((z.by || x.by) - x.by)); if (c.length === 1 || (c.length > 1 && x.by && c[0].by && Math.abs(c[0].by - x.by) < Math.abs((c[1].by || 1e9) - x.by))) join(x, c[0]); }
  } };
  const uids = new Map(), twice = new Set(); for (const b of B.values()) if (b.uid) uids.has(b.uid) ? twice.add(b.uid) : uids.set(b.uid, b);
  const seenUid = new Set(); for (const a of A.values()) if (a.uid){ if (seenUid.has(a.uid)) twice.add(a.uid); seenUid.add(a.uid); }
  for (const a of A.values()){ const b = a.uid && !twice.has(a.uid) && uids.get(a.uid); if (free(a, b) && !sexClash(a, b) && (sameFirst(a, b) || !yearsClash(a, b))) join(a, b); }
  // two copies of one file use the same record numbers for the same people
  let both = 0, agree = 0; for (const a of A.values()){ const b = B.get(a.id); if (b){ both++; if (sameFirst(a, b) && !yearsClash(a, b) && !sexClash(a, b)) agree++; } }
  const copies = both > 0 && agree / both > .7 && agree >= Math.min(A.size, B.size) * .4;
  if (copies) for (const a of A.values()){ const b = B.get(a.id); if (free(a, b) && ((sameFirst(a, b) && !sexClash(a, b)) || (a.by && a.by === b.by) || (a.given === b.given && a.last.join() === b.last.join()))) join(a, b); }
  spread();
  // otherwise names, dates, places and relatives have to agree, and nobody else may fit nearly as well
  const byName = new Map(); for (const b of B.values()) if (!back.has(b.id)) for (const l of b.last.length ? b.last : ['']) for (const f of b.first){ const k = f[0] + '|' + l; (byName.get(k) || byName.set(k, []).get(k)).push(b); }
  for (const M of [A, B]) for (const x of M.values()){ x.faN = M.get(x.fa)?.first[0]; x.moN = M.get(x.mo)?.first[0]; x.mateN = x.mates.map(m => M.get(m.id)?.first[0]).filter(Boolean); }
  const score = (a, b) => {
    if (yearsClash(a, b) || sexClash(a, b) || !sameFirst(a, b)) return 0;
    let s = a.given === b.given ? 2 : 1;
    if (a.by && b.by) s += a.by === b.by ? 3 : Math.abs(a.by - b.by) <= 2 ? 1 : -1; if (a.bd && b.bd) s += a.bd === b.bd ? 3 : -1; if (a.dy && b.dy) s += a.dy === b.dy ? 3 : Math.abs(a.dy - b.dy) <= 2 ? 1 : -1;
    if (a.town && a.town === b.town) s += 1; if (a.faN && b.faN) s += a.faN === b.faN ? 2 : -2; if (a.moN && b.moN) s += a.moN === b.moN ? 2 : -2;
    if (a.mateN.some(m => b.mateN.includes(m))) s += 2; return s; };
  const cand = [], top = new Map(), note = (id, s) => { const t = top.get(id); if (!t) top.set(id, [s, 0]); else if (s > t[0]){ t[1] = t[0]; t[0] = s; } else if (s > t[1]) t[1] = s; };
  for (const a of A.values()) if (!pair.has(a.id)){ const seen = new Set(); for (const l of a.last.length ? a.last : ['']) for (const f of a.first) for (const b of byName.get(f[0] + '|' + l) || []){ if (seen.has(b.id)) continue; seen.add(b.id); const s = score(a, b); if (s > 3){ if (s >= 7) cand.push({a, b, s}); note('a' + a.id, s); note('b' + b.id, s); } } }
  for (const {a, b, s} of cand.sort((x, y) => y.s - x.s)){ if (free(a, b) && s >= top.get('a' + a.id)[0] && s >= top.get('b' + b.id)[0] && s - top.get('a' + a.id)[1] >= 2 && s - top.get('b' + b.id)[1] >= 2){ join(a, b); spread(); } }
  return {pair, back, copies};
}
const evText = e => [e.value, e.date?.text, e.place, e.cause && `cause: ${e.cause}`, e.note].filter(Boolean).join(' · ');
function diffOf(a, b, m, A, B){
  const out = [], lists = (label, xs, ys, key = flat) => { // what is only on one side; one of each is a change
    const count = (l) => { const c = new Map(); for (const x of l) c.set(key(x), (c.get(key(x)) || 0) + 1); return c; }, cx = count(xs), cy = count(ys), l = [], r = [];
    for (const x of xs){ const k = key(x); if (cy.get(k)) cy.set(k, cy.get(k) - 1); else l.push(x); } for (const y of ys){ const k = key(y); if (cx.get(k)) cx.set(k, cx.get(k) - 1); else r.push(y); }
    for (let i = 0; i < Math.max(l.length, r.length); i++) out.push({f: label, a: l[i] || '', b: r[i] || ''});
  };
  if (a.p.name !== b.p.name && a.name.replace(/\s+/g, ' ') !== b.name.replace(/\s+/g, ' ')) out.push({f: 'Name', a: a.name, b: b.name});
  lists('Other name', a.p.names.map(n => n.full).filter(n => n && n !== a.name), b.p.names.map(n => n.full).filter(n => n && n !== b.name));
  if (a.sex !== b.sex) out.push({f: 'Sex', a: {M: 'Male', F: 'Female', U: 'Unknown'}[a.sex], b: {M: 'Male', F: 'Female', U: 'Unknown'}[b.sex]});
  const group = es => { const g = new Map(); for (const e of es) (g.get(e.label) || g.set(e.label, []).get(e.label)).push(evText(e) || 'yes'); return g; }, ga = group(a.p.events), gb = group(b.p.events);
  for (const l of new Set([...ga.keys(), ...gb.keys()])) lists(l, ga.get(l) || [], gb.get(l) || []);
  const nameA = id => A.get(id)?.name, nameB = id => B.get(id)?.name, who = {a: id => id ? m.pair.get(id) || 'a' + id : '', b: id => id || ''};
  for (const [k, l] of [['fa', 'Father'], ['mo', 'Mother']]) if (who.a(a[k]) !== who.b(b[k])) out.push({f: l, a: nameA(a[k]) || '', b: nameB(b[k]) || ''});
  const people = (l, xs, ys) => { const ys2 = new Set(ys), xs2 = new Set(xs.map(who.a)); for (const x of xs) if (!ys2.has(who.a(x))) out.push({f: l, a: nameA(x), b: ''}); for (const y of ys) if (!xs2.has(y)) out.push({f: l, a: '', b: nameB(y)}); };
  people('Partner', a.mates.map(x => x.id).filter(Boolean), b.mates.map(x => x.id).filter(Boolean)); people('Child', a.kids, b.kids);
  for (const x of a.mates){ const y = b.mates.find(y => (x.id || y.id) ? y.id && y.id === m.pair.get(x.id) : true); if (!y) continue; const fa = group(x.evs), fb = group(y.evs); for (const l of new Set([...fa.keys(), ...fb.keys()])) lists(`${l}${x.id ? ' with ' + nameA(x.id) : ''}`, fa.get(l) || [], fb.get(l) || []); }
  lists('Note', a.notes, b.notes); lists('Source', a.srcs, b.srcs); lists('Photo', a.media, b.media); lists('Document', a.docs, b.docs);
  return out;
}
// people found in only one file, as the branches they form, each with the person both files share
function branchesOf(M, isNew){
  const seen = new Set(), out = [], near = s => [[s.fa, 'child'], [s.mo, 'child'], ...s.kids.map(k => [k, 'parent']), ...s.mates.map(m => [m.id, 'partner'])].filter(x => x[0] && M.has(x[0]));
  for (const s of M.values()){
    if (!isNew(s.id) || seen.has(s.id)) continue;
    const ids = [s.id], at = []; seen.add(s.id);
    for (let i = 0; i < ids.length; i++) for (const [id, how] of near(M.get(ids[i]))){ if (!isNew(id)){ if (!at.some(x => x.id === id)) at.push({id, how, of: ids[i]}); } else if (!seen.has(id)){ seen.add(id); ids.push(id); } }
    out.push({ids: ids.sort((x, y) => (M.get(x).by || 9e9) - (M.get(y).by || 9e9)), at});
  }
  return out.sort((x, y) => !!y.at.length - !!x.at.length || y.ids.length - x.ids.length);
}
function compareWith(B, name){
  const sums = d => withData(d, () => new Map([...d.people.values()].map(p => [p.id, sumOf(p)]))), A = sums(D), Bs = sums(B), m = matchPeople(A, Bs), diffs = [];
  for (const [i, j] of m.pair){ const d = diffOf(A.get(i), Bs.get(j), m, A, Bs); if (d.length) diffs.push({id: i, b: j, d}); }
  diffs.sort((x, y) => A.get(x.id).name.localeCompare(A.get(y.id).name));
  cmp = {D, data: B, name, A, B: Bs, ...m, diffs, only: {a: branchesOf(A, id => !m.pair.has(id)), b: branchesOf(Bs, id => !m.back.has(id))}, n: {a: A.size - m.pair.size, b: Bs.size - m.pair.size}};
}
async function compareFile(file){
  if (!file || !D) return;
  busy(`Comparing with ${file.name}…`); await frame();
  try {
    const text = decode(await file.arrayBuffer()), B = buildData(parseTree(text));
    if (!B.people.size){ toast('No people found — is this a GEDCOM file?'); return; }
    compareWith(B, file.name); cmp.text = text; openCompare();
  } catch (e){ toast('Could not compare with this file: ' + e.message); }
  finally { busy(null); }
}
function openCompare(tab){
  if (!D) return; if (!cmp || cmp.D !== D){ $('#cmpIn').click(); return; }
  step(() => { state.page = {k: 'compare', tab: tab || (cmp.n.b ? 'b' : cmp.diffs.length ? 'diff' : cmp.n.a ? 'a' : 'b')}; });
  refreshPage(); // the same tab may now show another comparison
}
function compareHTML(tab){
  if (!cmp || cmp.D !== D) return pageFrame('Compare', '<div class="wrap body"><h1>No comparison open</h1><p class="lead">Choose a second GEDCOM file to compare with this one.</p><button class="btn primary" data-act="compare">Choose a file…</button></div>');
  const {A, B, n, diffs, only, name} = cmp, same = cmp.pair.size - diffs.length, tabs = {b: ['Only in the other file', n.b], diff: ['Different', diffs.length], a: ['Only in this file', n.a]};
  const all = !n.a && !n.b && !diffs.length;
  const link = id => D.people.has(id) ? plink(P(id)) : '';
  const facts = s => { const l = [...s.p.events.map(e => [e.label, evText(e)]), ...s.mates.flatMap(m => m.evs.map(e => [e.label + (m.id ? ` with ${B.get(m.id).name}` : ''), evText(e)])), ['Parents', [s.fa, s.mo].map(i => B.get(i)?.name).filter(Boolean).join(' and ')], ['Partners', s.mates.map(m => B.get(m.id)?.name).filter(Boolean).join(', ')], ['Children', s.kids.map(i => B.get(i).name).join(', ')], ...s.notes.map(t => ['Note', t]), ...s.srcs.map(t => ['Source', t])].filter(x => x[1]);
    return l.length ? `<dl class="exd">${l.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : '<p class="missing">Only the name is recorded.</p>'; };
  const branch = (o, side) => { // "12 people joined to Erik Lindqvist"
    const M = side === 'a' ? A : B, x = o.at[0], ys = yearsText(o.ids.map(i => M.get(i).by)), mine = x && (side === 'a' ? x.id : cmp.back.get(x.id)), w = {child: M.get(x?.of)?.sex === 'M' ? 'a son of' : M.get(x?.of)?.sex === 'F' ? 'a daughter of' : 'a child of', parent: M.get(x?.of)?.sex === 'M' ? 'the father of' : M.get(x?.of)?.sex === 'F' ? 'the mother of' : 'a parent of', partner: 'a partner of'}[x?.how];
    return `<h3 class="cx-h">${x ? o.ids.length === 1 ? `${cap(w.replace(/^(a|the) /, ''))} ${link(mine)}` : `${plural(o.ids.length, 'person', 'people')} joined through ${esc(M.get(x.of).name)}, ${w} ${link(mine)}` : `${plural(o.ids.length, 'person', 'people')} not connected to anyone in both files`}${ys ? ` <span>born ${ys}</span>` : ''}</h3>`; };
  const items = list => list.flatMap(o => [{o}, ...o.ids.map(id => ({id}))]);
  let body = '', note = '';
  if (all) body = '';
  else if (tab === 'b'){ note = 'Open a line to see what the other file knows.'; body = n.b ? rowsHTML(items(only.b), x => x.o ? branch(x.o, 'b') : `<details class="cx s-${B.get(x.id).sex}"><summary><b>${esc(B.get(x.id).name)}</b><span>${esc(B.get(x.id).life || 'no dates')}</span></summary>${facts(B.get(x.id))}</details>`) : '<p class="missing">Everyone in the other file is also in this one.</p>'; }
  else if (tab === 'a'){ found = only.a.flatMap(o => o.ids).map(P); note = 'People the other file does not have.'; body = n.a ? rowsHTML(items(only.a), x => x.o ? branch(x.o, 'a') : personRow(P(x.id))) : '<p class="missing">Everyone in this file is also in the other one.</p>'; }
  else { found = diffs.map(x => P(x.id)); note = 'The same people, recorded differently.'; body = diffs.length ? rowsHTML(diffs, x => `<details class="cx s-${A.get(x.id).sex}"><summary><b>${esc(A.get(x.id).name)}</b><span>${esc(A.get(x.id).life)}</span><em>${esc([...new Set(x.d.map(d => d.f))].slice(0, 4).join(', '))}</em></summary><table><thead><tr><th></th><th>This file</th><th>Other file</th></tr></thead><tbody>${x.d.map(d => `<tr><th>${esc(d.f)}</th><td>${esc(d.a) || '<span class="missing">–</span>'}</td><td>${esc(d.b) || '<span class="missing">–</span>'}</td></tr>`).join('')}</tbody></table><button class="btn sm" data-profile="${esc(x.id)}">Open profile</button></details>`) : '<p class="missing">Everyone in both files is recorded the same way.</p>'; }
  return `<nav class="pnav top"><div class="wrap"><div class="chips tabs">${all ? '<b class="pt">Compare</b>' : Object.entries(tabs).map(([t, [l, c]]) => `<button data-cmp="${t}" aria-current="${t === tab}">${l} <i>${c.toLocaleString()}</i></button>`).join('')}</div>${closeBtn()}</div></nav><div class="wrap body">
    <h1>${all ? 'No differences' : 'Two files compared'}</h1><p class="lead">This file is ${esc(state.fileName)}, the other is ${esc(name)}. ${cmp.pair.size ? `${plural(cmp.pair.size, 'person', 'people')} ${cmp.pair.size === 1 ? 'is' : 'are'} in both${all ? ', recorded the same way' : `, ${same.toLocaleString()} of them recorded the same way`}.` : 'They have nobody in common.'}</p>
    <p class="hint">${cmp.copies ? 'These look like two copies of one file, so people are matched by record number, then by name, dates and relatives.' : 'People are matched by name, dates, places and relatives. Uncertain matches are left apart, so someone may appear in both lists.'} Compared are names, sex, events, family, notes, sources, photos and documents. Neither file is changed.</p>
    <div class="pa cx-a">${!all && tab !== 'b' && (tab === 'a' ? n.a : diffs.length) ? '<button class="btn sm" data-found="show">Highlight in chart</button>' : ''}${all ? '' : '<button class="btn sm" data-cmpdo="csv">Save all differences as CSV</button>'}<button class="btn sm" data-cmpdo="swap">Open the other file</button><button class="btn sm" data-cmpdo="new">Compare with another file…</button></div>
    ${all ? '' : `<p class="hint">${note}</p><div class="rows">${body}</div>`}</div>`;
}
$('#cmpIn').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; compareFile(f); });
pageEl.addEventListener('click', async e => {
  const t = e.target.closest('[data-cmp]'), b = e.target.closest('[data-cmpdo]');
  if (t){ openCompare(t.dataset.cmp); return; } if (!b) return;
  if (b.dataset.cmpdo === 'new'){ $('#cmpIn').click(); return; }
  const {A, B, name, text, only, diffs} = cmp;
  if (b.dataset.cmpdo === 'swap'){ const was = {D, name: state.fileName, text: state.text}; if (await loadText(text, name)){ compareWith(was.D, was.name); cmp.text = was.text; toast(`${name} is open now. Your first file is the other one in the comparison.`); } return; }
  const rows = [['Where', 'Name', 'Life', 'What', 'This file', 'Other file']], who = (s, w) => rows.push([w, s.name, s.life, '', '', '']);
  for (const o of only.b) for (const i of o.ids) who(B.get(i), 'Only in the other file'); for (const x of diffs) for (const d of x.d) rows.push(['Different', A.get(x.id).name, A.get(x.id).life, d.f, d.a, d.b]); for (const o of only.a) for (const i of o.ids) who(A.get(i), 'Only in this file');
  if (await download(csvBlob(rows), 'Comparison.csv')) toast(`Saved ${plural(rows.length - 1, 'line')}`);
});

/* =====================================================================
   Places map — where everything happened, drawn without any map service
   ===================================================================== */
const WU = 4096, mercX = lon => (lon + 180) / 360 * WU, mercY = lat => { const s = Math.sin(clamp(lat, -84, 84) * Math.PI / 180); return (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * WU; };
let worldMemo = null;
function atlas(){ // outlines as paths, names as lookups; read on first use
  if (worldMemo) return worldMemo;
  const part = {}; let cur; for (const l of $('#atlas').textContent.split('\n')) if (l[0] === '#' && /^#[a-z]+$/.test(l)) cur = part[l.slice(1)] = []; else if (l) cur?.push(l);
  const trace = (str, o) => { let i = 0, x = 0, y = 0, first = true; const num = () => { let v = 0, sh = 0, b; do { b = str.charCodeAt(i++) - 63; v |= (b & 31) << sh; sh += 5; } while (b >= 32); return v & 1 ? ~(v >> 1) : v >> 1; };
    while (i < str.length){ x += num(); y += num(); const X = mercX(x / 100), Y = mercY(y / 100); first ? o.path.moveTo(X, Y) : o.path.lineTo(X, Y); first = false; if (X < o.x1) o.x1 = X; if (X > o.x2) o.x2 = X; if (Y < o.y1) o.y1 = Y; if (Y > o.y2) o.y2 = Y; } };
  const shape = l => { const o = {path: new Path2D(), x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity}; for (const r of l.split(' ')) trace(r, o); return o; };
  const by = new Map(), put = (n, o) => { const k = norm(n); (by.get(k) || by.set(k, []).get(k)).push(o); };
  const spot = (l, kind) => { const m = l.match(/^(\S+) (\S+) (\S+) (.*)$/), o = {kind, lat: +m[1], lon: +m[2], iso: m[3]}; let t = m[4];
    if (kind === 'city'){ const a = t.match(/^(\d+) (.*) @ (.*)$/); o.pop = +a[1]; t = a[2]; o.state = norm(a[3]); }
    if (kind === 'country'){ o.rank = parseInt(t); t = t.slice(t.indexOf(' ') + 1); }
    const ns = t.split('|'); o.name = ns[0]; o.x = mercX(o.lon); o.y = mercY(o.lat); for (const n of new Set(ns.map(norm))) put(n, o); return o; };
  return worldMemo = {land: part.land.map(shape), lakes: part.lakes.map(shape), borders: part.borders.map(shape), countries: part.countries.map(l => spot(l, 'country')), states: part.states.map(l => spot(l, 'state')), cities: part.cities.map(l => spot(l, 'city')), by};
}
// "N59.61", "-73.5", "59°36'35\"N" → degrees
function degrees(t, neg){
  const n = String(t).replace(/,/g, '.').match(/\d+(\.\d+)?/g); if (!n || n.length > 3) return null;
  const v = +n[0] + (+n[1] || 0) / 60 + (+n[2] || 0) / 3600; return new RegExp(`^\\s*-|[${neg}]`, 'i').test(t) ? -v : v;
}
// coordinates in the file: below a place, or in a record of its own that describes the place
const fileCoords = () => memo('coords', () => {
  const m = new Map(), {all} = rawIndex(), take = (name, map) => { const key = name && placeKey(name); if (!key || !map || m.has(key)) return; const lat = degrees(sub(map, 'LATI'), 'S'), lon = degrees(sub(map, 'LONG'), 'WO'); if (lat != null && lon != null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat || lon)) m.set(key, [lat, lon]); };
  const walk = n => { for (const k of n.kids || []){ if (k.tag === 'PLAC') take(k.value, subNode(k, 'MAP') || (isPtr(sub(k, '_LOC')) && subNode(rawIndex().by.get(sub(k, '_LOC').trim()) || {}, 'MAP'))); if (k.kids) walk(k); } };
  for (const r of all){ walk(r); if (r.tag === '_PLAC') take(r.value, subNode(r, 'MAP')); else if (r.tag === '_LOC') take(sub(r, 'NAME'), subNode(r, 'MAP')); else if (r.tag === '_PLAC_DEFN') take(sub(r, 'PLAC'), subNode(r, 'MAP')); }
  return m;
});
// what the built-in names know about a place: a region or country itself, or a larger town in it
function lookUp(parts){
  const {by} = atlas(), get = (s, kind, iso) => (by.get(norm(s)) || []).filter(o => o.kind === kind && (!iso || o.iso === iso)), last = parts[parts.length - 1], n = parts.length;
  const c = get(last, 'country')[0]; let st = null, at = -1;
  if (c) for (let i = n - 2; i >= 0 && !st; i--){ st = get(parts[i], 'state', c.iso)[0]; at = i; }
  else { st = get(last, 'state').filter(o => last.length > 2 || (o.iso === 'US' && last === last.toUpperCase() && last !== 'DE'))[0]; at = n - 1; }
  if (c && n === 1) return {o: c, area: true}; if (st && at === 0) return {o: st, area: true};
  let cs = get(parts[0], 'city'); const iso = c?.iso || st?.iso;
  if (iso){ cs = cs.filter(o => o.iso === iso); if (st && st.iso !== 'GB'){ cs = cs.filter(o => get(o.state, 'state', iso).includes(st)); } return cs.length === 1 ? {o: cs[0]} : null; }
  cs.sort((a, b) => b.pop - a.pop); return n === 1 && cs.length && cs[0].pop >= 300 && (!cs[1] || cs[0].pop >= cs[1].pop * 5) ? {o: cs[0]} : null; // a bare "Hamburg", but not a bare "Springfield"
}
// Google Maps for a place: its own coordinates, or the name of a known town; null if only the region is known. A plain link, nothing is loaded before the click
const gmapsURL = key => { const c = fileCoords().get(key), l = c ? null : lookUp(placeParts(key)); return c || (l && !l.area) ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(c ? c.join() : key) : null; };
const gmapsBtn = key => { const u = gmapsURL(key); return u ? `<a class="btn sm" href="${esc(u)}" target="_blank" rel="noopener noreferrer">Open in Google Maps</a>` : ''; };
// "Testdorf" and "Testdorf, St. Anna" with the same coordinates are one spot, under the shortest spelling. Names without a word in common stay apart, and so do a place and its own region
function sameSpots(keys, own){
  const at = new Map(), main = new Map(), words = k => { const ps = placeParts(k), w = s => norm(s).split(/[^\p{L}\p{N}]+/u).filter(x => x.length > 2); return {k, first: w(ps[0]), all: w(k).sort().join(' '), name: norm(ps[0])}; };
  const alike = (a, b) => !a.k.endsWith(', ' + b.k) && !b.k.endsWith(', ' + a.k) && (a.name === b.name || a.all === b.all || a.first.some(x => b.first.includes(x)));
  for (const o of keys.map(words).sort((a, b) => a.k.length - b.k.length)){ const c = own.get(o.k).join(), l = at.get(c) || at.set(c, []).get(c), g = l.find(g => g.every(x => !o.k.endsWith(', ' + x.k)) && g.some(x => alike(x, o))); if (g) g.push(o); else l.push([o]); main.set(o.k, (g || [o])[0].k); }
  return main;
}
// every place of the file → where it goes on the map; how: 'file' (its own coordinates), 'name' (a town known by name), 'area' (only the region or country is known)
const placeFix = () => memo('fix', () => {
  const idx = placeIndex(), own = fileCoords(), hit = new Map(), region = new Map(), fix = new Map(), lost = [], spots = new Map();
  for (const k of idx.keys()){ const c = own.get(k); if (c) hit.set(k, {lat: c[0], lon: c[1], how: 'file'}); else { const l = lookUp(placeParts(k)); if (l) hit.set(k, {lat: l.o.lat, lon: l.o.lon, how: l.area ? 'area' : 'name'}); } }
  const below = k => { const out = [], go = x => { for (const c of idx.get(x).kids){ const h = hit.get(c); if (h && h.how !== 'area') out.push(h); else go(c); } }; go(k); return out; };
  const areaOf = k => { if (region.has(k)) return region.get(k); let r = hit.get(k) || null; if (!r){ const b = below(k); if (b.length) r = {lat: b.reduce((s, x) => s + x.lat, 0) / b.length, lon: b.reduce((s, x) => s + x.lon, 0) / b.length}; } region.set(k, r); return r; };
  const used = new Set(allEvents().map(x => x.e.place && placeKey(x.e.place)).filter(Boolean)), same = sameSpots([...used].filter(k => own.has(k)), own);
  for (const k of used){
    let h = hit.get(k), at = k; if (!h){ if (idx.get(k).kids.size) h = areaOf(k); for (let u = idx.get(k).up; !h && u; u = idx.get(u).up){ h = areaOf(u); at = u; } if (h) h = {...h, how: 'area'}; }
    if (!h){ lost.push(k); continue; }
    at = same.get(at) ?? at; let s = spots.get(at); if (!s) spots.set(at, s = {key: at, name: idx.get(at).name, how: h.how, lat: h.lat, lon: h.lon, x: mercX(h.lon), y: mercY(h.lat), places: []});
    s.places.push(k); fix.set(k, s);
  }
  return {fix, lost, spots};
});
// each person's dated events in order, as stops on the map
const journeys = () => memo('journeys', () => {
  const {fix} = placeFix(), m = new Map(), add = (id, x, s) => (m.get(id) || m.set(id, []).get(id)).push({s, e: x.e, t: x.e.date?.sort ?? null, y: x.e.date?.y || null});
  for (const x of allEvents()){ const s = x.e.place && fix.get(placeKey(x.e.place)); if (!s) continue; add(x.pid, x, s); if (x.pid2) add(x.pid2, x, s); }
  for (const a of m.values()) a.sort((p, q) => (p.t ?? 9e9) - (q.t ?? 9e9)); return m;
});
const inside = (a, b) => a === b || (a.how === 'area' && b.key.endsWith(', ' + a.key)) || (b.how === 'area' && a.key.endsWith(', ' + b.key));

const mp = {D: null, key: undefined, cam: {x: WU / 2, y: WU / 3, k: .3}, sel: null, hover: null, yr: null, items: [], moves: [], cl: [], raf: 0, fly: 0, on: false, lit: 0, pin: 0, litSpot: null}, MAP_MIN = .05, MAP_MAX = 60, MAP_SPAN = 15;
const mapOn = () => state.page?.k === 'browse' && state.page.tab === 'map';
const mapPerson = key => key?.startsWith('p:') && D.people.has(key.slice(2)) ? key.slice(2) : null;
const mapBranchBtn = () => `<button class="tog" data-mapdo="branches" aria-pressed="${!!prefs.mapBranches}" title="Colour each circle by the branches of the tree its people belong to">Branches</button>`;
const mapLegend = () => `<span class="mapleg" id="mapLeg"${prefs.mapBranches ? '' : ' hidden'}>${branchInfo().map(b => `<button data-lit="${b.i}" aria-pressed="${mp.pin === b.i}" style="--c:var(--b${b.i})" title="Show only this branch; click to keep it"><i></i>${esc(b.name)}</button>`).join('')}<span style="--c:var(--muted)"><i></i>not by blood</span></span>`;
const mapNamesBtn = () => `<button class="tog" data-mapdo="names" aria-pressed="${prefs.mapNames !== false}" title="Names of places and towns (N). Zoomed out, only the main ones are named">Names</button>`;
const mapZoomHTML = () => `<div class="ctl ctl-zoom">${[['in', 'Zoom in (+)', '<path d="M6 12h12M12 6v12"/>'], ['out', 'Zoom out (−)', '<path d="M6 12h12"/>'], ['fit', 'Show all (F)', '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'], ['png', 'Save as image', '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>']].map(([a, t, p]) => `<button data-mapdo="${a}" title="${t}" aria-label="${t}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">${p}</svg></button>`).join('')}</div>`;
function mapHTML(key){
  if (state.page.film) return filmMapHTML();
  const pid = mapPerson(key), {spots} = placeFix(), lost = lostHere(), ys = minMax(allEvents().filter(x => x.e.place).map(x => x.e.date?.y));
  if (!spots.size) return `<div class="wrap body"><h1>Map</h1><p class="lead">${lost.length ? 'None of the places in this file could be placed.' : 'No places are recorded in this file.'}</p><p class="hint">${lost.length ? 'Kindred uses the coordinates in the file and knows countries and larger towns by name. Places written as “Town, Region, Country” work best.' : ''}</p></div>`;
  return `<div class="mapbox"><div class="mapfld"><canvas id="mapCv" tabindex="0" role="img" aria-label="Map of the places in this file. The Places tab lists them."></canvas>
    <div class="ctl mapbar"><button data-navback aria-label="Back">${BACK_IC}</button><i></i>${pid ? `<b title="Everywhere recorded in this life, in order">${esc(P(pid).name)}</b><button class="tog" data-tab="map">Family map</button>${mapNamesBtn()}` : `<b title="The map counts from ${esc(P(hub()).name)}${state.page.wide ? '' : ': ancestors and descendants'}">${esc(P(hub()).name)}</b>${hubBtn('tog')}<button class="tog" data-kinwide aria-pressed="${!!state.page.wide}" title="Also count brothers and sisters, cousins, partners and their families">Indirectly related</button>
    <button class="tog" data-mapdo="moves" aria-pressed="${prefs.mapMoves !== false}" title="Lines from one place to the next in each life">Moves</button><button class="tog" data-mapdo="film" title="Watch the ancestors move, generation by generation, until they meet">Film</button>${mapNamesBtn()}${mapBranchBtn()}${ys && ys[1] > ys[0] ? `<label class="mapyr"><input type="range" id="mapYr" min="${ys[0]}" max="${ys[1]}" step="1" value="${mp.yr ?? ys[1]}" aria-label="Year"><output id="mapYrT"></output></label><button class="tog" data-mapdo="all" id="mapAll">All years</button>` : ''}`}</div>
    ${mapZoomHTML()}
    <div class="mapnote"><b id="mapSay" role="status" hidden></b>${mapLegend()}<div>Hollow circles: only the region or country is known. Borders as they are today. Map: Natural Earth${!pid && placeFix().lost.length ? ` · <button class="link" data-mapdo="lost"${lost.length ? '' : ' style="visibility:hidden"'}>${plural(lost.length, 'place')} not on the map</button>` : ''}</div></div><aside class="mapcard" id="mapCard" hidden></aside></div></div>`;
}
function mountMap(){ // after the page was drawn
  if (mp.D !== D) mp.pin = 0; if (state.page.film){ mountMigration(); return; } mig.on = false;
  const cv = $('#mapCv'), key = state.page.key ?? null, fresh = mp.D !== D || mp.key !== key; if (!cv){ mp.D = null; return; }
  if (mp.D !== D){ mp.yr = null; const r = $('#mapYr'); if (r) r.value = r.max; }
  if (fresh){ mp.sel = mp.hover = null; } mp.D = D; mp.key = key; mp.ro?.disconnect(); mp.ro = new ResizeObserver(() => { mapSoon(); }); mp.ro.observe(cv);
  mapPick();
  if (fresh){
    const old = viewMem.map, at = key?.startsWith('l:') && key.slice(2), its = at ? mp.items.filter(i => i.s.key === at || i.s.key.endsWith(', ' + at) || i.s.places.includes(at) || (i.s.how === 'file' && i.s.places.some(k => k.endsWith(', ' + at)))) : mp.items;
    if (at && its.length === 1) mp.sel = {items: its}; showCard();
    if (key == null && old) mp.cam = {...old}; else mapFit(its.length ? its : mp.items, 0);
  } else showCard();
  drawMap();
}
function mapPick(){ // who and what is shown, before anything is grouped
  const pid = mapPerson(mp.key), js = journeys(), who = pid ? null : kinScope(), at = mp.key?.startsWith('l:') && mp.key.slice(2), atHere = st => [st.s.key, ...st.s.places].some(k => k === at || k.endsWith(', ' + at)), yr = pid ? null : mp.yr, by = new Map(), mv = new Map(), hit = y => yr == null || (y && Math.abs(y - yr) <= MAP_SPAN);
  for (const [id, stops] of pid ? [[pid, js.get(pid) || []]] : js){
    const inn = !who || who.has(id); if (!inn && !at) continue;
    let last = null;
    for (const st of inn ? stops : stops.filter(atHere)){ // asked about one place, the map shows everyone from there
      if (hit(st.y)){ let i = by.get(st.s); if (!i) by.set(st.s, i = {s: st.s, pids: new Map()}); (i.pids.get(id) || i.pids.set(id, []).get(id)).push(st); }
      if (st.t == null) continue;
      if (last && !inside(last.s, st.s) && hit(st.y)){ let a = mv.get(last.s); if (!a) mv.set(last.s, a = new Map()); a.set(st.s, (a.get(st.s) || 0) + 1); }
      if (!last || !inside(last.s, st.s) || last.s.how === 'area') last = st;
    }
  }
  mp.items = [...by.values()].sort((a, b) => b.pids.size - a.pids.size); mp.moves = [...mv].flatMap(([a, m]) => [...m].map(([b, n]) => ({a, b, n}))).sort((x, y) => y.n - x.n); mp.ck = null;
  const keys = mp.sel && new Set(mp.sel.items.map(i => i.s)); if (keys){ const its = mp.items.filter(i => keys.has(i.s)); mp.sel = its.length ? {items: its} : null; }
  const o = $('#mapYrT'); if (o){ o.textContent = yr == null ? 'All years' : `${yr - MAP_SPAN}–${yr + MAP_SPAN}`; $('#mapAll').hidden = yr == null; }
}
const spotR = n => 4 + 2.2 * Math.log2(n + 1);
const regionsOf = s => s.ups ??= (ps => ps.slice(s.how === 'area' ? 0 : 1, -1).map((_, i) => ps.slice(i + (s.how === 'area' ? 0 : 1)).join(', ')))(placeParts(s.key)); // a place's regions, smallest first, without the country
function groupName(g, whole){ // the region they share if all of it is here, or else the largest place
  const its = g.items, first = its.find(i => i.s.how !== 'area') || its[0]; if (its.length === 1) return (first.s.how === 'area' ? 'Somewhere in ' : '') + first.s.name;
  const r = regionsOf(its[0].s).find(r => whole.get(r) === g && its.every(i => regionsOf(i.s).includes(r))); return r ? placeParts(r)[0] : `${first.s.name} +${its.length - 1}`;
}
function mapJoin(out){ // circles grow as they take in others: join them until none overlap, the larger one stays where it is
  const cell = 80; for (let again = true; again;){
    again = false; const grid = new Map(), keep = []; for (const g of out) g.r = spotR(g.pids.size); out.sort((a, b) => b.pids.size - a.pids.size);
    for (const g of out){
      const gx = Math.floor(g.X / cell), gy = Math.floor(g.Y / cell); let to = null;
      for (let dx = -1; dx < 2 && !to; dx++) for (let dy = -1; dy < 2 && !to; dy++) to = grid.get((gx + dx) * 1e6 + gy + dy)?.find(c => Math.hypot(c.X - g.X, c.Y - g.Y) < c.r + g.r + 3);
      if (to){ to.items.push(...g.items); for (const id of g.pids) to.pids.add(id); to.r = spotR(to.pids.size); again = true; }
      else { keep.push(g); const c = gx * 1e6 + gy; (grid.get(c) || grid.set(c, []).get(c)).push(g); }
    }
    out.splice(0, out.length, ...keep);
  }
}
const mapShort = q => q.name.replace(/ \+\d+$/, '').replace(/\s*\(.*?\)/g, '').split(' / ')[0].trim() || q.name; // on the map; pointing at it shows the full name
function mapGroups(k){ // places too close to tell apart become one circle
  if (mp.ck === k) return mp.cl;
  const cell = 60, grid = new Map(), out = [], of = new Map();
  for (const i of mp.items){
    const X = i.s.x * k, Y = i.s.y * k, r = spotR(i.pids.size), gx = Math.floor(X / cell), gy = Math.floor(Y / cell); let g = null;
    for (let dx = -1; dx < 2 && !g; dx++) for (let dy = -1; dy < 2 && !g; dy++) for (const c of grid.get((gx + dx) * 1e6 + gy + dy) || []) if (Math.hypot(c.X - X, c.Y - Y) < (c.r + r) * .62){ g = c; break; }
    if (g){ g.items.push(i); for (const id of i.pids.keys()) g.pids.add(id); }
    else { g = {X, Y, r, x: i.s.x, y: i.s.y, items: [i], pids: new Set(i.pids.keys())}; out.push(g); const c = gx * 1e6 + gy; (grid.get(c) || grid.set(c, []).get(c)).push(g); }
    of.set(i.s, g);
  }
  mapJoin(out); for (const g of out){ g.items.sort((a, b) => b.pids.size - a.pids.size); for (const i of g.items) of.set(i.s, g); }
  const whole = new Map(); for (const g of out) for (const i of g.items) for (const r of regionsOf(i.s)) whole.set(r, whole.has(r) && whole.get(r) !== g ? null : g);
  for (const g of out){ g.r = spotR(g.pids.size); g.name = groupName(g, whole); }
  mp.ck = k; mp.of = of; return mp.cl = out.sort((a, b) => b.pids.size - a.pids.size);
}
// how a branch came down to the home person: from where each ancestor was born to where their child was. Someone without a place is passed over
const descents = () => { const from = hub(); if (descentMemo?.D === D && descentMemo.from === from) return descentMemo.by;
  const js = journeys(), at = id => { const l = js.get(id); return l && (l.find(x => x.e.tag === 'BIRT' || x.e.tag === 'CHR' || x.e.tag === 'BAPM') || l[0]).s; }, by = [0, 1, 2, 3, 4].map(() => new Map());
  for (const s of homeSlots().gens.slice(1).flat()){ const a = at(s.pid); if (!a) continue; let c = s.kid; while (c && !at(c.pid)) c = c.kid; if (!c) continue; const b = at(c.pid); if (!inside(a, b)) for (const i of s.g > 1 ? [branchOf(s)] : s.n === 2 ? [1, 2] : [3, 4]) by[i].set(s.pid + '\n' + c.pid, [a, b]); }
  descentMemo = {D, from, by: by.map(m => [...m.values()])}; return descentMemo.by; };
let descentMemo = null;
function descentLines(i){ // the same between the circles of this zoom
  const t = new Map(); for (const [a, b] of descents()[i]){ const p = mp.of.get(a), q = mp.of.get(b); if (!p || !q || p === q) continue; let m = t.get(p); if (!m) t.set(p, m = new Map()); m.set(q, (m.get(q) || 0) + 1); }
  return [...t].flatMap(([a, m]) => [...m].map(([b, n]) => ({a, b, n}))).sort((x, y) => x.n - y.n).slice(-90);
}
function mapLit(i, spot = null){ // a branch pointed at, or a place in the list: map, card and legend answer together
  const hov = spot && mp.of?.get(spot) || null; if (mp.lit === i && mp.litSpot === spot) return; mp.lit = i; mp.litSpot = spot; mp.hover = hov; litCard(); mapSoon();
}
function litCard(){
  const i = mp.lit || mp.pin, card = $('#mapCard'), say = $('#mapSay'); if (!card || !say) return; const b = i && branchInfo()[i - 1], its = mp.sel?.items || [], one = its.length > 1 && its.find(x => x.s === mp.litSpot), sel = new Map(its.map(x => [x.s.key, x]));
  card.classList.toggle('lit', !!i); card.style.setProperty('--c', i ? `var(--b${i})` : ''); say.hidden = !i;
  for (const x of card.querySelectorAll('[data-mapsel]')){ const ids = sel.get(x.dataset.mapsel)?.pids; if (!ids) continue; const n = i ? ofBranch(ids.keys(), i).length : ids.size; x.lastElementChild.textContent = n.toLocaleString(); x.classList.toggle('off', !n); }
  for (const x of card.querySelectorAll('.mapl [data-go]')) x.classList.toggle('off', !!i && !(branchBits(x.dataset.go) & 1 << i - 1));
  const all = one ? [...one.pids.keys()] : [...new Set(its.flatMap(x => [...x.pids.keys()]))]; // the bars tell about one place while it is pointed at
  for (const x of card.querySelectorAll('.brs [data-branch]')){ const n = ofBranch(all, +x.dataset.branch).length; x.querySelector('span').textContent = n.toLocaleString(); x.style.setProperty('--w', (n / all.length * 100).toFixed(1) + '%'); x.classList.toggle('on', +x.dataset.branch === i); x.classList.toggle('off', !n); }
  for (const x of document.querySelectorAll('#mapLeg [data-lit]')) x.setAttribute('aria-pressed', mp.pin === +x.dataset.lit);
  if (!i) return; const here = mp.items.map(x => [x, ofBranch(x.pids.keys(), i)]).filter(x => x[1].length), who = new Set(here.flatMap(x => x[1])), ys = yearsText(here.flatMap(([x, l]) => l.flatMap(id => x.pids.get(id).map(e => e.y))));
  say.style.setProperty('--c', `var(--b${i})`); say.innerHTML = `<i></i>${esc(b.name)}’s branch: ${plural(who.size, 'person', 'people')} in ${plural(here.length, 'place')}${ys ? `, ${ys}` : ''}${mp.pin && i === mp.pin ? ` <button class="link" data-branchstats="${i}">Statistics</button> <button class="link" data-unpin>Show all</button>` : ''}`;
}
{
  const over = t => { if (!mapOn()) return; const b = t.closest?.('#mapCard [data-branch],#mapLeg [data-lit]'), p = t.closest?.('#mapCard [data-mapsel]'); mapLit(b ? +(b.dataset.lit || b.dataset.branch) || 0 : 0, p ? mp.items.find(x => x.s.key === p.dataset.mapsel)?.s || null : null); };
  pageEl.addEventListener('pointerover', e => { if (e.pointerType === 'mouse' && e.target.id !== 'mapCv') over(e.target); else if (mp.lit || mp.litSpot) mapLit(0); });
  pageEl.addEventListener('pointerleave', () => { if (mapOn()) mapLit(0); });
  pageEl.addEventListener('focusin', e => { if (e.target.matches?.(':focus-visible')) over(e.target); }); pageEl.addEventListener('focusout', () => { if (mapOn()) mapLit(0); });
  pageEl.addEventListener('click', e => { const st = e.target.closest('[data-branchstats]'); if (st){ showStats(st.dataset.branchstats); return; } if (e.target.closest('[data-unpin]')){ mp.pin = mp.lit = 0; litCard(); mapSoon(); return; } const b = e.target.closest('#mapLeg [data-lit]'); if (!b) return; mp.pin = mp.pin === +b.dataset.lit ? 0 : +b.dataset.lit; mp.lit = 0; litCard(); mapSoon(); });
}
function mapLines(){ // the busiest moves between circles, worked out once per zoom
  if (mp.lines?.cl === mp.cl) return mp.lines.l;
  const pairs = new Map(); for (const m of mp.moves){ const a = mp.of.get(m.a), b = mp.of.get(m.b); if (!a || !b || a === b) continue; let t = pairs.get(a); if (!t) pairs.set(a, t = new Map()); t.set(b, (t.get(b) || 0) + m.n); }
  const l = [...pairs].flatMap(([a, m]) => [...m].map(([b, n]) => ({a, b, n}))).sort((p, q) => q.n - p.n).slice(0, 90).reverse(); mp.lines = {cl: mp.cl, l}; return l;
}
const mapSoon = () => { if (!mp.raf) mp.raf = requestAnimationFrame(() => { mp.raf = 0; if (mapOn()) drawMap(); }); };
function drawMap(){
  const cv = $('#mapCv'); if (!cv || !cv.clientWidth) return; const r = Math.min(devicePixelRatio || 1, 3), [W, H] = onPixels(cv, r), w = W / r, h = H / r;
  if (cv.width !== W || cv.height !== H){ cv.width = W; cv.height = H; }
  paintMap(cv.getContext('2d'), w, h, r); if (mp.key == null && !state.page.film){ viewMem.map = {...mp.cam}; rememberSoon(); }
}
const dotMemo = new Map();
function dotImage(rad, r, fill, ring){
  const key = [rad, r, fill, ring].join(); let c = dotMemo.get(key); if (c) return c; if (dotMemo.size > 60) dotMemo.clear();
  c = document.createElement('canvas'); c.width = c.height = Math.ceil((rad + 2) * 2 * r); const g = c.getContext('2d'); g.scale(r, r); g.beginPath(); g.arc(c.width / 2 / r, c.width / 2 / r, rad, 0, 7); g.fillStyle = fill; g.fill(); g.lineWidth = 1.6; g.strokeStyle = ring; g.stroke(); dotMemo.set(key, c); return c;
}
function paintMap(g, w, h, r){
  const W = atlas(), c = mp.cam, night = !!state.page?.film; c.k = clamp(c.k, MAP_MIN, MAP_MAX); c.x = clamp(c.x, 0, WU); c.y = clamp(c.y, WU * .1, WU * .8);
  const k = c.k, x0 = c.x - w / 2 / k, y0 = c.y - h / 2 / k, x1 = x0 + w / k, y1 = y0 + h / k, vis = o => o.x2 > x0 && o.x1 < x1 && o.y2 > y0 && o.y1 < y1, X = x => (x - x0) * k, Y = y => (y - y0) * k;
  const sea = night ? '#0a1119' : rc('color-mix(in oklab,var(--m) 14%,var(--bg))'), edge = night ? '#2b3b47' : rc('color-mix(in oklab,var(--line) 75%,transparent)'), ink = rc('var(--ink)'), muted = rc('var(--muted)'), halo = night ? '#16212b' : rc('var(--card)'), dot = rc('var(--brand-ink)'), acc = rc('var(--accent)');
  g.setTransform(r, 0, 0, r, 0, 0); g.globalAlpha = 1; g.fillStyle = sea; g.fillRect(0, 0, w, h);
  g.setTransform(r * k, 0, 0, r * k, -x0 * k * r, -y0 * k * r); g.lineJoin = 'round'; g.lineWidth = .8 / k; g.strokeStyle = edge;
  g.fillStyle = halo; for (const o of W.land) if (vis(o)){ g.fill(o.path, 'evenodd'); g.stroke(o.path); }
  g.fillStyle = sea; for (const o of W.lakes) if (vis(o) && (o.x2 - o.x1) * k > 3){ g.fill(o.path, 'evenodd'); g.stroke(o.path); }
  for (const o of W.borders) if (vis(o)) g.stroke(o.path);
  g.setTransform(r, 0, 0, r, 0, 0);
  if (night){ paintMigration(g, X, Y, w, h, k); return; }
  const groups = mapGroups(k), taken = new Map(), cells = (b, f) => { for (let i = b[0] >> 6; i <= b[2] >> 6; i++) for (let j = b[1] >> 6; j <= b[3] >> 6; j++) if (f(i * 1e4 + j)) return true; return false; }, take = b => cells(b, c => { const t = taken.get(c); t ? t.push(b) : taken.set(c, [b]); }), sel = mp.sel && new Set(mp.sel.items), here = groups.filter(q => { const x = X(q.x), y = Y(q.y); return x > -40 && x < w + 40 && y > -40 && y < h + 40; });
  const pid1 = mapPerson(mp.key), lit = mp.lit || mp.pin, tone = lit && rc(`var(--b${lit})`), part = q => (q.bits ??= (l => [1, 2, 3, 4, 0].map(i => ofBranch(l, i).length))([...q.pids]))[lit - 1];
  if (prefs.mapMoves !== false || pid1 || lit){
    const l = lit ? descentLines(lit) : mapLines(), chosen = q => sel && q.items.some(i => sel.has(i));
    g.strokeStyle = g.fillStyle = lit ? tone : acc; g.lineCap = 'round';
    for (const {a, b, n} of l){
      const ax = X(a.x), ay = Y(a.y), bx = X(b.x), by = Y(b.y), d = Math.hypot(bx - ax, by - ay); if (d < a.r + b.r + 6 || Math.max(ax, bx) < 0 || Math.min(ax, bx) > w || Math.max(ay, by) < -d * .2 || Math.min(ay, by) > h + d * .2) continue;
      const cx = (ax + bx) / 2 + (by - ay) * .16, cy = (ay + by) / 2 - (bx - ax) * .16, t = 1 - (b.r + 3) / d, q = (p0, p1, p2, t) => (1 - t) * (1 - t) * p0 + 2 * t * (1 - t) * p1 + t * t * p2, ex = q(ax, cx, bx, t), ey = q(ay, cy, by, t), an = Math.atan2(ey - q(ay, cy, by, t - .04), ex - q(ax, cx, bx, t - .04)), lw = Math.min((pid1 || lit ? 2.2 : 1) + Math.log2(n) * .7, 6);
      g.globalAlpha = lit ? clamp(.5 + n / 12, .5, .95) : sel ? chosen(a) || chosen(b) ? .9 : .12 : pid1 ? .85 : clamp(.25 + n / 30, .3, .75); g.lineWidth = lw; g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo(cx, cy, ex, ey); g.stroke();
      const s = 5 + lw * 1.4; g.beginPath(); g.moveTo(ex + Math.cos(an) * 2, ey + Math.sin(an) * 2); g.lineTo(ex - s * Math.cos(an - .45), ey - s * Math.sin(an - .45)); g.lineTo(ex - s * Math.cos(an + .45), ey - s * Math.sin(an + .45)); g.fill();
    }
  }
  const cols = prefs.mapBranches && [...[1, 2, 3, 4].map(i => rc(`var(--b${i})`)), muted];
  for (const q of here.slice().reverse()){
    const x = X(q.x), y = Y(q.y), area = q.items.every(i => i.s.how === 'area'), on = sel && q.items.some(i => sel.has(i)); q.sx = x; q.sy = y;
    if (lit){ // one branch only: how much of each circle it is, the rest a shadow
      const n = part(q), rn = Math.min(spotR(n), q.r); g.globalAlpha = n ? .22 : .12; g.beginPath(); g.arc(x, y, q.r, 0, 7); g.fillStyle = n ? tone : muted; g.fill();
      if (n){ g.globalAlpha = 1; g.beginPath(); g.arc(x, y, rn, 0, 7); g.fillStyle = area ? halo : tone; g.fill(); g.lineWidth = 1.6; g.strokeStyle = area ? tone : halo; if (area) g.setLineDash([3, 3]); g.stroke(); g.setLineDash([]); if (rn > 9){ g.font = '600 11px Figtree,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = area ? ink : '#fff'; g.fillText(n.toLocaleString(), x, y + .5); } }
      if (q === mp.hover){ g.globalAlpha = 1; g.lineWidth = 2.5; g.strokeStyle = acc; g.beginPath(); g.arc(x, y, q.r + 1.5, 0, 7); g.stroke(); } if (n) take([x - q.r, y - q.r, x + q.r, y + q.r]); continue;
    }
    if (cols){ // a ring, shared out among the branches
      const n = q.bits ??= (l => [1, 2, 3, 4, 0].map(i => ofBranch(l, i).length))([...q.pids]), sum = n.reduce((a, b) => a + b, 0), wd = q.r > 11 ? 5 : q.r * .6; let a = -Math.PI / 2; g.globalAlpha = sel && !on ? .45 : 1; g.beginPath(); g.arc(x, y, q.r + (on || q === mp.hover ? 2 : .8), 0, 7); g.fillStyle = on ? acc : halo; g.fill(); g.beginPath(); g.arc(x, y, q.r, 0, 7); g.fillStyle = halo; g.fill(); g.lineWidth = wd; g.lineCap = 'butt';
      n.forEach((c, i) => { if (!c) return; const b = a + c / sum * 2 * Math.PI; g.beginPath(); g.arc(x, y, q.r - wd / 2, a, b); g.strokeStyle = cols[i]; g.stroke(); a = b; });
      if (q.r > 11){ g.font = '600 11px Figtree,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ink; g.fillText(q.pids.size.toLocaleString(), x, y + .5); } take([x - q.r, y - q.r, x + q.r, y + q.r]); continue;
    }
    if (q.r <= 11 && !area && !on && q !== mp.hover){ const im = dotImage(q.r, r, dot, halo), n = im.width / r; g.globalAlpha = sel ? .45 : .88; g.drawImage(im, x - n / 2, y - n / 2, n, n); take([x - q.r, y - q.r, x + q.r, y + q.r]); continue; } // stamping is much faster than drawing
    g.globalAlpha = sel && !on ? .45 : area ? .95 : .88; g.beginPath(); g.arc(x, y, q.r, 0, 7); g.fillStyle = area ? halo : dot; g.fill(); g.lineWidth = on || q === mp.hover ? 3 : 1.6; g.strokeStyle = on ? acc : area ? dot : halo; if (area) g.setLineDash([3, 3]); g.stroke(); g.setLineDash([]); take([x - q.r, y - q.r, x + q.r, y + q.r]);
    if (q.r > 11){ g.globalAlpha = 1; g.font = '600 11px Figtree,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = area ? ink : halo; g.fillText(q.pids.size.toLocaleString(), x, y + .5); }
  }
  // names: places of the family first, then countries and towns to find one's way
  const free = b => !cells(b, c => taken.get(c)?.some(t => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1])), text = (t, x, y, font, col, al, spots, force, ok) => { g.font = font; const tw = g.measureText(t).width; for (const [dx, dy] of spots){ const lx = x + dx - (dx < 0 ? tw : dx ? 0 : tw / 2), b = [lx - 2, y + dy - 8, lx + tw + 2, y + dy + 8]; if (!force && (!free(b) || b[0] < 0 || b[2] > w)) continue; if (ok && !ok(b)) continue; take(b); g.textAlign = 'left'; g.textBaseline = 'middle'; g.globalAlpha = al; g.lineWidth = 3.5; g.strokeStyle = halo; g.strokeText(t, lx, y + dy); g.fillStyle = col; g.fillText(t, lx, y + dy); return true; } };
  const pid = pid1, own = q => { const c = q.own ??= []; return c[lit] ??= q.items.length < 2 ? q.name : q.items.map(i => [ofBranch(i.pids.keys(), lit).length, i.s]).reduce((a, b) => b[0] > a[0] ? b : a)[1].name; }, // the place that counts most for the branch shown
    lab = (q, n = lit ? own(q) : q.name) => { return n + (pid ? ' ' + yearsText(q.items.flatMap(i => i.pids.get(pid) || []).map(e => e.y)) : ''); }, around = q => [[q.r + 5, 0], [-q.r - 5, 0], [0, q.r + 11], [0, -q.r - 11]];
  if (mp.hover && here.includes(mp.hover)) text(`${lab(mp.hover)} · ${lit ? `${part(mp.hover).toLocaleString()} of ` : ''}${plural(mp.hover.pids.size, 'person', 'people')}`, mp.hover.sx, mp.hover.sy, '600 13.5px Figtree,sans-serif', ink, 1, around(mp.hover), true);
  // the further out, the more room each name needs, so only the places with the most people keep theirs
  const names = prefs.mapNames !== false, chosen = q => !!sel && q.items.some(i => sel.has(i)), air = pid ? 0 : clamp(1.25 - k / 16, 0, 1), named = [], roomy = b => !named.some(t => b[0] - 70 * air < t[2] && b[2] + 70 * air > t[0] && b[1] - 34 * air < t[3] && b[3] + 34 * air > t[1]);
  mp.named = named; for (const q of lit ? here.filter(part).sort((a, b) => part(b) - part(a)).slice(0, 160) : [...here.filter(chosen), ...names ? here.filter(q => !chosen(q)).slice(0, 160) : []]) if (q !== mp.hover) text(lab(q, mapShort(lit ? {name: own(q)} : q)), q.sx, q.sy, '600 13px Figtree,sans-serif', ink, sel && !lit && !chosen(q) ? .55 : 1, around(q), false, b => ((!lit && chosen(q)) || roomy(b)) && named.push(Object.assign(b, {q})));
  if (k > .16 && k < 9) for (const o of W.countries){ if (o.rank > (k < .5 ? 3 : k < 1.5 ? 5 : 9)) break; const x = X(o.x), y = Y(o.y); if (x > 0 && x < w && y > 0 && y < h) text(o.name, x, y, '500 12px Figtree,sans-serif', muted, .75, [[0, 0]]); }
  if (k > 3 && names){ let n = 0; for (const o of W.cities){ if (o.pop < 6000 / k) break; const x = X(o.x), y = Y(o.y); if (x < 0 || x > w || y < 0 || y > h) continue; if (text(o.name, x, y, '400 11.5px Figtree,sans-serif', muted, .85, [[6, 0]])){ g.beginPath(); g.arc(x, y, 1.8, 0, 7); g.fillStyle = muted; g.fill(); } if (++n > 60) break; } }
  g.globalAlpha = 1;
}
function mapGo(to, ms = MOVE){ // both ends in view terms: the middle and the zoom
  cancelAnimationFrame(mp.fly); const a = {...mp.cam}, b = {...a, ...to}; b.k = clamp(b.k, MAP_MIN, MAP_MAX); if (reduced || !ms){ mp.cam = b; drawMap(); return; }
  const t0 = performance.now(), run = t => { const u = clamp((t - t0) / ms, 0, 1), e = 1 - (1 - u) ** 3, k = a.k * (b.k / a.k) ** e, f = Math.abs(b.k - a.k) < 1e-9 ? e : (1 / a.k - 1 / k) / (1 / a.k - 1 / b.k); mp.cam = {x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, k}; if (!mapOn()) return; drawMap(); if (u < 1) mp.fly = requestAnimationFrame(run); }; mp.fly = requestAnimationFrame(run);
}
function mapFit(items = mp.items, ms, most = 16){
  if (state.page.film){ mig.follow = true; if (!mig.on) mapGo(migView(), ms); return; }
  const cv = $('#mapCv'); if (!cv || !items.length) return; let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity; for (const {s} of items){ x1 = Math.min(x1, s.x); x2 = Math.max(x2, s.x); y1 = Math.min(y1, s.y); y2 = Math.max(y2, s.y); }
  const w = cv.clientWidth, h = cv.clientHeight, card = $('#mapCard'), side = !card.hidden && w > 720 ? 340 : 0, low = !card.hidden && w <= 720 ? h * .45 : 0;
  const k = clamp(Math.min((w - side - Math.min(200, w * .3)) / (x2 - x1 || 1e-6), (h - low - 120) / (y2 - y1 || 1e-6)), MAP_MIN, x2 - x1 + y2 - y1 < .5 ? 10 : most); mapGo({x: (x1 + x2) / 2 + side / 2 / k, y: (y1 + y2) / 2 + low / 2 / k, k}, ms);
}
function mapZoom(f, px, py, ms = 0){ const cv = $('#mapCv'), c = mp.cam, dx = (px ?? cv.clientWidth / 2) - cv.clientWidth / 2, dy = (py ?? cv.clientHeight / 2) - cv.clientHeight / 2, k = clamp(c.k * f, MAP_MIN, MAP_MAX), to = {x: c.x + dx / c.k - dx / k, y: c.y + dy / c.k - dy / k, k}; if (ms) mapGo(to, ms); else { cancelAnimationFrame(mp.fly); mp.cam = to; mapSoon(); } }
function showCard(){ mp.lit = 0; mp.litSpot = null; drawCard(); litCard(); }
function drawCard(){
  const card = $('#mapCard'); if (!card) return; card.hidden = !mp.sel; if (!mp.sel){ card.innerHTML = ''; return; }
  const close = `<button class="btn icon x" data-mapdo="close" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`;
  if (mp.sel.lost){ card.innerHTML = `${close}<h2>Not on the map</h2><p class="hint">These have no coordinates in the file, and Kindred does not know the town, region or country by name.</p><div class="mapl">${mp.sel.lost.slice(0, 200).map(k => `<button data-place="${esc(k)}"><b>${esc(k)}</b><span>${placeIndex().get(k).pids.size}</span></button>`).join('')}</div>${mp.sel.lost.length > 200 ? `<p class="hint">and ${(mp.sel.lost.length - 200).toLocaleString()} more</p>` : ''}`; return; }
  const its = mp.sel.items;
  if (its.length > 1){ card.innerHTML = `${close}<h2>${plural(its.length, 'place')} close together</h2>${branchesHTML(new Set(its.flatMap(i => [...i.pids.keys()])))}<h3>Places</h3><div class="mapl">${its.map(i => `<button data-mapsel="${esc(i.s.key)}"><b>${i.s.how === 'area' ? 'Somewhere in ' : ''}${esc(i.s.name)}</b><span>${i.pids.size}</span></button>`).join('')}</div>`; return; }
  const {s, pids} = its[0], up = placeParts(s.key).slice(1).join(', '), ppl = [...pids].map(([id, st]) => ({p: P(id), st})).sort((a, b) => (a.st[0].t ?? 9e9) - (b.st[0].t ?? 9e9)), ys = yearsText(ppl.flatMap(x => x.st.map(e => e.y))), only = s.places.length === 1 && s.places[0] === s.key;
  const how = s.how === 'file' ? '' : s.how === 'name' ? 'Found by its name; the file has no coordinates for it.' : only ? 'Only the region or country is recorded.' : `Placed roughly: the file has no coordinates for ${listJoin(s.places.slice(0, 4).map(k => k === s.key ? 'the region itself' : placeParts(k)[0]).concat(s.places.length > 4 ? [`${s.places.length - 4} more`] : []))}.`;
  const also = s.how === 'file' ? s.places.filter(k => k !== s.key) : [];
  card.innerHTML = `${close}<h2>${s.how === 'area' ? 'Somewhere in ' : ''}${esc(s.name)}</h2><p class="hint">${esc([up, plural(pids.size, 'person', 'people'), ys].filter(Boolean).join(' · '))}</p>${how ? `<p class="hint">${esc(how)}</p>` : ''}${also.length ? `<p class="hint">Also recorded as ${also.slice(0, 8).map(k => `<button class="link" data-place="${esc(k)}">${esc(k)}</button>`).join(' · ')}${also.length > 8 ? ` and ${also.length - 8} more` : ''}</p>` : ''}${branchesHTML(pids.keys())}<h3>People</h3><div class="mapl">${ppl.slice(0, 60).map(({p, st}) => `<button data-go="${esc(p.id)}"><b>${esc(p.name)}</b><small>${esc([...new Set(st.map(e => e.e.label + (e.y ? ' ' + e.y : '')))].slice(0, 4).join(', '))}</small></button>`).join('')}</div>${ppl.length > 60 ? `<p class="hint">and ${(ppl.length - 60).toLocaleString()} more</p>` : ''}<div class="pa"><button class="btn sm" data-place="${esc(s.key)}">All about ${esc(s.name)}</button>${s.how === 'area' ? '' : gmapsBtn(s.key)}</div>`;
  card.scrollTop = 0;
}
const mapOpen = q => step(() => { mp.sel = {items: q.items}; showCard(); mapFit(q.items, undefined, MAP_MAX); }, true);
function mapSelect(q){ // a circle of several places opens up first, if that can separate them
  if (q && q.items.length > 1){ const b = minMaxXY(q.items); if (Math.max(b.w, b.h) * MAP_MAX > 60 && mp.cam.k < MAP_MAX * .7){ mapOpen(q); return; } }
  mapChoose(q ? {items: q.items} : null);
}
const minMaxXY = its => { const xs = its.map(i => i.s.x), ys = its.map(i => i.s.y); return {w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys)}; };
const mapHit = e => { const b = $('#mapCv').getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = null, bd = 1e9; for (const q of mp.cl){ if (q.sx == null) continue; const d = Math.hypot((q.x - mp.cam.x) * mp.cam.k + b.width / 2 - x, (q.y - mp.cam.y) * mp.cam.k + b.height / 2 - y) - q.r; if (d < 5 && d < bd){ bd = d; best = q; } } return best; };
{ // moving about: one finger or the mouse pans, two fingers or the wheel zoom
  const pts = new Map(); let moved = 0, from = null; const cv = e => e.target.id === 'mapCv';
  pageEl.addEventListener('wheel', e => { if (!cv(e)) return; e.preventDefault(); const b = e.target.getBoundingClientRect(), d = e.deltaY * (e.deltaMode ? 16 : 1); mapZoom(Math.exp(-clamp(d, -240, 240) * (e.ctrlKey ? .008 : .0018)), e.clientX - b.left, e.clientY - b.top); }, {passive: false});
  pageEl.addEventListener('pointerdown', e => { if (!cv(e) || e.button) return; e.target.setPointerCapture(e.pointerId); if (!pts.size) moved = 0; pts.set(e.pointerId, [e.clientX, e.clientY]); cancelAnimationFrame(mp.fly); });
  pageEl.addEventListener('pointermove', e => {
    if (!cv(e)) return; const p = pts.get(e.pointerId);
    if (!p){ if (e.pointerType === 'mouse'){ const q = mapHit(e); e.target.style.cursor = q ? 'pointer' : ''; if (q !== mp.hover){ mp.hover = q; mapSoon(); } } return; }
    const dx = e.clientX - p[0], dy = e.clientY - p[1], all = [...pts]; moved += Math.abs(dx) + Math.abs(dy); if (moved < 5 && pts.size < 2) return;
    if (pts.size === 2){ const o = all.find(x => x[0] !== e.pointerId)[1], b = e.target.getBoundingClientRect(), was = Math.hypot(p[0] - o[0], p[1] - o[1]), now = Math.hypot(e.clientX - o[0], e.clientY - o[1]); if (was > 10) mapZoom(now / was, (e.clientX + o[0]) / 2 - b.left, (e.clientY + o[1]) / 2 - b.top); }
    const n = pts.size; mp.cam.x -= dx / n / mp.cam.k; mp.cam.y -= dy / n / mp.cam.k; pts.set(e.pointerId, [e.clientX, e.clientY]); mapSoon();
  });
  const up = e => { if (!pts.delete(e.pointerId) || pts.size || e.type !== 'pointerup' || moved >= 5 || !mapOn()) return; if (state.page.film){ playMigration(!mig.on); return; } mapSelect(mapHit(e)); }; for (const t of ['pointerup', 'pointercancel']) pageEl.addEventListener(t, up);
  pageEl.addEventListener('dblclick', e => { if (cv(e) && !mapHit(e)){ const b = e.target.getBoundingClientRect(); mapZoom(2, e.clientX - b.left, e.clientY - b.top, MOVE); } });
  pageEl.addEventListener('pointerout', e => { if (cv(e) && mp.hover){ mp.hover = null; mapSoon(); } });
}
const mapSel = () => !mp.sel ? '' : mp.sel.lost ? 'lost' : mp.sel.items.map(i => i.s.key).join('\n');
const mapSpot = () => ({sel: mapSel(), yr: mp.yr, cam: {...mp.cam}});
const lostHere = () => { const who = kinScope(); return placeFix().lost.filter(k => mapPerson(state.page?.key) || [...placeIndex().get(k).pids].some(id => who.has(id))); };
const lostSel = () => ({items: [], lost: lostHere().sort((x, y) => placeIndex().get(y).pids.size - placeIndex().get(x).pids.size)});
const mapChoose = sel => step(() => { mp.sel = sel; showCard(); mapSoon(); }); // a place chosen, or none: something to come back to
function mapRestore(m, ms = 0){
  const r = $('#mapYr'), keys = new Set((m.sel || '').split('\n')); if (!$('#mapCv') || state.page.film) return;
  mp.yr = m.yr != null && r ? clamp(m.yr, +r.min, +r.max) : null; if (r) r.value = mp.yr ?? r.max; mp.sel = null; mapPick();
  const its = mp.items.filter(i => keys.has(i.s.key)); mp.sel = m.sel === 'lost' ? lostSel() : its.length ? {items: its} : null; showCard();
  if (m.cam) mapGo(m.cam, ms); else if (its.length) mapGo({x: its[0].s.x, y: its[0].s.y, k: Math.max(mp.cam.k, 8)}, ms); else mapSoon();
}
function mapNames(){ prefs.mapNames = prefs.mapNames === false; savePrefs(); $('[data-mapdo=names]')?.setAttribute('aria-pressed', prefs.mapNames); mapSoon(); }
function mapKey(e){
  if (!$('#mapCv')) return false; if (state.page.film){ if (e.key === ' '){ e.preventDefault(); playMigration(!mig.on); return true; } if (e.key === 'Escape'){ leaveMigration(); return true; } } const s = 80 / mp.cam.k, go = {ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s]}[e.key];
  if (go){ e.preventDefault(); mp.cam.x += go[0]; mp.cam.y += go[1]; mapSoon(); return true; }
  if (e.key === '+' || e.key === '='){ mapZoom(1.6, null, null, MOVE); return true; } if (e.key === '-' || e.key === '_'){ mapZoom(1 / 1.6, null, null, MOVE); return true; } if (e.key === 'f' || e.key === 'F'){ mapFit(); return true; } if ((e.key === 'n' || e.key === 'N') && !e.ctrlKey && !e.metaKey && !e.altKey){ mapNames(); return true; }
  if (e.key === 'Escape' && mp.sel){ mapChoose(null); return true; } return false;
}
pageEl.addEventListener('click', async e => {
  const s = e.target.closest('[data-mapsel]'), b = e.target.closest('[data-mapdo]');
  if (s){ mapChoose({items: mp.items.filter(i => i.s.key === s.dataset.mapsel)}); return; } if (!b) return; const a = b.dataset.mapdo;
  if (a === 'in' || a === 'out') mapZoom(a === 'in' ? 1.6 : 1 / 1.6, null, null, MOVE); else if (a === 'fit') mapFit();
  else if (a === 'close') mapChoose(null);
  else if (a === 'lost') mapChoose(lostSel());
  else if (a === 'moves'){ prefs.mapMoves = prefs.mapMoves === false; savePrefs(); b.setAttribute('aria-pressed', prefs.mapMoves); mapSoon(); }
  else if (a === 'names') mapNames();
  else if (a === 'film') openMigration();
  else if (a === 'branches'){ prefs.mapBranches = !prefs.mapBranches; savePrefs(); b.setAttribute('aria-pressed', prefs.mapBranches); $('#mapLeg').hidden = !prefs.mapBranches; if (!prefs.mapBranches) mp.pin = 0; litCard(); mapSoon(); }
  else if (a === 'all') step(() => { mp.yr = null; $('#mapYr').value = $('#mapYr').max; mapPick(); showCard(); mapSoon(); });
  else if (a === 'png'){
    const on = $('#mapCv'), c = document.createElement('canvas'), w = on.clientWidth, h = on.clientHeight, r = Math.min(4, 8000 / Math.max(w, h)); c.width = Math.round(w * r); c.height = Math.round(h * r); const hv = mp.hover; mp.hover = null; paintMap(c.getContext('2d'), w, h, r); mp.hover = hv;
    const blob = await new Promise(ok => c.toBlob(ok, 'image/png')); if (blob && await download(blob, 'Map.png')) toast('Map saved');
  }
});
pageEl.addEventListener('input', e => { if (e.target.id === 'migAt'){ const y = +e.target.value; playMigration(false); mig.year = y; mig.tail = mig.year >= migration().y1 ? 1 : 0; mig.follow = true; if (!reduced) mp.cam = migView(); migSay(); mapSoon(); } if (e.target.id === 'mapYr'){ mp.yr = +e.target.value; mapPick(); showCard(); mapSoon(); } });
pageEl.addEventListener('change', e => { if (e.target.id === 'mapYr') step(() => {}); }); // letting go of the slider is the step, not every year on the way

/* ---------- migration film ---------- */
/* The map by night: every ancestor of the person the map counts from is a thread from their birthplace to their child's, on its way from their own birth to the child's.
   The lines run together until all of them arrive. Someone without a place is passed over, a missing year is guessed at 30 years before the child's. */
const mig = {on: false, year: 0, tail: 0, follow: true, last: 0, at: null, raf: 0}, MIG_COL = ['#f6e7c8', '#f0c75e', '#e98a5e', '#76b7ee', '#98d189'];
const migration = () => memo('migration:' + hub(), () => {
  const js = journeys(), at = id => { const l = js.get(id); return l && (l.find(x => ['BIRT', 'CHR', 'BAPM'].includes(x.e.tag)) || l[0]).s; }, edges = [], seen = new Set(), yr = new Map(), now = new Date().getFullYear();
  for (const s of homeSlots().gens.flat()){
    yr.set(s, byYear(P(s.pid)) || (s.kid ? yr.get(s.kid) - 30 : now - 30)); if (!s.kid) continue;
    const a = at(s.pid); let c = s.kid; while (c && !at(c.pid)) c = c.kid; if (!a || !c || seen.has(s.pid + '\n' + c.pid)) continue; seen.add(s.pid + '\n' + c.pid);
    const b = at(c.pid), y2 = yr.get(c); edges.push({pid: s.pid, a, b, y1: Math.min(yr.get(s), y2 - 12), y2, i: s.g > 1 ? branchOf(s) : 0, stay: inside(a, b), bend: .08 + parseInt(code(s.pid), 36) % 7 * .03});
  }
  edges.sort((p, q) => p.y1 - q.y1); const go = edges.filter(e => !e.stay), pts = l => l.flatMap(e => [e.a, e.b]);
  return {edges, go, y0: edges.length ? edges[0].y1 : 0, y1: edges.length ? Math.max(...edges.map(e => e.y2)) : 0, all: pts(go), km: go.reduce((n, e) => n + kmApart(e.a, e.b), 0)};
});
function openMigration(){
  if (migration().go.length < 2){ toast('Too few birthplaces are known on the map for a film'); return; }
  mig.year = migration().y0; mig.tail = 0; mig.fresh = true; step(() => { state.page = {k: 'browse', tab: 'map', key: null, film: true, ...countFrom()}; });
}
const leaveMigration = () => step(() => { const {film: _, ...g} = state.page; state.page = g; });
const filmMapHTML = () => `<div class="mapbox night"><div class="mapfld"><canvas id="mapCv" tabindex="0" role="img" aria-label="Film of how the ancestors moved until their lines met"></canvas>
  <div class="ctl mapbar"><button data-navback aria-label="Back">${BACK_IC}</button><i></i><b>The way to ${esc(P(hub()).name)}</b></div><div class="migsay"><b id="migYear"></b><span id="migText"></span></div>
  <div class="ctl migbar"><button class="tog" id="migPlay" title="Space">Play</button><input type="range" id="migAt" min="${Math.floor(migration().y0)}" max="${Math.ceil(migration().y1)}" step="1" aria-label="Year"></div>${mapZoomHTML()}</div></div>`;
function mountMigration(){
  const cv = $('#mapCv'), M = migration(); mp.ro?.disconnect(); mp.ro = new ResizeObserver(() => { if (!$('#mapCv') || !state.page?.film) return; if (mig.follow) mp.cam = migView(); mapSoon(); }); mp.D = D; mp.key = undefined; mp.sel = mp.hover = null; mp.cl = []; mp.ck = null;
  mig.follow = true; if (!(mig.year >= M.y0 && mig.year <= M.y1) || (!mig.fresh && !mig.year)) mig.year = M.y0; const go = mig.fresh; mig.fresh = false; mp.cam = migView(); mp.ro.observe(cv); $('#migPlay').onclick = () => playMigration(!mig.on); migSay(); drawMap();
  if (go) playMigration(true); else { mig.on = false; mig.year = M.y1; mig.tail = 1; mp.cam = migView(); migSay(); drawMap(); } // by link or Back: the finished picture
}
const migNow = () => migration().edges.filter(e => e.y1 <= mig.year && e.y2 > mig.year);
function migView(){ // everything under way, and at the end all of it
  const M = migration(), cv = $('#mapCv'), w = cv.clientWidth, h = cv.clientHeight, now = reduced || mig.tail ? [] : M.edges.filter(e => e.y1 <= mig.year + 6 && e.y2 > mig.year), l = now.length ? now.flatMap(e => [e.a, e.b]) : M.all, xs = l.map(s => s.x), ys = l.map(s => s.y);
  const [x1, x2, y1, y2] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], k = clamp(Math.min((w - Math.min(240, w * .25)) / (x2 - x1 || 1e-6), (h - 270) / (y2 - y1 || 1e-6)), MAP_MIN, 7); return {x: (x1 + x2) / 2, y: (y1 + y2) / 2 + 45 / k, k};
}
function migSay(){
  const M = migration(), n = new Set(migNow().map(e => e.a.key)).size, end = mig.year >= M.y1; $('#migYear').textContent = Math.floor(mig.year); $('#migAt').value = mig.year; $('#migPlay').textContent = mig.on ? 'Pause' : end ? 'Again' : 'Play';
  $('#migText').textContent = end ? `${plural(new Set(M.edges.map(e => e.pid)).size, 'ancestor')} from ${plural(new Set(M.edges.map(e => e.a.key)).size, 'place')}, about ${(+M.km.toPrecision(2)).toLocaleString()} km in all. Every line leads here.` : n === 1 ? 'All in one place' : `The ancestors of the time were born in ${n.toLocaleString()} places`;
}
function playMigration(on){
  cancelAnimationFrame(mig.raf); mig.on = on; const M = migration(); if (!on){ if ($('#migPlay')) migSay(); return; }
  if (mig.year >= M.y1){ mig.year = M.y0; mig.tail = 0; mig.follow = true; } cancelAnimationFrame(mp.fly); mig.last = performance.now(); mig.at = {...mp.cam}; const speed = Math.max(3, (M.y1 - M.y0) / 45);
  const run = t => {
    if (!mig.on) return; if (!mapOn() || !state.page.film || !$('#mapCv') || migration() !== M){ mig.on = false; return; }
    const dt = clamp(t - mig.last, 0, 100); mig.last = t; if (mig.year < M.y1) mig.year = Math.min(M.y1, mig.year + dt / 1000 * speed); else mig.tail = Math.min(1, mig.tail + dt / 3500);
    if (['x', 'y', 'k'].some(c => mp.cam[c] !== mig.at[c])) mig.follow = false; // moved by hand: leave the camera alone
    if (mig.follow){ const to = migView(), f = reduced ? 1 : 1 - Math.exp(-dt / 900), c = mp.cam; c.x += (to.x - c.x) * f; c.y += (to.y - c.y) * f; c.k *= (to.k / c.k) ** f; }
    if (mig.tail >= 1) mig.on = false; migSay(); drawMap(); mig.at = {...mp.cam}; if (mig.on) mig.raf = requestAnimationFrame(run);
  };
  migSay(); mig.raf = requestAnimationFrame(run);
}
function paintMigration(g, X, Y, w, h, k){
  const M = migration(), y = mig.year, at = new Map(), mid = (a, b, t) => a + (b - a) * t; g.lineCap = 'round'; g.globalCompositeOperation = 'lighter';
  for (const e of M.edges){
    if (e.y1 > y) break; const live = e.y2 > y, col = MIG_COL[e.i]; if (live){ const o = at.get(e.a) || {n: 0, col}; o.n++; at.set(e.a, o); } if (e.stay) continue;
    const u = clamp((y - e.y1) / (e.y2 - e.y1), 0, 1), t = u * u * (3 - 2 * u), ax = X(e.a.x), ay = Y(e.a.y), bx = X(e.b.x), by = Y(e.b.y), cx = (ax + bx) / 2 + (by - ay) * e.bend, cy = (ay + by) / 2 - (bx - ax) * e.bend, px = mid(ax, cx, t), py = mid(ay, cy, t), ex = mid(px, mid(cx, bx, t), t), ey = mid(py, mid(cy, by, t), t);
    if (Math.max(ax, bx, cx) < -30 || Math.min(ax, bx, cx) > w + 30 || Math.max(ay, by, cy) < -30 || Math.min(ay, by, cy) > h + 30) continue;
    const al = Math.max(live ? .95 : clamp(.75 - (y - e.y2) / 90, .2, .75), mig.tail * .7); g.strokeStyle = col; g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo(px, py, ex, ey);
    const len = Math.hypot(bx - ax, by - ay), thin = clamp(len / 60, .12, 1); if (len > 25){ g.globalAlpha = al * .16; g.lineWidth = 6; g.stroke(); } g.globalAlpha = live ? al : al * thin; // many short ones on one spot would add up to a white blot
    g.lineWidth = live ? 1.8 : 1.2; g.stroke();
    if (live && u > 0){ g.globalAlpha = 1; g.drawImage(leafGlow(col), ex - 13, ey - 13, 26, 26); g.fillStyle = '#fff'; g.beginPath(); g.arc(ex, ey, 1.8, 0, 7); g.fill(); }
  }
  const goal = M.edges.find(e => e.y2 === M.y1)?.b; if (goal && mig.year >= M.y1){ const r = 26 + 26 * mig.tail; g.globalAlpha = 1; g.drawImage(leafGlow(MIG_COL[0]), X(goal.x) - r, Y(goal.y) - r, 2 * r, 2 * r); at.set(goal, {n: 9, col: MIG_COL[0]}); }
  g.globalCompositeOperation = 'source-over'; const taken = [], places = [...at].sort((a, b) => b[1].n - a[1].n);
  for (const [s, o] of places){ g.globalAlpha = .95; g.fillStyle = o.col; g.beginPath(); g.arc(X(s.x), Y(s.y), 2 + Math.log2(o.n + 1) * .9, 0, 7); g.fill(); }
  if (prefs.mapNames !== false){ g.font = '600 13px Figtree,sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 3.5; g.strokeStyle = '#0a1119'; g.fillStyle = '#e9eef0'; g.globalAlpha = .92;
    for (const [s] of places.slice(0, 40)){ const x = X(s.x) + 9, yy = Y(s.y), b = [x - 12, yy - 11, x + g.measureText(s.name).width + 8, yy + 11]; if (b[0] < 0 || b[2] > w - 60 || b[1] < 60 || b[3] > h - 60 || (b[0] < 340 && b[3] > h - 230) || taken.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) continue; taken.push(b); g.strokeText(s.name, x, yy); g.fillText(s.name, x, yy); if (taken.length > 13) break; } }
  g.globalAlpha = 1;
}

/* =====================================================================
   A day in their life — one date, one person, and everyone around them
   ===================================================================== */
const dayD = s => ({y: Math.floor(s / 10000), m: Math.floor(s / 100) % 100, d: s % 100, sort: s, qual: null});
const dayText = o => [o.d || '', o.m ? MONTH_FULL[o.m] : '', o.y].filter(Boolean).join(' ');
const daySort = d => d.y * 10000 + (d.m || 0) * 100 + (d.m && d.d || 0);
const loose = d => !d || d.y == null || ['before', 'after', 'range', '?', 'from', 'until'].includes(d.qual);
// is date a certainly before / after b? null when the file is not exact enough to tell
function dayCmp(a, b){ if (!a || !b || a.y == null || b.y == null) return null; if (a.y !== b.y) return a.y < b.y ? -1 : 1; if (!a.m || !b.m) return null; if (a.m !== b.m) return a.m < b.m ? -1 : 1; if (!a.d || !b.d) return null; return Math.sign(a.d - b.d); }
function openDay(pid, sort){
  const p = pid && P(pid); if (!p) return; if (!lifeRange(p)){ toast(`No dates are recorded for ${p.name}`); return; }
  step(() => { state.page = {k: 'day', id: pid, key: sort || bestDay(p)}; });
}
function dayStops(p){ // the dated moments of a life
  const seen = new Set(), out = []; for (const e of lifeItems(p)){ if (loose(e.date) || e.date.y < 1 || ['BURI', 'CREM', 'PROB', 'WILL'].includes(e.tag)) continue; const s = daySort(e.date); if (seen.has(s)) continue; seen.add(s); out.push({s, l: e.label}); } return out;
}
function bestDay(p){ const st = dayStops(p), r = lifeRange(p), full = x => x.s % 100 > 0; return (st.find(x => x.l === 'Marriage' && full(x)) || st.find(x => /^Birth of/.test(x.l) && full(x)) || st.find(x => x.l !== 'Birth' && x.l !== 'Death') || {s: Math.round((r.s + r.e) / 2) * 10000}).s; }
// what the file says about someone on that day
function onDay(p, t){
  const b = birthOf(p), d = deathOf(p), r = lifeRange(p), cb = dayCmp(b, t), cd = dayCmp(d, t), y = t.y;
  if (!r) return {st: 'unk', txt: 'no dates'};
  if (cb === 1 || (!b && r.s > y)){ let mo = null; if (b && b.m && t.m && !b.qual) mo = (b.y - y) * 12 + b.m - t.m; return {st: 'unborn', mo, txt: mo != null && mo < 12 ? (mo <= 0 ? 'born later that month' : `born ${plural(mo, 'month')} later`) : b ? b.y === y ? 'born later that year' : `born ${loose(b) || b.qual ? 'about ' : ''}${plural(b.y - y, 'year')} later` : 'born later'}; }
  if (cd === -1){ const n = y - d.y; return {st: 'dead', txt: n === 0 ? 'had died earlier that year' : loose(d) || d.qual ? `had died about ${plural(n, 'year')} before` : `had died ${plural(n, 'year')} before`}; }
  if (!d && !r.open && y > r.e) return {st: 'unk', txt: 'no death recorded'};
  if (!d && p.deceased && b && y - b.y > 90) return {st: 'unk', txt: 'no death recorded'};
  const a = b ? ageBetween(b, t) : null; return {st: 'alive', age: a?.y ?? (b ? y - b.y : null), sure: !!d || r.open, txt: cd === 0 ? 'died that day' : cb === 0 ? 'born that day' : a ? (a.y === 0 ? 'under a year old' : `${a.approx ? 'about ' : ''}${a.y}`) : b ? `about ${Math.max(0, y - b.y)}` : 'alive'};
}
function placeOn(p, t){ // the last place the records name by then
  let l = null; for (const e of lifeItems(p)){ if (e.minor || !e.place || loose(e.date)) continue; const c = dayCmp(e.date, t); if (c === 1) break; l = e.place; } return l;
}
const nearKin = pid => memo('near:' + pid, () => { // everyone connected, closest first
  const m = new Map([[pid, 0]]); let gen = [pid]; for (let d = 1; d < 40 && gen.length; d++){ const next = [], go = id => { if (id && !m.has(id)){ m.set(id, d); next.push(id); } }; for (const id of gen){ const p = P(id), f = parentFamily(p); if (f){ go(f.husb); go(f.wife); } for (const c of childrenOf(p)) go(c.id); for (const x of p.fams) go(spouseIn(F(x), id)); } gen = next; } m.delete(pid); return m; });
const townFolk = () => memo('townfolk', () => { const m = new Map(); for (const x of allEvents()) if (x.e.place && !loose(x.e.date)){ const k = placeKey(x.e.place); for (const id of [x.pid, x.pid2]) if (id) (m.get(k) || m.set(k, new Set()).get(k)).add(id); } return m; });
function dayHTML(id, key){
  const p = P(id), t = dayD(key), nm = esc(firstName(p)), me = onDay(p, t), r = lifeRange(p), stops = dayStops(p), when = t.d ? `on ${dayText(t)}` : t.m ? `in ${dayText(t)}` : `in ${t.y}`, here = placeOn(p, t);
  const job = lifeItems(p).filter(e => e.tag === 'OCCU' && e.value && (loose(e.date) || dayCmp(e.date, t) !== 1)).at(-1)?.value;
  const line = me.st === 'alive' ? `${nm} was ${me.txt === 'born that day' ? 'born that day' : me.txt === 'died that day' ? `${me.age ?? ''} years old and died that day` : /year old/.test(me.txt) ? me.txt : me.age != null ? `${me.txt} years old` : 'alive'}${here ? `. The last place recorded by then is ${esc(shortPlace(here))}` : ''}${job && (me.age ?? 0) > 13 ? `${here ? '; the work' : '. The work'} recorded is ${esc(job.toLowerCase())}` : ''}.` : `${nm} ${me.st === 'unborn' ? 'was ' : ''}${me.txt}.`;
  // the people closest, group by group
  const used = new Set([id]), f = parentFamily(p), par = [fatherOf(p), motherOf(p)].filter(Boolean), gp = par.flatMap(x => [fatherOf(x), motherOf(x)]).filter(Boolean), kids = childrenOf(p), sp = p.fams.map(x => ({f: F(x), p: spouseIn(F(x), id) && P(spouseIn(F(x), id))})).filter(x => x.p);
  const row = (x, rel, extra) => { const o = onDay(x, t); return {x, rel: extra || rel, o}; }, grp = (title, list) => { const l = list.filter(x => x && !used.has(x.x.id) && used.add(x.x.id)).sort((a, b) => (birthOf(a.x)?.sort ?? 9e9) - (birthOf(b.x)?.sort ?? 9e9)); return l.length ? {title, l} : null; };
  const groups = [grp('Grandparents', gp.map(x => row(x, word(x, 'grandfather', 'grandmother', 'grandparent')))), grp('Parents', par.map(x => row(x, word(x, 'father', 'mother', 'parent')))), grp('Brothers and sisters', siblingsOf(p).map(x => row(x, word(x, 'brother', 'sister', 'sibling')))),
    grp(sp.length > 1 ? 'Partners' : 'Partner', sp.map(({f, p: x}) => { const c = dayCmp(f.marriage?.date, t), w = word(x, 'husband', 'wife', 'partner'); return row(x, w, c === 1 ? 'future ' + w : c === 0 ? 'married that day' : w); })), grp('Children', kids.map(x => row(x, word(x, 'son', 'daughter', 'child')))), grp('Grandchildren', kids.flatMap(childrenOf).map(x => row(x, word(x, 'grandson', 'granddaughter', 'grandchild'))))].filter(Boolean);
  const card = ({x, rel, o}) => `<button class="row dy ${o.st} s-${x.sex}" data-go="${esc(x.id)}">${avatar(x, 'sm')}<span class="a"><b>${esc(x.name)}</b><small>${esc(cap(rel))}</small></span><span class="b">${o.st === 'alive' && o.age != null && /^\D*\d+$/.test(o.txt) ? `${esc(o.txt)} ${o.age === 1 ? 'year' : 'years'} old` : esc(o.txt)}</span></button>`;
  const show = g => { const near = g.title === 'Grandchildren' || g.title === 'Children' ? g.l.filter(c => c.o.st !== 'unborn' || (c.o.mo != null && c.o.mo < 9)) : g.l, later = g.l.length - near.length; return `<div><h3>${g.title}</h3>${near.map(card).join('')}${later ? `<p class="hint">${near.length ? plural(later, 'more', 'more') + ' born later' : `${plural(later, word1(g.title), g.title.toLowerCase())} born later`}</p>` : ''}</div>`; };
  const word1 = s => ({Children: 'child', Grandchildren: 'grandchild'})[s];
  const expecting = [...new Map([...nearKin(id)].filter(([, d]) => d <= 4).flatMap(([x]) => childrenOf(P(x))).concat(kids).map(c => [c.id, c])).values()].map(c => ({c, o: onDay(c, t)})).filter(({o}) => o.st === 'unborn' && o.mo != null && o.mo <= 8 && t.m).map(({c, o}) => { const m = motherOf(c); return m && `${plink(m)} was expecting ${plink(c)}, ${o.mo <= 0 ? 'born later that month' : `born ${plural(o.mo, 'month')} later`}.`; }).filter(Boolean);
  // what happened then
  const evs = allEvents().filter(x => !loose(x.e.date) && x.e.date.y === t.y).map(x => ({...x, c: dayCmp(x.e.date, t)})), same = evs.filter(x => x.c === 0 && t.d), year = evs.filter(x => x.c !== 0 || !t.d).sort((a, b) => (nearKin(id).get(a.pid) ?? (a.pid === id ? 0 : 99)) - (nearKin(id).get(b.pid) ?? (b.pid === id ? 0 : 99)) || a.e.date.sort - b.e.date.sort);
  const ev = x => { const a = P(x.pid), b = x.pid2 && P(x.pid2); return `<li><b>${esc(x.e.date.text)}</b> ${esc(x.e.label)}${x.e.value ? `, ${esc(x.e.value)}` : ''}: ${plink(a)}${b ? ` and ${plink(b)}` : ''}${x.e.place ? `, ${esc(shortPlace(x.e.place))}` : ''}</li>`; };
  // neighbours: others whose last recorded place was the same town
  const folk = here ? [...(townFolk().get(placeKey(here)) || [])].filter(x => !used.has(x)).map(x => ({x: P(x), o: onDay(P(x), t)})).filter(({x, o}) => { if (o.st !== 'alive') return false; const l = placeOn(x, t); return l && placeKey(l) === placeKey(here); }).sort((a, b) => (nearKin(id).get(a.x.id) ?? 99) - (nearKin(id).get(b.x.id) ?? 99)) : [];
  const alive = [...nearKin(id).keys()].filter(x => onDay(P(x), t).st === 'alive'), gens = me.st === 'alive' ? [gp, par, [p], kids, kids.flatMap(childrenOf)].filter(l => l.some(x => onDay(x, t).st === 'alive')).length : 0;
  const relRow = x => { const k = kinship(x.id, id), o = onDay(x, t); return `<button class="row s-${x.sex}" data-go="${esc(x.id)}">${avatar(x, 'sm')}<span class="a"><b>${esc(x.name)}</b><small>${esc(cap(k.label))}</small></span><span class="b">${o.age != null ? esc(o.txt) : ''}</span></button>`; };
  const y0 = r.s, y1 = Math.max(r.s + 1, r.e), near = stops.reduce((m, s) => Math.abs(s.s - key) < Math.abs((m?.s ?? 9e9) - key) ? s : m, null);
  return pageFrame('A day in their life', `<div class="wrap body dayp"><p class="bc"><button class="link" data-profile="${esc(id)}">${esc(p.name)}</button></p><h1>${esc(cap(dayText(t)))}</h1><p class="lead">${line}</p>
    <div class="dyc"><label class="mapyr"><input type="range" id="dayYr" min="${y0}" max="${y1}" value="${clamp(t.y, y0, y1)}" aria-label="Year"><output id="dayYrT">${t.y}</output></label><span class="hint">or a day the file knows about:</span></div>
    <div class="tags dys">${stops.map(s => `<button data-day="${s.s}" aria-current="${s.s === key}">${esc(s.l)} <i>${Math.floor(s.s / 10000)}</i></button>`).join('')}</div>
    ${same.length ? `<h3>That day</h3><ul class="dye">${same.slice(0, 12).map(ev).join('')}</ul>` : ''}${expecting.length ? `<h3>On the way</h3><ul class="dye">${expecting.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}
    ${groups.length ? `<h2 class="dyh">The closest family</h2><div class="dyg">${groups.map(show).join('')}</div>` : ''}
    ${folk.length ? `<h2 class="dyh">Also in ${esc(placeParts(here)[0])}</h2><p class="hint">${plural(folk.length, 'other person', 'other people')} whose last recorded place by then was the same. The file cannot say whether they knew each other.</p><div class="rows">${folk.slice(0, 12).map(({x, o}) => `<button class="row s-${x.sex}" data-go="${esc(x.id)}">${avatar(x, 'sm')}<span class="a"><b>${esc(x.name)}</b><small>${esc(nearKin(id).has(x.id) ? cap(kinship(x.id, id).label) : 'Not related in this file')}</small></span><span class="b">${o.age != null ? esc(o.txt) : ''}</span></button>`).join('')}</div>${folk.length > 12 ? `<p class="hint">and ${(folk.length - 12).toLocaleString()} more</p>` : ''}` : ''}
    ${year.length ? `<h2 class="dyh">${t.d ? 'The rest of ' : 'In '}${t.y}</h2><ul class="dye">${year.slice(0, 14).map(ev).join('')}</ul>${year.length > 14 ? `<p class="hint">and ${plural(year.length - 14, 'more event')} in the file</p>` : ''}` : ''}
    ${me.st === 'alive' && alive.length ? `<h2 class="dyh">If they had all come to dinner</h2><p class="hint">${plural(alive.length, 'relative')} ${alive.length === 1 ? 'was' : 'were'} alive ${when}, in-laws included${gens > 2 ? `, among them ${numw(gens)} generations from grandparents to grandchildren` : ''}. Closest first, with ages. People without a recorded death count for 60 years after their birth.</p><div class="rows">${rowsHTML(alive, x => relRow(P(x)))}</div>` : ''}</div>`);
}
pageEl.addEventListener('click', e => { const b = e.target.closest('[data-day]'); if (b && state.page) openDay(b.dataset.who || state.page.id, +b.dataset.day || null); });
pageEl.addEventListener('input', e => { if (e.target.id === 'dayYr') $('#dayYrT').textContent = e.target.value; });
pageEl.addEventListener('change', e => { if (e.target.id === 'dayYr') openDay(state.page.id, +e.target.value * 10000); });

/* =====================================================================
   Open questions — who is missing, what the file already hints at, and where to look
   ===================================================================== */
const parentAges = () => memo('parentages', () => { // how old parents were in this file; usual figures when there is too little to go by
  const m = [], w = []; for (const p of D.people.values()){ const b = byYear(p); if (!b) continue; for (const [x, l] of [[fatherOf(p), m], [motherOf(p), w]]){ const y = x && byYear(x); if (y && b - y > 13 && b - y < 75) l.push(b - y); } }
  const q = (l, d) => { if (l.length < 40) return d; l.sort((a, b) => a - b); return [l[Math.floor(l.length * .05)], l[Math.floor(l.length * .95)]]; }; return {M: q(m, [20, 55]), F: q(w, [17, 45])}; });
const patronym = p => { const m = /^(.{2,}?)s?(son|sson|dotter|sdotter|sen|datter|sdatter|dóttir)$/i.exec(p.surname || ''); return m ? m[1].replace(/s$/i, '') : null; };
const famByPlace = () => memo('famplaces', () => { const m = new Map(); for (const f of D.families.values()){ const ks = new Set(); for (const e of f.events) if (e.place) ks.add(placeKey(e.place)); for (const id of [f.husb, f.wife, ...f.children]) if (id) for (const e of P(id).events) if (e.place && !loose(e.date)) ks.add(placeKey(e.place)); const h = f.husb && P(f.husb); if (!h) continue; const n = norm(firstName(h)), tags = ['s ' + norm(h.surname || ''), ...[2, 3, 4].map(l => 'g ' + n.slice(0, l))]; for (const k of ks) for (const t of new Set(tags)) (m.get(k + '\n' + t) || m.set(k + '\n' + t, []).get(k + '\n' + t)).push(f); } return m; }); // by place, with the husband's surname or the start of his first name
// couples of the file who were in the right place at the right time; suggestions, never findings
function couldBeParents(p){
  const by = byYear(p), pl = p.birth?.place || p.events.find(e => e.place)?.place; if (!by || !pl) return []; const ages = parentAges(), out = [], pf = parentFamily(p), sur = norm(p.surname || ''), pat = patronym(p), key = placeKey(pl), down = memo('down:' + p.id, () => { const s = new Set([p.id]); let g = [p.id]; while (g.length){ const n = []; for (const x of g) for (const c of childrenOf(P(x))) if (!s.has(c.id)){ s.add(c.id); n.push(c.id); } g = n; } return s; });
  const idx = famByPlace(), fams = new Set([...(sur && idx.get(`${key}\ns ${sur}`) || []), ...(pat && idx.get(`${key}\ng ${norm(pat).slice(0, 4)}`) || [])]);
  for (const f of fams){
    if (f === pf || f.children.includes(p.id) || [f.husb, f.wife].some(x => x && down.has(x)) || p.fams.includes(f.id)) continue; const h = f.husb && P(f.husb), w = f.wife && P(f.wife); if (!h && !w) continue; if (pf && ((pf.husb && f.husb && pf.husb !== f.husb) || (pf.wife && f.wife && pf.wife !== f.wife))) continue;
    const why = []; let s = 0, no = false;
    for (const [x, k] of [[h, 'M'], [w, 'F']]){ if (!x) continue; const y = byYear(x), d = deathOf(x); if (y){ const a = by - y; if (a < Math.min(16, ages[k][0]) || a > (k === 'F' ? 50 : 70)) no = true; else if (a >= ages[k][0] && a <= ages[k][1]) s++; } if (d && !loose(d) && d.y < by - (k === 'M' ? 1 : 0)) no = true; }
    if (no) continue; const last = h && sur && norm(h.surname || '') === sur; if (last){ s += 3; why.push('same surname'); }
    if (pat && h && norm(firstName(h)).startsWith(norm(pat).slice(0, 4))){ s += 3; why.push(`the surname suggests a father called ${pat}`); }
    const sib = f.children.map(P).filter(c => byYear(c)), here = sib.filter(c => c.birth?.place && placeKey(c.birth.place) === key), near = here.filter(c => Math.abs(byYear(c) - by) <= 12);
    if (sib.some(c => !loose(birthOf(c)) && !birthOf(c).qual && !loose(birthOf(p)) && !birthOf(p).qual && birthOf(c).m && birthOf(p).m && Math.abs((birthOf(c).y - by) * 12 + birthOf(c).m - birthOf(p).m) < 9 && !(birthOf(c).sort === birthOf(p).sort))) continue; // no room for another birth
    if (near.length){ s += 2; why.push(`${near.length === 1 ? 'a child' : numw(near.length) + ' children'} born in ${placeParts(key)[0]} within 12 years`); }
    if (sib.some(c => norm(firstName(c)) === norm(firstName(p)) && !(deathOf(c) && dayCmp(deathOf(c), birthOf(p)) === -1))){ s -= 3; why.push(`but already has a child called ${firstName(p)}`); }
    const kn = new Set(childrenOf(p).map(c => norm(firstName(c)))), nm = [h, w].filter(x => x && kn.has(norm(firstName(x)))); if (nm.length){ s += 1; why.push(`${firstName(p)} named a child ${listJoin(nm.map(firstName))}`); }
    if (s >= 4 && (last || why.some(x => x.startsWith('the surname')))) out.push({f, s, why});
  }
  return out.sort((a, b) => b.s - a.s).slice(0, 3);
}
const placeSources = () => memo('placesrc', () => { const m = new Map(); for (const x of allEvents()) if (x.e.place && x.e.sources.length && x.e.date?.y) for (const s of x.e.sources){ const k = placeKey(x.e.place); (m.get(k) || m.set(k, []).get(k)).push({s: D.cites.get(s)?.id || s, y: x.e.date.y}); } return m; });
function whereToLook(place, y1, y2, skip = []){ // sources of this file that cover the place and time
  const l = place && placeSources().get(placeKey(place)); if (!l) return []; return countBy(l.filter(x => x.y >= y1 - 15 && x.y <= y2 + 15 && !skip.includes(x.s)).map(x => x.s)).slice(0, 2).map(x => x[0]);
}
const srcTitle = id => D.sources.get(id)?.title || sourceIndex().get(id)?.title || id;
const CASES = {parents: 'Missing parents', death: 'Unknown death', birth: 'Unknown birth'};
function casesOf(p){ // the open questions about one person
  const out = [], living = memo('living', livingPeople).has(p.id), b = byYear(p), pl = p.birth?.place, f = parentFamily(p), ages = parentAges(), nm = firstName(p), look = (ids, what) => ids.map(s => `<li>${what} <button class="link" data-src="${esc(s)}">${esc(srcTitle(s))}</button>.</li>`);
  if (!hasParents(p) || !f.husb || !f.wife){
    const miss = !hasParents(p) ? ['father', 'mother'] : f.husb ? ['mother'] : ['father'], clues = [], next = [], cand = couldBeParents(p), pat = miss.includes('father') && patronym(p);
    if (b) clues.push(`${cap(listJoin(miss.map(m => { const a = ages[m === 'father' ? 'M' : 'F']; return `${m} probably born ${b - a[1]}–${b - a[0]}`; })))}, going by how old parents usually were.`); if (pl) clues.push(`${esc(nm)} was born in ${placeBtn(pl)}, so the family was there ${b ? `in ${b}` : 'then'}.`);
    if (pat) clues.push(`The surname ${esc(p.surname)} may be a patronymic: look for a father called ${esc(pat)}.`);
    const ks = childrenOf(p).filter(c => c.given), firstB = ks.find(c => c.sex === 'M'), firstG = ks.find(c => c.sex === 'F'), side = p.sex === 'F' ? ['mother’s father', 'mother’s mother'] : ['father’s father', 'father’s mother']; if (firstB || firstG) clues.push(`${[firstB && `The first known son is ${esc(firstName(firstB))}`, firstG && `${firstB ? 'the' : 'The'} first known daughter ${firstB ? '' : 'is '}${esc(firstName(firstG))}`].filter(Boolean).join(', ')}. First children were often named after grandparents.`);
    const bs = [...new Set(p.events.filter(e => ['BIRT', 'CHR', 'BAPM'].includes(e.tag)).flatMap(e => e.sources).map(s => D.cites.get(s)?.id || s))];
    next.push(...look(bs, `Read the birth or baptism again in`)); next.push(...look(whereToLook(pl, b || 0, b || 0, bs), bs.length ? 'Also try' : `Other records from there come from`)); if (!next.length) next.push(`<li>Look for the birth or baptism record${pl ? ` in ${esc(shortPlace(pl))}` : ''}${b ? `, ${b}` : ''}; it usually names the parents.</li>`);
    const mar = p.fams.map(F).find(x => x.marriage?.date?.y); if (mar) next.push(`<li>The marriage record of ${mar.marriage.date.y}${mar.marriage.place ? ` in ${esc(shortPlace(mar.marriage.place))}` : ''} may name the parents too.</li>`);
    out.push({k: 'parents', p, q: `Who ${miss.length > 1 ? 'were the parents' : `was the ${miss[0]}`} of ${p.name}?`, clues, next, cand, score: cand.length * 3 + clues.length + (bs.length ? 1 : 0)});
  }
  if (!deathOf(p) && !living && b){
    const evs = lifeItems(p).filter(e => !loose(e.date) && !['BURI', 'CREM', 'PROB'].includes(e.tag) && !(e.tag === '_CB' && p.sex === 'M')), last = evs.at(-1), age = last ? last.date.y - b : 0, clues = [], next = [], sp = p.fams.map(x => ({f: F(x), s: spouseIn(F(x), p.id) && P(spouseIn(F(x), p.id))})).filter(x => x.s);
    if (last) clues.push(`Last seen in ${last.date.y}${age > 0 ? `, aged about ${age}` : ''}: ${esc(last.label.toLowerCase())}${last.place ? ` in ${placeBtn(last.place)}` : ''}.`); for (const {s} of sp){ const w = deathOf(s); if (w && !loose(w)) clues.push(`${plink(s)}, ${word(p, 'his', 'her', 'the')} ${word(s, 'husband', 'wife', 'partner')}, died in ${w.y}; that record may say whether ${esc(nm)} was still alive.`); }
    const y0 = last ? last.date.y : b, y1 = Math.max(y0 + 1, b + 100); next.push(...look(whereToLook(last?.place || pl, y0, y0 + 40), 'Records from there come from')); next.push(`<li>Search deaths and burials ${y0}–${y1}${last?.place ? ` in and around ${esc(shortPlace(last.place))}` : ''}.</li>`);
    out.push({k: 'death', p, q: `When did ${p.name} die?`, clues, next, cand: [], score: clues.length + (last && last.date.y > b ? 1 : 0)});
  }
  if (!b){
    const lo = [], hi = [], clues = [], next = []; const d = deathOf(p); for (const x of p.fams.map(F)) if (x.marriage?.date?.y){ hi.push(x.marriage.date.y - 16); lo.push(x.marriage.date.y - 45); clues.push(`Married in ${x.marriage.date.y}.`); }
    const kb = childrenOf(p).map(byYear).filter(Boolean); if (kb.length){ const a = ages[p.sex === 'M' ? 'M' : 'F']; hi.push(Math.min(...kb) - Math.min(18, a[0])); lo.push(Math.max(...kb) - a[1] - 5); clues.push(`Children born ${yearsText(kb)}.`); } const sb = siblingsOf(p).map(byYear).filter(Boolean); if (sb.length){ hi.push(Math.min(...sb) + 25); lo.push(Math.max(...sb) - 25); clues.push(`Brothers and sisters born ${yearsText(sb)}.`); } if (d?.y){ hi.push(d.y); lo.push(d.y - 100); clues.push(`Died in ${d.y}.`); }
    const y0 = Math.max(...lo), y1 = Math.min(...hi), ok = lo.length && y0 <= y1; if (ok) clues.unshift(`Probably born ${y0 === y1 ? 'about ' + y0 : `${y0}–${y1}`}.`); const at = pl || childrenOf(p).find(c => c.birth?.place)?.birth.place; if (at) next.push(...look(ok ? whereToLook(at, y0, y1) : [], 'Records from there come from')); next.push(`<li>Look for a birth or baptism${ok ? ` ${y0}–${y1}` : ''}${at ? ` in and around ${esc(shortPlace(at))}` : ''}.</li>`);
    if (!living || d) out.push({k: 'birth', p, q: `When was ${p.name} born?`, clues, next, cand: [], score: ok ? 3 : 0});
  }
  return out;
}
const allCases = () => memo('cases:' + state.home, () => [...ancestorsDist(state.home)].flatMap(([id, v]) => casesOf(P(id)).map(c => ({...c, d: v.d}))).sort((a, b) => !!b.cand.length - !!a.cand.length || a.d - b.d || b.score - a.score));
function caseHTML(c, full){
  const cd = c.cand.map(({f, why}) => { const ps = [f.husb, f.wife].filter(Boolean).map(P); return `<li>${listJoin(ps.map(x => `${plink(x)} (${esc(lifespan(x) || 'no dates')})`))}<small>${esc(cap(why.join('; ')))}</small></li>`; }).join('');
  return `<article class="case s-${c.p.sex}"><header>${full ? avatar(c.p, 'sm') : ''}<div><h3>${full ? `<button class="link" data-profile="${esc(c.p.id)}">${esc(c.q)}</button>` : esc(c.q)}</h3>${full ? `<p class="hint">${esc(cap(c.d ? bloodLabel(c.d, 0, c.p.sex) : 'home person'))} · ${esc(lifespan(c.p) || 'no dates')}</p>` : ''}</div>${full ? `<button class="btn sm" data-notefor="${esc(c.p.id)}" style="margin-left:auto">Add note</button>` : ''}</header>${c.clues.length ? `<h4>What the file tells</h4><ul>${c.clues.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}${cd ? `<h4>Worth checking</h4><ul class="cand">${cd}</ul>` : ''}<h4>Where to look</h4><ul>${c.next.join('')}</ul></article>`;
}
function cluesHTML(tab){
  const all = allCases(), n = countBy(all.map(c => c.k)), cnt = k => n.find(x => x[0] === k)?.[1] || 0, t = tab || 'parents', list = all.filter(c => c.k === t), hp = P(state.home), withC = list.filter(c => c.cand.length).length;
  return `<nav class="pnav top"><div class="wrap"><div class="chips tabs">${Object.entries(CASES).map(([k, l]) => `<button data-clue="${k}" aria-current="${k === t}">${l} <i>${cnt(k).toLocaleString()}</i></button>`).join('')}</div>${closeBtn()}</div></nav><div class="wrap body"><h1>Open questions</h1><p class="lead">What is still missing about ${esc(firstName(hp))}’s ancestors, what this file already hints at, and where to look next.</p>
    ${t === 'parents' && withC ? `<p class="hint">For ${plural(withC, 'person', 'people')}, the file has couples who were in the right place at the right time. They come first. These are suggestions to check, not findings: names and places repeat.</p>` : ''}<div class="pa cx-a">${all.length ? '<button class="btn sm" data-clueact="csv">Save as research list (CSV)</button>' : ''}<button class="btn sm" data-act="checks">Research checks</button></div>
    <div class="rows cases">${list.length ? rowsHTML(list, c => caseHTML(c, true)) : `<p class="missing">Nothing open here.</p>`}</div></div>`;
}
function openClues(tab){ if (D) step(() => { state.page = {k: 'clues', tab: tab || Object.keys(CASES).find(k => allCases().some(c => c.k === k)) || 'parents'}; }); }
const strip = h => { const x = document.createElement('div'); x.innerHTML = h.replace(/<small>/g, ' – <small>'); return x.textContent; };
pageEl.addEventListener('click', async e => {
  const t = e.target.closest('[data-clue]'); if (t){ openClues(t.dataset.clue); return; } if (!e.target.closest('[data-clueact]')) return;
  const rows = [['Question', 'Person', 'Life', 'Relation', 'What the file tells', 'Worth checking', 'Where to look'], ...allCases().map(c => [c.q, c.p.name, lifespan(c.p), c.d ? bloodLabel(c.d, 0, c.p.sex) : 'home person', c.clues.map(strip).join(' '), c.cand.map(({f, why}) => `${[f.husb, f.wife].filter(Boolean).map(x => `${P(x).name} (${lifespan(P(x))})`).join(' and ')}: ${why.join('; ')}`).join(' | '), c.next.map(strip).join(' ')])];
  if (await download(csvBlob(rows), 'Open questions.csv')) toast(`Saved ${plural(rows.length - 1, 'question')}`);
});

/* =====================================================================
   Poster studio — the ancestors as something to hang on a wall
   ===================================================================== */
const POSTERS = {tree: 'Botanical', sky: 'Night sky', rings: 'Tree rings'}, POSTER_W = 1000, POSTER_H = 1414; // the shape of A4, A3, A2…
const PAPER = [['A4', 21, 29.7], ['A3', 29.7, 42], ['A2', 42, 59.4], ['A1', 59.4, 84.1]];
const poster = {style: POSTERS[prefs.poster] ? prefs.poster : 'tree', gens: prefs.posterGens || 7, hide: true, title: null, job: null}, POSTER_GENS = 12;
function posterSlots(id, G){ // every ancestor with an angle from 0 to 1; larger branches get more room
  const {top, gens} = slotTree(id, G), w = new Map(); for (const g of gens.slice().reverse()) for (const s of g) w.set(s, Math.max(1, (s.fa ? w.get(s.fa) : 0) + (s.mo ? w.get(s.mo) : 0)));
  top.a = 0; top.b = 1; for (const g of gens) for (const s of g){ s.w = w.get(s); const f = s.fa ? s.fa.w ?? w.get(s.fa) : 0, m = s.mo ? w.get(s.mo) : 0, F = f ** .7, M = m ** .7, cut = s.a + (s.b - s.a) * (F && M ? F / (F + M) : F ? 1 : 0); if (s.fa){ s.fa.a = s.a; s.fa.b = cut; } if (s.mo){ s.mo.a = cut; s.mo.b = s.b; } s.at = (s.a + s.b) / 2; }
  return gens;
}
let penMemo = null;
function textW(t, font){ penMemo ??= document.createElement('canvas').getContext('2d'); penMemo.font = font; return penMemo.measureText(t).width; }
const f1 = n => +n.toFixed(1), seeded = s => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
function posterSVG(id){
  const root = P(id), living = poster.hide ? livingPeople() : new Set(), all = posterSlots(id, Math.min(poster.gens, POSTER_GENS)), gens = all, G = gens.length - 1, slots = gens.slice(1).flat(), seen = new Set(slots.map(s => s.pid));
  const nameOf = s => living.has(s.pid) ? '' : P(s.pid).name, short = s => { const p = P(s.pid); return living.has(s.pid) ? '' : [firstName(p), p.surname].filter(Boolean).join(' '); }, lifeOf = s => living.has(s.pid) ? '' : lifespan(P(s.pid));
  const years = minMax(slots.filter(s => !living.has(s.pid)).map(s => byYear(P(s.pid)))), W = POSTER_W, H = POSTER_H, st = poster.style;
  const pal = {tree: {bg: '#f6f1e3', ink: '#33402f', soft: '#7b7f68', line: '#b9ad8c'}, sky: {bg: SKY.bg, ink: SKY.ink, soft: SKY.soft, line: SKY.ring}, rings: {bg: '#f4eadb', ink: '#4a2f1b', soft: '#8d6f55', line: '#c9ab88'}}[st];
  const draw = {tree: posterTree, sky: posterSky, rings: posterRings}[st]({gens, G, slots, nameOf, short, lifeOf, pal, years, root, living});
  const title = poster.title ?? `The family of ${root.name}`, sub = [`${plural(seen.size, 'ancestor')} in ${plural(G, 'generation')}`, years && yearsText(years)].filter(Boolean).join(' · '); let fs = 50; while (fs > 18 && textW(title, `600 ${fs}px Fraunces`) > W - 170) fs--;
  const text = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><style><![CDATA[${$('#fonts').textContent}]]></style><rect width="${W}" height="${H}" fill="${pal.bg}"/>${draw.body}
    <rect x="34" y="34" width="${W - 68}" height="${H - 68}" fill="none" stroke="${pal.line}" stroke-width="1.5"/><rect x="41" y="41" width="${W - 82}" height="${H - 82}" fill="none" stroke="${pal.line}" stroke-width=".6"/>
    <text x="${W / 2}" y="${H - 158}" text-anchor="middle" style="font:600 ${fs}px Fraunces,Georgia,serif;fill:${pal.ink}">${esc(title)}</text><text x="${W / 2}" y="${H - 122}" text-anchor="middle" style="font:500 17px Figtree,sans-serif;fill:${pal.soft}">${esc(sub)}</text><text x="${W / 2}" y="${H - 74}" text-anchor="middle" style="font:400 11.5px Figtree,sans-serif;fill:${pal.soft}">${esc(draw.legend)}</text></svg>`;
  return {text, w: W, h: H, named: draw.named, total: slots.length, left: draw.left || 0};
}
// branches grow upwards, a leaf for every ancestor
function posterTree({gens, G, slots, nameOf, short, lifeOf, pal, root, living}){
  const cx = 500, cy = 985, span = Math.PI * 1.12, shrink = .86, tot = (1 - shrink ** Math.max(1, G)) / (1 - shrink), rho = g => .1 + .9 * (1 - shrink ** g) / (1 - shrink) / tot, greens = ['#5f7f4a', '#7d9a55', '#47705a', '#93a35c', '#6c8f6b', '#a08d4a', '#587a3c', '#88a878'];
  const pt = (t, r) => { const a = (t - .5) * span; return [cx + (G > 8 ? 400 : 345) * r * Math.sin(a), cy - (G > 8 ? 830 : 790) * r * Math.cos(a) * (.9 + .1 * Math.cos(a))]; }, wd = s => .9 + 1.7 * Math.sqrt(s.w), out = [], leaves = [], names = []; let named = 0;
  const top = gens[0][0], rnd = seeded(5 + slots.length), tone = ['#7d6349', '#45321f', '#b59773']; top.p = [cx, cy - 70]; const tw = wd(top) * 1.5; top.wd = tw;
  for (const gen of gens.slice(1)) for (const s of gen){
    s.p = pt(s.at, rho(s.g)); s.wd = wd(s); const c = s.kid.p, up = s.g === 1 ? [cx, cy - 130] : pt(s.kid.at, (rho(s.g) + rho(s.g - 1)) / 2), dn = pt(s.at, rho(s.g) - (rho(s.g) - rho(s.g - 1)) * .55), w0 = Math.min(s.wd * 1.18, s.kid.wd * .94), x = up[0] - c[0], y = up[1] - c[1], l = Math.hypot(x, y) || 1, off = Math.sign(x * (s.p[1] - c[1]) - y * (s.p[0] - c[0])) * Math.max(0, s.kid.wd * .92 - w0) * .5, back = s.kid.wd * (s.g === 1 ? .9 : .5);
    out.push(woodSVG(wood([c[0] - y / l * off - x / l * back, c[1] + x / l * off - y / l * back], [up[0] - y / l * off, up[1] + x / l * off], dn, s.p, w0, s.wd * .84, rnd), 1, tone));
  }
  const foot = cy + 118, bole = []; for (const z of [-1, 1, -.55, .5]) bole.push(woodSVG(wood([cx + tw * .42 * z, foot - tw * .75], [cx + tw * .6 * z, foot - tw * .2], [cx + tw * 1.1 * z, foot - 2], [cx + tw * 1.75 * z, foot + 3], tw * .5, 1.2, rnd, .1, true), 1, tone));
  bole.push(woodSVG(wood([cx, foot + 2], [cx + tw * .05, foot - 70], [cx - tw * .06, foot - 130], top.p, tw * 1.25, tw * .74, rnd, .75, true), 1, tone), `<path d="M${cx - 190} ${foot}Q${cx} ${foot - 10} ${cx + 190} ${foot}Q${cx} ${foot + 12} ${cx - 190} ${foot}Z" fill="#93a35c" fill-opacity=".8"/>`); out.unshift(...bole);
  for (const s of slots){
    const [x, y] = s.p, k = pt(s.at, rho(s.g) - .02), an = Math.atan2(y - k[1], x - k[0]), room = (s.b - s.a) * span * 560 * rho(s.g), L = clamp(Math.min(34 - s.g * 1.9, 9 + room * .7), 5, 32), h = L * .3, col = greens[(branchOf(s) * 2 + (s.n & 1) + s.g) % 8], deg = f1(an * 180 / Math.PI);
    leaves.push(`<g fill-opacity="${living.has(s.pid) ? .45 : .95}">${leafletSVG(leafShape(x, y, an, L, (s.n & 1 ? 1 : -1) * .07), col, L < 12)}</g>`);
    const flip = Math.cos(an) < 0, end = s.fa || s.mo, space = s.g < G ? Math.hypot(...[0, 1].map(i => pt(s.at, rho(s.g + 1))[i] - s.p[i])) - L * .6 : 130, wall = ((Math.cos(an) < 0 ? x - 50 : 950 - x) / Math.max(.05, Math.abs(Math.cos(an)))) - L - 6, roof = (Math.sin(an) < 0 ? (y - 50) / Math.max(.05, -Math.sin(an)) : 999) - L - 6, most = Math.min(space, wall, roof); let t = nameOf(s); if (!t) continue; let fs = clamp(room * .62, 0, 15.5 - s.g * .75);
    if (textW(t, `600 ${fs}px Figtree`) > most) t = short(s); const tl = textW(t, `600 ${fs}px Figtree`); if (tl > most) fs *= Math.max(0, most) / tl; if (fs < 4.2) continue; named++;
    const yr = lifeOf(s), y2 = yr && fs > 7 && room > fs * 2.6; names.push(`<g transform="translate(${f1(x)} ${f1(y)}) rotate(${flip ? f1(+deg + 180) : deg})" text-anchor="${flip ? 'end' : 'start'}" style="paint-order:stroke;stroke:${pal.bg};stroke-width:${f1(fs * .28)}px;stroke-linejoin:round;fill:${pal.ink}"><text x="${flip ? f1(-L - 3) : f1(L + 3)}" y="${f1(y2 ? fs * .02 : fs * .35)}" style="font:600 ${f1(fs)}px Figtree,sans-serif">${esc(t)}</text>${y2 ? `<text x="${flip ? f1(-L - 3) : f1(L + 3)}" y="${f1(fs * .98)}" style="font:400 ${f1(fs * .74)}px Figtree,sans-serif;fill:${pal.soft}">${esc(yr)}</text>` : ''}</g>`);
  }
  const rn = root.name; return {body: out.join('') + leaves.join('') + names.join('') + `<text x="${cx}" y="${cy + 146}" text-anchor="middle" style="font:600 19px Fraunces,Georgia,serif;fill:${pal.ink}">${esc(rn)}</text>`, named, legend: 'Every leaf is an ancestor. A thicker branch leads to more of them.'};
}
// every ancestor a star; the longer the life, the brighter
// what the night sky and the tree rings look like, on the poster and as shapes of the tree
const SKY = {bg: '#0e1a2f', ink: '#f4ecd8', soft: '#a9b4c9', ring: '#5a6d92', line: '#8fa3cb', sun: '#fff3cf', stars: ['#f7d9a0', '#a9cdf5', '#f3b9a8', '#c5e3c1']}, SKY_VARS = {'--bg': SKY.bg, '--ink': SKY.ink, '--muted': SKY.soft, '--card': '#18263f', '--cardline': '#33476c', '--line': SKY.ring};
const starSize = (l, g) => clamp((1.3 + (l && !l.estE && !l.estS ? l.e - l.s : 45) / 32) * (1.35 - g * .06), 1, 5), starDrift = (n, g) => g > 2 ? Math.sin(n * 12.9898) * .22 : 0; // the longer the life, the larger; a little off the circle
const RING_WOODS = [['#c98f58', '#d8a873'], ['#b97a45', '#c98f58'], ['#a9693b', '#bd8250'], ['#c4854f', '#dbb184']], RING = {bark: '#5b3a22', sap: '#ead3b4', heart: '#f4dfc0', ink: '#2f1c0f'};
// one piece of a ring between two angles, clockwise from the top
function ringPiece(a, b, r1, r2, cx = 0, cy = 0){
  const pt = (a, r) => `${f1(cx + r * Math.sin(a))} ${f1(cy - r * Math.cos(a))}`, big = b - a > Math.PI ? 1 : 0;
  return b - a > 6.27 ? `M${pt(a, r2)}A${f1(r2)} ${f1(r2)} 0 1 1 ${pt(a + Math.PI, r2)}A${f1(r2)} ${f1(r2)} 0 1 1 ${pt(a, r2)}M${pt(a, r1)}A${f1(r1)} ${f1(r1)} 0 1 0 ${pt(a + Math.PI, r1)}A${f1(r1)} ${f1(r1)} 0 1 0 ${pt(a, r1)}Z` : `M${pt(a, r1)}L${pt(a, r2)}A${f1(r2)} ${f1(r2)} 0 ${big} 1 ${pt(b, r2)}L${pt(b, r1)}A${f1(r1)} ${f1(r1)} 0 ${big} 0 ${pt(a, r1)}Z`;
}
// the name on a piece th thick and arc long: bent along the ring if it is readable there, else across it
function ringName(full, short, th, arc){
  for (const t of [full, short]){ const fs = Math.min(15, th * .62, .9 * arc / textW(t, '600 1px Figtree')); if (fs >= 6) return {t, fs, bent: true}; }
  const fs = Math.min(9, arc * .75, .92 * th / textW(short, '600 1px Figtree')); return fs >= 3.6 ? {t: short, fs, bent: false} : null;
}
// the lines a bent name and the years under it run along: upright, whichever side of the circle they are on
function ringLines(a, b, rm, th, fs, yr){ const low = Math.cos((a + b) / 2) < 0, two = !!yr && th > fs * 2.3, r = low ? rm + fs * (two ? -.1 : .35) : rm - fs * (two ? -.1 : .35); return {low, two, r, ry: low ? r + fs * .95 : r - fs * .95}; }
const ringArc = (a, b, r, low, cx = 0, cy = 0) => { const pt = a => `${f1(cx + r * Math.sin(a))} ${f1(cy - r * Math.cos(a))}`, big = b - a > Math.PI ? 1 : 0; return low ? `M${pt(b)}A${f1(r)} ${f1(r)} 0 ${big} 0 ${pt(a)}` : `M${pt(a)}A${f1(r)} ${f1(r)} 0 ${big} 1 ${pt(b)}`; };
function posterSky({gens, slots, G, nameOf, short, lifeOf, pal, root, living}){
  const cx = 500, cy = 600, R = g => g ? 62 + (418 - 62) * ((g - 1) / Math.max(1, G - 1)) ** .86 : 0, out = [], stars = [], names = [], rnd = seeded(7 + slots.length), boxes = []; let named = 0;
  const pt = (t, r) => { const a = (t - .25) * 2 * Math.PI; return [cx + r * Math.sin(a), cy - r * Math.cos(a)]; }; gens[0][0].p = [cx, cy];
  const dust = Array.from({length: 420}, () => `<circle cx="${f1(50 + rnd() * 900)}" cy="${f1(50 + rnd() * 1130)}" r="${f1(.3 + rnd() * .5)}" opacity="${f1(.12 + rnd() * .22)}"/>`).join('');
  for (const s of slots){ const j = starDrift(s.n, s.g); s.p = pt(s.at, R(s.g) + j * (R(Math.min(G, s.g + 1)) - R(s.g - 1)) / 2 * (s.g === G ? .6 : 1)); }
  for (const s of slots) out.push(`<path d="M${f1(s.kid.p[0])} ${f1(s.kid.p[1])}L${f1(s.p[0])} ${f1(s.p[1])}" stroke-opacity="${f1(clamp(.85 - s.g * .06, .25, .8))}"/>`);
  for (const s of slots){
    const r = starSize(living.has(s.pid) ? null : lifeRange(P(s.pid)), s.g), c = SKY.stars[branchOf(s) - 1]; s.r = r; boxes.push([s.p[0] - r, s.p[1] - r, s.p[0] + r, s.p[1] + r]);
    stars.push(`<circle cx="${f1(s.p[0])}" cy="${f1(s.p[1])}" r="${f1(r * 2.6)}" fill="${c}" opacity=".13"/><circle cx="${f1(s.p[0])}" cy="${f1(s.p[1])}" r="${f1(r)}" fill="${c}"/>`);
  }
  const free = b => b[0] > 50 && b[2] < 950 && !boxes.some(t => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]); boxes.push([cx - 70, cy - 8, cx + 70, cy + 32]);
  for (const s of slots){ const full = nameOf(s); if (!full) continue; const y = lifeOf(s); done: for (const [t, fs] of [[full, 14.5 - s.g * .75], [short(s), 12.5 - s.g * .75], [short(s), 6.2]]){ if (fs < 5.6) continue; const w = Math.max(textW(t, `500 ${fs}px Figtree`), y ? textW(y, `400 ${fs * .8}px Figtree`) : 0), h = y ? fs * 1.95 : fs * 1.1; for (const [dx, an] of s.p[0] >= cx ? [[1, 'start'], [-1, 'end']] : [[-1, 'end'], [1, 'start']]) for (const dy of [0, -h * .6, h * .6]){ const x = s.p[0] + dx * (s.r + 4), top = s.p[1] + dy - h / 2, b = [dx > 0 ? x : x - w, top, dx > 0 ? x + w : x, top + h]; if (!free(b)) continue; boxes.push(b); named++; names.push(`<text x="${f1(x)}" y="${f1(top + fs * .85)}" text-anchor="${an}" style="font:500 ${f1(fs)}px Figtree,sans-serif;fill:${pal.ink};paint-order:stroke;stroke:${pal.bg};stroke-width:${f1(fs * .3)}px;stroke-linejoin:round">${esc(t)}${y ? `<tspan x="${f1(x)}" dy="${f1(fs * .95)}" style="font:400 ${f1(fs * .8)}px Figtree,sans-serif;fill:${pal.soft}">${esc(y)}</tspan>` : ''}</text>`); break done; } } }
  const rings = Array.from({length: G}, (_, i) => `<circle cx="${cx}" cy="${cy}" r="${f1(R(i + 1))}"/>`).join('');
  return {body: `<g fill="#fff">${dust}</g><g fill="none" stroke="${pal.line}" stroke-width=".5" opacity=".35" stroke-dasharray="1 5">${rings}</g><g stroke="${SKY.line}" stroke-width=".9" fill="none">${out.join('')}</g>${stars.join('')}<circle cx="${cx}" cy="${cy}" r="17" fill="#fff3cf" opacity=".18"/><circle cx="${cx}" cy="${cy}" r="6.5" fill="#fff3cf"/><text x="${cx}" y="${cy + 26}" text-anchor="middle" style="font:600 15px Fraunces,Georgia,serif;fill:${pal.ink};paint-order:stroke;stroke:${pal.bg};stroke-width:4px">${esc(root.name)}</text>${names.join('')}`, named, legend: 'Every star is an ancestor, one circle for each generation. The larger the star, the longer the life.'};
}
// a slice through time: the centre is now, every ring reaches back to the year someone was born
function posterRings({gens, slots, G, nameOf, short, lifeOf, pal, root, living}){
  const cx = 500, cy = 600, born = new Map(), y0 = (living.has(root.id) ? byYear(root) && Math.ceil(byYear(root) / 10) * 10 : byYear(root)) || (byYear(P(gens[1]?.[0]?.pid)) || new Date().getFullYear() - 30) + 30; let est = 0; born.set(gens[0][0], y0);
  for (const s of slots){ let y = byYear(P(s.pid)); const k = born.get(s.kid); if (!y || y >= k || living.has(s.pid)){ y = k - 30; // a ring must not give away a living person's year
      s.guess = true; est++; } born.set(s, y); }
  const lo = Math.min(...born.values(), y0 - 1), R = y => 46 + (430 - 46) * (y0 - y) / (y0 - lo), T = t => (t - .25) * 2 * Math.PI, pt = (a, r) => `${f1(cx + r * Math.sin(a))} ${f1(cy - r * Math.cos(a))}`, out = [], names = [], defs = []; let named = 0;
  for (const s of slots){
    const r1 = R(born.get(s.kid)), r2 = R(born.get(s)), a = T(s.a), b = T(s.b), c = RING_WOODS[branchOf(s) - 1][s.g % 2];
    out.push(`<path d="${ringPiece(a, b, r1, r2, cx, cy)}" fill="${c}" fill-opacity="${s.guess ? .45 : 1}"/>`);
    const th = r2 - r1, rm = (r1 + r2) / 2, arc = (b - a) * rm; if (!nameOf(s) || th < 5) continue;
    const nm = ringName(nameOf(s), short(s), th, arc); if (!nm) continue; const {t, fs} = nm, yr = lifeOf(s), m = (a + b) / 2; named++;
    if (nm.bent){
      const id = `pr${s.g}-${s.n}`, l = ringLines(a, b, rm, th, fs, yr), line = (r, i, t, w, fs) => { defs.push(`<path id="${id}${i}" d="${ringArc(a, b, r, l.low, cx, cy)}"/>`); names.push(`<text text-anchor="middle" style="font:${w} ${f1(fs)}px Figtree,sans-serif"><textPath href="#${id}${i}" startOffset="50%">${esc(t)}</textPath></text>`); };
      line(l.r, '', t, 600, fs); if (l.two) line(l.ry, 'y', yr, 400, fs * .78);
    } else { const d = m * 180 / Math.PI - 90; names.push(`<text transform="translate(${pt(m, rm)}) rotate(${f1(Math.sin(m) < 0 ? d + 180 : d)})" text-anchor="middle" y="${f1(fs * .35)}" style="font:600 ${f1(fs)}px Figtree,sans-serif">${esc(t)}</text>`); }
  }
  const grain = [], step = y0 - lo > 260 ? 100 : 50; for (let y = Math.ceil(lo / 10) * 10; y < y0; y += 10) if (y % step) grain.push(`<circle cx="${cx}" cy="${cy}" r="${f1(R(y))}" stroke-width=".35" opacity=".35"/>`);
  const marks = []; for (let y = Math.ceil(lo / step) * step; y < y0 - 8; y += step) marks.push(`<circle cx="${cx}" cy="${cy}" r="${f1(R(y))}" fill="none" stroke="${pal.ink}" stroke-width=".8" opacity=".55" stroke-dasharray="3 3"/><g transform="translate(${cx} ${f1(cy - R(y))})"><rect x="-17" y="-7" width="34" height="14" rx="7" fill="${pal.bg}"/><text text-anchor="middle" y="3.8" style="font:600 10.5px Figtree,sans-serif;fill:${pal.ink}">${y}</text></g>`);
  const nm = firstName(root); return {body: `<defs>${defs.join('')}</defs><circle cx="${cx}" cy="${cy}" r="441" fill="#5b3a22"/><circle cx="${cx}" cy="${cy}" r="433" fill="#ead3b4"/><g stroke="${pal.bg}" stroke-width=".8">${out.join('')}</g><g fill="none" stroke="#5b3a22">${grain.join('')}</g><g fill="#2f1c0f">${names.join('')}</g>${marks.join('')}<circle cx="${cx}" cy="${cy}" r="46" fill="#f4dfc0" stroke="#5b3a22" stroke-width="1"/><text x="${cx}" y="${cy + 2}" text-anchor="middle" style="font:600 ${f1(Math.min(16, 78 / Math.max(1, textW(nm, '600 1px Fraunces'))))}px Fraunces,Georgia,serif;fill:${pal.ink}">${esc(nm)}</text>${living.has(root.id) || !byYear(root) ? '' : `<text x="${cx}" y="${cy + 17}" text-anchor="middle" style="font:400 10.5px Figtree,sans-serif;fill:${pal.soft}">${y0}</text>`}`, named, left: est, legend: `Like the rings of a tree, but the past lies outside: each piece ends in the year that ancestor was born.${est ? ' Pale pieces: year estimated or left out.' : ''}`};
}
function openPoster(id = state.focus){ if (D) step(() => { state.page = {k: 'poster', id}; }); }
function posterHTML(id){
  if (poster.id !== id || poster.D !== D){ poster.title = null; poster.hide = true; poster.id = id; poster.D = D; }
  const max = Math.min(POSTER_GENS, slotTree(id, POSTER_GENS).gens.length - 1), nm = P(id).name; if (max < 1) return pageFrame('Poster', `<div class="wrap body"><h1>No ancestors yet</h1><p class="lead">A poster needs at least the parents of ${esc(nm)}. Choose someone else first.</p></div>`);
  const use = clamp(poster.gens, Math.min(2, max), max), keep = poster.gens; poster.gens = use; const ex = posterSVG(id); poster.gens = keep; poster.ex = ex; if (poster.url) URL.revokeObjectURL(poster.url); poster.url = URL.createObjectURL(new Blob([ex.text], {type: 'image/svg+xml'}));
  return pageFrame('Poster', `<div class="wrap body pst"><div class="pst-o"><h1>Poster</h1><p class="lead">The ancestors of ${plink(P(id))}, ready to print.</p>
    <div class="seg pst-s" role="group" aria-label="Style">${Object.entries(POSTERS).map(([k, l]) => `<button data-poster="${k}" aria-selected="${k === poster.style}">${l}</button>`).join('')}</div>
    <label>Title<input type="text" id="psTitle" maxlength="70" value="${esc(poster.title ?? `The family of ${nm}`)}" autocomplete="off"></label>
    <label>Generations<select id="psGens">${Array.from({length: max - Math.min(2, max) + 1}, (_, i) => i + Math.min(2, max)).map(n => `<option${n === use ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="chk"><input type="checkbox" id="psHide"${poster.hide ? ' checked' : ''}><span><b>Leave out names and dates of living people</b><br>Only the title and ${esc(firstName(P(id)))}’s own name stay.</span></label>
    <p class="hint" id="psNote">${posterNote(ex)}</p>
    <label>Paper size<select id="psSize">${PAPER.map(([n, w, h]) => `<option value="${n}"${n === (prefs.posterSize || 'A3') ? ' selected' : ''}>${n}, ${w} × ${h} cm</option>`).join('')}</select></label>
    <div class="pa"><button class="btn primary" data-posterdo="png">Download PNG, ${DPI} dpi</button><button class="btn" data-posterdo="svg">Download SVG</button></div><p class="hint" id="psJob" role="status"></p></div>
    <div class="pst-v"><img id="psImg" src="${poster.url}" alt="Preview of the poster" width="${ex.w}" height="${ex.h}"></div></div>`);
}
const posterNote = ex => ex.named < ex.total ? `${ex.named.toLocaleString()} of ${ex.total.toLocaleString()} places in the pedigree carry a name. Fewer generations leave room for more.` : 'Every ancestor carries a name.';
pageEl.addEventListener('click', async e => {
  const s = e.target.closest('[data-poster]'), b = e.target.closest('[data-posterdo]');
  if (s){ poster.style = prefs.poster = s.dataset.poster; savePrefs(); refreshPage(); return; } if (!b || poster.job) return;
  const ex = poster.ex, name = (poster.title ?? `The family of ${P(state.page.id).name}`).replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'Poster';
  if (b.dataset.posterdo === 'svg'){ download(new Blob([ex.text], {type: 'image/svg+xml'}), name + '.svg'); return; }
  const say = t => { const o = $('#psJob'); if (o) o.textContent = t; }, w = PAPER.find(p => p[0] === $('#psSize').value)[1]; poster.job = true; say('Drawing…');
  try { const r = await svgToPNG(ex, Math.round(w / 2.54 * DPI) / ex.w, {progress: v => say(`Drawing… ${Math.round(v * 100)}%`)}); if (await download(r.blob, name + '.png')) toast(`Saved ${name}.png (${r.w.toLocaleString()} × ${r.h.toLocaleString()} px, ${fmtBytes(r.blob.size)})`); } catch (err){ toast('Could not make the poster: ' + err.message + '. Try a smaller size or the SVG.'); }
  poster.job = null; say('');
});
let posterTimer = 0;
pageEl.addEventListener('input', e => { if (e.target.id !== 'psTitle') return; poster.title = e.target.value; clearTimeout(posterTimer); posterTimer = setTimeout(() => { if (state.page?.k !== 'poster') return; const keep = poster.gens; poster.gens = +$('#psGens').value; poster.ex = posterSVG(state.page.id); poster.gens = keep; URL.revokeObjectURL(poster.url); $('#psImg').src = poster.url = URL.createObjectURL(new Blob([poster.ex.text], {type: 'image/svg+xml'})); }, 250); });
pageEl.addEventListener('change', e => { const t = e.target; if (t.id === 'psGens') poster.gens = prefs.posterGens = +t.value; else if (t.id === 'psHide') poster.hide = t.checked; else if (t.id === 'psSize'){ prefs.posterSize = t.value; savePrefs(); return; } else return; savePrefs(); refreshPage(); $('#' + t.id)?.focus(); });

/* =====================================================================
   Context menus — a right click offers what makes sense for what is under it
   ===================================================================== */
const cx = document.createElement('div'); cx.className = 'ctx'; cx.setAttribute('role', 'menu'); cx.hidden = true; document.body.append(cx);
let cxRun = [], cxBack = null, cxKey = 0;
async function copyText(t, what = 'Copied'){ try { await navigator.clipboard.writeText(t); toast(what); } catch (e) { toast('The browser did not allow copying'); } }
const cxView = () => VIEW_NAMES[prefs.view];
function ctxPerson(pid, key){
  const p = P(pid), nm = firstName(p), charted = !state.page && !dlg.open, c = charted && prefs.view === 'tree' && (cardEls.get(key) || cardEls.get(pid)), n = c?.n, k = c && n.key, it = [];
  if (charted && shows(pid)) it.push(['Show details', () => { select(pid, {key}); setPanel(true); }]); else it.push([`Show in the ${cxView()}`, () => goTo(pid, {chart: true})]);
  it.push(['Open profile', () => openProfile(pid)]); if (lifeRange(p)) it.push(['A day in this life', () => openDay(pid)]); if (journeys().has(pid)) it.push(['Life on the map', () => openBrowse('map', 'p:' + pid)]); it.push(['DNA', () => openDNA(pid)], ['Family crest', () => openCrest(pid)], ['Write a note', () => openNote(pid)]);
  if (pid !== state.home && ancestorsDist(state.home).has(pid)) it.push(['Dive to them', () => openDive(pid)]);
  if (hasChildren(p)) it.push(['Butterfly effect', () => showWithout(pid)]);
  if (pid !== state.home) it.push([`How related to ${firstName(P(state.home))}?`, () => openRelate(state.home, pid)]);
  if (n){ it.push('-'); if (n.up) it.push(['Open all ancestors', () => expand(pid, 'up', k, true)]); if (n.upOpen) it.push(['Hide ancestors', () => collapse(pid, 'up', k)]); if (n.down) it.push(['Open all descendants', () => expand(pid, 'down', k, true)]); if (n.downOpen) it.push(['Hide descendants', () => collapse(pid, 'down', k)]); if (n.sib) it.push(['Show brothers and sisters', () => expand(pid, 'sib', k)]); if (n.sibOpen) it.push(['Hide brothers and sisters', () => collapse(pid, 'sib', k)]); }
  it.push('-'); if (pid !== state.root || !charted) it.push([`Start the ${cxView()} from ${nm}`, () => reroot(pid)]); it.push(['Ancestors and descendants', () => bothWays(pid), {k: pid === state.focus ? 'V' : ''}]); if (pid !== state.home) it.push(['Set as home person', () => setHome(pid)]); it.push([quick.isStar(pid) ? 'Remove star' : 'Add star', () => quick.toggle(pid)]);
  const bi = [1, 2, 4, 8].indexOf(branchBits(pid)) + 1; it.push('-'); if (bi) it.push([`Statistics: ${branchInfo()[bi - 1].name}’s branch`, () => showStats(bi, undefined, {...countFrom(), id: hub()})]); if (hasParents(p)) it.push(['Make a poster…', () => openPoster(pid)]); it.push(['Copy name and dates', () => copyText([p.name, lifespan(p)].filter(Boolean).join(', ')), {stay: true}]);
  return {title: p.name, sub: lifespan(p), it};
}
const ctxBranch = i => { const b = branchInfo()[i - 1]; return {title: `${b.name}’s branch`, sub: b.id ? b.role : '', it: [['Statistics', () => showStats(i, undefined, {...countFrom(), id: hub()})], ['Show in the tree', () => branchInTree(i)], ['Show on the map', () => branchOnMap(i)]]}; };
function ctxPlace(key){
  const n = placeIndex().get(key), it = [['Everyone in this place', () => openBrowse('places', key)]]; if (n && n.evs.some(x => placeFix().fix.has(placeKey(x.e.place)))) it.push(['Show on the map', () => openBrowse('map', 'l:' + key)]);
  const g = gmapsURL(key); if (g) it.push(['Open in Google Maps', null, {href: g}]); it.push('-', ['Copy place name', () => copyText(key), {stay: true}]); return {title: placeParts(key)[0] || key, sub: placeParts(key).slice(1).join(', '), it};
}
const ctxSurname = s => { const ps = surnameIndex().get(s) || []; return {title: s, sub: plural(ps.length, 'person', 'people'), it: [['Open surname page', () => openBrowse('surnames', s)], [`Highlight in the ${cxView()}`, () => step(() => { state.page = null; state.hl = {pids: new Set(ps.map(p => p.id)), pairs: null, label: `${s}: ${plural(ps.length, 'person', 'people')}`}; applyHL(); })], '-', ['Copy surname', () => copyText(s), {stay: true}]]}; };
const ctxSource = id => { const t = sourceIndex().get(id)?.title || id; return {title: t, sub: 'Source', it: [['Open source page', () => openBrowse('sources', id)], '-', ['Copy title', () => copyText(t), {stay: true}]]}; };
function ctxField(el){ // a text field: the usual editing commands
  const has = el.selectionStart !== el.selectionEnd, put = t => { el.focus(); el.setRangeText(t, el.selectionStart, el.selectionEnd, 'end'); el.dispatchEvent(new Event('input', {bubbles: true})); }, cut = () => el.value.slice(el.selectionStart, el.selectionEnd);
  return {it: [['Cut', async () => { const t = cut(); await copyText(t, 'Cut'); put(''); }, {off: !has, stay: true}], ['Copy', () => copyText(cut()), {off: !has, stay: true}], ['Paste', async () => { let t = null; try { t = await navigator.clipboard.readText(); } catch (e) { el.focus(); toast('The browser did not allow pasting from here. Use Ctrl+V or ⌘V.'); } if (t != null) put(t.replace(/\s*\n\s*/g, ' ')); }, {stay: true}], '-', ['Select all', () => { el.focus(); el.select(); }, {off: !el.value, stay: true}], ['Clear', () => { el.select(); put(''); }, {off: !el.value, stay: true}]]};
}
const ctxNav = () => [['Back', goBack, {k: '⌫', off: !(nav.i > 0)}], ['Overview', overview, {k: 'H'}]];
function ctxChart(e){
  const r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, z = f => animateCam(zoomedAt(x, y, cam.k * f)), it = [...ctxNav(), '-', ['Zoom in here', () => z(1.6)], ['Zoom out', () => z(1 / 1.6)], ['Fit to screen', fitView, {k: 'F'}], '-'];
  if (state.hl) it.push(['Clear highlight', clearHL]); if (prefs.view === 'tree') it.push(['Reset the tree', resetTree, {k: 'R'}]); if (prefs.view !== 'film' && prefs.view !== 'time') it.push([state.tt ? 'End time travel' : 'Time travel', () => setTT(!state.tt), {k: 'T'}]); if (prefs.view === 'film') it.push([film.on ? 'Pause the film' : 'Play the film', () => playFilm(!film.on)]);
  if (prefs.view === 'tree' || prefs.view === 'time') it.push([prefs.minimap === false ? 'Show minimap' : 'Hide minimap', toggleMinimap, {k: 'M'}]); it.push(['Download image…', openExport, {k: 'E'}]); return {title: cap(cxView()), it};
}
function ctxMap(e){
  const b = e.target.getBoundingClientRect(), q = mapHit(e), x = e.clientX - b.left, y = e.clientY - b.top;
  if (q && q.items.length === 1){ const i = q.items[0], o = ctxPlace(i.s.key); o.sub = [o.sub, plural(i.pids.size, 'person', 'people')].filter(Boolean).join(' · '); o.it = o.it.filter(a => a[0] !== 'Show on the map'); o.it.unshift(['Who was here?', () => mapChoose({items: [i]})]); return o; }
  if (q) return {title: q.name, sub: `${plural(q.items.length, 'place')} close together`, it: [['Zoom in on them', () => mapOpen(q)], ['Branches and places', () => mapChoose({items: q.items})], '-', ...q.items.slice(0, 8).map(i => [`${i.s.how === 'area' ? 'Somewhere in ' : ''}${i.s.name}`, () => mapChoose({items: [i]})])]};
  const one = mapPerson(mp.key); return {title: 'Map', it: [['Zoom in here', () => mapZoom(2, x, y, MOVE)], ['Zoom out', () => mapZoom(.5, x, y, MOVE)], ['Show all', () => mapFit(), {k: 'F'}], '-', one ? ['Family map', () => openBrowse('map')] : [prefs.mapMoves === false ? 'Show moves' : 'Hide moves', () => $('[data-mapdo=moves]').click()], [prefs.mapNames === false ? 'Show names' : 'Hide names', mapNames, {k: 'N'}], ['Save as image', () => $('[data-mapdo=png]').click()], '-', ['Back', goBack, {off: !(nav.i > 0)}]]};
}
async function savePhoto(img){ try { const b = await (await fetch(img.src)).blob(), ext = (b.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace('svg+xml', 'svg'); if (await download(b, (img.title || img.alt || 'Photo').replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.' + ext)) toast('Photo saved'); } catch (e) { toast('Could not save this photo'); } }
function ctxPage(){
  const g = state.page, own = g.id && D.people.has(g.id) ? ctxPerson(g.id) : null, end = [['Back', goBack, {k: '⌫', off: !(nav.i > 0)}], [`Close and show the ${cxView()}`, closePage, {k: 'Esc'}]];
  if (own){ if (g.k === 'person') own.it = own.it.filter(x => x[0] !== 'Open profile'); own.it.push('-', ...end); return own; } return {title: cap(pageName(g)), it: [...end, '-', ['Search', () => q.focus(), {k: '/'}], ['Overview', overview, {k: 'H'}]]};
}
function ctxFor(e, t){
  const near = s => t.closest?.(s), inDlg = dlg.open, d = near('[data-place],[data-sur],[data-src],[data-go],[data-profile],[data-chain],[data-mapsel]')?.dataset;
  if (near('input:not([type=range],[type=checkbox],[type=radio],[type=file]),textarea')) return ctxField(near('input,textarea'));
  const lb = near('.lightbox'); if (lb) return {it: [['Close', () => lb.remove()], ['Save photo', () => savePhoto(lb.querySelector('img'))]]};
  if (!D) return {it: [['Open GEDCOM file…', () => act('open'), {k: 'O'}], ['Load sample family', () => act('sample')], '-', ['Keyboard shortcuts', showKeys, {k: '?'}]]};
  const dp = near('.dv-pic img'); if (dp) return {title: dp.title, it: [[dp.parentNode.classList.contains('full') ? 'Fit to the window' : 'Enlarge', () => zoomDoc()], ['Save picture', () => savePhoto(dp)], '-', ['Close', () => dlg.close(), {k: 'Esc'}]]};
  const db = near('[data-doc]'); if (db) return {title: 'Document', sub: db.title, it: [['Open', () => db.click()]]};
  const ph = near('.gal img'); if (ph) return {title: ph.title || 'Photo', it: [['View larger', () => zoomImage({target: ph})], ['Save photo', () => savePhoto(ph)]]};
  if (d){ const id = d.go || d.profile || d.chain; if (id && D.people.has(id)) return ctxPerson(id); if (d.place != null || d.mapsel != null) return ctxPlace(d.place ?? d.mapsel); if (d.sur != null) return ctxSurname(d.sur); if (d.src != null) return ctxSource(d.src); }
  const bb = near('[data-lit],[data-branch],[data-stats]'), bi = bb && +(bb.dataset.lit || bb.dataset.branch || bb.dataset.stats); if (bi) return ctxBranch(bi);
  const hit = near('.res[data-i]'); if (hit){ const h = hits[+hit.dataset.i], id = h?.id ?? h?.p?.id; if (id && D.people.has(id)) return ctxPerson(id); if (h) return {title: h.name, it: [['Open', () => choose(+hit.dataset.i)]]}; }
  if (inDlg) return {it: [['Close', () => dlg.close(), {k: 'Esc'}]]};
  if (near('#psImg')) return {title: 'Poster', it: [['Download PNG', () => $('[data-posterdo=png]').click()], ['Download SVG', () => $('[data-posterdo=svg]').click()], '-', ...Object.entries(POSTERS).filter(([k]) => k !== poster.style).map(([k, l]) => [`Style: ${l}`, () => $(`[data-poster=${k}]`).click()])]};
  if (t.id === 'mapCv') return ctxMap(e);
  if (near('#page,.page')) return ctxPage();
  const el = near('[data-pid]'); if (el && D.people.has(el.dataset.pid)) return ctxPerson(el.dataset.pid, el.dataset.key);
  if (near('#panel')) return ctxPerson(state.focus);
  if (near('#stage') && !near('.ctl,.rail,.genhead,.hlpill')){ const h = hitAt(e); return h ? ctxPerson(h.pid, h.key) : ctxChart(e); }
  if (near('#stage')) return ctxChart(e);
  return {title: state.fileName, it: [...ctxNav(), ['Search', () => q.focus(), {k: '/'}], '-', ['Open another file…', () => act('open'), {k: 'O'}], ['About this file', () => openBrowse('file')], ['Keyboard shortcuts', showKeys, {k: '?'}]]};
}
function closeCtx(back){ if (cx.hidden) return; cx.hidden = true; if (back) cxBack?.focus?.({preventScroll: true}); cxBack = null; }
function openCtx(m, x, y){
  cxRun = []; const tidy = m.it.filter((a, i, l) => a !== '-' || (i && i < l.length - 1 && l[i - 1] !== '-')); // no lines at the ends or twice
  cx.innerHTML = (m.title ? `<div class="ctx-t"><b>${esc(m.title)}</b>${m.sub ? `<span>${esc(m.sub)}</span>` : ''}</div>` : '') + tidy.map(a => { if (a === '-') return '<hr>'; const [l, fn, o = {}] = a; cxRun.push([fn, o]); if (o.href) return `<a role="menuitem" data-cx="${cxRun.length - 1}" href="${esc(o.href)}" target="_blank" rel="noopener noreferrer"><span>${esc(l)}</span></a>`; return `<button role="menuitem" data-cx="${cxRun.length - 1}"${o.off ? ' disabled' : ''}><span>${esc(l)}</span>${o.k ? `<kbd>${esc(o.k)}</kbd>` : ''}</button>`; }).join('');
  cxBack = document.activeElement; (dlg.open ? dlg : document.body).append(cx); cx.hidden = false; cx.style.maxHeight = innerHeight - 16 + 'px'; cx.style.left = cx.style.top = '0px';
  const r = cx.getBoundingClientRect(), px = clamp(x + r.width + 8 > innerWidth ? x - r.width : x, 8, Math.max(8, innerWidth - r.width - 8)), py = clamp(y + r.height + 8 > innerHeight ? y - r.height : y, 8, Math.max(8, innerHeight - r.height - 8)); cx.style.left = px - r.left + 'px'; cx.style.top = py - r.top + 'px'; cx.scrollTop = 0;
  cx.querySelector('a,button:not([disabled])')?.focus({preventScroll: true});
}
document.addEventListener('contextmenu', e => {
  if (e.shiftKey && performance.now() - cxKey > 600) return; // Shift and right click still reaches the browser's own menu
  e.preventDefault(); if (cx.contains(e.target) || (!cx.hidden && performance.now() - cxKey < 600)) return; closeMenu(); hideTip(); const sel = String(getSelection()).trim(); let t = e.target, x = e.clientX, y = e.clientY, m;
  if (performance.now() - cxKey < 600){ // from the keyboard: what has the focus, or else the selected person
    t = document.activeElement; const own = t && t !== document.body && !stage.contains(t) && t.id !== 'page' ? t : null, c = !own && D && !state.page && prefs.view === 'tree' && cardEls.get(state.focus), b = own ? own.getBoundingClientRect() : stage.getBoundingClientRect();
    if (own){ x = b.left + Math.min(30, b.width / 2); y = b.top + b.height; } else { x = b.left + (c ? clamp(cam.x + c.x * cam.k, 20, b.width - 20) : b.width / 2); y = b.top + (c ? clamp(cam.y + c.y * cam.k, 20, b.height - 20) : b.height / 3); }
    m = own ? ctxFor(e, own) : D ? state.page ? ctxPage() : ctxPerson(state.focus) : ctxFor(e, document.body);
  } else m = ctxFor(e, t);
  if (sel && D && !t.closest?.('input,textarea') && getSelection().containsNode(t, true)) m.it.unshift(['Copy selected text', () => copyText(sel), {stay: true}], ...(sel.length < 40 && !sel.includes('\n') ? [[`Search for “${sel}”`, () => { q.value = sel; q.focus(); showResults(); }]] : []), '-');
  openCtx(m, x, y);
});
document.addEventListener('keydown', e => { if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) cxKey = performance.now(); }, true);
cx.addEventListener('click', e => { const b = e.target.closest('[data-cx]'); if (!b) return; const [fn, o] = cxRun[+b.dataset.cx]; if (o.href){ closeCtx(true); return; } e.stopPropagation(); closeCtx(true); if (dlg.open && !o.stay) dlg.close(); fn(); });
cx.addEventListener('keydown', e => {
  e.stopPropagation(); const all = [...cx.querySelectorAll('a,button:not([disabled])')], i = all.indexOf(document.activeElement), to = {ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: all.length - 1}[e.key];
  if (to != null){ e.preventDefault(); all[(to + all.length) % all.length]?.focus(); } else if (e.key === 'Escape' || e.key === 'Tab'){ e.preventDefault(); closeCtx(true); } else if (e.key === ' ' && document.activeElement.matches('.ctx a')){ e.preventDefault(); document.activeElement.click(); }
});
cx.addEventListener('pointermove', e => { const b = e.target.closest('a,button:not([disabled])'); if (b && b !== document.activeElement) b.focus({preventScroll: true}); });
document.addEventListener('pointerdown', e => { // a click elsewhere only closes the menu
  if (cx.hidden || cx.contains(e.target)) return; closeCtx(); if (e.button) return; e.preventDefault(); e.stopPropagation();
  const eat = c => { c.preventDefault(); c.stopPropagation(); }; document.addEventListener('click', eat, {capture: true, once: true}); setTimeout(() => document.removeEventListener('click', eat, true), 500);
}, true);
document.addEventListener('wheel', e => { if (!cx.contains(e.target)) closeCtx(); }, {capture: true, passive: true}); addEventListener('resize', () => closeCtx()); addEventListener('blur', () => closeCtx());

/* =====================================================================
   Family calendar — birthdays, weddings and days to remember, month by month
   ===================================================================== */
const CAL_KIND = {BIRT: 'Birthdays', MARR: 'Weddings', DEAT: 'Remembrance days'}, CAL_WHO = {all: 'Everyone', living: 'Living people', anc: 'Ancestors of the home person'}, MLONG = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const calDays = () => memo('calDays', () => allEvents().filter(({e}) => CAL_KIND[e.tag] && e.date && !e.date.qual && e.date.m && e.date.d && e.date.d <= [0, 31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][e.date.m]).map(x => ({...x, m: x.e.date.m, d: x.e.date.d, y: x.e.date.y})));
const calLiving = () => memo('calLiving', () => livingPeople());
function calList(){ // what the current choice shows
  const who = prefs.calWho || 'all', off = new Set(prefs.calOff || []), L = who === 'living' ? calLiving() : null, A = who === 'anc' ? ancestorsDist(state.home) : null, seen = new Set();
  return calDays().filter(x => {
    if (off.has(x.e.tag)) return false;
    if (L && (x.e.tag === 'DEAT' || !L.has(x.pid) || (x.pid2 && !L.has(x.pid2)) || (x.e.tag === 'MARR' && P(x.pid).fams.some(f => F(f).divorced && F(f).events.includes(x.e))))) return false;
    if (A && !A.has(x.pid) && !(x.pid2 && A.has(x.pid2))) return false;
    const k = `${x.e.tag} ${x.pid} ${x.pid2 || ''} ${x.y}-${x.m}-${x.d}`; if (seen.has(k)) return false; seen.add(k); return true; // the same date recorded twice
  });
}
// a month that has passed is shown for next year
const calYear = (m, t = new Date()) => t.getFullYear() + (m < t.getMonth() + 1 ? 1 : 0), leapYear = y => !(y % 4) && (y % 100 !== 0 || !(y % 400)), calDay = (x, y) => x.m === 2 && x.d === 29 && !leapYear(y) ? 28 : x.d;
const calWho = x => x.pid2 ? `${P(x.pid).name} and ${P(x.pid2).name}` : P(x.pid).name;
function calWhat(x, y){
  const n = y - x.y, L = calLiving().has(x.pid) && (!x.pid2 || calLiving().has(x.pid2));
  return x.e.tag === 'BIRT' ? (L ? n > 0 ? `turns ${n}` : 'born' : `born ${plural(n, 'year')} ago`) : x.e.tag === 'MARR' ? (L ? plural(n, 'year') + ' married' : `married ${plural(n, 'year')} ago`) : `died ${plural(n, 'year')} ago`;
}
const calRound = (x, y) => { const n = y - x.y; return n > 0 && (n % 25 === 0 || (n % 10 === 0 && n <= 100)); };
function openCal(m){ if (D) step(() => { state.page = {k: 'cal', key: m || new Date().getMonth() + 1}; }); }
function calHTML(m){
  const t = new Date(), y = calYear(m, t), all = calList(), per = Array(13).fill(0); for (const x of all) per[x.m]++;
  const list = all.filter(x => x.m === m).map(x => ({...x, on: calDay(x, y)})).sort((a, b) => a.on - b.on || a.y - b.y), days = new Map(); for (const x of list) (days.get(x.on) || days.set(x.on, []).get(x.on)).push(x);
  const len = new Date(y, m, 0).getDate(), lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, now = t.getFullYear() === y && t.getMonth() + 1 === m ? t.getDate() : 0, off = new Set(prefs.calOff || []), who = prefs.calWho || 'all';
  const cell = d => { const l = days.get(d) || []; return `<${l.length ? `button data-calday="${d}"` : 'div'} class="cd${d === now ? ' today' : ''}"${l.length ? ` aria-label="${d} ${MLONG[m]}: ${plural(l.length, 'date')}"` : ''}><b>${d}</b>${l.slice(0, l.length > 3 ? 2 : 3).map(x => `<span class="k${x.e.tag}${calRound(x, y) ? ' rd' : ''}">${esc(x.pid2 ? `${firstName(P(x.pid))} & ${firstName(P(x.pid2))}` : P(x.pid).name)}</span>`).join('')}${l.length > 3 ? `<small>+${l.length - 2}</small>` : ''}</${l.length ? 'button' : 'div'}>`; };
  let last = 0; const row = x => { const h = x.on !== last ? `<h3 class="cdh" id="cal-${x.on}">${x.on} ${MLONG[m]}${x.on === now ? ' · today' : ''}</h3>` : ''; last = x.on;
    return `${h}<button class="row s-${P(x.pid).sex}" data-go="${esc(x.pid)}">${avatar(P(x.pid), 'sm')}<span class="a"><b>${esc(calWho(x))}</b><small>${esc(cap(calWhat(x, y)))}${x.d !== x.on ? ', on 29 February' : ''}${calRound(x, y) ? ' <i class="tagr">round number</i>' : ''}</small></span><span class="b">${x.y}</span></button>`; };
  return pageFrame('Family calendar', `<div class="wrap body"><div class="cal-t"><button class="btn icon" data-cal="${m === 1 ? 12 : m - 1}" aria-label="Previous month"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button><h1>${MLONG[m]} ${y}</h1><button class="btn icon" data-cal="${m === 12 ? 1 : m + 1}" aria-label="Next month"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg></button></div>
    <div class="cal-m" role="group" aria-label="Month">${MN.slice(1).map((n, i) => `<button data-cal="${i + 1}" aria-current="${i + 1 === m}">${n}<i>${per[i + 1].toLocaleString()}</i></button>`).join('')}</div>
    <div class="pa cal-o"><select id="calWho" aria-label="Whose dates">${Object.entries(CAL_WHO).map(([k, l]) => `<option value="${k}"${k === who ? ' selected' : ''}>${l}</option>`).join('')}</select>${Object.entries(CAL_KIND).map(([k, l]) => `<button class="btn sm k${k}" data-calkind="${k}" aria-pressed="${!off.has(k)}"${who === 'living' && k === 'DEAT' ? ' disabled' : ''}><s></s>${l}</button>`).join('')}<button class="btn sm" data-calact="ics"${all.length ? '' : ' disabled'}>Save ${plural(all.length, 'date')} for a calendar app</button></div>
    <div class="cal-g">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<em>${d}</em>`).join('')}${'<div class="cd no"></div>'.repeat(lead)}${Array.from({length: len}, (_, i) => cell(i + 1)).join('')}${'<div class="cd no"></div>'.repeat((7 - (lead + len) % 7) % 7)}</div>
    <div class="rows cal-l">${list.length ? rowsHTML(list, row) : `<p class="missing">No dates in ${MLONG[m]} for this choice.</p>`}</div><p class="hint">Only dates recorded to the day are here, as written in the file; dates in the old calendar are not converted.</p></div>`);
}
const icsText = s => String(s).replace(/\\/g, '\\\\').replace(/([;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
function icsFold(l){ if (l.length < 25) return l; const out = []; let cur = '', n = 0; for (const ch of l){ const c = ch.codePointAt(0), b = c < 128 ? 1 : c < 2048 ? 2 : c < 65536 ? 3 : 4; if (n + b > 74){ out.push(cur); cur = ' '; n = 1; } cur += ch; n += b; } out.push(cur); return out.join('\r\n'); } // at most 75 bytes a line, never inside a character
function icsOf(list, t = new Date()){
  const p2 = n => String(n).padStart(2, '0'), stamp = t.toISOString().replace(/[-:]|\.\d+/g, ''), today = (t.getMonth() + 1) * 100 + t.getDate(), L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kindred//Family calendar//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Family dates'];
  const A = ancestorsDist(state.home), known = new Map(), near = nearKin(state.home), sh = dnaShares(state.home), hn = firstName(P(state.home)), relOf = id => { if (!known.has(id)) known.set(id, id === state.home ? '' : A.has(id) ? `${hn}’s ${bloodLabel(A.get(id).d, 0, P(id).sex)}` : calLiving().has(id) && (near.get(id) <= 4 || sh.get(id) >= .007) ? cap(kinship(id, state.home)?.text || '') : ''); return known.get(id); }; // the others would take long and help little
  for (const x of list){
    const leap = x.m === 2 && x.d === 29, y0 = t.getFullYear(), y = y0 + (x.m * 100 + calDay(x, y0) < today ? 1 : 0), d = calDay(x, y), a = `${y}${p2(x.m)}${p2(d)}`, n = new Date(Date.UTC(y, x.m - 1, d + 1)), rel = relOf(x.pid);
    L.push('BEGIN:VEVENT', `UID:${[x.e.tag, x.pid, x.pid2, x.y, x.m, x.d].filter(Boolean).join('-').replace(/[^\w-]/g, '')}@kindred.invalid`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${a}`, `DTEND;VALUE=DATE:${n.getUTCFullYear()}${p2(n.getUTCMonth() + 1)}${p2(n.getUTCDate())}`, `RRULE:FREQ=YEARLY${leap ? ';BYMONTH=2;BYMONTHDAY=-1' : ''}`, // the last day of February, every year
      `SUMMARY:${icsText(`${{BIRT: 'Birthday', MARR: 'Wedding day', DEAT: 'In memory'}[x.e.tag]}: ${calWho(x)} (${x.y})`)}`, `DESCRIPTION:${icsText([`${{BIRT: 'Born', MARR: 'Married', DEAT: 'Died'}[x.e.tag]} ${x.e.date.text}${x.e.place ? ', ' + x.e.place : ''}`, rel].filter(Boolean).join('\n'))}`, 'TRANSP:TRANSPARENT', 'END:VEVENT');
  }
  return [...L, 'END:VCALENDAR'].map(icsFold).join('\r\n') + '\r\n';
}
pageEl.addEventListener('click', async e => {
  const m = e.target.closest('[data-cal]'); if (m){ openCal(+m.dataset.cal); return; }
  const d = e.target.closest('[data-calday]'); if (d){ while (!$(`#cal-${d.dataset.calday}`) && pageEl.querySelector('[data-more]')) moreRows(); $(`#cal-${d.dataset.calday}`)?.scrollIntoView({block: 'start'}); return; }
  const k = e.target.closest('[data-calkind]'); if (k){ const off = new Set(prefs.calOff || []); off.has(k.dataset.calkind) ? off.delete(k.dataset.calkind) : off.add(k.dataset.calkind); prefs.calOff = [...off]; savePrefs(); refreshPage(); return; }
  if (e.target.closest('[data-calact=ics]')){ const l = calList(); if (await download(new Blob([icsOf(l)], {type: 'text/calendar'}), 'Family dates.ics')) toast(`Saved ${plural(l.length, 'date')}. Open the file with your calendar app to add them.`); }
});
pageEl.addEventListener('change', e => { if (e.target.id === 'calWho'){ prefs.calWho = e.target.value; savePrefs(); refreshPage(); } });

/* =====================================================================
   DNA — what relatives are expected to share, worked out from the tree alone
   ===================================================================== */
const DNA_TABS = {all: 'Shared DNA', y: 'Y-DNA', mt: 'Mitochondrial DNA', x: 'X-DNA'}, DNA_GENS = 7, DNA_CM = 6950, DNA_SIB = 2610;
function bioFam(p){ const f = p.famc.find(x => !x.pedi || x.pedi === 'birth'); return (f && F(f.id)) || null; } // adoption and fostering pass on no DNA
const bioOf = p => { const f = bioFam(p); return f ? [f.husb ? P(f.husb) : null, f.wife ? P(f.wife) : null] : [null, null]; };
const bioKids = p => p.fams.flatMap(id => F(id).children.map(P)).filter(c => bioOf(c).includes(p));
// parents before children; anyone in a circle of ancestors is left out
const dnaOrder = () => memo('dnaOrder', () => {
  const left = new Map(), kids = new Map(), out = []; for (const p of D.people.values()){ const ps = [...new Set(bioOf(p).filter(Boolean))]; left.set(p.id, ps.length); for (const q of ps) (kids.get(q.id) || kids.set(q.id, []).get(q.id)).push(p.id); }
  for (const [id, n] of left) if (!n) out.push(id); for (let i = 0; i < out.length; i++) for (const c of kids.get(out[i]) || []){ const n = left.get(c) - 1; left.set(c, n); if (!n) out.push(c); }
  return out.map(id => ({id, ps: bioOf(P(id)).filter(Boolean).map(q => q.id)}));
});
// the expected share for everyone at once: up to all ancestors, then down again, so every connection counts
function dnaShares(id){
  const o = dnaOrder(), up = new Map([[id, 1]]), a = new Map();
  for (let i = o.length - 1; i >= 0; i--){ const v = up.get(o[i].id); if (v) for (const q of o[i].ps) up.set(q, (up.get(q) || 0) + v / 2); }
  for (const {id: x, ps} of o){ let v = (up.get(x) || 0) * (1 - ps.length / 4); for (const q of ps) v += (a.get(q) || 0) / 2; if (v) a.set(x, v); }
  return a;
}
const fullSibs = (a, b) => { const x = bioOf(a), y = bioOf(b); return !!(x[0] && x[1] && x[0] === y[0] && x[1] === y[1]); };
const dnaPct = v => v >= .1 ? `${+(v * 100).toFixed(0)}%` : v >= .001 ? `${+(v * 100).toPrecision(2)}%` : 'under 0.1%';
const dnaCM = n => n < 1 ? 'under 1 cM' : `about ${(n >= 100 ? Math.round(n / 10) * 10 : Math.round(n)).toLocaleString()} cM`;
const dnaSee = v => v >= .014 ? 'a test should show it' : v >= .007 ? 'a test shows it about 9 times in 10' : v >= .0035 ? 'a test usually shows it' : v >= .0018 ? 'a test shows it about half the time' : v >= .0009 ? 'a test may show it' : 'a test rarely shows it';
function dnaLine(p, i){ const out = [], seen = new Set(); for (let q = p; q && !seen.has(q); q = bioOf(q)[i]){ if (q !== p && q.sex === (i ? 'M' : 'F')) break; seen.add(q); out.push(q); } return out; } // i: 0 father to father, 1 mother to mother
function dnaCarriers(top, i){ // everyone who got it from the person at the top
  const out = new Set([top]); for (const q of out) if (q === top || (i ? q.sex === 'F' : q.sex === 'M')) for (const c of bioKids(q)) if (i || c.sex === 'M') out.add(c); return [...out];
}
// how much of someone's X came from each place in the pedigree: a man has only his mother's, a woman half from each parent
function dnaSlots(p, gens = DNA_GENS){
  const out = [], walk = (q, n, g, x, y, m) => { if (!q || g > gens) return; out.push({p: q, n, g, x, y, m}); const [fa, mo] = bioOf(q); walk(fa, n * 2, g + 1, q.sex === 'F' ? x / 2 : 0, y && n === 2 ** g, false); walk(mo, n * 2 + 1, g + 1, q.sex === 'F' ? x / 2 : q.sex === 'M' ? x : 0, false, m); }; walk(p, 1, 0, 1, true, true); return out;
}
function dnaFan(p, tab){
  const sl = dnaSlots(p), G = Math.max(...sl.map(s => s.g)), R0 = 46, W = [0, 50, 46, 42, 34, 30, 26, 24], rad = [R0]; for (let g = 1; g <= G; g++) rad[g] = rad[g - 1] + W[g]; const R = rad[G] + 4, A = Math.PI * 1.5, bits = [], text = [];
  for (const s of sl){
    const on = tab === 'all' ? 1 : tab === 'x' ? s.x : tab === 'y' ? (s.y && (s.g > 0 || p.sex === 'M') ? 1 : 0) : s.m ? 1 : 0, b = s.g < 1 ? 0 : s.g === 1 ? (s.n === 2 ? 1 : 3) : (s.n >> (s.g - 2)) - 3, col = tab === 'all' && b ? `var(--b${b})` : 'var(--brand)';
    const op = !on ? .07 : tab === 'all' ? Math.max(.35, 1 - s.g * .09) : tab === 'x' ? Math.max(.22, 1 + Math.log2(on) / 8) : 1, tip = `${s.p.name}: ${tab === 'x' ? (s.g ? on ? `on average ${dnaPct(on)} of this X-DNA` : 'no X-DNA from here' : 'starts here') : tab === 'all' ? (s.g ? `on average ${dnaPct(2 ** -s.g)} of this DNA` : 'starts here') : on ? 'on this line' : 'not on this line'}`;
    const t0 = -A / 2 + (s.n - 2 ** s.g) / 2 ** s.g * A, t1 = t0 + A / 2 ** s.g, d = s.g ? ringPath(rad[s.g - 1], rad[s.g], t0, t1) : `M${-R0},0A${R0},${R0} 0 1 1 ${R0},0A${R0},${R0} 0 1 1 ${-R0},0Z`;
    bits.push(`<path d="${d}" fill="${col}" fill-opacity="${op.toFixed(2)}" data-go="${esc(s.p.id)}" data-tip="${esc(tip)}"/>`);
    if (s.g < 4){ const [x, y] = s.g ? polar((rad[s.g - 1] + rad[s.g]) / 2, (t0 + t1) / 2) : [0, 0], nm = firstName(s.p), room = s.g ? 2 * W[s.g] * .75 : 80; if (nm.length * 6.4 < (s.g === 3 ? 46 : room)) text.push(`<text x="${x}" y="${y + 4}"${op > .5 ? ' class="on"' : ''}>${esc(nm)}</text>`); }
  }
  const low = Math.max(R0, Math.round(-R * Math.cos(A / 2))) + 6; return `<svg viewBox="${-R} ${-R} ${2 * R} ${R + low}" role="img" aria-label="Ancestors of ${esc(p.name)}, ${esc(DNA_TABS[tab])}">${bits.join('')}${text.join('')}</svg>`;
}
function openDNA(id = state.focus, tab){ if (D) step(() => { state.page = {k: 'dna', id, tab: tab || 'all'}; }); }
let dnaSet = [];
function dnaHTML(id, tab){
  const p = P(id), nm = esc(firstName(p)), L = livingPeople(), rel = q => { const k = q === p ? null : bloodKin(q.id, p.id); return k ? cap(k.label) : ''; }; let main = '', cap2 = ''; dnaSet = [];
  const lineHTML = l => `<ol>${l.map((q, i) => `<li>${plink(q)} <small>${esc([lifespan(q), i ? bloodLabel(i, 0, q.sex) : ''].filter(Boolean).join(' · '))}</small></li>`).join('')}</ol>`;
  if (tab === 'all'){
    const sh = dnaShares(id), l = [...sh].filter(([x]) => x !== id && L.has(x)).map(([x, v]) => ({q: P(x), v})).sort((a, b) => b.v - a.v || (byYear(a.q) || 9999) - (byYear(b.q) || 9999));
    main = `<h2>Living relatives</h2><p class="lead">${l.length ? `${plural(l.length, 'relative')} in this file may be living and related to ${nm} by blood, closest first.` : `No one else in this file who may be living is related to ${nm} by blood.`}</p><div class="rows">${rowsHTML(l, ({q, v}) => { const sib = fullSibs(p, q); return `<button class="row s-${q.sex}" data-go="${esc(q.id)}">${avatar(q, 'sm')}<span class="a"><b>${esc(q.name)}</b><small>${esc(rel(q))} · ${dnaSee(v)}</small></span><span class="b">${dnaPct(v)}<br>${dnaCM(sib ? DNA_SIB : v * DNA_CM)}</span></button>`; })}</div>`;
    cap2 = `Each generation back passes on half as much. The rings show how much of ${nm}’s DNA comes from each ancestor on average; from grandparents on, real shares vary. Full brothers and sisters share half as well, but tests count the parts they have twice only once, so they show fewer cM.`;
  } else if (tab === 'x'){
    const sl = dnaSlots(p), per = []; for (const s of sl) if (s.g){ const g = per[s.g] ||= {on: [], n: 0}; if (s.x) g.on.push(s); } dnaSet = [...new Set(sl.filter(s => s.x).map(s => s.p.id))];
    main = p.sex === 'U' ? `<p class="lead">The file does not record ${nm}’s sex, and X-DNA is passed on differently to men and women.</p>` : `<h2>Who it can come from</h2><p class="lead">${p.sex === 'M' ? `${nm}’s X came only from his mother.` : `${nm} has one X from each parent.`} A father never passes an X to a son, so whole branches drop out.</p>${per.map((g, i) => g && g.on.length ? `<h3>${cap(i === 1 ? 'parents' : greats(i - 2) + 'grandparents')}</h3><p class="hint">${g.on.length} of ${2 ** i} places can carry it</p><ol>${g.on.sort((a, b) => b.x - a.x).slice(0, 12).map(s => `<li>${plink(s.p)} <small>on average ${dnaPct(s.x)} of it</small></li>`).join('')}${g.on.length > 12 ? `<li><small>and ${g.on.length - 12} more, shown in the picture</small></li>` : ''}</ol>` : '').join('')}`;
    cap2 = 'The stronger the colour, the more X-DNA comes from there on average. Pale places pass on none.';
  } else {
    const i = tab === 'y' ? 0 : 1, line = dnaLine(p, i), top = line.at(-1), has = tab === 'mt' || p.sex === 'M', none = tab === 'y' && (p.sex === 'F' ? line.length < 2 : p.sex !== 'M');
    if (none) main = `<p class="lead">${p.sex === 'F' ? `Women have no Y-DNA, and the file does not name ${nm}’s father.` : `The file does not record ${nm}’s sex, so this line cannot be followed.`}</p>`;
    else {
      const c = dnaCarriers(top, i), live = c.filter(q => L.has(q.id) && q !== p).sort((a, b) => (byYear(a) || 9999) - (byYear(b) || 9999)); dnaSet = c.map(q => q.id);
      main = `<h2>The line</h2><p class="lead">${tab === 'y' ? `${has ? `${nm} has` : `${nm} has no Y-DNA, but her father has`} the same Y-DNA as the men on this line, apart from rare small changes. It passes only from father to son.` : `${nm} has the same mitochondrial DNA as the women on this line, apart from rare small changes. Mothers pass it to all their children, but only daughters pass it on.`}</p>${lineHTML(line)}
        <h2>Who else carries it</h2><p>${c.length < 2 ? 'No one else in this file.' : `${plural(c.length, 'person', 'people')} in this file, from ${plink(top)} down.`} ${live.length ? `${plural(live.length, 'other person', 'other people')} may be living and could take a test in ${nm}’s place:` : 'No one else on it is known to be living.'}</p><div class="rows">${rowsHTML(live, q => personRow(q, rel(q)))}</div>`;
    }
    cap2 = tab === 'y' ? 'One line out of all: father to father.' : 'One line out of all: mother to mother.';
  }
  return pageFrame('DNA', `<div class="wrap body"><h1>DNA of ${esc(p.name)}</h1><div class="seg" role="group" aria-label="Kind of DNA">${Object.entries(DNA_TABS).map(([k, l]) => `<button data-dna="${k}" aria-selected="${k === tab}">${l}</button>`).join('')}</div>
    <div class="dna"><div>${main}${dnaSet.length > 1 ? `<div class="pa" style="margin-top:18px"><button class="btn" data-dnahl>Highlight ${plural(dnaSet.length, 'person', 'people')} in the ${VIEW_NAMES[prefs.view]}</button></div>` : ''}</div><figure>${dnaFan(p, tab)}<figcaption>${cap2}</figcaption></figure></div>
    <p class="hint">Worked out from the family tree only: Kindred reads no DNA results. These are averages, and they hold only if the parents in the file are the biological ones. Parents marked as adoptive or foster are left out.</p></div>`);
}
pageEl.addEventListener('click', e => {
  const o = e.target.closest('[data-dnaof]'); if (o){ openDNA(o.dataset.dnaof); return; }
  const t = e.target.closest('[data-dna]'); if (t){ openDNA(state.page.id, t.dataset.dna); return; }
  if (e.target.closest('[data-dnahl]')){ const ids = dnaSet, g = state.page; step(() => { state.page = null; state.hl = {pids: new Set(ids), pairs: null, label: `${DNA_TABS[g.tab]} of ${P(g.id).name}`}; applyHL(); }); const n = ids.filter(shows).length; if (n < ids.length) toast(`${n.toLocaleString()} of ${ids.length.toLocaleString()} are in this chart.`); }
});

/* =====================================================================
   Notebook — your own notes, kept in this browser, with a way back into a GEDCOM file
   ===================================================================== */
const NOTE_AT = 'kindred.notes.', book2 = {D: null, list: [], warned: false}, drafts = new Map(); let noteEdit = null, noteGone = null;
function loadNotes(){
  if (book2.D === D) return book2.list; book2.D = D; book2.list = []; drafts.clear(); noteEdit = noteGone = null;
  let l = ls.get(NOTE_AT + state.fileKey, null);
  if (!l){ // a newer copy of the same file: take the notes along
    let best = null; try { for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if (k.startsWith(NOTE_AT + state.fileName + ':') && /^\d+$/.test(k.slice((NOTE_AT + state.fileName + ':').length))){ const v = ls.get(k, []), at = Math.max(0, ...v.map(n => n.at)); if (v.length && (!best || at > best.at)) best = {v, at}; } } } catch (e) {}
    if (best){
      const by = new Map(); for (const p of D.people.values()){ const k = p.name + '|' + lifespan(p); by.set(k, by.has(k) ? null : p); }
      l = best.v.map(n => { const at = n.id && P(n.id)?.name === n.name ? P(n.id) : null, same = at && lifespan(at) === n.life ? at : by.get(n.name + '|' + n.life) || at; /* numbers may have moved on to a namesake */ return {...n, id: same ? same.id : null}; }).filter(n => !(n.id && P(n.id).notes.some(t => t.trim() === n.t))); // those already written into the file are done with
      book2.list = l; if (l.length) saveNotes();
    }
  }
  return book2.list = Array.isArray(l) ? l : [];
}
function saveNotes(){
  try { localStorage.setItem(NOTE_AT + state.fileKey, JSON.stringify(book2.list)); return true; }
  catch (e){ if (!book2.warned) toast('This browser does not keep notes. Save them from the Notebook before you leave.'); book2.warned = true; return false; }
}
function changeNotes(fn){ // another tab may have written in the meantime
  loadNotes(); if (!book2.warned){ const v = ls.get(NOTE_AT + state.fileKey, null); if (Array.isArray(v)) book2.list = v; } book2.list = fn(book2.list); saveNotes();
}
const notesOf = id => loadNotes().filter(n => n.id === id);
function noteHTML(n, full){
  if (noteGone?.n.k === n.k) return '';
  const p = n.id && P(n.id), when = new Date(n.at).toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'}), head = full ? `<h3>${p ? `<button class="link" data-profile="${esc(p.id)}">${esc(p.name)}</button>` : esc(n.name)} <small class="hint">${esc(p ? lifespan(p) : n.life || '')}</small></h3>` : '';
  if (noteEdit === n.k) return `<article class="mynote">${head}<textarea data-notetext="${n.k}" aria-label="Edit note" maxlength="20000">${esc(n.t)}</textarea><footer><button class="btn sm primary" data-note="keep" data-k="${n.k}">Save</button><button class="btn sm" data-note="cancel" data-k="${n.k}">Cancel</button></footer></article>`;
  return `<article class="mynote${n.done ? ' done' : ''}">${head}<p>${esc(n.t)}</p><footer><span>${when}</span><button class="link" data-note="done" data-k="${n.k}">${n.done ? 'Not done yet' : 'Mark as done'}</button><button class="link" data-note="edit" data-k="${n.k}">Edit</button><button class="link" data-note="drop" data-k="${n.k}">Delete</button></footer></article>`;
}
const goneHTML = () => noteGone && noteGone.D === D ? '<p class="missing" role="status">Note deleted. <button class="link" data-note="undo">Undo</button></p>' : '';
const mineHTML = p => `${goneHTML()}${notesOf(p.id).map(n => noteHTML(n)).join('')}<div class="nadd"><textarea id="noteNew" data-who="${esc(p.id)}" maxlength="20000" placeholder="What to check next, what someone told you…" aria-label="New note about ${esc(p.name)}">${esc(drafts.get(p.id) || '')}</textarea><button class="btn sm" data-note="add" data-who="${esc(p.id)}">Add note</button></div>`;
function openNote(id){ openProfile(id); requestAnimationFrame(() => { const s = $('#sec-mine'); if (s){ s.scrollIntoView(); $('#noteNew')?.focus({preventScroll: true}); } }); }
function openNotes(){ if (D) step(() => { state.page = {k: 'notes'}; }); }
function notesHTML(){
  const l = [...loadNotes()].sort((a, b) => !!a.done - !!b.done || b.at - a.at), open = l.filter(n => !n.done).length, inFile = l.filter(n => n.id).length;
  return pageFrame('Notebook', `<div class="wrap body"><h1>Notebook</h1><p class="lead">${l.length ? `${plural(l.length, 'note')} of your own, ${open.toLocaleString()} still open.` : 'Your own notes about anyone in this file.'}</p>${l.length ? `<div class="pa" style="margin-bottom:18px"><button class="btn" data-note="ged"${inFile ? '' : ' disabled'}>Save a GEDCOM copy with these notes</button><button class="btn" data-note="csv">Save as list (CSV)</button></div>` : `<p>Open a profile, or right-click someone and choose “Write a note”.</p><p><button class="btn" data-note="first">Write about ${esc(P(state.focus).name)}</button></p>`}
    ${goneHTML()}${l.map(n => noteHTML(n, true)).join('')}<p class="hint">Notes are kept in this browser only and your file is not changed. They come along when you open a newer copy with the same file name. Clearing the browser’s data deletes them, so save a copy now and then.</p></div>`);
}
function gedWithNotes(){ // the same records, with each note added to its person
  const recs = parseTree(state.text), by = new Map(); for (const n of loadNotes()) if (n.id) (by.get(n.id) || by.set(n.id, []).get(n.id)).push(n); let v7 = false, count = 0; const done = new Set();
  const out = recs.map(r => {
    if (r.tag === 'HEAD'){ v7 = sub(subNode(r, 'GEDC') || {}, 'VERS').startsWith('7'); if (v7) return r; const kids = (r.kids || []).filter(k => k.tag !== 'CHAR'); return {...r, kids: [...kids, {tag: 'CHAR', value: 'UTF-8', xref: null, kids: null}]}; }
    const l = r.tag === 'INDI' && !done.has(r.xref) && by.get(r.xref); if (!l) return r; done.add(r.xref); count += l.length; return {...r, kids: [...(r.kids || []), ...l.map(n => ({tag: 'NOTE', value: n.t, xref: null, kids: null}))]};
  });
  return {text: gedText(out, v7), count};
}
pageEl.addEventListener('input', e => { if (e.target.id === 'noteNew') drafts.set(e.target.dataset.who, e.target.value); });
pageEl.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.matches('#noteNew,[data-notetext]')){ e.preventDefault(); e.target.parentElement.querySelector('[data-note=add],[data-note=keep]').click(); } });
pageEl.addEventListener('click', async e => {
  const w = e.target.closest('[data-notefor]'); if (w){ openNote(w.dataset.notefor); return; }
  const b = e.target.closest('[data-note]'); if (!b) return; const a = b.dataset.note, k = b.dataset.k, clean = t => t.replace(/\r\n?/g, '\n').trim();
  if (a === 'add'){ const id = b.dataset.who, t = clean($('#noteNew').value), p = P(id); if (!t){ $('#noteNew').focus(); return; } changeNotes(l => [...l, {k: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), id, name: p.name, life: lifespan(p), t, at: Date.now(), done: false}]); drafts.delete(id); }
  else if (a === 'keep'){ const t = clean(pageEl.querySelector(`[data-notetext="${k}"]`).value); if (!t) return; changeNotes(l => l.map(n => n.k === k ? {...n, t, at: Date.now()} : n)); noteEdit = null; }
  else if (a === 'done') changeNotes(l => l.map(n => n.k === k ? {...n, done: !n.done} : n));
  else if (a === 'edit') noteEdit = k; else if (a === 'cancel') noteEdit = null;
  else if (a === 'drop'){ const n = loadNotes().find(x => x.k === k); changeNotes(l => l.filter(x => x.k !== k)); noteGone = {D, n}; refreshPage(); return; }
  else if (a === 'undo'){ const n = noteGone.n; noteGone = null; changeNotes(l => [...l.filter(x => x.k !== n.k), n].sort((x, y) => x.at - y.at)); }
  else if (a === 'first'){ openNote(state.focus); return; }
  else if (a === 'csv'){ const rows = [['Person', 'Life', 'Note', 'Written', 'Done', 'Record'], ...loadNotes().map(n => [n.name, n.life, n.t, new Date(n.at).toISOString().slice(0, 10), n.done ? 'yes' : '', (n.id || '').replace(/@/g, '')])]; if (await download(csvBlob(rows), 'Notes.csv')) toast(`Saved ${plural(rows.length - 1, 'note')}`); return; }
  else if (a === 'ged'){ const r = gedWithNotes(), name = state.fileName.replace(/\.(ged|gedcom|txt)$/i, '') + ' (with notes).ged'; if (await download(new Blob([r.text], {type: 'text/plain'}), name)) toast(`Saved ${name} with ${plural(r.count, 'note')}`); return; }
  noteGone = null; refreshPage(); if (a === 'edit') pageEl.querySelector(`[data-notetext="${k}"]`)?.focus({preventScroll: true});
});

/* =====================================================================
   Where lines meet — ancestors who appear more than once (pedigree collapse), and how the branches are tied together.
   A loop: two lines go up from the parents of one person (m) and arrive at the same couple or ancestor (tops).
   a, b: the slots of the two lines, from the top down to m's parents
   ===================================================================== */
let meetMemo = null, meetSel = null;
function meetsOf(root){
  if (meetMemo?.D === D && meetMemo.root === root) return meetMemo;
  const {gens} = slotTree(root, PED.max), at = new Map(), found = new Map();
  for (const s of gens.slice(1).flat()) at.has(s.pid) ? at.get(s.pid).push(s) : at.set(s.pid, [s]);
  for (const [pid, all] of at){
    if (all.length < 2 || new Set(all.map(s => s.kid.pid)).size < 2) continue; // only where two lines arrive, not everyone above
    const l = all.slice(0, 24);
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length && found.size < 400; j++){
      if (l[i].kid.pid === l[j].kid.pid) continue;
      const a = [], b = []; let x = l[i], y = l[j]; while (x !== y){ if (x.g >= y.g){ a.push(x); x = x.kid; } else { b.push(y); y = y.kid; } }
      if (!a.length || !b.length) continue; // someone recorded as their own ancestor
      const on = new Set(a.slice(1).map(s => s.pid)); if (b.slice(1).some(s => on.has(s.pid))) continue; // they had met before
      const key = [x.pid, ...a.slice(1).map(s => s.pid), '', ...b.slice(1).map(s => s.pid)].join('|'), had = found.get(key);
      if (had){ if (!had.tops.includes(pid)){ had.tops.push(pid); had.ta.push(l[i]); had.tb.push(l[j]); } } else found.set(key, {key, m: x, tops: [pid], ta: [l[i]], tb: [l[j]], a, b, deep: Math.max(l[i].g, l[j].g), ba: branchOf(a[0]), bb: branchOf(b[0])});
    }
  }
  const loops = [...found.values()].sort((x, y) => (x.m.g > 1) - (y.m.g > 1) || x.deep - y.deep || x.m.g - y.m.g); loops.forEach((l, i) => { l.no = i + 1; l.c = catColor(i); l.cross = l.m.g < 2; });
  return meetMemo = {D, root, loops, gens, at};
}
const meetKin = l => bloodLabel(l.a.length, l.b.length, P(l.a.at(-1).pid).sex, l.tops.length < 2); // what one parent was to the other through this loop
const meetTops = l => listJoin(l.tops.map(id => P(id).name));
/* The loops as curves. pos(slot, top): where someone is, or null; bend(p, q): the curve between two such places; tie(p, q): the two places of the same couple */
function meetPaths(loops, pos, bend, tie){
  const out = []; for (const l of loops){
    const pa = pos(l.ta), pb = pos(l.tb), m = pos([l.m]); if (!pa || !pb || !m) continue;
    const run = (line, top) => { let p = top, d = ''; for (const s of [...line.slice(1), l.m]){ const q = s === l.m ? m : pos([s]); if (!q) return null; d += bend(p, q); p = q; } return d; }, a = run(l.a, pa), b = run(l.b, pb);
    if (a != null && b != null) out.push({l, d: a + b, tie: tie(pa, pb), ends: [pa, pb]});
  } return out;
}
const meetSVG = (paths, xy, size = 1) => paths.map(({l, d, tie, ends}) => `<g class="mt${meetSel ? meetSel === l.key ? ' on' : ' off' : ''}" data-meetgo="${l.no}" style="--c:${l.c}"><path class="h" d="${d}"/><path d="${d}"/><path class="t" d="${tie}"/>${ends.map(p => { const [x, y] = xy(p); return `<circle cx="${x}" cy="${y}" r="${11 * size}"/><text x="${x}" y="${y + 4 * size}" text-anchor="middle" style="font-size:${12 * size}px">${l.no}</text>`; }).join('')}</g>`).join('');
// round charts: places are [radius, angle]
const roundBend = (p, q) => { const rm = (p[0] + q[0]) / 2; return `M${polar(...p)}C${polar(rm, p[1])} ${polar(rm, q[1])} ${polar(...q)}`; };
const roundTie = out => (p, q) => { let d = ''; const n = 40; for (let i = 0; i <= n; i++) d += (i ? 'L' : 'M') + polar(p[0] + (q[0] - p[0]) * i / n + (i && i < n ? out : 0), p[1] + (q[1] - p[1]) * i / n); return d; };
const roundPos = (by, R) => ss => { const l = ss.map(s => s.g ? by.get(s.n) : {t1: 0, t2: 0, g: 0}); if (l.some(x => !x)) return null; const g = l[0].g, r = g ? (R[g - 1] + R[g]) / 2 : 0; return [r, l.length > 1 ? (Math.min(...l.map(x => x.t1)) + Math.max(...l.map(x => x.t2))) / 2 : (l[0].t1 + l[0].t2) / 2]; };
function fanMeets(root, segs, R){ // drawn over the fan chart
  const loops = meetsOf(root).loops; if (prefs.fanMeet === false || !loops.length) return '';
  const by = new Map(segs.filter(s => s.pid && !s.down).map(s => [s.n, s])); return meetSVG(meetPaths(loops.slice(0, 40), roundPos(by, R), roundBend, roundTie(44)), p => polar(...p), 1.3);
}
function pedMeets(X, Y){ // the same for the pedigree: along the left edge of each block, a little below the name
  const loops = meetsOf(state.root).loops; if (prefs.fanMeet === false || !loops.length) return [];
  const by = pedState.nos ??= new Map(pedState.gens.flat().map(s => [s.n, s]));
  const pos = ss => { const l = ss.map(s => by.get(s.n)); if (l.some(x => !x)) return null; const y1 = Math.min(...l.map(s => Y(s.y))), y2 = Math.max(...l.map(s => Y(s.y + s.rows))); return [X(l[0].g), (y1 + y2) / 2 + (l.length > 1 ? 0 : Math.min((y2 - y1) / 2 - 2, 16))]; };
  return meetPaths(loops.slice(0, 40), pos, (p, q) => { const x = (p[0] + q[0]) / 2; return `M${p}C${x},${p[1]} ${x},${q[1]} ${q}`; }, (p, q) => { const x = Math.max(p[0], q[0]) + X(1) - X(0); return `M${p}H${x - 24}C${x + 26},${p[1]} ${x + 26},${q[1]} ${x - 24},${q[1]}H${q[0]}`; });
}
function drawPedMeets(X, Y, w, h){
  for (const {l, d, tie, ends} of pedMeets(X, Y)){
    const ys = [...l.a, ...l.b, l.m].map(s => Y(pedState.nos.get(s.n).y)); if (Math.max(...ys) < -400 || Math.min(...ys) > h + 400) continue;
    const c = rc(l.c), off = meetSel && meetSel !== l.key, path = new Path2D(d); ctx.globalAlpha = off ? .25 : 1; ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = rc('var(--card)'); ctx.lineWidth = 6; ctx.stroke(path); ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.stroke(path);
    ctx.setLineDash([5, 5]); ctx.lineWidth = 2; ctx.stroke(new Path2D(tie)); ctx.setLineDash([]);
    for (const [x, y] of ends){ ctx.beginPath(); ctx.arc(x, y, 10, 0, 7); ctx.fillStyle = c; ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = `700 11px ${FF}`; ctx.textAlign = 'center'; ctx.fillText(l.no, x, y + .5); } ctx.textAlign = 'left';
  } ctx.globalAlpha = 1;
}
const meetSeen = () => { const all = meetsOf(state.root).loops, G = prefs.view === 'fan' ? fanDepth() : PED.max; return {all: all.length, now: all.filter(l => l.deep <= G).length, first: Math.min(...all.map(l => l.deep))}; };
function showMeetBtn(){ // the switch in the bars of fan chart and pedigree; hidden where no lines meet
  if (prefs.view !== 'fan' && prefs.view !== 'ped') return; const m = meetSeen();
  for (const b of document.querySelectorAll('[data-meets]')){ b.hidden = !m.all; b.setAttribute('aria-pressed', prefs.fanMeet !== false && m.now > 0); b.querySelector('i').textContent = m.now < m.all ? `${m.now}/${m.all}` : m.all; b.title = m.now ? 'Show where two lines arrive at the same ancestors' : `The nearest is ${m.first} generations back: press to open the chart that far`; }
}
for (const b of document.querySelectorAll('[data-meets]')) b.onclick = () => {
  const m = meetSeen(), on = b.getAttribute('aria-pressed') !== 'true'; prefs.fanMeet = on; meetSel = null; if (on && prefs.view === 'fan' && !m.now) prefs.fanGens = Math.min(FAN_MAX, m.first); savePrefs(); render(on && !m.now ? {refit: true} : {});
};
function meetIn(view, l){ // one loop in a chart, the others faint
  step(() => {
    state.page = null; if (prefs.view !== view) setView(view); if (state.root !== state.home) reroot(state.home); prefs.fanMeet = true; meetSel = l.key;
    if (view === 'fan'){ prefs.fanGens = Math.max(prefs.fanGens, Math.min(FAN_MAX, l.deep)); savePrefs(); render({refit: true}); return; }
    savePrefs(); if (view === 'ped'){ render({fit: true}); return; }
    const A = [...chainOf(l.m), ...l.a.map(s => s.pid).reverse()], B = [...chainOf(l.m), ...l.b.map(s => s.pid).reverse()], pairs = p => p.slice(1).map((v, i) => [p[i], v]); state.exp = openPath(B, openPath(A, copyExp())); render({anchor: state.root});
    const pids = new Set([...A, ...B, ...l.tops]); state.hl = {pids, pairs: [...pairs(A), ...pairs(B)], label: `Two lines to ${meetTops(l)}`}; applyHL(); const to = fitPids([...pids]); if (to) animateCam(to);
  });
}
const meetNo = id => meetsOf(state.home).loops.find(l => l.tops.includes(id) || [...l.a, ...l.b].some(s => s.pid === id))?.no || 0;
function openMeets(no){ if (!D) return; step(() => { state.page = {k: 'meet'}; }); if (no) $('#meet' + no)?.scrollIntoView({block: 'start'}); }
document.addEventListener('click', e => { const g = e.target.closest('[data-meetgo]'); if (g && !(fanLayer.contains(g) && dragDist > 5)) openMeets(+g.dataset.meetgo || 0); });
// couples of two blood relatives of the home person who are not both ancestors: brothers, sisters and cousins who married across
const tieCouples = () => { const by = homeSlots().by; return [...D.families.values()].filter(f => f.husb && f.wife && !(by.has(f.husb) && by.has(f.wife)) && branchBits(f.husb) && branchBits(f.wife)).map(f => ({f, a: branchBits(f.husb), b: branchBits(f.wife), y: f.marriage?.date?.y || null})).sort((x, y) => !!(x.a & x.b) - !!(y.a & y.b) || (x.y || 9999) - (y.y || 9999)); };
function meetFigure(m){ // every known ancestor as a tree seen from above, the loops on top
  const G = Math.min(FAN_MAX, m.gens.length - 1), R = [14]; for (let g = 1; g <= G; g++) R[g] = R[g - 1] + 34; const span = 300 * Math.PI / 180, segs = fanSegs(m.root, G, -span / 2, span, true).filter(s => s.pid), by = new Map(segs.map(s => [s.n, s])), pos = roundPos(by, R), thin = new Map(), info = branchInfo(), mid = g => (R[g - 1] + R[g]) / 2;
  for (const s of segs) if ((s.t2 - s.t1) * R[s.g] > .4){ const k = `${branchOf(s)} ${s.g}`; thin.set(k, (thin.get(k) || '') + roundBend(pos([s]), pos([s.kid]))); }
  const shown = m.loops.slice(0, 40), xr = R[G] + 34, yb = Math.max(40, -R[G] * Math.cos(span / 2) + 30), was = meetSel; meetSel = null; const html = meetSVG(meetPaths(shown, pos, roundBend, roundTie(20)), p => polar(...p), 1.25); meetSel = was;
  // rings with the middle year of birth, in the gap at the bottom
  const rings = m.gens.slice(1, G + 1).map((gen, k) => { const g = k + 1, ys = gen.map(s => byYear(P(s.pid))).filter(Boolean), [x1, y1] = polar(mid(g), -span / 2), [x2, y2] = polar(mid(g), span / 2), y = ys.length ? median(ys) : 0; return `<path d="M${x1},${y1}A${mid(g)},${mid(g)} 0 1 1 ${x2},${y2}"/>${y && g > 1 && (g % 2 === 0 || G < 9) ? `<text x="0" y="${mid(g) + 5}" text-anchor="middle">${y}</text>` : ''}`; }).join('');
  const names = segs.filter(s => s.g === 2).map(s => { const t = (s.t1 + s.t2) / 2, [x, y] = polar(R[G] + 8, t), c = Math.sin(t); return `<text x="${clamp(x, -xr + 6, xr - 6)}" y="${y}" text-anchor="${c < -.35 ? 'start' : c > .35 ? 'end' : 'middle'}" style="fill:var(--b${branchOf(s)})">${esc(info[branchOf(s) - 1].name)}</text>`; }).join('');
  return `<figure class="mt-f"><svg viewBox="${-xr} ${-xr} ${2 * xr} ${xr + Math.max(yb, mid(G) + 24)}" role="img" aria-label="All known ancestors as lines, with the lines that meet drawn thick"><g class="rings">${rings}</g><g class="thin">${[...thin].map(([k, d]) => { const [b, g] = k.split(' '); return `<path d="${d}" style="stroke:var(--b${b});stroke-width:${Math.max(1, 5.5 - g * .55).toFixed(1)}"/>`; }).join('')}</g><g class="who">${names}</g>${html}<circle class="me" r="17"/><text class="me" y="5" text-anchor="middle">${esc(firstName(P(m.root))[0])}</text></svg>
    <div class="mt-k">${shown.map(l => `<button data-meetgo="${l.no}" style="--c:${l.c}"><b>${l.no}</b><span>${esc(meetTops(l))}<small>${l.cross && l.ba !== l.bb ? [l.ba, l.bb].map(i => `<i style="--c:var(--b${i})"></i>${esc(info[i - 1].name.split(' ').pop())}`).join(' and ') : l.ba ? `<i style="--c:var(--b${l.ba})"></i>within ${esc(info[l.ba - 1].name.split(' ').pop())}` : ''}, ${plural(l.deep, 'generation')} back</small></span></button>`).join('')}</div>
    <figcaption>${esc(P(m.root).name)} is in the middle, each ring is a generation with its usual year of birth. Branches are the known ancestors; a thick loop leads up two ways to the same ancestors, and the dashed line joins the two places where they stand. Point at a loop to see it alone, click it to read about it.</figcaption></figure>`;
}
pageEl.addEventListener('pointerover', e => { const f = pageEl.querySelector('.mt-f'); if (!f) return; const no = e.target.closest('.mt-f [data-meetgo]')?.dataset.meetgo; f.classList.toggle('one', !!no); for (const g of f.querySelectorAll('[data-meetgo]')) g.classList.toggle('lit', g.dataset.meetgo === no); });
function meetCard(l){
  const info = branchInfo(), pa = P(l.a.at(-1).pid), pb = P(l.b.at(-1).pid), m = P(l.m.pid), kin = meetKin(l), dot = i => `<span class="mt-d" style="--c:var(--b${i})"><i></i>${esc(info[i - 1].name)}</span>`;
  const col = line => { const ids = line.slice(1).map(s => s.pid); return `<div>${ids.length ? ids.map(id => fcard(P(id))).join('') : '<p class="hint">directly</p>'}</div>`; }, same = pa.id === l.tops[0] || pb.id === l.tops[0];
  return `<section class="mt-c" id="meet${l.no}" style="--c:${l.c}"><h3><b>${l.no}</b>${esc(meetTops(l))}</h3><p>${l.cross && l.ba !== l.bb ? `${dot(l.ba)} and ${dot(l.bb)} meet here. ` : `Within ${l.ba ? dot(l.ba) : 'the family'}. `}${same ? '' : `${plink(pa)} was the ${esc(kin)} of ${plink(pb)}; `}${esc(m.name)} descends from ${l.tops.length > 1 ? 'this couple' : esc(firstName(P(l.tops[0])))} on both sides.</p>
    <div class="mt-g"><div class="mt-t">${l.tops.map(id => fcard(P(id))).join('')}</div><u></u>${col(l.a)}${col(l.b)}<u class="z"></u><div class="mt-t">${fcard(m, l.m.g ? `${genName(l.m.g).toLowerCase().replace(/s$/, '')} of ${firstName(P(state.home))}` : 'Home person')}</div></div>
    <div class="pa">${l.deep <= FAN_MAX ? `<button class="btn sm" data-meetin="fan:${l.no}">In the fan chart</button>` : ''}<button class="btn sm" data-meetin="ped:${l.no}">In the pedigree</button><button class="btn sm" data-meetin="tree:${l.no}">In the tree</button></div></section>`;
}
function meetHTML(){
  const m = meetsOf(state.home), hp = P(state.home), nm = esc(firstName(hp)), places = m.gens.slice(1).flat().length, ties = tieCouples(), info = branchInfo(), bn = bits => listJoin(info.filter(b => bits & 1 << b.i - 1).map(b => b.name)), cross = m.loops.filter(l => l.cross), inner = m.loops.filter(l => !l.cross), max = 60;
  const rows = m.gens.map((gen, g) => ({g, n: gen.length, d: new Set(gen.map(s => s.pid)).size})).filter(r => r.g && r.n > r.d), list = (title, hint, l) => l.length ? `<h2>${title}</h2><p class="hint">${hint}</p><div class="mt-l">${l.slice(0, max).map(meetCard).join('')}</div>${l.length > max ? `<p class="hint">and ${(l.length - max).toLocaleString()} more</p>` : ''}` : '';
  return pageFrame('Where lines meet', `<div class="wrap body"><h1>Where lines meet</h1><p class="lead">${m.loops.length ? `${nm}’s known ancestors fill ${places.toLocaleString()} places in the tree, but they are only ${m.at.size.toLocaleString()} different people: in ${plural(m.loops.length, 'case')}, two lines lead to the same ancestors${cross.length ? `, ${cross.length === m.loops.length ? 'always' : `${numw(cross.length)} of them`} linking different branches` : ''}.` : `No ancestor of ${esc(hp.name)} appears twice in this file: the known lines never meet.`}</p>
    ${m.loops.length ? meetFigure(m) : ''}${list('Between branches', `Ancestors shared by two of ${nm}’s four grandparents.`, cross)}${list('Within a branch', 'Relatives who married, usually without knowing it when it was this far back.', inner)}
    ${ties.length ? `<h2>Marriages that tie branches together</h2><p class="hint">Couples in which both were relatives of ${nm} by blood, though not both ancestors.</p><div class="rows">${ties.slice(0, 200).map(({f, a, b, y}) => { const h = P(f.husb), w = P(f.wife); return `<div class="mt-r"><div>${plink(h)}<small>${esc(bn(a))}</small></div><div>${plink(w)}<small>${esc(bn(b))}</small></div><span>${y || ''}</span></div>`; }).join('')}</div>` : ''}
    ${rows.length ? `<h2>Generation by generation</h2><p class="hint">Where the number of different people is smaller than the number of places they fill. This is called pedigree collapse (German: Ahnenschwund).</p><div class="mt-n">${rows.map(r => `<span>${genName(r.g)}</span><b>${r.n.toLocaleString()} places</b><b>${r.d.toLocaleString()} people</b><span>${pct(1 - r.d / r.n)} fewer</span>`).join('')}</div>` : ''}</div>`);
}
pageEl.addEventListener('click', e => { const b = e.target.closest('[data-meetin]'); if (!b) return; const [v, no] = b.dataset.meetin.split(':'); meetIn(v, meetsOf(state.home).loops[no - 1]); });

/* =====================================================================
   The tree in other shapes: the pictures of the poster to walk around in (SHAPES). Botanical tree, night sky and tree rings share everything here:
   a plan of every shape, one picture of it that is moved with the camera (drawLeaf), finding who is under the pointer, selection, generations and exports.
   Botanical tree: ancestors are leaves, descendants grow down as roots. leafPlan() works out every shape once, as path data in plain colours: the canvas draws it (leafPaint), exports write it as SVG (leafSVG).
   ===================================================================== */
const LEAF_GREENS = ['#5f8a45', '#83a350', '#3f7a58', '#9aa84f', '#5c9468', '#b09a45', '#4d7d35', '#7fae6a'], ROOT_TONES = ['#b07d50', '#c4935a', '#98693f', '#c9a566'];
const smooth = pts => { let d = ''; for (let i = 1; i < pts.length - 1; i++) d += `Q${f1(pts[i][0])} ${f1(pts[i][1])} ${f1((pts[i][0] + pts[i + 1][0]) / 2)} ${f1((pts[i][1] + pts[i + 1][1]) / 2)}`; const e = pts.at(-1); return d + `L${f1(e[0])} ${f1(e[1])}`; };
const curve = pts => `M${f1(pts[0][0])} ${f1(pts[0][1])}` + smooth(pts), ribbon = (a, b) => curve(a) + `L${f1(b.at(-1)[0])} ${f1(b.at(-1)[1])}` + smooth([...b].reverse()) + 'Z';
/* A piece of wood along a cubic, w0 wide at the start and w1 at the end: outline, shadow away from the light (upper left), a lit edge, grain and knots */
function wood(p, c1, c2, q, w0, w1, rnd, flare = .18, flat = false){ // flat: cut straight at the start
  const N = clamp(Math.round((Math.hypot(c1[0] - p[0], c1[1] - p[1]) + Math.hypot(c2[0] - c1[0], c2[1] - c1[1]) + Math.hypot(q[0] - c2[0], q[1] - c2[1])) / 13), 5, 22), rough = w0 > 4 ? .07 : 0, mid = [];
  for (let i = 0; i <= N; i++){
    const t = i / N, u = 1 - t, xy = [0, 1].map(j => u * u * u * p[j] + 3 * u * u * t * c1[j] + 3 * u * t * t * c2[j] + t * t * t * q[j]), d = [0, 1].map(j => u * u * (c1[j] - p[j]) + 2 * u * t * (c2[j] - c1[j]) + t * t * (q[j] - c2[j])), l = Math.hypot(...d) || 1;
    const h = (w0 + (w1 - w0) * t ** .8 + w0 * flare * u ** 5) / 2, e = i && i < N ? 1 : 0; mid.push({x: xy[0], y: xy[1], nx: -d[1] / l, ny: d[0] / l, a: h * (1 + e * rough * (rnd() * 2 - 1)), b: h * (1 + e * rough * (rnd() * 2 - 1)), h});
  }
  const at = (m, f) => [m.x + m.nx * (f > 0 ? m.a : m.b) * f, m.y + m.ny * (f > 0 ? m.a : m.b) * f], along = f => mid.map(m => at(m, f)), strip = (f, g) => ribbon(mid.map((m, i) => at(m, g + (f - g) * Math.min(1, i / 4))), along(g)), m = mid[N >> 1], dark = m.nx * .5 + m.ny * .85 > 0 ? 1 : -1, r = f1(mid[N].h);
  const L = along(1), R = along(-1), r0 = f1(mid[0].h), body = curve(L) + `A${r} ${r} 0 0 0 ${f1(R[N][0])} ${f1(R[N][1])}` + smooth([...R].reverse()) + (flat ? 'Z' : `A${r0} ${r0} 0 0 0 ${f1(L[0][0])} ${f1(L[0][1])}Z`), big = Math.max(w0, w1), out = {body, mid, w: big, line: curve(mid.map(m => [m.x, m.y]))};
  if (big > 2.4){ out.shade = strip(dark * .98, dark * .3); out.lit = strip(-dark * .82, -dark * .45); }
  if (big > 5){
    let g = '', k = ''; const n = clamp(Math.round(big / 2.6), 2, 26);
    for (let i = 0; i < n; i++){ const f = -.86 + 1.72 * (i + rnd() * .8) / n, a = Math.floor(rnd() * N * .5), b = Math.min(N, a + 3 + Math.floor(rnd() * N)); if (b - a > 1) g += curve(mid.slice(a, b + 1).map(m => at(m, clamp(f + (rnd() - .5) * .16, -.93, .93)))); }
    if (big > 15) for (let i = 0; i < Math.min(3, big / 18); i++){ const j = 1 + Math.floor(rnd() * (N - 2)), m = mid[j], f = (rnd() - .5) * .9, [x, y] = at(m, f), s = m.h * (.13 + rnd() * .1), an = f1(Math.atan2(m.nx, -m.ny) * 180 / Math.PI); for (const z of [1, .5]) k += `M${f1(x - m.ny * s * 1.9 * z)} ${f1(y + m.nx * s * 1.9 * z)}A${f1(s * 1.9 * z)} ${f1(s * z)} ${an} 1 0 ${f1(x + m.ny * s * 1.9 * z)} ${f1(y - m.nx * s * 1.9 * z)}A${f1(s * 1.9 * z)} ${f1(s * z)} ${an} 1 0 ${f1(x - m.ny * s * 1.9 * z)} ${f1(y + m.nx * s * 1.9 * z)}`; }
    out.grain = g + k;
  }
  return out;
}
/* A leaf with a slight bend, its darker half, and its veins */
function leafShape(x, y, an, len, bend = .08){
  const c = Math.cos(an), s = Math.sin(an), M = (u, v) => { const X = u * len, Y = (v + bend * 4 * u * (1 - u)) * len; return `${f1(x + X * c - Y * s)} ${f1(y + X * s + Y * c)}`; }, up = `C${M(.16, -.3)} ${M(.62, -.34)} ${M(1, 0)}`, low = `C${M(.62, .34)} ${M(.16, .3)} ${M(0, 0)}`, rib = `C${M(.3, 0)} ${M(.7, 0)}`;
  return {body: `M${M(0, 0)}${up}${low}Z`, half: `M${M(0, 0)}${rib} ${M(1, 0)}${low}Z`, veins: `M${M(-.12, 0)}L${M(0, 0)}${rib} ${M(.94, 0)}` + [.22, .42, .62].map(u => `M${M(u, 0)}L${M(u + .17, -.15 + u * .06)}M${M(u, 0)}L${M(u + .17, .15 - u * .06)}`).join('')};
}
let leafNow = null, leafSel = null, leafMemo = null;
function shapePlan(view, root, G, Gd){ const key = [view, root, G, Gd].join('/'); return leafMemo?.D === D && leafMemo.key === key ? leafMemo : leafMemo = Object.assign(SHAPES[view].plan(root, G, Gd), {D, key, root, view}); }
// everyone in both halves with their share of the width, a to b between 0 and 1: ancestors by what is known above them, descendants eldest on the left
function bothHalves(root, G, Gd){
  const all = G ? posterSlots(root, G) : [[{...slotTree(root, 0).top, w: 1, at: .5}]], up = all.slice(1).flat(), {top: dtop, all: down} = descSegs(root, Gd);
  dtop.a = 0; dtop.b = 1; for (const s of [dtop, ...down]){ let t = s.a; for (const c of s.kids){ c.a = t; t += (s.b - s.a) * c.w / s.w; c.b = t; } s.at = (s.a + s.b) / 2; }
  fanUpOf = new Map(down.map(s => [s.n, s.up.n || '1'])); return {top: all[0][0], up, depth: all.length - 1, dtop, down, dd: Math.max(0, ...down.map(s => s.g))};
}
// each half is as large as its names need: room along the edge for the ends, and for every generation on the way out
const halfSize = (n, gens, span) => { const q = .95, tot = gens ? (1 - q ** gens) / (1 - q) : 1; return {span, rho: g => g ? .09 + .91 * (1 - q ** g) / (1 - q) / tot : 0, R: gens ? clamp(Math.max(gens * 116 + 90, n * 15 / span), 260, 14000) : 0}; };
const widen = (H, tips) => { if (tips.length) H.R = clamp(Math.max(H.R, ...tips.map(s => 10 / ((s.b - s.a) * H.span * H.rho(s.g)))), 260, Math.max(H.R * 1.8, 700)); };
// a name with as much of it, and as large, as fits: room across, space along
function nameFit(p, room, space){
  const short = [firstName(p), surnameOf(p)].filter(Boolean).join(' '), yr = lifespan(p);
  let fs = clamp(room * .6, 6.5, 14.5), t = p.name; if (textW(t, `600 ${fs}px Figtree`) > space) t = short; const wide = textW(t, `600 ${fs}px Figtree`); if (wide > space) fs *= Math.max(0, space) / wide; if (fs < 6){ fs = 6; t = fitText(short, `600 6px ${FF}`, Math.max(0, space)); } fs = Math.floor(fs * 4) / 4;
  const two = !!yr && !!t && room > fs * 2.3 && fs > 7; return {t, fs, yr: two ? yr : '', tw: t ? Math.max(textW(t, `600 ${fs}px Figtree`), two ? textW(yr, `400 ${fs * .78}px Figtree`) : 0) : 0};
}
function leafPlan(root, G, Gd){
  const {top, up, depth, dtop, down, dd} = bothHalves(root, G, Gd), rnd = seeded(11 + up.length);
  const tips = up.filter(s => !s.fa && !s.mo), U = halfSize(tips.length, depth, Math.PI * 1.1), W = halfSize(dtop.w, dd, Math.PI * .92); widen(U, tips);
  const size = clamp(U.R / 700, .6, 3), thick = w => (1.2 + 2.2 * w ** .6) * Math.min(size, 1.7), trunk = Math.max(up.length ? thick(top.w) * 1.5 : 0, thick(dtop.w) * 1.2, 18), hi = up.length ? Math.max(150 * Math.max(.75, Math.min(size, 1.6)), trunk * 2.4) : 80, ground = 52, base = [0, -hi];
  const pu = (t, g) => { const a = (t - .5) * U.span, r = U.R * U.rho(g); return [r * .98 * Math.sin(a), -hi - r * .92 * Math.cos(a) * (.9 + .1 * Math.cos(a))]; }, pd = (t, g) => { const a = (t - .5) * W.span, r = W.R * W.rho(g); return [r * 1.08 * Math.sin(a), ground + 12 + r * .8 * Math.cos(a)]; };
  const b = {x1: -220, x2: 220, y1: -hi - 60, y2: 110}, items = [], of = new Map();
  top.p = base; top.wd = trunk; dtop.p = [0, ground - 6]; dtop.wd = trunk * .9;
  const add = (s, at, H, G0) => {
    const p = P(s.pid), below = !!s.down, kid = below ? s.up : s.kid, g = s.g, q = at(s.at, g), dg = f => at(kid.at + (s.at - kid.at) * f[0], g - 1 + f[1]); s.p = q; s.wd = thick(s.w);
    const c1 = g === 1 ? below ? [0, ground + 50] : [0, -hi - H.R * H.rho(1) * .45] : dg([0, .5]), c2 = dg([1, .45]), an = Math.atan2(q[1] - c2[1], q[0] - c2[0]), room = (s.b - s.a) * H.span * H.R * H.rho(g), len = clamp(9 + room * .55, 11, 38);
    // a branch leaves its limb on the side it grows to
    const w0 = Math.min(s.wd * 1.18, kid.wd * .94), tx = c1[0] - kid.p[0], ty = c1[1] - kid.p[1], tl = Math.hypot(tx, ty) || 1, side = Math.sign(tx * (q[1] - kid.p[1]) - ty * (q[0] - kid.p[0])), off = side * Math.max(0, kid.wd * .92 - w0) * .5, back = kid.wd * (g === 1 ? .9 : .5), k = [kid.p[0] - ty / tl * off - tx / tl * back, kid.p[1] + tx / tl * off - ty / tl * back];
    const w = wood(k, [c1[0] - ty / tl * off, c1[1] + tx / tl * off], c2, q, w0, s.wd * .84, rnd), next = below ? s.kids.length : (s.fa ? 1 : 0) + (s.mo ? 1 : 0), more = below ? g === Gd && hasChildren(p) : g === G0 && hasParents(p);
    const lone = next === 1, turn = lone ? (s.n % 2 || q[0] < 0 ? 1 : -1) * .62 : 0, a2 = an + turn, start = next ? s.wd * .3 : 0, lx = q[0] + Math.cos(a2) * start, ly = q[1] + Math.sin(a2) * start, nx = next ? at(s.at, g + 1) : null, space = nx ? Math.hypot(nx[0] - q[0], nx[1] - q[1]) - len - start - 8 : 170;
    const flip = Math.cos(a2) < 0, {t, fs, yr, tw} = nameFit(p, room, space), far = len + 5 + tw, ex = lx + Math.cos(a2) * far, ey = ly + Math.sin(a2) * far;
    const leaves = below ? [] : [leafShape(lx, ly, a2, len, (s.n % 2 ? 1 : -1) * .07)]; if (!below && !next) for (const z of [1, -1]) leaves.push(leafShape(q[0] - Math.cos(an) * len * .3, q[1] - Math.sin(an) * len * .3, an + z * .95, len * .5, z * .1)); // whoever ends a line gets a small spray
    const bulb = below ? {x: q[0] + Math.cos(a2) * len * .32, y: q[1] + Math.sin(a2) * len * .32, rx: len * .36, ry: len * .25, an: a2} : null;
    const m = 16 + s.wd, xs = [k[0], q[0], ex, c1[0], c2[0]], ys = [k[1], q[1], ey, c1[1], c2[1]], it = {pid: s.pid, n: below ? s.n : s.n, g, s, below, up: below ? s.up.n : s.kid.n, p: q, w, leaves, bulb, more, lx, ly, a: a2, flip, len, t, fs, yr, tw, tip: !next, room, tone: below ? ROOT_TONES[s.col % 4] : LEAF_GREENS[(branchOf(s) * 2 + (s.n & 1) + g) % 8], x1: Math.min(...xs) - m, x2: Math.max(...xs) + m, y1: Math.min(...ys) - m, y2: Math.max(...ys) + m};
    b.x1 = Math.min(b.x1, q[0], ex); b.x2 = Math.max(b.x2, q[0], ex); b.y1 = Math.min(b.y1, q[1], ey); b.y2 = Math.max(b.y2, q[1], ey); items.push(it); of.set(String(it.n), it);
  };
  for (const s of up) add(s, pu, U, G); for (const s of down) add(s, pd, W, Gd);
  items.sort((x, y) => x.g - y.g); // every branch starts inside the thicker one it leaves and lies on top of it
  const bole = [wood([0, ground + 6], [trunk * .05, ground - hi * .4], [-trunk * .06, -hi * .5], base, trunk * 1.25, trunk * .74, rnd, .75, true)], feet = [-1, 1, -.55, .5].map(z => wood([trunk * .42 * z, ground - trunk * .75], [trunk * .6 * z, ground - trunk * .2], [trunk * 1.1 * z, ground - 2], [trunk * 1.75 * z, ground + 5 + 4 * Math.abs(z)], trunk * .5, 1.5, rnd, .1, true));
  const gw = Math.max(210, trunk * 5), gy = x => ground - 9 * (1 - (x / gw) ** 2); let blades = ''; for (let i = 0; i < 90; i++){ const x = (rnd() * 2 - 1) * gw * .96, y = gy(x) + rnd() * 9, h = 5 + rnd() * 9; blades += `M${f1(x)} ${f1(y)}Q${f1(x + rnd() * 2 - 1)} ${f1(y - h * .6)} ${f1(x + (rnd() - .5) * 9)} ${f1(y - h)}`; }
  const p = P(root), nm = fitText(p.name, '600 17px Fraunces, Georgia', 300), life = lifespan(p), pw = Math.max(110, textW(nm, '600 17px Fraunces'), textW(life, `500 12px Figtree`)) + 34;
  const blobs = up.filter(s => s.g > 1 || depth < 3).map(s => { const r = clamp((s.b - s.a) * U.span * U.R * U.rho(s.g) * 1.7, 80, 260); return [s.p[0], s.p[1], r]; });
  const plate = {nm, life, w: pw, h: life ? 48 : 34, sc: clamp(trunk / 55, 1, 3)};
  return {items, of, pu, pd, tag: -.03, onRoot: (x, y) => Math.abs(x) < plate.w / 2 * plate.sc && y < 34 && y > 34 - plate.h * plate.sc, depth, dd, bole: [...feet, ...bole], grass: `M${-gw} ${ground}Q0 ${ground - 18} ${gw} ${ground}Q0 ${ground + 20} ${-gw} ${ground}Z`, blades, ground, blobs, soil: {rx: Math.max(gw * 1.15, dd ? W.R * 1.25 : 0), ry: dd ? W.R * 1.05 : 60}, plate, pids: new Set([root, ...items.map(i => i.pid)]), bounds: {x1: b.x1 - 14, x2: b.x2 + 14, y1: b.y1 - 14, y2: b.y2 + 14}};
}
const leafFill = it => { const L = lens(); return L.keyOf ? L.color(P(it.pid)) || 'var(--u)' : it.tone; };
const leafLine = n => { const l = [], pl = leafNow; for (let it = pl?.of.get(String(n)); it; it = pl.of.get(String(it.up))) l.push(it); return l; };
// everything but selection and pointer; z: pixels per unit, box: the part to draw
function leafPaint(c, pl, z, [bx1, by1, bx2, by2]){
  const bark = rc('var(--bark)'), dark = rc('var(--bark-d)'), lit = rc('var(--bark-l)'), bg = rc('var(--bg)'), ink = rc('var(--ink)'), muted = rc('var(--muted)'), P2 = (o, k) => o['_' + k] ??= new Path2D(o[k]), quiet = state.hl ? .4 : 1;
  const glow = (col, x, y, rx, ry, a) => { c.globalAlpha = a; c.drawImage(leafGlow(col), x - rx, y - ry, 2 * rx, 2 * ry); };
  const paintWood = (w, a) => {
    c.globalAlpha = a; const px = w.w * z; if (px < 1.6){ c.strokeStyle = bark; c.lineWidth = Math.max(w.w * .8, .5 / z); c.stroke(P2(w, 'line')); return; }
    c.fillStyle = bark; c.fill(P2(w, 'body')); if (px < 3 || !w.shade) return; c.globalAlpha = a * .5; c.fillStyle = dark; c.fill(P2(w, 'shade')); c.globalAlpha = a * .55; c.fillStyle = lit; c.fill(P2(w, 'lit'));
    if (px > 9 && w.grain){ c.globalAlpha = a * .55; c.strokeStyle = dark; c.lineWidth = Math.max(.7, .6 / z); c.stroke(P2(w, 'grain')); }
  };
  c.lineCap = c.lineJoin = 'round';
  const inn = o => o.x2 > bx1 && o.x1 < bx2 && o.y2 > by1 && o.y1 < by2, seen = pl.items.filter(inn);
  for (const [x, y, r] of pl.blobs) if (x + r > bx1 && x - r < bx2 && y + r > by1 && y - r < by2) glow('var(--canopy)', x, y, r, r * .9, .2 * quiet);
  c.save(); c.beginPath(); c.rect(-1e5, pl.ground, 2e5, 1e5); c.clip(); glow('var(--soil)', 0, pl.ground, pl.soil.rx, pl.soil.ry, .5); c.restore();
  if (prefs.fanGrid){ c.globalAlpha = .22; c.strokeStyle = ink; c.lineWidth = 1.1 / z; const line = (at, g) => { c.beginPath(); for (let i = 0; i <= 60; i++) c.lineTo(...at(i / 60, g)); c.stroke(); }; for (let g = 1; g <= pl.depth; g++) line(pl.pu, g); for (let g = 1; g <= pl.dd; g++) line(pl.pd, g); }
  for (const it of seen) if (it.below) paintWood(it.w, nodeAlpha(it.pid));
  c.globalAlpha = .9 * quiet; c.fillStyle = rc('var(--grass)'); c.fill(new Path2D(pl.grass));
  for (const w of pl.bole) paintWood(w, state.hl && !state.hl.pids.has(pl.root) ? .4 : 1);
  for (const it of seen) if (!it.below) paintWood(it.w, nodeAlpha(it.pid));
  if (z > .25){ c.globalAlpha = quiet; c.strokeStyle = rc('var(--grass)'); c.lineWidth = 1.5; c.stroke(new Path2D(pl.blades)); }
  for (const it of seen){
    const a = nodeAlpha(it.pid), fill = rc(leafFill(it)), px = it.len * z; c.globalAlpha = a; c.fillStyle = fill;
    if (it.bulb){ const u = it.bulb; c.beginPath(); c.ellipse(u.x, u.y, u.rx, u.ry, u.an, 0, 7); c.fill(); if (px > 6){ c.globalAlpha = a * .35; c.fillStyle = '#fff'; c.beginPath(); c.ellipse(u.x - u.rx * .1, u.y - u.ry * .35, u.rx * .55, u.ry * .28, u.an, 0, 7); c.fill(); } }
    else for (const l of it.leaves){ c.globalAlpha = a; c.fillStyle = fill; c.fill(P2(l, 'body')); if (px < 5) continue; c.globalAlpha = a * .2; c.fillStyle = '#0c2410'; c.fill(P2(l, 'half')); if (px > 11){ c.globalAlpha = a * .5; c.strokeStyle = '#f2f7dc'; c.lineWidth = .7; c.stroke(P2(l, 'veins')); } }
    if (it.more){ c.globalAlpha = a * .7; c.fillStyle = muted; c.beginPath(); c.arc(it.p[0] - Math.cos(it.a) * 6, it.p[1] - Math.sin(it.a) * 6, 2.4, 0, 7); c.fill(); }
  }
  c.textBaseline = 'alphabetic'; for (const it of seen) if (it.t && it.fs * z >= 4) leafText(c, it, nodeAlpha(it.pid), ink, muted, bg, z);
  c.globalAlpha = 1;
}
function leafText(c, it, a, ink, muted, bg, z){
  const x = it.flip ? -it.len - 5 : it.len + 5, y = it.yr ? 0 : it.fs * .35; c.save(); c.translate(it.lx, it.ly); c.rotate(it.flip ? it.a + Math.PI : it.a); c.textAlign = it.flip ? 'right' : 'left'; c.globalAlpha = a;
  const put = (t, y, fs, w, col) => { c.font = `${w} ${fs}px ${FF}`; if (fs * z > 5){ c.strokeStyle = bg; c.lineWidth = fs * .3; c.strokeText(t, x, y); } c.fillStyle = col; c.fillText(t, x, y); };
  put(it.t, y, it.fs, 600, ink); if (it.yr) put(it.yr, it.fs * .95, it.fs * .78, 400, muted); c.restore();
}
const glows = new Map();
function leafGlow(v){ const col = rc(v); let g = glows.get(col); if (g) return g; g = document.createElement('canvas'); g.width = g.height = 128; const c = g.getContext('2d'), r = c.createRadialGradient(64, 64, 0, 64, 64, 64), t = a => `color-mix(in srgb,${col} ${a}%,transparent)`; r.addColorStop(0, rc(t(100))); r.addColorStop(.35, rc(t(66))); r.addColorStop(.7, rc(t(18))); r.addColorStop(1, rc(t(0))); c.fillStyle = r; c.fillRect(0, 0, 128, 128); glows.set(col, g); return g; }
/* Moving costs one picture: the tree is drawn once for the window and a margin around it, and while the camera moves that picture is moved and stretched.
   Once it rests, it is drawn again as sharp as the screen. A small picture of the whole tree fills what the other does not reach. */
let leafPic = null, leafAll = null, leafRest = 0, leafTop = null;
function leafShot(old, pl, z, r, x1, y1, w, h){ const cv = old?.cv || document.createElement('canvas'); cv.width = Math.ceil(w * r); cv.height = Math.ceil(h * r); const c = cv.getContext('2d', {willReadFrequently: true}); c.setTransform(z * r, 0, 0, z * r, -x1 * z * r, -y1 * z * r); SHAPES[pl.view].paint(c, pl, z, [x1, y1, x1 + w / z, y1 + h / z]); return {cv, z, r, x1, y1, w, h}; }
function drawLeaf(){
  const {w, h, r} = paintFrame(), pl = leafNow, k = cam.k; if (!pl) return; sizeMarks();
  const look = [state.hl?.at, pl.key, prefs.lens, !!prefs.fanGrid, state.tt?.year, rc('var(--bg)'), r, w, h].join(), same = leafPic && leafPic.pl === pl && leafPic.hl === state.hl && leafPic.look === look, [vx1, vy1, vx2, vy2] = worldView(0);
  const covers = o => vx1 >= o.x1 - .5 && vy1 >= o.y1 - .5 && vx2 <= o.x1 + o.w / o.z + .5 && vy2 <= o.y1 + o.h / o.z + .5, moving = !!camTo || !!pinch || performance.now() - leafRest < 110, zoomed = same && Math.abs(k / leafPic.z - 1) > 1e-6;
  if (zoomed && !camTo && leafPic.goal !== k){ leafPic.goal = k; leafRest = performance.now(); setTimeout(applyCam, 120); }
  const ready = dive.play && dive.box, wait = dive.play && same || same && zoomed && (moving || performance.now() - leafRest < 110) && leafPic.z / k < 4 && k / leafPic.z < 6;
  if (ready){ leafPic = Object.assign(leafShot(leafPic, pl, dive.k, r, ...ready), {pl, look, hl: state.hl}); dive.box = null; if (!same) leafAll = null; }
  else if (!same || (!wait && (zoomed || !covers(leafPic)))){
    const m = clamp((Math.sqrt(26e6 / (w * h * r * r)) - 1) / 2, .05, .4); leafPic = Object.assign(leafShot(leafPic, pl, k, r, vx1 - w * m / k, vy1 - h * m / k, w * (1 + 2 * m), h * (1 + 2 * m)), {pl, look, hl: state.hl});
    if (!same) leafAll = null;
  }
  // a sharp picture lies on whole pixels; what is drawn over it moves along (snap), or lines and names would jump by a part of a pixel when pointed at
  const snap = (o, v) => Math.abs(k / o.z - 1) < 1e-6 ? Math.round(v * r) / r - v : 0;
  const put = o => {
    const x = o.x1 * k + cam.x, y = o.y1 * k + cam.y;
    if (Math.abs(k / o.z - 1) < 1e-6){ // pixel by pixel: with parts of a pixel the graphics card rounds block by block, and some of them jump
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false; ctx.drawImage(o.cv, Math.round(x * r), Math.round(y * r)); ctx.restore(); return;
    }
    const f = k / o.z; ctx.drawImage(o.cv, x, y, o.cv.width / o.r * f, o.cv.height / o.r * f);
  };
  if (!covers(leafPic)){ if (!leafAll){ const b = pl.bounds, bw = b.x2 - b.x1 + 200, bh = b.y2 - b.y1 + 200, z = Math.min(1, 1600 / Math.max(bw, bh)); leafAll = leafShot(null, pl, z, 1, b.x1 - 100, b.y1 - 100, bw * z, bh * z); } put(leafAll); ctx.clearRect(leafPic.x1 * k + cam.x, leafPic.y1 * k + cam.y, leafPic.w * k / leafPic.z, leafPic.h * k / leafPic.z); }
  put(leafPic); const dx = snap(leafPic, leafPic.x1 * k + cam.x), dy = snap(leafPic, leafPic.y1 * k + cam.y);
  /* What lies on top is drawn without the graphics card and laid over as a finished picture. Drawing lines straight onto the canvas makes some cards (seen on AMD with Chromium) move everything in the box around them by a pixel. */
  const cv = leafTop ??= document.createElement('canvas'), c = cv._c ??= cv.getContext('2d', {willReadFrequently: true}); if (cv.width !== under.width || cv.height !== under.height){ cv.width = under.width; cv.height = under.height; } else { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); }
  c.setTransform(r, 0, 0, r, 0, 0); c.save(); c.translate(cam.x + dx, cam.y + dy); c.scale(k, k); c.lineCap = c.lineJoin = 'round'; c.textBaseline = 'alphabetic'; SHAPES[pl.view].over(c, pl, k); c.restore();
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false; ctx.drawImage(cv, 0, 0); ctx.restore();
}
// the way to the selected person and to whoever the pointer is on, over the wood so that the bark still shows
function leafOver(ctx, pl, k){
  const brand = rc('var(--brand-ink)'), P2 = (o, x) => o['_' + x] ??= new Path2D(o[x]);
  const mark = (l, a) => { const all = new Path2D(); ctx.globalAlpha = a; ctx.fillStyle = ctx.strokeStyle = brand; for (const it of l) if (it.w.w * k < 2.6){ ctx.lineWidth = Math.max(it.w.w, 2.4 / k); ctx.stroke(P2(it.w, 'line')); } else all.addPath(P2(it.w, 'body')); ctx.fill(all); };
  if (hoverSlot?.it && hoverSlot.it !== leafSel) mark(leafLine(hoverSlot.it.n), .28); if (leafSel) mark(leafLine(leafSel.n), .6);
  for (const it of [hoverSlot?.it, leafSel]) if (it){ ctx.globalAlpha = 1; ctx.fillStyle = it === leafSel ? brand : rc(leafFill(it)); ctx.strokeStyle = rc('var(--bg)'); ctx.lineWidth = 2; if (it.bulb){ const u = it.bulb; ctx.beginPath(); ctx.ellipse(u.x, u.y, u.rx * 1.12, u.ry * 1.2, u.an, 0, 7); ctx.stroke(); ctx.fill(); } else for (const l of it.leaves){ ctx.stroke(P2(l, 'body')); ctx.fill(P2(l, 'body')); ctx.globalAlpha = .5; ctx.strokeStyle = '#f2f7dc'; ctx.lineWidth = .7; ctx.stroke(P2(l, 'veins')); ctx.globalAlpha = 1; ctx.strokeStyle = rc('var(--bg)'); ctx.lineWidth = 2; } if (it.t) leafText(ctx, it, 1, it === leafSel ? brand : rc('var(--ink)'), rc('var(--muted)'), rc('var(--bg)'), 9); }
  const t = pl.plate, a = state.hl && !state.hl.pids.has(pl.root) ? .4 : 1; ctx.globalAlpha = a; ctx.translate(0, 34 - (t.h - 14) * t.sc); ctx.scale(t.sc, t.sc); ctx.beginPath(); ctx.roundRect(-t.w / 2, -14, t.w, t.h, 12); ctx.fillStyle = rc('var(--brand)'); ctx.fill(); ctx.strokeStyle = rc('var(--bg)'); ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.font = '600 17px Fraunces, Georgia, serif'; ctx.fillText(t.nm, 0, 8); if (t.life){ ctx.globalAlpha = a * .85; ctx.font = `500 12px ${FF}`; ctx.fillText(t.life, 0, 25); }
}
function hitLeaf(px, py){
  const pl = leafNow; if (!pl) return null; const k = cam.k, x = (px - cam.x) / k, y = (py - cam.y) / k, pad = 5 / k; if (pl.onRoot(x, y)) return {pid: pl.root, n: 1};
  if (pl.find){ const it = pl.find(x, y); return it && (it.hit ??= {pid: it.pid, n: it.n, it}); }
  let best = null, bd = Infinity;
  for (const it of pl.items){
    if (x < it.x1 || x > it.x2 || y < it.y1 || y > it.y2) continue;
    const dx = x - it.lx, dy = y - it.ly, u = dx * Math.cos(it.a) + dy * Math.sin(it.a), v = Math.abs(dy * Math.cos(it.a) - dx * Math.sin(it.a)); let d = Infinity;
    if (u > -pad && u < it.len + 5 + it.tw + pad && v < Math.max(it.fs * (it.yr ? 1.1 : .7), u < it.len ? it.len * .28 : 0) + pad / 2) d = v * .2 - 1;
    else { let m = Infinity; for (let i = 1; i < it.w.mid.length; i++){ const a = it.w.mid[i - 1], b = it.w.mid[i], lx = b.x - a.x, ly = b.y - a.y, f = clamp(((x - a.x) * lx + (y - a.y) * ly) / (lx * lx + ly * ly || 1), 0, 1); m = Math.min(m, Math.hypot(x - a.x - lx * f, y - a.y - ly * f) - a.h); } if (m < pad) d = Math.max(0, m); }
    if (d < bd){ bd = d; best = it; }
  }
  return best && (best.hit ??= {pid: best.pid, n: best.n, it: best});
}
function renderLeaf(opts){
  const G = fanDepth(), Gd = fanDownDepth(); leafNow = shapePlan(prefs.view, state.root, G, Gd); fanPids = leafNow.pids; fanSpots = []; marksAt = null; hoverSlot = null; $('#spanSeg').hidden = false;
  let marks = ''; if (prefs.fanGrid && leafNow.pu){ for (let g = 1; g <= leafNow.depth; g++) marks += genMark(...leafNow.pu(leafNow.tag, g), g); for (let g = 1; g <= leafNow.dd; g++) marks += genMark(...leafNow.pd(leafNow.tagD ?? leafNow.tag, g), -g); } fanLayer.innerHTML = marks;
  lastBounds = leafNow.bounds; renderLegend([...fanPids]); if (opts.initial || opts.refit || opts.reroot || opts.fit) animateCam(fitBounds(lastBounds, 1.2), opts.initial ? 0 : MOVE);
  markLeaf(); applyHL(); applyTT();
}
function markLeaf(n){ const pl = leafNow; if (!pl) return; const first = id => pl.items.find(i => i.pid === id); leafSel = n && pl.of.get(String(n)) || (state.focus === state.root ? state.home !== state.root && first(state.home) : first(state.focus)) || null; applyCam(); }
// the same as SVG, for exports
const woodSVG = (w, a = 1, c = ['var(--bark)', 'var(--bark-d)', 'var(--bark-l)']) => `<g${a < 1 ? ` opacity="${a}"` : ''}><path d="${w.body}" style="fill:${c[0]}"/>${w.shade ? `<path d="${w.shade}" style="fill:${c[1]}" fill-opacity=".5"/><path d="${w.lit}" style="fill:${c[2]}" fill-opacity=".55"/>` : ''}${w.grain ? `<path d="${w.grain}" fill="none" style="stroke:${c[1]}" stroke-opacity=".55" stroke-width=".7" stroke-linecap="round"/>` : ''}</g>`;
const leafletSVG = (l, fill, small) => `<path d="${l.body}" style="fill:${fill}"/><path d="${l.half}" fill="#0c2410" fill-opacity=".2"/>${small ? '' : `<path d="${l.veins}" fill="none" stroke="#f2f7dc" stroke-opacity=".5" stroke-width=".7" stroke-linecap="round"/>`}`;
function leafSVG(){
  const pl = leafNow, line = new Set(leafSel ? leafLine(leafSel.n) : []), glow = (id, v) => `<radialGradient id="${id}"><stop offset="0" style="stop-color:${v}"/><stop offset=".35" style="stop-color:${v}" stop-opacity=".66"/><stop offset=".7" style="stop-color:${v}" stop-opacity=".18"/><stop offset="1" style="stop-color:${v}" stop-opacity="0"/></radialGradient>`, brand = 'var(--brand-ink)';
  const ring = (at, g) => `<path class="fring" d="M${Array.from({length: 61}, (_, i) => at(i / 60, g).map(f1).join(' ')).join('L')}"/>`, rings = prefs.fanGrid ? Array.from({length: pl.depth}, (_, i) => ring(pl.pu, i + 1)).join('') + Array.from({length: pl.dd}, (_, i) => ring(pl.pd, i + 1)).join('') : '', woods = below => pl.items.filter(i => i.below === below).map(i => woodSVG(i.w, nodeAlpha(i.pid))).join('') + `<path d="${pl.items.filter(i => i.below === below && line.has(i)).map(i => i.w.body).join('')}" style="fill:${brand}" fill-opacity=".6"/>`;
  const heads = pl.items.map(i => { const fill = i === leafSel ? brand : leafFill(i), u = i.bulb, deg = f1(i.a * 180 / Math.PI), x = i.flip ? f1(-i.len - 5) : f1(i.len + 5), tx = (t, y, fs, st) => `<text x="${x}" y="${f1(y)}" style="font:${st};font-size:${f1(fs)}px;stroke-width:${f1(fs * .3)}px">${esc(t)}</text>`; return `<g opacity="${nodeAlpha(i.pid)}">${u ? `<ellipse transform="translate(${f1(u.x)} ${f1(u.y)}) rotate(${deg})" rx="${f1(u.rx)}" ry="${f1(u.ry)}" style="fill:${fill}"/>` : i.leaves.map(l => leafletSVG(l, fill)).join('')}${i.t ? `<g transform="translate(${f1(i.lx)} ${f1(i.ly)}) rotate(${i.flip ? f1(+deg + 180) : deg})" text-anchor="${i.flip ? 'end' : 'start'}" style="paint-order:stroke;stroke:var(--bg);stroke-linejoin:round;fill:${i === leafSel ? brand : 'var(--ink)'}">${tx(i.t, i.yr ? 0 : i.fs * .35, i.fs, '600 10px var(--sans)')}${i.yr ? `<g style="fill:var(--muted)">${tx(i.yr, i.fs * .95, i.fs * .78, '400 10px var(--sans)')}</g>` : ''}</g>` : ''}</g>`; }).join('');
  const t = pl.plate, s = pl.soil; return `<defs>${glow('lfCan', 'var(--canopy)')}${glow('lfSoil', 'var(--soil)')}<clipPath id="lfClip"><rect x="${f1(-s.rx)}" y="${pl.ground}" width="${f1(2 * s.rx)}" height="${f1(s.ry)}"/></clipPath></defs>${pl.blobs.map(([x, y, r]) => `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(r)}" ry="${f1(r * .9)}" fill="url(#lfCan)" opacity=".2"/>`).join('')}<ellipse cx="0" cy="${pl.ground}" rx="${f1(s.rx)}" ry="${f1(s.ry)}" fill="url(#lfSoil)" opacity=".5" clip-path="url(#lfClip)"/>${rings}${woods(true)}<path d="${pl.grass}" style="fill:var(--grass)" opacity=".9"/>${pl.bole.map(w => woodSVG(w)).join('')}${woods(false)}<path d="${pl.blades}" fill="none" style="stroke:var(--grass)" stroke-width="1.5" stroke-linecap="round"/>${heads}<g transform="translate(0 ${f1(34 - (t.h - 14) * t.sc)}) scale(${f1(t.sc)})"><rect x="${f1(-t.w / 2)}" y="-14" width="${f1(t.w)}" height="${t.h}" rx="12" style="fill:var(--brand);stroke:var(--bg);stroke-width:3"/><text x="0" y="8" text-anchor="middle" style="font:600 17px var(--serif);fill:#fff">${esc(t.nm)}</text><text x="0" y="25" text-anchor="middle" style="font:500 12px var(--sans);fill:#fff" opacity=".85">${esc(t.life)}</text></g>`;
}

/* Night sky and tree rings go round: ancestors above, descendants below, each with the share of the circle that fits how many there are */
const TURN = Math.PI / 180, onRing = (a, r) => [r * Math.sin(a), -r * Math.cos(a)];
function roundHalves(root, G, Gd){
  const h = bothHalves(root, G, Gd), sh = h.up.length && h.down.length ? fanShare(root, G, {top: h.dtop, all: h.down}) : h.up.length ? {up: 344, down: 0} : {up: 0, down: h.down.length ? 344 : 0}, U = sh.up * TURN, W = sh.down * TURN, gap = (2 * Math.PI - U - W) / (U && W ? 4 : 2);
  return {...h, U, W, gap, tips: h.up.filter(s => !s.fa && !s.mo), ends: h.down.filter(s => !s.kids.length), au: t => (t - .5) * U, ad: t => Math.PI - (t - .5) * W};
}
/* Night sky: a star for everyone, joined to constellations. Stars and names are found like leaves (hitLeaf) */
function skyPlan(root, G, Gd){
  const h = roundHalves(root, G, Gd), {up, down, depth, dd, U, W, gap, au, ad} = h, A = halfSize(h.tips.length, depth, U || 1), B = halfSize(h.ends.length, dd, W || 1); widen(A, h.tips); widen(B, h.ends);
  const ru = g => A.R * A.rho(g), rd = g => B.R * B.rho(g), pu = (t, g) => onRing(au(t), ru(g)), pd = (t, g) => onRing(ad(t), rd(g)), items = [], of = new Map(), b = {x1: -150, x2: 150, y1: -90, y2: 90}; h.top.p = h.dtop.p = [0, 0];
  const add = (s, i) => {
    const below = !!s.down, H = below ? B : A, r = below ? rd : ru, last = below ? dd : depth, g = s.g, kid = below ? s.up : s.kid, p = P(s.pid), no = below ? i + 1 : s.n, a = below ? ad(s.at) : au(s.at), rr = r(g) + starDrift(no, g) * (r(Math.min(last, g + 1)) - r(g - 1)) / 2 * (g === last ? .6 : 1), q = s.p = onRing(a, rr);
    const room = (s.b - s.a) * H.span * r(g), size = Math.min(starSize(lifeRange(p), g) * 1.9, Math.max(1.6, room * .4)), next = below ? s.kids.length : (s.fa ? 1 : 0) + (s.mo ? 1 : 0), an = a - Math.PI / 2 + (next === 1 ? (no % 2 ? .6 : -.6) : 0), len = size + 1;
    const nm = nameFit(p, room, next ? r(g + 1) - r(g) - len - 14 : 170), far = len + 5 + nm.tw, ex = q[0] + Math.cos(an) * far, ey = q[1] + Math.sin(an) * far, xs = [kid.p[0], q[0], ex], ys = [kid.p[1], q[1], ey], m = 16 + size * 3;
    const it = {pid: s.pid, n: s.n, g, s, below, up: kid.n && kid.g ? kid.n : 1, p: q, lx: q[0], ly: q[1], a: an, flip: Math.cos(an) < 0, len, size, ...nm, room, more: below ? g === Gd && hasChildren(p) : g === G && hasParents(p), tone: SKY.stars[below ? s.col % 4 : branchOf(s) - 1], w: {mid: [kid.p, q].map(([x, y]) => ({x, y, h: 1}))}, x1: Math.min(...xs) - m, x2: Math.max(...xs) + m, y1: Math.min(...ys) - m, y2: Math.max(...ys) + m};
    b.x1 = Math.min(b.x1, q[0] - 12, ex); b.x2 = Math.max(b.x2, q[0] + 12, ex); b.y1 = Math.min(b.y1, q[1] - 12, ey); b.y2 = Math.max(b.y2, q[1] + 12, ey); items.push(it); of.set(String(it.n), it);
  };
  up.forEach(add); down.forEach(add);
  const p = P(root); return {items, of, pu, pd, tag: U ? -gap / U : 0, tagD: W ? 1 + gap / W : 0, depth, dd, circles: [...Array.from({length: depth}, (_, i) => [ru(i + 1), -U / 2, U / 2]), ...Array.from({length: dd}, (_, i) => [rd(i + 1), Math.PI - W / 2, Math.PI + W / 2])], nm: fitText(p.name, '600 17px Fraunces, Georgia', 260), life: lifespan(p), onRoot: (x, y) => Math.hypot(x, y) < 18 || (Math.abs(x) < 70 && y > 0 && y < 46), pids: new Set([root, ...items.map(i => i.pid)]), bounds: {x1: b.x1 - 14, x2: b.x2 + 14, y1: b.y1 - 14, y2: b.y2 + 14}};
}
// faint stars without end: the same ones in the same place, however far one goes. size: of a square with a dozen of them
function skyDust([x1, y1, x2, y2], size, put){ for (let i = Math.floor(x1 / size); i <= x2 / size; i++) for (let j = Math.floor(y1 / size); j <= y2 / size; j++){ const rnd = seeded(1 + Math.abs(i * 7919 + j * 104729 + 31) % 2147483000); rnd(); for (let n = 0; n < 12; n++) put((i + rnd()) * size, (j + rnd()) * size, .35 + rnd() * .75, .12 + rnd() * .35); } }
const starFill = it => { const L = lens(); return L.keyOf ? L.color(P(it.pid)) || '#7b879e' : it.tone; };
function skyPaint(c, pl, z, box){
  const seen = pl.items.filter(o => o.x2 > box[0] && o.x1 < box[2] && o.y2 > box[1] && o.y1 < box[3]), glow = (col, [x, y], r, a) => { c.globalAlpha = a; c.drawImage(leafGlow(col), x - r, y - r, 2 * r, 2 * r); };
  c.lineCap = 'round'; c.fillStyle = '#fff'; skyDust(box, 260 / 2 ** Math.round(Math.log2(z)), (x, y, r, a) => { c.globalAlpha = a; c.beginPath(); c.arc(x, y, r / z, 0, 7); c.fill(); });
  c.strokeStyle = SKY.ring; c.globalAlpha = prefs.fanGrid ? .75 : .35; c.lineWidth = 1 / z; c.setLineDash(prefs.fanGrid ? [] : [1.5 / z, 6 / z]); for (const [r, a, b] of pl.circles){ c.beginPath(); c.arc(0, 0, r, a - Math.PI / 2, b - Math.PI / 2); c.stroke(); } c.setLineDash([]);
  c.strokeStyle = SKY.line; for (const it of seen){ const [k, q] = it.w.mid; c.globalAlpha = nodeAlpha(it.pid) * clamp(.95 - it.g * .05, .4, .9); c.lineWidth = Math.max(1.3, .7 / z); c.beginPath(); c.moveTo(k.x, k.y); c.lineTo(q.x, q.y); c.stroke(); }
  for (const it of seen){ const a = nodeAlpha(it.pid), col = rc(starFill(it)), r = Math.max(it.size, 1 / z); if (it.size * z > 1.2) glow(col, it.p, r * 4, a * .5); c.globalAlpha = a; c.fillStyle = col; c.beginPath(); c.arc(...it.p, r, 0, 7); c.fill(); if (r * z > 4){ c.globalAlpha = a * .7; c.fillStyle = '#fff'; c.beginPath(); c.arc(...it.p, r * .45, 0, 7); c.fill(); }
    if (it.more){ c.globalAlpha = a * .8; c.strokeStyle = SKY.soft; c.lineWidth = .9; c.beginPath(); c.arc(...it.p, r + 3, 0, 7); c.stroke(); } }
  c.textBaseline = 'alphabetic'; for (const it of seen) if (it.t && it.fs * z >= 4) leafText(c, it, nodeAlpha(it.pid), SKY.ink, SKY.soft, SKY.bg, z);
  const a = state.hl && !state.hl.pids.has(pl.root) ? .4 : 1; glow(SKY.sun, [0, 0], 46, a * .7); c.globalAlpha = a; c.fillStyle = SKY.sun; c.beginPath(); c.arc(0, 0, 9, 0, 7); c.fill();
  c.textAlign = 'center'; c.lineJoin = 'round'; c.strokeStyle = SKY.bg; c.lineWidth = 5; for (const [t, y, f, col] of [[pl.nm, 30, '600 17px Fraunces, Georgia, serif', SKY.ink], [pl.life, 45, `500 12px ${FF}`, SKY.soft]]) if (t){ c.font = f; c.strokeText(t, 0, y); c.fillStyle = col; c.fillText(t, 0, y); }
  c.globalAlpha = 1;
}
const SKY_SEL = '#ffd978';
function skyOver(ctx, pl, k){
  const way = (l, a) => { ctx.globalAlpha = a; ctx.strokeStyle = SKY_SEL; ctx.lineWidth = Math.max(2.4, 2 / k); ctx.beginPath(); for (const it of l){ ctx.moveTo(it.w.mid[0].x, it.w.mid[0].y); ctx.lineTo(...it.p); } ctx.stroke(); };
  if (hoverSlot?.it && hoverSlot.it !== leafSel) way(leafLine(hoverSlot.it.n), .4); if (leafSel) way(leafLine(leafSel.n), .8);
  for (const it of [hoverSlot?.it, leafSel]) if (it){ const r = Math.max(it.size * 1.25, 4 / k); ctx.globalAlpha = 1; ctx.fillStyle = it === leafSel ? SKY_SEL : rc(starFill(it)); ctx.strokeStyle = SKY.bg; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(...it.p, r, 0, 7); ctx.stroke(); ctx.fill(); if (it.t) leafText(ctx, it, 1, it === leafSel ? SKY_SEL : '#fff', SKY.soft, SKY.bg, 9); }
}
const nameSVG = (i, ink, muted, bg) => { const x = i.flip ? f1(-i.len - 5) : f1(i.len + 5), tx = (t, y, fs, st) => `<text x="${x}" y="${f1(y)}" style="font:${st};font-size:${f1(fs)}px;stroke-width:${f1(fs * .3)}px">${esc(t)}</text>`; return i.t ? `<g transform="translate(${f1(i.lx)} ${f1(i.ly)}) rotate(${f1(i.a * 180 / Math.PI + (i.flip ? 180 : 0))})" text-anchor="${i.flip ? 'end' : 'start'}" style="paint-order:stroke;stroke:${bg};stroke-linejoin:round;fill:${ink}">${tx(i.t, i.yr ? 0 : i.fs * .35, i.fs, '600 10px var(--sans)')}${i.yr ? `<g style="fill:${muted}">${tx(i.yr, i.fs * .95, i.fs * .78, '400 10px var(--sans)')}</g>` : ''}</g>` : ''; };
function skySVG(){
  const pl = leafNow, line = new Set(leafSel ? leafLine(leafSel.n) : []), b = pl.bounds, dot = (x, y, r, f, o = 1) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" style="fill:${f}"${o < 1 ? ` opacity="${o.toFixed(2)}"` : ''}/>`; let dust = '';
  skyDust([b.x1, b.y1, b.x2, b.y2], Math.max(260, (b.x2 - b.x1) / 12, (b.y2 - b.y1) / 12), (x, y, r, a) => dust += dot(x, y, r, '#fff', a));
  return dust + `<g fill="none" style="stroke:${SKY.ring}" opacity="${prefs.fanGrid ? .75 : .35}"${prefs.fanGrid ? '' : ' stroke-dasharray="1.5 6"'}>${pl.circles.map(([r, a, z]) => `<path d="${ringArc(a, z, r)}"/>`).join('')}</g>` +
    pl.items.map(i => `<path d="M${f1(i.w.mid[0].x)} ${f1(i.w.mid[0].y)}L${i.p.map(f1).join(' ')}" style="stroke:${line.has(i) ? SKY_SEL : SKY.line};stroke-width:${line.has(i) ? 2.4 : 1.3}" opacity="${nodeAlpha(i.pid)}"/>`).join('') +
    pl.items.map(i => { const f = i === leafSel ? SKY_SEL : starFill(i); return `<g opacity="${nodeAlpha(i.pid)}">${dot(...i.p, i.size * 2.6, f, .16)}${dot(...i.p, i.size, f)}${nameSVG(i, i === leafSel ? SKY_SEL : SKY.ink, SKY.soft, SKY.bg)}</g>`; }).join('') +
    dot(0, 0, 24, SKY.sun, .18) + dot(0, 0, 9, SKY.sun) + `<g text-anchor="middle" style="paint-order:stroke;stroke:${SKY.bg};stroke-width:5px;stroke-linejoin:round"><text y="30" style="font:600 17px var(--serif);fill:${SKY.ink}">${esc(pl.nm)}</text><text y="45" style="font:500 12px var(--sans);fill:${SKY.soft}">${esc(pl.life)}</text></g>`;
}
/* Tree rings: outwards is away from the person in the middle, into the past above and towards today below. Every piece ends in the year someone was born */
function ringsPlan(root, G, Gd){
  const h = roundHalves(root, G, Gd), {up, down, U, W, gap, au, ad} = h, r0 = 58, me = P(root), y0 = byYear(me) || ((h.up.map(s => byYear(P(s.pid))).find(Boolean) ?? new Date().getFullYear() - 60) + 30), born = new Map([[h.top, y0], [h.dtop, y0]]);
  for (const s of up){ const k = born.get(s.kid); let y = byYear(P(s.pid)); s.guess = !y || y >= k; if (s.guess) y = k - 30; born.set(s, y); } for (const s of down){ const k = born.get(s.up); let y = byYear(P(s.pid)); s.guess = !y || y <= k; if (s.guess) y = k + 30; born.set(s, y); }
  // a generation is about as thick as in the fan chart, more where many share the edge
  const half = (l, tips, span, far) => { const years = Math.max(20, ...l.map(s => Math.abs(born.get(s) - y0))), need = Math.max(tips.length * 9 / (span || 1), ...tips.map(s => Math.min(7 / ((s.b - s.a) * (span || 1)), tips.length * 16 / (span || 1)))), per = clamp(Math.max(3, (need - r0) / years), .3, 14000 / years); return {years: l.length ? years : 0, per, R: l.length ? r0 + years * per : r0, r: y => r0 + Math.abs(y - y0) * per}; };
  const A = half(up, h.tips, U), B = half(down, h.ends, W), items = [], of = new Map(), rim = Math.max(A.R, B.R) + 6;
  const add = s => {
    const below = !!s.down, H = below ? B : A, kid = below ? s.up : s.kid, r1 = H.r(born.get(kid)), r2 = H.r(born.get(s)), a = below ? ad(s.b) : au(s.a), b = below ? ad(s.a) : au(s.b), rm = (r1 + r2) / 2, th = r2 - r1, m = (a + b) / 2, p = P(s.pid), yr = lifespan(p), nm = th >= 5 ? ringName(p.name, [firstName(p), surnameOf(p)].filter(Boolean).join(' '), th, (b - a) * rm) : null, more = below ? s.g === Gd && hasChildren(p) : s.g === G && hasParents(p);
    const wide = b - a > .5, pts = wide ? [[-r2, -r2], [r2, r2]] : [onRing(a, r1), onRing(a, r2), onRing(b, r1), onRing(b, r2), onRing(m, r2)], xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), pad = wide ? 0 : r2 * .035 + 8;
    const it = {pid: s.pid, n: s.n, g: s.g, s, below, up: kid.g ? kid.n : 1, p: onRing(m, rm), a, b, r1, r2, rm, m, body: ringPiece(a, b, r1, r2), guess: s.guess, more, tone: RING_WOODS[below ? s.col % 4 : branchOf(s) - 1][s.g % 2], name: nm && {...nm, yr, ...(nm.bent ? ringLines(a, b, rm, th, nm.fs, yr) : {})}, x1: Math.min(...xs) - pad, x2: Math.max(...xs) + pad, y1: Math.min(...ys) - pad, y2: Math.max(...ys) + pad}; items.push(it); of.set(String(it.n), it);
  };
  up.forEach(add); down.forEach(add);
  const years = [], grain = []; for (const [H, dir, at, from, to] of [[A, -1, -U / 2 - gap, -U / 2, U / 2], [B, 1, Math.PI - W / 2 - gap, Math.PI - W / 2, Math.PI + W / 2]]) if (H.years){ const step = H.years > 260 ? 100 : H.years > 60 ? 50 : 10; for (let y = dir < 0 ? Math.ceil(y0 / 10) * 10 - 10 : Math.floor(y0 / 10) * 10 + 10; Math.abs(y - y0) <= H.years; y += dir * 10) if ((y - y0) * dir > 0) y % step ? grain.push([H.r(y), from, to]) : years.push([y, H.r(y), at, from, to]); }
  const nm = firstName(me), find = (x, y) => { const r = Math.hypot(x, y), t = Math.atan2(x, -y), full = t < 0 ? t + 2 * Math.PI : t; return items.find(i => r >= i.r1 && r < i.r2 && (i.below ? full >= i.a && full < i.b : t >= i.a && t < i.b)) || null; };
  return {items, of, find, r0, rim, years, grain, nm, fs: Math.min(18, 96 / Math.max(1, textW(nm, '600 1px Fraunces'))), life: lifespan(me), depth: h.depth, dd: h.dd, onRoot: (x, y) => Math.hypot(x, y) < r0, pids: new Set([root, ...items.map(i => i.pid)]), bounds: {x1: -rim - 14, x2: rim + 14, y1: -rim - 14, y2: rim + 14}};
}
const ringFill = it => { const L = lens(); return L.keyOf ? L.color(P(it.pid)) || '#cdbda8' : it.tone; };
function ringText(c, it, col, z){
  const n = it.name; if (!n || n.fs * z < 4) return; c.fillStyle = col; c.textBaseline = 'alphabetic';
  if (!n.bent){ c.save(); c.translate(...it.p); c.rotate(it.m - Math.PI / 2 + (Math.sin(it.m) < 0 ? Math.PI : 0)); c.textAlign = 'center'; c.font = `600 ${n.fs}px ${FF}`; c.fillText(n.t, 0, n.fs * .35); c.restore(); return; }
  const put = (t, r, font) => { c.font = font; c.textAlign = 'center'; const dir = n.low ? -1 : 1, w = [...t].map(x => c.measureText(x).width); let at = it.m - dir * w.reduce((a, b) => a + b, 0) / r / 2; [...t].forEach((x, i) => { at += dir * w[i] / r / 2; c.save(); c.rotate(at + (n.low ? Math.PI : 0)); c.fillText(x, 0, n.low ? r : -r); c.restore(); at += dir * w[i] / r / 2; }); };
  put(n.t, n.r, `600 ${n.fs}px ${FF}`); if (n.two && n.fs * z > 6) put(n.yr, n.ry, `400 ${n.fs * .78}px ${FF}`);
}
function ringsPaint(c, pl, z, box){
  const P2 = o => o._body ??= new Path2D(o.body), bg = rc('var(--bg)'), quiet = state.hl ? .45 : 1, arc = (r, a, b) => { c.beginPath(); c.arc(0, 0, r, a - Math.PI / 2, b - Math.PI / 2); c.stroke(); }, disc = (r, col) => { c.fillStyle = col; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); }, seen = pl.items.filter(o => o.x2 > box[0] && o.x1 < box[2] && o.y2 > box[1] && o.y1 < box[3]);
  c.globalAlpha = 1; disc(pl.rim + Math.max(8, pl.rim * .012), RING.bark); disc(pl.rim, RING.sap); c.lineJoin = 'round';
  for (const it of seen){ c.globalAlpha = nodeAlpha(it.pid) * (it.guess ? .5 : 1); c.fillStyle = rc(ringFill(it)); c.fill(P2(it)); if ((it.b - it.a) * it.rm * z > 2){ c.globalAlpha = 1; c.strokeStyle = RING.heart; c.lineWidth = Math.min(1, .8 / z); c.stroke(P2(it)); } }
  c.strokeStyle = RING.bark; c.lineWidth = .5; c.globalAlpha = .32 * quiet; if (z > .15) for (const g of pl.grain) arc(...g);
  c.lineWidth = Math.max(.8, .8 / z); c.globalAlpha = .6 * quiet; c.setLineDash([4 / z, 4 / z]); for (const [, r, , a, b] of pl.years) arc(r, a, b); c.setLineDash([]);
  for (const it of seen){ c.globalAlpha = nodeAlpha(it.pid); ringText(c, it, RING.ink, z); if (it.more){ c.fillStyle = RING.ink; c.globalAlpha *= .7; c.beginPath(); c.arc(...onRing(it.m, it.r2 - 4), Math.min(1.8, (it.b - it.a) * it.r2 / 3), 0, 7); c.fill(); } }
  // the years stay readable at every zoom, as many as have room
  const f = Math.max(1, 1 / z); let last = {}; c.textAlign = 'center'; c.textBaseline = 'middle'; for (const [y, r, at] of pl.years){ if (r - (last[at] ?? pl.r0 - 8) < 20 * f) continue; last[at] = r; c.save(); c.translate(...onRing(at, r)); c.scale(f, f); c.globalAlpha = 1; c.fillStyle = RING.heart; c.strokeStyle = RING.bark; c.lineWidth = .7; c.beginPath(); c.roundRect(-18, -8, 36, 16, 8); c.fill(); c.stroke(); c.fillStyle = RING.ink; c.font = `600 11px ${FF}`; c.fillText(y, 0, .5); c.restore(); }
  c.globalAlpha = state.hl && !state.hl.pids.has(pl.root) ? .4 : 1; disc(pl.r0, RING.heart); c.strokeStyle = RING.bark; c.lineWidth = 1.2; arc(pl.r0, 0, 2 * Math.PI); c.fillStyle = RING.ink; c.textBaseline = 'alphabetic'; c.font = `600 ${pl.fs}px Fraunces, Georgia, serif`; c.fillText(pl.nm, 0, 2); c.font = `400 12px ${FF}`; c.fillText(pl.life, 0, 19); c.globalAlpha = 1;
}
function ringsOver(ctx, pl, k){
  const P2 = o => o._body ??= new Path2D(o.body), brand = rc('var(--brand)'), way = (l, a) => { ctx.globalAlpha = a; ctx.strokeStyle = brand; ctx.lineWidth = Math.max(3, 2 / k); for (const it of l) ctx.stroke(P2(it)); };
  if (hoverSlot?.it && hoverSlot.it !== leafSel){ const it = hoverSlot.it; way(leafLine(it.n), .45); ctx.globalAlpha = .3; ctx.fillStyle = '#fff'; ctx.fill(P2(it)); }
  if (leafSel){ way(leafLine(leafSel.n), 1); ctx.globalAlpha = 1; ctx.fillStyle = brand; ctx.fill(P2(leafSel)); ringText(ctx, leafSel, '#fff', k); }
}
function stemSVG(){
  const pl = leafNow, line = new Set(leafSel ? leafLine(leafSel.n) : []), id = i => `rg${i.n}`, defs = [], names = [], disc = (r, f, st = '') => `<circle r="${f1(r)}" style="fill:${f}${st}"/>`;
  for (const i of pl.items){ const n = i.name; if (!n) continue; const col = i === leafSel ? '#fff' : RING.ink, o = nodeAlpha(i.pid), put = (k, r, t, w, fs) => { defs.push(`<path id="${id(i)}${k}" d="${ringArc(i.a, i.b, r, n.low)}"/>`); names.push(`<text text-anchor="middle" opacity="${o}" style="font:${w} ${f1(fs)}px var(--sans);fill:${col}"><textPath href="#${id(i)}${k}" startOffset="50%">${esc(t)}</textPath></text>`); };
    if (n.bent){ put('', n.r, n.t, 600, n.fs); if (n.two) put('y', n.ry, n.yr, 400, n.fs * .78); } else names.push(`<text transform="translate(${i.p.map(f1).join(' ')}) rotate(${f1((i.m - Math.PI / 2 + (Math.sin(i.m) < 0 ? Math.PI : 0)) * 180 / Math.PI)})" text-anchor="middle" y="${f1(n.fs * .35)}" opacity="${o}" style="font:600 ${f1(n.fs)}px var(--sans);fill:${col}">${esc(n.t)}</text>`); }
  return `<defs>${defs.join('')}</defs>${disc(pl.rim + Math.max(8, pl.rim * .012), RING.bark)}${disc(pl.rim, RING.sap)}` + pl.items.map(i => `<path d="${i.body}" style="fill:${i === leafSel ? 'var(--brand)' : ringFill(i)};stroke:${RING.heart};stroke-width:.8" opacity="${nodeAlpha(i.pid) * (i.guess && i !== leafSel ? .5 : 1)}"/>`).join('') + [...line].map(i => `<path d="${i.body}" style="fill:none;stroke:var(--brand);stroke-width:3"/>`).join('') +
    `<g fill="none" style="stroke:${RING.bark}"><g stroke-width=".5" opacity=".32">${pl.grain.map(([r, a, b]) => `<path d="${ringArc(a, b, r)}"/>`).join('')}</g><g stroke-width=".8" opacity=".6" stroke-dasharray="4 4">${pl.years.map(([, r, , a, b]) => `<path d="${ringArc(a, b, r)}"/>`).join('')}</g></g>${names.join('')}` +
    pl.years.map(([y, r, at]) => `<g transform="translate(${onRing(at, r).map(f1).join(' ')})"><rect x="-18" y="-8" width="36" height="16" rx="8" style="fill:${RING.heart};stroke:${RING.bark};stroke-width:.7"/><text text-anchor="middle" y="4" style="font:600 11px var(--sans);fill:${RING.ink}">${y}</text></g>`).join('') + disc(pl.r0, RING.heart, `;stroke:${RING.bark};stroke-width:1.2`) + `<g text-anchor="middle" style="fill:${RING.ink}"><text y="2" style="font:600 ${f1(pl.fs)}px var(--serif)">${esc(pl.nm)}</text><text y="19" style="font:400 12px var(--sans)">${esc(pl.life)}</text></g>`;
}
/* River: everyone once, a row for every generation at the years it was born, the past above. Lines that share ancestors run together there.
   Colours are the regions people come from, the father's line is the bright thread, and a line is broken where sources for that parent are missing (linkGrade). Dark in both themes, like the sky. */
const RIVER = {bg: '#0b1218', ink: '#f1ead9', soft: '#a6b3bd', line: '#5f6b66', other: '#97a3b3', pat: '#fff4d2', sel: '#7dffc4', tones: ['#efcb72', '#e5805a', '#74b6e6', '#9ac78c', '#c39ae4', '#ea9dbb']}, RIVER_VARS = {'--bg': RIVER.bg, '--ink': RIVER.ink, '--muted': RIVER.soft, '--card': '#16212a', '--cardline': '#33434f', '--line': RIVER.line};
/* How well the step from a person to the parents is sourced. 2: a source or a scan for the birth or christening; 1: only for something else about the person or the parents' family, or a birth source the file itself calls doubtful; 0: nothing.
   This says what the file cites, not what is true. */
const LINK_NAMES = ['No source yet', 'Partly sourced', 'Well sourced'], LINK_DASH = [[1, 5], [8, 6], []];
function linkGrade(p){
  const m = memo('linkGrade', () => new Map()); if (m.has(p.id)) return m.get(p.id); const cited = e => e.sources.length || e.docs.length, f = parentFamily(p);
  const g = p.events.some(e => ['BIRT', 'CHR', 'BAPM'].includes(e.tag) && cited(e) && !e.weak) ? 2 : p.sources.length || p.docs.length || p.events.some(cited) || f && (f.sources.length || f.events.some(e => e.sources.length)) ? 1 : 0; m.set(p.id, g); return g;
}
const linkKey = p => hasParents(p) ? 'ln:' + linkGrade(p) : '', linkLegend = () => [2, 1, 0].map(g => ({key: 'ln:' + g, label: LINK_NAMES[g], title: ['No source for this person or the parents’ marriage', 'A source for something else, but none, or a doubtful one, for the birth or christening', 'A source or a scan for the birth or christening'][g], dash: LINK_DASH[g].join(' ')}));
/* At most six regions for everyone around one person, whatever is shown at the moment, so that colours stay. Countries first; where one holds nearly the whole family, its own regions or towns instead */
/* Regions by nearness, for families from many villages: up to six centres, with the smallest circle that takes in nearly everyone whose place is on the map. Whoever lives far from all of them stays outside.
   Named after the place with the most people. A place known only by its area joins a group if nearly all known places of that area do. */
function nearRegions(ids){
  const {fix} = placeFix(), spots = new Map(), areas = new Map(); let n = 0;
  for (const id of ids){ const b = bestPlace(P(id)), s = b && fix.get(b.key); if (!s) continue; const to = s.how === 'area' ? areas : spots; if (to === spots) n++; let o = to.get(s.key); if (!o) to.set(s.key, o = {key: s.key, lat: s.lat, lon: s.lon, ids: [], town: b.town}); o.ids.push(id); }
  const all = [...spots.values()].sort((a, b) => b.ids.length - a.ids.length), heads = all.slice(0, 150), far = new Map(heads.map(h => [h, all.map(o => kmApart(h, o))])), most = RIVER.tones.length; let cs = [], R = 0; if (!n) return null;
  for (R of [8, 12, 18, 27, 40, 60, 90, 135, 200, 300, 450]){
    const left = all.map(o => o.ids.length); let got = 0; cs = [];
    while (cs.length < most){ let best = null, bs = Math.max(1, n * .02); for (const h of heads){ const d = far.get(h); let s = 0; for (let i = 0; i < all.length; i++) if (d[i] <= R) s += left[i]; if (s > bs){ bs = s; best = h; } } if (!best) break; cs.push(best); got += bs; const d = far.get(best); for (let i = 0; i < all.length; i++) if (d[i] <= R) left[i] = 0; }
    if (got >= n * .88) break;
  }
  const gs = cs.map(c => ({c, spots: []})); all.forEach((o, i) => { let g = null, bd = R * 1.6; for (const x of gs){ const d = far.get(x.c)[i]; if (d < bd){ bd = d; g = x; } } if (g){ g.spots.push(o); o.g = g; } });
  for (const g of gs) g.l = g.spots.flatMap(o => o.ids);
  for (const a of areas.values()){ const c = new Map(); let t = 0; for (const o of all) if (o.key.endsWith(', ' + a.key)){ t += o.ids.length; if (o.g) c.set(o.g, (c.get(o.g) || 0) + o.ids.length); } for (const [g, k] of c) if (k >= t * .8) g.l.push(...a.ids); }
  return gs.filter(g => g.l.length > 1).map(g => { const towns = new Map(); for (const o of g.spots) towns.set(o.town, (towns.get(o.town) || 0) + o.ids.length); const l = [...towns].sort((a, b) => b[1] - a[1]), t = l.reduce((a, x) => a + x[1], 0); return {name: l[0][1] < t * .85 ? `Around ${l[0][0]}` : l[0][0], l: g.l, title: l.slice(0, 5).map(([k, c]) => `${k} (${c})`).join(', ') + (l.length > 5 ? ` and ${l.length - 5} more` : '')}; });
}
const riverRegions = root => memo('regions:' + root, () => {
  const ids = [...new Set([root, ...ancestorsDist(root).keys(), ...descDist(root).keys()])], at = new Map(ids.map(id => { const b = bestPlace(P(id)); return [id, b ? placeParts(b.key).reverse() : []]; })), known = ids.filter(id => at.get(id).length), least = Math.max(2, known.length * .06);
  const by = (l, d) => { const m = new Map(); for (const id of l){ const k = at.get(id)[d] || ''; (m.get(k) || m.set(k, []).get(k)).push(id); } return m; };
  let gs = [...by(known, 0)].map(([name, l]) => ({name, l, d: 1}));
  const split = g => { const rest = []; let l = g.l; for (let d = g.d; d < 6; d++){ const m = by(l, d), big = [...m].filter(([k, x]) => k && x.length >= least); if (!big.length) return null; for (const [k, x] of m) if (!k || x.length < least) rest.push(...x); if (big.length > 1) return [...big.map(([name, x]) => ({name, l: x, d: d + 1})), ...rest.length ? [{name: g.name, l: rest, d: 9}] : []]; l = big[0][1]; } return null; };
  for (;;){ const size = l => l.filter(g => g.l.length >= least).length, g = gs.filter(g => g.d < 6 && !g.whole && g.l.length > known.length * .7).sort((a, b) => b.l.length - a.l.length)[0]; if (!g) break; const parts = split(g), next = parts && [...gs.filter(x => x !== g), ...parts]; if (next && size(next) <= RIVER.tones.length) gs = next; else g.whole = true; }
  // countries and districts leave many out, or put nearly everyone in one: by nearness then, if enough places are on the map and it does better
  gs.sort((a, b) => b.l.length - a.l.length); const share = l => l.slice(0, RIVER.tones.length).filter(g => g.l.length > 1).reduce((a, g) => a + g.l.length, 0) / (known.length || 1);
  if (share(gs) < .85 || gs[0]?.l.length > known.length * .7){ const near = nearRegions(known); if (near?.length > 1 && share(near) >= Math.min(.85, share(gs) + .05)) gs = near.sort((a, b) => b.l.length - a.l.length); }
  const of = new Map(), list = gs.slice(0, RIVER.tones.length).filter(g => g.l.length > 1).map((g, i) => ({key: 'rv:' + i, label: g.name, color: RIVER.tones[i], ids: g.l, title: g.title})); for (const r of list) for (const id of r.ids) of.set(id, r);
  const pat = new Set(); for (let p = P(root); p && !pat.has(p.id); p = fatherOf(p)) pat.add(p.id); if (pat.size < 2) pat.clear();
  return {list, of, pat};
});
const riverKey = p => { const r = riverRegions(state.root); return r.pat.has(p.id) ? 'rv:pat' : r.of.get(p.id)?.key || 'rv:other'; };
const riverLegend = () => [{key: 'rv:pat', label: 'Father’s line', color: RIVER.pat}, ...riverRegions(state.root).list, {key: 'rv:other', label: 'Elsewhere or unknown', color: RIVER.other}];
// places in a row, each as near as possible to where it wants to be, never closer than gap
function spread(want, gap){ const b = []; want.forEach((w, i) => { let c = {s: w - i * gap, n: 1}; while (b.length && b.at(-1).s / b.at(-1).n > c.s / c.n){ const p = b.pop(); c = {s: c.s + p.s, n: c.n + p.n}; } b.push(c); }); const out = []; for (const c of b) for (let i = 0; i < c.n; i++) out.push(c.s / c.n + out.length * gap); return out; }
function riverPlan(root, G, Gd){
  const h = bothHalves(root, G, Gd), me = P(root), reg = riverRegions(root), top = {pid: root, p: [0, 0], x: 0, r: 8}, items = [], of = new Map(), avg = l => l.reduce((a, b) => a + b, 0) / l.length, now = new Date().getFullYear();
  const half = (slots, below) => {
    const by = new Map(), rows = [];
    for (const s of slots){ if (s.pid === root) continue; const k = below ? s.up : s.kid; let o = by.get(s.pid); if (!o){ by.set(s.pid, o = {pid: s.pid, n: s.n, g: s.g, at: s.at, s, below, up: k.g ? k.n : 1, kids: [], next: [], x: 0}); items.push(o); } of.set(String(s.n), o); o.g = Math.max(o.g, s.g); const c = k.pid === root ? top : by.get(k.pid); if (c && c !== o && !o.kids.includes(c)){ o.kids.push(c); if (c !== top) c.next.push(o); } }
    // always a row beyond everyone they lead to, also where the chart ends in the middle of lines that meet; the limit is for files in which somebody is their own ancestor
    const most = (below ? Gd : G) + 8; for (let i = 0, on = true; on && i < 40; i++){ on = false; for (const o of by.values()) for (const k of o.kids) if (k !== top && k.g >= o.g && k.g < most){ o.g = k.g + 1; on = true; } }
    for (const o of by.values()) (rows[o.g] ??= []).push(o);
    for (let g = 1; g < rows.length; g++){ const r = rows[g] ??= []; r.sort((a, b) => a.at - b.at || a.n - b.n); r.gap = clamp(1500 / Math.max(1, r.length), 36, 112); r.set = f => { const at = spread(r.map(f), r.gap); r.forEach((o, i) => { o.x = at[i]; o.room = r.gap; }); }; }
    const first = o => o.kids[0]?.x ?? 0, side = o => below ? 0 : (P(o.pid).sex === 'F' ? 1 : -1) * o.room / 2;
    for (let i = 0; i < 9; i++){ for (let g = 1; g < rows.length; g++) rows[g].set(o => i && o.next.length ? (first(o) + avg(o.next.map(x => x.x))) / 2 : first(o) + (o.room ? side(o) : 0)); for (let g = rows.length - 2; g > 0; g--) rows[g].set(o => o.next.length ? (avg(o.next.map(x => x.x)) * 2 + first(o)) / 3 : first(o)); }
    if (rows[1]?.length){ const c = avg(rows[1].map(o => o.x)); for (const o of by.values()) o.x -= c; } return rows;
  };
  const up = half(h.up, false), down = half(h.down, true), depth = Math.max(0, up.length - 1), dd = Math.max(0, down.length - 1), xs = [0, ...items.map(o => o.x)], X1 = Math.min(...xs) - 60, X2 = Math.max(...xs) + 60, W = X2 - X1;
  // a row lies at the middle year of its people; the distance between rows follows the years between them
  const mid = r => { const l = r.map(o => byYear(P(o.pid))).filter(Boolean).sort((a, b) => a - b); return l[l.length >> 1]; }, y0 = byYear(me) || (up[1] && mid(up[1]) ? mid(up[1]) + 30 : now - 40), step = clamp(W * .5 / Math.max(3, depth + dd), 125, 400), line = [[0, y0]];
  const heights = (rows, dir) => { const ys = [0]; let y = 0, yr = y0; for (let g = 1; g < rows.length; g++){ let m = mid(rows[g]); if (!m || (m - yr) * dir < 8) m = yr + 28 * dir; y += dir * step * clamp(Math.abs(m - yr) / 30, .8, 1.5); yr = m; ys.push(y); line.push([y, yr]); for (const o of rows[g]) o.y = y; } return ys; };
  const yu = heights(up, -1), yd = heights(down, 1); line.sort((a, b) => a[0] - b[0]);
  const Y = yr => { for (let i = 1; i < line.length; i++) if (yr <= line[i][1]){ const [a, ya] = line[i - 1], [b, yb] = line[i]; return a + (b - a) * (yr - ya) / (yb - ya || 1); } }, a = line[0][1], z = line.at(-1)[1], by = z - a > 260 ? 100 : z - a > 60 ? 50 : 10, years = []; for (let yr = Math.ceil(a / by) * by; yr <= z && line.length > 1; yr += by) years.push([yr, Y(yr)]);
  for (const o of items){
    const p = P(o.pid), end = !o.next.length, dir = end === !o.below ? -1 : 1, nm = [firstName(p), surnameOf(p)].filter(Boolean), yr = lifespan(p); o.p = [o.x, o.y]; o.r = clamp(6 - o.g * .22, 3.4, 6); o.wd = clamp(3 - o.g * .13, 1.3, 2.9); o.pat = !o.below && reg.pat.has(o.pid); if (o.pat) o.wd *= 1.7;
    const l = nm.length ? nm : [p.name], wide = Math.max(1, ...l.map(t => textW(t, '600 10px Figtree') / 10), textW(yr, '400 10px Figtree') * .082); o.fs = clamp((o.room - 3) / wide, 4.5, 12); o.t = [...l.map(t => [fitText(t, `600 ${o.fs}px ${FF}`, o.room), o.fs, 600]), ...yr ? [[yr, o.fs * .82, 400]] : []];
    o.ty = dir < 0 ? -o.r - 5 - (o.t.length - 1) * o.fs * 1.12 : o.r + 3 + o.fs; o.tb = [o.ty - o.fs, o.ty + (o.t.length - 1) * o.fs * 1.12 + 2];
    o.more = end && (o.below ? hasChildren(p) : hasParents(p)); o.tone = o.pat ? RIVER.pat : reg.of.get(o.pid)?.color || RIVER.other;
  }
  for (const o of items){
    o.w = o.kids.map(k => { const [x1, y1] = k.p, [x2, y2] = o.p, m = (y1 + y2) / 2, mid = Array.from({length: 13}, (_, i) => { const t = i / 12, u = 1 - t; return [u * u * u * x1 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x2, u * u * u * y1 + 3 * u * u * t * m + 3 * u * t * t * m + t * t * t * y2]; }); return {k, d: `M${f1(x1)} ${f1(y1)}C${f1(x1)} ${f1(m)} ${f1(x2)} ${f1(m)} ${f1(x2)} ${f1(y2)}`, mid, grade: linkGrade(P(o.below ? o.pid : k.pid)), pat: o.pat && reg.pat.has(k.pid)}; });
    const ax = [o.x - o.room / 2, o.x + o.room / 2, ...o.kids.map(k => k.p[0])], ay = [o.y + Math.min(-14, o.tb[0]), o.y + Math.max(14, o.tb[1]), ...o.kids.map(k => k.p[1])]; o.x1 = Math.min(...ax) - 6; o.x2 = Math.max(...ax) + 6; o.y1 = Math.min(...ay) - 6; o.y2 = Math.max(...ay) + 6;
  }
  const Y1 = Math.min(-60, yu.at(-1) - 70), Y2 = Math.max(70, yd.at(-1) + 70), big = clamp(W / 62, 17, 84), names = riverNames(reg.list, items, [X1, Y1, X2, Y2], big);
  const find = (x, y) => { const pad = 5 / cam.k; let best = null, bd = Infinity; for (const o of items){ if (x < o.x1 - pad || x > o.x2 + pad || y < o.y1 - pad || y > o.y2 + pad) continue; const dx = x - o.x, dy = y - o.y, r = Math.hypot(dx, dy); let d = r < o.r + pad ? r : Math.abs(dx) < o.room / 2 && dy > o.tb[0] && dy < o.tb[1] ? 100 + r : Infinity; if (d === Infinity) for (const {mid} of o.w) for (let i = 1; i < mid.length; i++){ const [ax, ay] = mid[i - 1], lx = mid[i][0] - ax, ly = mid[i][1] - ay, f = clamp(((x - ax) * lx + (y - ay) * ly) / (lx * lx + ly * ly || 1), 0, 1), q = Math.hypot(x - ax - lx * f, y - ay - ly * f); if (q < pad) d = Math.min(d, 1000 + q); } if (d < bd){ bd = d; best = o; } } return best; };
  const blobs = reg.list.map(r => { const l = items.filter(o => reg.of.get(o.pid) === r); if (l.length < 3) return null; const x = avg(l.map(o => o.x)), y = avg(l.map(o => o.y)), sd = (f, m) => Math.sqrt(avg(l.map(o => (f(o) - m) ** 2))); return [x, y, sd(o => o.x, x) * 2.2 + 160, sd(o => o.y, y) * 2.2 + 160, r.color]; }).filter(Boolean);
  const nm = fitText(me.name, '600 17px Fraunces, Georgia', 300), life = lifespan(me);
  return {items, of, find, depth, dd, years, rows: [...yu.slice(1), ...yd.slice(1)], names, big, blobs, X1, X2, nm, life, tone: reg.pat.size ? RIVER.pat : reg.of.get(root)?.color || RIVER.other, pu: (t, g) => [X1 - 45, yu[g]], pd: (t, g) => [X1 - 45, yd[g]], tag: 0, onRoot: (x, y) => Math.hypot(x, y) < 16 || (Math.abs(x) < 70 && y > 0 && y < 46), pids: new Set([root, ...items.map(o => o.pid)]), bounds: {x1: X1 - 95, x2: X2 + 95, y1: Y1, y2: Y2}};
}
// the names of the regions stand in free water: the nearest place to their people that no line or name crosses. Without one the legend has to do
function riverNames(list, items, [X1, Y1, X2, Y2], fs){
  const c = Math.max(10, (X2 - X1) / 260), nx = Math.ceil((X2 - X1) / c), ny = Math.ceil((Y2 - Y1) / c), full = new Uint8Array(nx * ny), out = [], fill = (x1, y1, x2, y2) => { for (let j = Math.max(0, Math.floor((y1 - Y1) / c)); j <= Math.min(ny - 1, Math.floor((y2 - Y1) / c)); j++) for (let i = Math.max(0, Math.floor((x1 - X1) / c)); i <= Math.min(nx - 1, Math.floor((x2 - X1) / c)); i++) full[j * nx + i] = 1; };
  fill(-90, -20, 90, 55); for (const o of items){ fill(o.x - o.room / 2, o.y + Math.min(-8, o.tb[0]), o.x + o.room / 2, o.y + Math.max(8, o.tb[1])); for (const {mid} of o.w) for (let i = 1; i < mid.length; i++){ const [ax, ay] = mid[i - 1], [bx, by] = mid[i], n = Math.ceil(Math.hypot(bx - ax, by - ay) / c * 1.5) + 1; for (let t = 0; t <= n; t++){ const x = ax + (bx - ax) * t / n, y = ay + (by - ay) * t / n; fill(x, y, x, y); } } }
  const reg = riverRegions(state.root), here = new Map(list.map(r => [r, []])); for (const o of items) here.get(reg.of.get(o.pid))?.push(o);
  const thin = l => { const s = Math.ceil(l.length / 50); return l.filter((_, i) => i % s === 0); }, near = (l, x, y, w, h) => { let d = Infinity; for (const o of l) d = Math.min(d, Math.hypot(Math.max(0, Math.abs(o.x - x) - w / 2), Math.max(0, Math.abs(o.y - y) - h / 2))); return d; }, need = Math.max(3, items.length * .02);
  for (const r of list){
    const mine = here.get(r); if (mine.length < need) continue; const own = thin(mine), others = thin(items.filter(o => reg.of.get(o.pid) !== r)), w = textW(r.label, `600 ${fs}px Fraunces`) + fs, hh = fs * 1.5, sum = new Uint32Array((nx + 1) * (ny + 1)); let best = null, bs = fs * 9; const cx = mine.reduce((a, o) => a + o.x, 0) / mine.length, cy = mine.reduce((a, o) => a + o.y, 0) / mine.length;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) sum[(j + 1) * (nx + 1) + i + 1] = full[j * nx + i] + sum[j * (nx + 1) + i + 1] + sum[(j + 1) * (nx + 1) + i] - sum[j * (nx + 1) + i];
    const cw = Math.ceil(w / c), ch = Math.ceil(hh / c), S = (i, j) => sum[j * (nx + 1) + i];
    for (let j = 0; j + ch <= ny; j += 2) for (let i = 0; i + cw <= nx; i += 3){ if (S(i + cw, j + ch) - S(i, j + ch) - S(i + cw, j) + S(i, j)) continue; const x = X1 + (i + cw / 2) * c, y = Y1 + (j + ch / 2) * c, d = near(own, x, y, w, hh), s = d + Math.hypot(x - cx, y - cy) * .12; if (s >= bs || near(others, x, y, w, hh) < d) continue; bs = s; best = [x, y]; }
    if (best){ out.push({t: r.label, x: best[0], y: best[1], color: r.color, r}); fill(best[0] - w / 2, best[1] - hh / 2, best[0] + w / 2, best[1] + hh / 2); }
  }
  return out;
}
// without somebody a line goes with whoever is missing at either end of it, not only with the parent
const riverLine = (o, w) => state.hl?.gone ? Math.min(nodeAlpha(o.pid), nodeAlpha(w.k.pid)) : nodeAlpha(o.pid);
const riverFill = it => { const L = lens(); return L.keyOf ? L.color(P(it.pid)) || '#7b879e' : it.tone; };
// everybody on the way down to the person in the middle: every way there, not only the shortest
const riverWays = it => { const all = new Set(it ? [it] : []); for (const o of all) for (const k of o.kids || []) if (k.kids) all.add(k); return all; };
const riverText = (c, o, a, ink, z) => { if (o.fs * z < 4) return; c.textAlign = 'center'; c.lineJoin = 'round'; c.globalAlpha = a; o.t.forEach(([t, fs, w], i) => { const y = o.y + o.ty + i * o.fs * 1.12; c.font = `${w} ${fs}px ${FF}`; c.strokeStyle = RIVER.bg; c.lineWidth = fs * .35; c.strokeText(t, o.x, y); c.fillStyle = w === 600 ? ink : RIVER.soft; c.fillText(t, o.x, y); }); };
const riverMe = (c, pl) => { c.textAlign = 'center'; c.lineJoin = 'round'; c.strokeStyle = RIVER.bg; c.lineWidth = 5; for (const [t, y, f, col] of [[pl.nm, 30, '600 17px Fraunces, Georgia, serif', RIVER.ink], [pl.life, 45, `500 12px ${FF}`, RIVER.soft]]) if (t){ c.font = f; c.strokeText(t, 0, y); c.fillStyle = col; c.fillText(t, 0, y); } };
function riverPaint(c, pl, z, box){
  const seen = pl.items.filter(o => o.x2 > box[0] && o.x1 < box[2] && o.y2 > box[1] && o.y1 < box[3]), plain = !lens().keyOf, quiet = state.hl && !state.hl.gone ? .4 : 1, dash = Math.max(1, .6 / z), across = y => { c.beginPath(); c.moveTo(pl.X1, y); c.lineTo(pl.X2, y); c.stroke(); };
  if (plain) for (const [x, y, rx, ry, col] of pl.blobs){ c.globalAlpha = .1 * quiet; c.drawImage(leafGlow(col), x - rx, y - ry, 2 * rx, 2 * ry); }
  c.strokeStyle = RIVER.line; c.lineWidth = 1 / z; c.globalAlpha = .5; for (const [, y] of pl.years) across(y); if (prefs.fanGrid){ c.strokeStyle = RIVER.soft; c.globalAlpha = .22; c.lineWidth = Math.max(16, 1 / z); for (const y of pl.rows) across(y); }
  c.lineCap = 'round'; for (const o of seen) for (const w of o.w){ c.globalAlpha = riverLine(o, w) * (w.pat ? 1 : .72); c.strokeStyle = rc(riverFill(o)); c.lineWidth = Math.max(w.pat ? o.wd : o.pat ? o.wd / 1.7 : o.wd, (w.pat ? 1.6 : .8) / z); c.setLineDash(LINK_DASH[w.grade].map(v => v * dash)); c.stroke(w.path ??= new Path2D(w.d)); } c.setLineDash([]);
  for (const o of seen){ const a = nodeAlpha(o.pid), col = rc(riverFill(o)), r = Math.max(o.r, 1.4 / z); if (o.r * z > 1.2){ c.globalAlpha = a * .45; c.drawImage(leafGlow(col), o.x - r * 3, o.y - r * 3, r * 6, r * 6); } c.globalAlpha = a; c.fillStyle = col; c.beginPath(); c.arc(o.x, o.y, r, 0, 7); c.fill(); if (o.more){ c.globalAlpha = a * .8; c.strokeStyle = RIVER.soft; c.lineWidth = .9; c.beginPath(); c.arc(o.x, o.y, r + 3, 0, 7); c.stroke(); } }
  c.textBaseline = 'alphabetic'; for (const o of seen) riverText(c, o, nodeAlpha(o.pid), RIVER.ink, z);
  if (plain){ c.textAlign = 'center'; c.font = `600 ${pl.big}px Fraunces, Georgia, serif`; for (const n of pl.names){ c.globalAlpha = .95 * quiet; c.fillStyle = n.color; c.fillText(n.t, n.x, n.y + pl.big * .33); } }
  const a = state.hl?.gone ? nodeAlpha(pl.root) : state.hl && !state.hl.pids.has(pl.root) ? .4 : 1, tone = plain ? pl.tone : rc(riverFill({pid: pl.root})); c.globalAlpha = a * .7; c.drawImage(leafGlow(tone), -34, -34, 68, 68); c.globalAlpha = a; c.fillStyle = tone; c.beginPath(); c.arc(0, 0, Math.max(8, 2.5 / z), 0, 7); c.fill(); c.globalAlpha = Math.max(a, .3); riverMe(c, pl); c.globalAlpha = 1;
}
function riverOver(ctx, pl, k){
  const way = (all, a) => { ctx.globalAlpha = a; ctx.strokeStyle = RIVER.sel; for (const o of all) for (const w of o.w){ ctx.lineWidth = Math.max(o.wd * 1.3, 2.2 / k); ctx.setLineDash(LINK_DASH[w.grade].map(v => v * Math.max(1.4, .8 / k))); ctx.stroke(w.path ??= new Path2D(w.d)); } ctx.setLineDash([]); };
  if (hoverSlot?.it && hoverSlot.it !== leafSel) way(riverWays(hoverSlot.it), .5); if (leafSel && !state.hl?.gone) way(riverWays(leafSel), .95);
  for (const it of new Set([hoverSlot?.it, state.hl?.gone ? null : leafSel])) for (const o of riverWays(it)) riverText(ctx, o, nodeAlpha(o.pid), RIVER.ink, k); if (!state.hl?.gone){ ctx.globalAlpha = 1; riverMe(ctx, pl); }
  for (const o of new Set([hoverSlot?.it, leafSel])) if (o){ ctx.globalAlpha = 1; const lost = state.hl?.gone && o.pid === state.hl.who; ctx.fillStyle = lost ? RIVER.bg : o === leafSel ? RIVER.sel : rc(riverFill(o)); ctx.strokeStyle = lost ? RIVER.sel : RIVER.bg; ctx.lineWidth = lost ? 4 / k : 2; ctx.beginPath(); ctx.arc(o.x, o.y, Math.max(o.r * 1.35, 4.5 / k), 0, 7); ctx.stroke(); ctx.fill(); riverText(ctx, o, 1, o === leafSel ? RIVER.sel : '#fff', k); }
  // the years stay at the right edge, also when that is out of sight
  const x = Math.min(pl.X2 + 88, (stage.clientWidth - 14 - cam.x) / k); let last = -Infinity; ctx.globalAlpha = 1; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.font = `500 ${13 / k}px ${FF}`; for (const [yr, y] of pl.years){ if ((y - last) * k < 20) continue; last = y; ctx.strokeStyle = RIVER.bg; ctx.lineWidth = 5 / k; ctx.strokeText(`c. ${yr}`, x, y); ctx.fillStyle = '#cdbf9c'; ctx.fillText(`c. ${yr}`, x, y); }
}
function streamSVG(){
  const pl = leafNow, on = state.hl?.gone ? new Set() : riverWays(leafSel), plain = !lens().keyOf, dot = (x, y, r, f, o = 1) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" style="fill:${f}"${o < 1 ? ` opacity="${o}"` : ''}/>`, halo = `paint-order:stroke;stroke:${RIVER.bg};stroke-linejoin:round`, fy = clamp(pl.big * .5, 13, 34), across = ys => ys.map(y => `M${f1(pl.X1)} ${f1(y)}H${f1(pl.X2)}`).join('');
  const path = (o, w) => `<path d="${w.d}" fill="none" style="stroke:${on.has(o) ? RIVER.sel : riverFill(o)};stroke-width:${f1(on.has(o) ? o.wd * 1.3 : w.pat || !o.pat ? o.wd : o.wd / 1.7)}" stroke-linecap="round"${w.grade < 2 ? ` stroke-dasharray="${LINK_DASH[w.grade].join(' ')}"` : ''} opacity="${(riverLine(o, w) * (w.pat || on.has(o) ? 1 : .72)).toFixed(2)}"/>`;
  return (plain ? `<defs>${pl.blobs.map(([,,,, col], i) => `<radialGradient id="rv${i}"><stop offset="0" stop-color="${col}" stop-opacity=".1"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient>`).join('')}</defs>${pl.blobs.map(([x, y, rx, ry], i) => `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(rx)}" ry="${f1(ry)}" fill="url(#rv${i})"/>`).join('')}` : '') +
    `<path d="${across(pl.years.map(y => y[1]))}" fill="none" style="stroke:${RIVER.line}" opacity=".5"/>${prefs.fanGrid ? `<path d="${across(pl.rows)}" fill="none" style="stroke:${RIVER.soft};stroke-width:16" opacity=".22"/>` : ''}` +
    pl.items.map(o => o.w.map(w => path(o, w)).join('')).join('') + pl.items.map(o => { const f = o === leafSel ? RIVER.sel : riverFill(o); return `<g opacity="${nodeAlpha(o.pid)}">${dot(o.x, o.y, o.r * 2, f, .2)}${dot(o.x, o.y, o.r, f)}<g text-anchor="middle" style="${halo};stroke-width:${f1(o.fs * .35)}px">${o.t.map(([t, fs, w], i) => `<text x="${f1(o.x)}" y="${f1(o.y + o.ty + i * o.fs * 1.12)}" style="font:${w} 10px var(--sans);font-size:${f1(fs)}px;fill:${w === 600 ? o === leafSel ? RIVER.sel : RIVER.ink : RIVER.soft}">${esc(t)}</text>`).join('')}</g></g>`; }).join('') +
    (plain ? pl.names.map(n => `<text x="${f1(n.x)}" y="${f1(n.y + pl.big * .33)}" text-anchor="middle" style="font:600 10px var(--serif);font-size:${f1(pl.big)}px;fill:${n.color}">${esc(n.t)}</text>`).join('') : '') + pl.years.map(([yr, y]) => `<text x="${f1(pl.X2 + 88)}" y="${f1(y + fy * .35)}" text-anchor="end" style="font:500 10px var(--sans);font-size:${f1(fy)}px;fill:#cdbf9c;${halo};stroke-width:5px">c. ${yr}</text>`).join('') +
    `<g opacity="${state.hl?.gone ? Math.max(.3, nodeAlpha(pl.root)) : 1}">` + dot(0, 0, 18, plain ? pl.tone : riverFill({pid: pl.root}), .25) + dot(0, 0, 8, plain ? pl.tone : riverFill({pid: pl.root})) + `<g text-anchor="middle" style="${halo};stroke-width:5px"><text y="30" style="font:600 17px var(--serif);fill:${RIVER.ink}">${esc(pl.nm)}</text><text y="45" style="font:500 12px var(--sans);fill:${RIVER.soft}">${esc(pl.life)}</text></g></g>`;
}
// plan: where everything is; paint: all of it but selection and pointer; over: those; svg: the same for exports
const SHAPES = {leaf: {plan: leafPlan, paint: leafPaint, over: leafOver, svg: leafSVG}, sky: {plan: skyPlan, paint: skyPaint, over: skyOver, svg: skySVG}, rings: {plan: ringsPlan, paint: ringsPaint, over: ringsOver, svg: stemSVG}, river: {plan: riverPlan, paint: riverPaint, over: riverOver, svg: streamSVG}};

/* =====================================================================
   Documents — scans of the records behind an event, opened one at a time
   ===================================================================== */
const DOC_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/></svg>';
const QUAY = ['unproven', 'uncertain', 'likely, or proven with reservations', 'proven'];
const fileBase = f => unpercent(f).split(/[\\/]/).pop();
// everything documented about someone, each picture once, with all it is evidence for
function docsOf(p){
  const m = new Map(), add = (x, e) => { let d = m.get(x.file); if (!d) m.set(x.file, d = {file: x.file, title: x.title, note: x.note, uses: []}); const what = e ? e.label : ''; if (!d.uses.some(u => u.what === what && u.src === (x.src || '') && u.date === e?.date)) d.uses.push({what, date: e?.date, src: x.src || '', quay: x.quay || ''}); };
  for (const e of lifeItems(p)) for (const x of e.minor ? [] : e.docs || []) add(x, e);
  for (const x of p.docs) add(x);
  return [...m.values()];
}
const useText = u => [u.what, u.date?.text].filter(Boolean).join(', ');
function docName(d){ // many programs put the file name in the title; what it is about says more
  const f = fileBase(d.file), stem = f.replace(/\.\w+$/, ''), u = d.uses?.find(u => u.what);
  return d.title && d.title !== f && d.title !== stem ? d.title : u ? useText(u) : stem.replace(/[-_]+/g, ' ');
}
const docBtn = (p, docs) => { const n = new Set(docs.map(d => d.file)).size; return `<button class="cite dc" data-doc="${code(docs[0].file)}" data-who="${esc(p.id)}" title="${plural(n, 'document')}" aria-label="Open ${plural(n, 'document')}">${DOC_IC}${n > 1 ? n : ''}</button>`; };
function docsHTML(p, docs){
  const miss = docs.filter(d => isImage(d) && !mediaURL(d.file)).length;
  return `<div class="docs">${docs.map(d => { const t = docName(d), sub = [...new Set(d.uses.flatMap(u => [useText(u), u.src]))].filter(x => x && x !== t).join(' · '); return `<button data-doc="${code(d.file)}" data-who="${esc(p.id)}" title="${esc(t)}">${DOC_IC}<span><b>${esc(t)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span></button>`; }).join('')}</div>${miss ? picHint(miss) : ''}`;
}
const docNow = () => { const [, id, c] = state.dlg.split('\n'), p = P(id), all = docsOf(p); return {p, all, i: Math.max(0, all.findIndex(d => code(d.file) === c))}; };
function openDoc(id, c){ openDialog('', 'docv', `doc\n${id}\n${c}`); drawDoc(); }
function drawDoc(){
  const {p, all, i} = docNow(), d = all[i]; if (!d) return;
  const u = isImage(d) ? mediaURL(d.file) : null, t = docName(d), arrow = (by, l, path) => `<button class="btn icon" data-docby="${by}" title="${l} (${by < 0 ? '←' : '→'})" aria-label="${l}"${all[i + by] ? '' : ' disabled'}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg></button>`;
  $('#dlgBody').innerHTML = `<div class="dv-pic">${u ? `<img src="${esc(u)}" alt="${esc(t)}" title="${esc(t)}" draggable="false">` : isImage(d) ? picHint(1) : '<p class="missing">This kind of file cannot be shown here.</p>'}</div>
    <div class="dv-side"><div class="dv-nav">${arrow(-1, 'Previous document', 'M15 5l-7 7 7 7')}<span>${i + 1} of ${all.length}</span>${arrow(1, 'Next document', 'M9 5l7 7-7 7')}</div><h2>${esc(t)}</h2><p class="missing">${esc(p.name)}</p>
      ${d.uses.filter(x => x.what || x.src).map(x => `<div class="dv-use">${x.what ? `<b>${esc(useText(x))}</b>` : ''}${x.src ? `<div>${srcBtn(x.src)}</div>` : ''}${QUAY[x.quay] ? `<small>Evidence: ${QUAY[x.quay]}</small>` : ''}</div>`).join('')}
      ${d.note ? `<div class="dv-note">${esc(d.note)}</div>` : ''}<p class="dv-file">${esc(/^data:/.test(d.file) ? 'Kept in the GEDCOM file' : unpercent(d.file))}</p></div>`;
  const img = $('.dv-pic img'); if (img) img.onerror = () => { img.parentNode.innerHTML = '<p class="missing">This picture could not be read. It may have been moved or changed. <button class="link" data-act="photos">Link the folder again</button></p>'; };
}
function docBy(n){ // another one of the same person: the same step
  const {p, all, i} = docNow(), d = all[i + n]; if (!d) return;
  state.dlg = `doc\n${p.id}\n${code(d.file)}`; const s = nav.list[nav.i]; if (s?.dlg) s.dlg = state.dlg; relink();
  drawDoc(); $(`[data-docby="${n}"]:not(:disabled)`)?.focus();
}
function zoomDoc(e){ // between the whole page and its real size, keeping what was clicked under the pointer
  const box = $('.dv-pic'), img = box?.querySelector('img'); if (!img || !img.naturalWidth) return;
  const a = img.getBoundingClientRect(), b = box.getBoundingClientRect(), fx = e ? (e.clientX - a.left) / a.width : .5, fy = e ? (e.clientY - a.top) / a.height : .5, x = e ? e.clientX - b.left : b.width / 2, y = e ? e.clientY - b.top : b.height / 2;
  if (box.classList.toggle('full')){ img.style.width = Math.max(img.naturalWidth, a.width * 2) + 'px'; box.scrollLeft = img.offsetLeft + fx * img.offsetWidth - x; box.scrollTop = img.offsetTop + fy * img.offsetHeight - y; } else img.style.width = '';
}
let docDrag = null;
dlg.addEventListener('pointerdown', e => { const box = e.target.closest('.dv-pic.full'); docDrag = box && e.button === 0 && e.pointerType === 'mouse' ? {box, x: e.clientX, y: e.clientY, l: box.scrollLeft, t: box.scrollTop, far: false} : null; });
addEventListener('pointermove', e => { const g = docDrag; if (!g || !e.buttons) return; if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 4) g.far = true; g.box.scrollLeft = g.l + g.x - e.clientX; g.box.scrollTop = g.t + g.y - e.clientY; });
dlg.addEventListener('click', e => {
  const b = e.target.closest('[data-docby]'); if (b) docBy(+b.dataset.docby);
  else if (e.target.closest('.dv-pic img')){ if (!docDrag?.far) zoomDoc(e); docDrag = null; }
  else if (e.target.closest('.dv-side [data-src]')) dlg.close();
});
dlg.addEventListener('keydown', e => { if (!state.dlg?.startsWith('doc\n') || e.altKey || e.ctrlKey || e.metaKey) return; const n = {ArrowLeft: -1, ArrowRight: 1}[e.key]; if (n && !$('.dv-pic.full')){ e.preventDefault(); docBy(n); } });
document.addEventListener('click', e => { const b = D && e.target.closest('[data-doc]'); if (b){ hideTip(); openDoc(b.dataset.who, b.dataset.doc); } });

/* ---------- butterfly effect ---------- */
/* The family without one person: everyone descended from them by blood, with the generation they are away. Shown in the river, where it goes dark from them downwards.
   It is a highlight like any other (Back, Esc, exports), with `gone` instead of a list of people to stress; `at` is the generation the dark has reached. */
function without(pid){ const gone = new Map([[pid, 0]]); for (const [id, g] of gone) for (const c of bioKids(P(id))) if (!gone.has(c.id)) gone.set(c.id, g + 1); return gone; }
const goneAlpha = (h, pid) => { const d = h.at - h.gone.get(pid); return d < 0 ? 1 : d < 1 ? .5 : .1; };
function withoutHTML(h){
  const n = h.gone.size - 1; let now = 0; if (h.at === Infinity) now = n; else for (const g of h.gone.values()) if (g && g <= h.at) now++;
  const more = [plural(h.gens, 'generation'), h.live ? `${h.live.toLocaleString()} living today` : '', h.gone.has(state.home) && h.who !== state.home ? `${esc(firstName(P(state.home)))} among them` : ''].filter(Boolean).join(' · ');
  return `<b>Without ${esc(P(h.who).name)}:</b> <span class="cnt" style="min-width:${n.toLocaleString().length}ch">${now.toLocaleString()}</span> ${n === 1 ? 'person' : 'people'} never born<small title="Counted in this file, by blood">${more}</small>`;
}
let goneTimer = 0;
function goneWave(h){
  clearTimeout(goneTimer); if (reduced){ h.at = Infinity; applyHL(); return; }
  const gap = clamp(2600 / (h.gens + 1), 140, 420), next = () => { if (state.hl !== h){ h.at = Infinity; return; } h.at = h.at > h.gens ? Infinity : h.at + 1; applyHL(); if (h.at !== Infinity) goneTimer = setTimeout(next, gap); };
  h.at = -1; applyHL(); goneTimer = setTimeout(next, 600);
}
function showWithout(pid){
  const gone = without(pid); if (gone.size < 2){ toast(`${P(pid).name} has no children in this file`); return; }
  const living = livingPeople(), h = {who: pid, gone, gens: Math.max(...gone.values()), live: [...gone.keys()].filter(id => id !== pid && living.has(id)).length, at: -1, pids: new Set([...D.people.keys()].filter(id => !gone.has(id))), pairs: null, label: `Without ${P(pid).name}: ${plural(gone.size - 1, 'person', 'people')} never born`};
  step(() => {
    state.page = null; state.hl = h; if (prefs.view !== 'river') setView('river');
    const up = ancestorsDist(state.root).get(pid)?.d; if (up == null && !descDist(state.root).has(pid)) state.root = pid; else if (up > fanDepth()) prefs.fanGens = up;
    state.focus = pid; applyHL(); render({refit: true}); renderPanel();
  });
  goneWave(h);
}
$('#hlAgain').onclick = () => { if (state.hl?.gone) goneWave(state.hl); };

/* ---------- family crest ---------- */
/* Every surname has arms of its own, always the same (from the letters of the name). A shield is divided among the grandparents, father's side left; its border
   has one piece for each of the 16 great-great-grandparents, father's side left; the seal in the middle comes from the person's own name and birth.
   What the file does not know stays blank. All colours are literal, so a crest is a picture that stands alone. */
const CR_DARK = [['red', '#a23b3c'], ['blue', '#2c5a8a'], ['green', '#3c7050'], ['purple', '#6b4a80'], ['black', '#343a40'], ['teal', '#22747a'], ['copper', '#a25b2a'], ['wine', '#7c2b4c']], CR_LIGHT = [['gold', '#e5b95c'], ['cream', '#f5ecd6']], CR_NONE = '#d8d2c4';
const crStar = (n, r, q) => 'M' + Array.from({length: 2 * n}, (_, i) => { const a = i * Math.PI / n - Math.PI / 2, d = i % 2 ? q : r; return `${f1(d * Math.cos(a))} ${f1(d * Math.sin(a))}`; }).join('L') + 'Z';
const CR_CHARGE = [['a star', crStar(5, 16, 6.5)], ['a sun', crStar(12, 16, 9.5)], ['a cross', 'M-4-15H4V-4H15V4H4V15H-4V4H-15V-4H-4Z'], ['a diamond', 'M0-16L12 0 0 16-12 0Z'], ['a crescent', 'M7-14A15 15 0 1 0 7 14A12 12 0 1 1 7-14Z'],
  ['a tower', 'M-12 15V-14H-6V-9H-3V-14H3V-9H6V-14H12V15H4V7A4 4 0 0 0-4 7V15Z'], ['a tree', 'M-2.5 16V6A10.5 10.5 0 1 1 2.5 6V16Z'], ['a leaf', 'M0-16C13-7 11 8 1 13V16H-1V13C-11 8-13-7 0-16Z'], ['a heart', 'M0 15C-19 2-14-13-6-13-2-13 0-10 0-8 0-10 2-13 6-13 14-13 19 2 0 15Z'],
  ['a fish', 'M-16 0C-8-10 5-9 10-2L16-8V8L10 2C5 9-8 10-16 0Z'], ['a bell', 'M0-15C9-15 9-4 10 3L14 9H-14L-10 3C-9-4-9-15 0-15ZM-4 11H4A4 4 0 0 1-4 11Z'], ['an arrow', 'M0-16L10-4H3V16H-3V-4H-10Z'], ['a mountain', 'M-17 12L-5-11 1 0 5-6 17 12Z']];
const CR_FIELD = [['', () => ''], [' with stripes', (w, h) => Array.from({length: Math.ceil(w / 20)}, (_, i) => `M${i * 20 + 5} 0h10v${h}h-10Z`).join('')], [' with bars', (w, h) => Array.from({length: Math.ceil(h / 20)}, (_, i) => `M0 ${i * 20 + 5}h${w}v10H0Z`).join('')],
  [' with slanting stripes', (w, h) => Array.from({length: Math.ceil((w + h) / 24)}, (_, i) => `M${i * 24 - h} 0h12l${h} ${h}h-12Z`).join('')], [' with checks', (w, h) => { let d = ''; for (let y = 0; y * 12.5 < h; y++) for (let x = y % 2; x * 12.5 < w; x += 2) d += `M${x * 12.5} ${y * 12.5}h12.5v12.5h-12.5Z`; return d; }],
  [' with chevrons', (w, h) => Array.from({length: Math.ceil((h + w / 2) / 22)}, (_, i) => `M0 ${i * 22 + 6}L${w / 2} ${i * 22 + 6 - w / 2} ${w} ${i * 22 + 6}v10L${w / 2} ${i * 22 + 16 - w / 2} 0 ${i * 22 + 16}Z`).join('')]];
const crBits = t => { let i = 0; return n => { let h = parseInt(code(t + '\n' + i++), 36); h = Math.imul(h ^ h >>> 16, 0x85ebca6b); h = Math.imul(h ^ h >>> 13, 0xc2b2ae35); return ((h ^ h >>> 16) >>> 0) % n; }; }; // the same choices for the same text, every time
const crName = p => (p?.surname || '').trim();
function armsOf(name){ // null for an unknown name
  if (!norm(name)) return null; return (armsOf.all ??= new Map()).get(norm(name)) || (() => { const r = crBits(norm(name)), dark = CR_DARK[r(8)], light = CR_LIGHT[r(2)], onDark = r(3) > 0, a = {f: onDark ? dark : light, c: onDark ? light : dark, charge: CR_CHARGE[r(CR_CHARGE.length)], field: CR_FIELD[r(CR_FIELD.length)]}; armsOf.all.set(norm(name), a); return a; })();
}
const armsText = a => a ? cap(`${a.charge[0]} in ${a.c[0]} on ${a.f[0]}${a.field[0]}`) : 'Left blank, no surname in the file';
function armsSVG(name, x, y, w, h, cx = w / 2, cy = h / 2, s = 1){ // the inner <svg> cuts off what reaches over the edge
  const a = armsOf(name); return `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" overflow="hidden"><rect width="${w}" height="${h}" fill="${a ? a.f[1] : CR_NONE}"/>${a ? `<path d="${a.field[1](w, h)}" fill="${a.c[1]}" opacity=".16"/><path d="${a.charge[1]}" transform="translate(${cx} ${cy}) scale(${s})" fill="${a.c[1]}"/>` : ''}</svg>`;
}
// who stands for which part of the shield: grandparents where known, else the parent, else the person
function crestParts(p){
  const f = fatherOf(p), m = motherOf(p); if (!f && !m) return [{p, x: 0, y: 0, w: 100, h: 118, cx: 50, cy: 27, s: 1.05}];
  const half = (q, x) => { const a = q && fatherOf(q), b = q && motherOf(q), cx = x ? 23 : 27; return a || b ? [{p: a, of: q, x, y: 0, w: 50, h: 56, cx, cy: 29, s: .85}, {p: b, of: q, x, y: 56, w: 50, h: 62, cx: x ? 19 : 31, cy: 21, s: .7}] : [{p: q, x, y: 0, w: 50, h: 118, cx, cy: 32, s: .95}]; };
  return [...half(f, 0), ...half(m, 50)];
}
function sealSVG(p, x, y, r){
  const b = crBits([norm(p.name), birthOf(p)?.text || '', deathOf(p)?.text || ''].join('|')), c = CR_DARK[b(8)][1], n = 5 + b(6), len = 8 + b(3) * 1.5, shape = [`M0-3C4-6 3-${len} 0-${len} -3-${len}-4-6 0-3Z`, `M0-3L2.6-7 0-${len}-2.6-7Z`, `M-1-3H1V-${len}H-1Z`, `M0-${len}a2 2 0 1 0 .01 0Z`][b(4)], mid = [2.6, 1.6, 3.4, 0][b(4)], dots = b(3), turn = b(2) * 180 / n;
  const ring = (d, k) => Array.from({length: n}, (_, i) => `<path d="${d}" transform="rotate(${f1(i * 360 / n + k)})"/>`).join('');
  return `<g transform="translate(${x} ${y}) scale(${r / 15})"><circle r="15" fill="#fbf5e6" stroke="${c}" stroke-width="1.6"/><g fill="${c}">${ring(shape, turn)}${mid ? `<circle r="${mid}"/>` : ''}${dots ? ring(dots === 1 ? 'M0-12.6a1 1 0 1 0 .01 0Z' : 'M-1.4-12.4H1.4L0-10Z', turn + 180 / n) : ''}</g></g>`;
}
const CR_SHIELD = 'M50 116C22 104 3 84 3 52V3H97V52C97 84 78 104 50 116Z'; // from the tip up the father's side, round to the mother's
function crest16(p){ let g = [p]; for (let i = 0; i < 4; i++) g = g.flatMap(x => x ? [fatherOf(x), motherOf(x)] : [null, null]); return g; }
let crestIds = 0;
function crestSVG(p, size = 0){
  const id = `cr${crestIds++}`, old = crest16(p);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 118"${size ? ` width="${size}" height="${size * 1.18}"` : ''} role="img" aria-label="Crest of ${esc(p.name)}"><defs><clipPath id="${id}"><path d="${CR_SHIELD}"/></clipPath></defs><g clip-path="url(#${id})">${crestParts(p).map(q => armsSVG(crName(q.p), q.x, q.y, q.w, q.h, q.cx, q.cy, q.s)).join('')}
    ${old.map((q, i) => `<path d="${CR_SHIELD}" pathLength="16" fill="none" stroke="${armsOf(crName(q))?.f[1] || CR_NONE}" stroke-width="11" stroke-dasharray="1 15" stroke-dashoffset="${-i}"/>`).join('')}<path d="${CR_SHIELD}" pathLength="16" fill="none" stroke="#2b2a26" stroke-width="11" stroke-dasharray=".04 .96" opacity=".5"/></g><path d="${CR_SHIELD}" fill="none" stroke="#2b2a26" stroke-width="1.8" stroke-linejoin="round"/>${sealSVG(p, 50, 56, 15)}</svg>`;
}
const crestMini = p => { const all = memo('crests', () => new Map()); let s = all.get(p.id); if (!s) all.set(p.id, s = `<svg class="cr" viewBox="0 0 100 100" aria-hidden="true">${crestParts(p).map(q => armsSVG(crName(q.p), q.x, q.y ? 50 : 0, q.w, q.h > 100 ? 100 : 50, q.w > 50 ? 50 : q.x ? 21 : 29, q.h > 100 ? q.w > 50 ? 22 : 50 : q.y ? 21 : 29, q.w > 50 ? .9 : .8)).join('')}${sealSVG(p, 50, 50, 19)}</svg>`); return s; };
function openCrest(pid){
  const p = P(pid); if (!p) return; const parts = crestParts(p), known = crest16(p).filter(q => armsOf(crName(q))).length, f = fatherOf(p), m = motherOf(p), kin = [[f, 'Father'], [m, 'Mother'], ...siblingsOf(p).map(x => [x, x.sex === 'M' ? 'Brother' : x.sex === 'F' ? 'Sister' : 'Sibling'])].filter(x => x[0]);
  const role = q => q.p === p ? 'Own name' : q.of ? `${q.of === f ? 'Father’s' : 'Mother’s'} ${q.y ? 'mother' : 'father'}` : q.x ? 'Mother' : 'Father';
  openDialog(`<h2>Crest of ${esc(p.name)}</h2><div class="crest"><div class="big">${crestSVG(p)}</div><div>
    <h3>The shield</h3><ul>${parts.map(q => `<li><button ${q.p ? `data-crest="${esc(q.p.id)}"` : 'disabled'}><svg viewBox="0 0 50 50" aria-hidden="true">${armsSVG(crName(q.p), 0, 0, 50, 50)}</svg><span><b>${esc(crName(q.p) || 'Unknown')}</b><small>${esc(role(q))} · ${esc(armsText(armsOf(crName(q.p))))}</small></span></button></li>`).join('')}</ul>
    <p class="hint"><b>Border:</b> one piece for each of the 16 great-great-grandparents, in the colour of their name. ${known ? `${known} of 16 are known.` : 'None are known yet.'}</p><p class="hint"><b>Seal:</b> from ${esc(firstName(p))}’s own name and dates. Brothers and sisters share the shield, not the seal.</p></div></div>
    ${kin.length ? `<h3>Close family</h3><div class="crkin">${kin.map(([x, r]) => `<button data-crest="${esc(x.id)}">${crestSVG(x)}${esc(firstName(x))}<small>${r}</small></button>`).join('')}</div>` : ''}
    <div class="acts2"><button class="btn primary" data-crsave="png" data-who="${esc(pid)}">Download PNG</button><button class="btn" data-crsave="svg" data-who="${esc(pid)}">Download SVG</button><button class="btn" data-crav aria-pressed="${!!prefs.crests}" title="Show crests instead of initials for people without a picture">Crests instead of initials</button></div>
    <p class="hint">Made up by Kindred from your file. These are not historical arms.</p>`, 'wide', `crest\n${pid}`);
}
document.addEventListener('click', async e => {
  const b = e.target.closest?.('[data-crest],[data-crsave],[data-crav]'); if (!b || !D) return;
  if (b.dataset.crest) openCrest(b.dataset.crest);
  else if (b.dataset.crsave){
    const p = P(b.dataset.who), ex = {text: crestSVG(p, 1000), w: 1000, h: 1180}, name = `crest-${norm(p.name).replace(/[^\p{L}\p{N}]+/gu, '-')}`;
    if (b.dataset.crsave === 'svg') download(new Blob([ex.text], {type: 'image/svg+xml'}), name + '.svg'); else try { const r = await svgToPNG(ex, 2); await download(r.blob || r, name + '.png'); } catch (x) { toast('Could not make the image.'); }
  } else { prefs.crests = !prefs.crests; savePrefs(); b.setAttribute('aria-pressed', prefs.crests); quietly(() => { render({instant: true}); renderPanel(); if (state.page) refreshPage(); }); }
});

/* ---------- dive ---------- */
/* A flight up the river, from the person at its foot to one ancestor, resting at everybody on the way. While the camera rests, the picture for the next stretch is
   painted (dive.box, taken up by drawLeaf()), so that nothing has to be painted in flight. Moving by hand pauses it. */
const dive = {on: false, play: false, stops: [], i: 0, fly: true, t: 0, k: 1, box: null, raf: 0, last: 0, at: null, from: null, key: ''};
const diveFits = () => D && prefs.view === 'river' && !state.page && leafNow?.key === dive.key;
function divePath(pl, pid){ let o = pl.items.find(x => !x.below && x.pid === pid); const l = []; while (o && !l.includes(o)){ l.push(o); o = o.kids?.[0]; } return l.reverse(); }
function openDive(pid = state.focus){
  let root = state.root, up = ancestorsDist(root); if (!up.has(pid) || pid === root) if (pid !== state.home && ancestorsDist(state.home).has(pid)){ root = state.home; up = ancestorsDist(root); }
  if (up.size < 2){ root = state.home; up = ancestorsDist(root); } if (up.size < 2){ toast(`No parents of ${P(root).name} are in this file`); return; }
  if (pid === root || !up.has(pid)) pid = [...up].filter(([id]) => id !== root).sort((a, b) => b[1].d - a[1].d || (byYear(P(a[0])) || 9999) - (byYear(P(b[0])) || 9999))[0][0]; // as far as it goes
  if (dive.on) endDive(true);
  step(() => {
    state.page = null; state.hl = null; applyHL(); if (prefs.view !== 'river') setView('river'); state.root = root; if (fanDepth() < up.get(pid).d) prefs.fanGens = up.get(pid).d; state.focus = pid; render({refit: true}); renderPanel();
  });
  const stops = divePath(leafNow, pid); if (stops.length < 2) return; stopCam();
  const fs = stops.slice(1).map(o => o.fs).sort((a, b) => a - b); Object.assign(dive, {on: true, stops, key: leafNow.key, k: clamp(15 / fs[fs.length >> 1], 1.25, 2.4)});
  stage.classList.add('diving'); $('#diveCard')?.remove(); stage.insertAdjacentHTML('beforeend', '<div class="ctl divecard" id="diveCard" role="region" aria-label="Dive"></div>'); $('#diveCard').addEventListener('click', e => { const b = e.target.closest('[data-dv]')?.dataset.dv; if (b === 'x') endDive(); else if (b === 'play') divePlay(!dive.play); else if (b) diveTo(dive.i + +b); });
  diveTo(0);
}
const divePoint = i => { const o = dive.stops[i], {h} = viewSize(); return [o.p[0], o.p[1] + h * .13 / dive.k]; }; // a little above the middle, clear of the card
const diveBox = (...is) => { const {w, h} = viewSize(), k = dive.k, l = is.map(divePoint), m = 20 / k, x1 = Math.min(...l.map(p => p[0])) - w / 2 / k - m, x2 = Math.max(...l.map(p => p[0])) + w / 2 / k + m, y1 = Math.min(...l.map(p => p[1])) - h / 2 / k - m, y2 = Math.max(...l.map(p => p[1])) + h / 2 / k + m; return [x1, y1, (x2 - x1) * k, (y2 - y1) * k]; };
function diveSpot(){ const {w, h} = viewSize(); return {x: (w / 2 - cam.x) / cam.k, y: (h / 2 - cam.y) / cam.k, k: cam.k}; }
function diveTo(i){ dive.i = clamp(i, 0, dive.stops.length - 1); dive.fly = true; dive.t = 0; dive.from = diveSpot(); dive.box = diveBox(dive.i); diveSay(); divePlay(true); }
function diveText(o, kid){
  const p = P(o.pid), bd = birthOf(p), pl = shortPlace(p.birth?.place || p.birthAlt?.place), n = childrenOf(p).length, age = ageBetween(bd, deathOf(p)), job = p.events.find(e => e.tag === 'OCCU' && e.value)?.value.trim(), next = kid && P(kid.pid), to = next && shortPlace(next.birth?.place), out = [];
  if (bd || pl) out.push(`Born${bd ? ' ' + when(bd) : ''}${pl ? ` in ${pl}` : ''}.`); if (job) out.push(`${cap(job)}.`); if (n > 1 || age) out.push(`${n > 1 ? `Had ${numw(n)} children${age ? ' and lived' : ''}` : 'Lived'}${age ? ` to ${age.approx ? 'about ' : ''}${age.y}` : ''}.`);
  if (next && to && pl && to !== pl) out.push(`${firstName(next)}, the next in line, was born in ${to}.`); return out.join(' ') || 'The file knows little more than the name.';
}
function diveSay(){
  const c = $('#diveCard'); if (!c) return; const i = dive.i, o = dive.stops[i], p = P(o.pid), n = dive.stops.length - 1, k = i ? kinship(p.id, dive.stops[0].pid) : null;
  c.innerHTML = `<div class="dvt"><small>${esc([k ? cap(k.text) : 'Where the dive begins', lifespan(p)].filter(Boolean).join(' · '))}</small><h3>${esc(p.name)}</h3><p>${esc(diveText(o, dive.stops[i - 1]))}</p></div>
    <div class="dvb"><button class="tog" data-dv="-1" ${i ? '' : 'disabled'}>Back</button><button class="tog" data-dv="play" title="Space"></button><button class="tog" data-dv="1" ${i < n ? '' : 'disabled'}>Next</button><i style="--p:${i / n * 100}%"></i><button class="tog" data-profile="${esc(p.id)}">Profile</button><button class="tog" data-dv="x" title="Esc">Close</button></div>`; diveBtn();
}
const diveEnd = () => !dive.fly && dive.i === dive.stops.length - 1;
const diveBtn = () => { const b = $('#diveCard [data-dv=play]'); if (b) b.textContent = dive.play ? 'Pause' : diveEnd() ? 'Again' : 'Play'; };
function divePlay(on){
  cancelAnimationFrame(dive.raf); if (on && diveEnd()){ dive.play = false; diveTo(0); return; } if (on && !dive.play && dive.t){ dive.fly = true; dive.t = 0; dive.from = diveSpot(); dive.box = diveBox(dive.i); }
  dive.play = on; diveBtn(); if (!on){ applyCam(); return; } dive.last = performance.now(); dive.at = {...cam};
  const n = dive.stops.length, rest = clamp(46000 / n, 2300, 3800);
  const run = t => {
    if (!dive.play) return; if (!diveFits()){ endDive(true); return; } if (['x', 'y', 'k'].some(c => cam[c] !== dive.at[c])){ divePlay(false); return; }
    const dt = clamp(t - dive.last, 0, 50), {w, h} = viewSize(), K = dive.k; dive.last = t; dive.t += dt;
    if (dive.fly){
      const a = dive.from, [bx, by] = divePoint(dive.i), far = Math.hypot(bx - a.x, by - a.y) * K, u = reduced ? 1 : clamp(dive.t / clamp(900 + far * .7, 1300, 2600), 0, 1), e = u * u * (3 - 2 * u); let x, y, k;
      if (Math.abs(a.k / K - 1) > .01){ k = a.k * (K / a.k) ** e; const f = (1 / a.k - 1 / k) / (1 / a.k - 1 / K); x = a.x + (bx - a.x) * f; y = a.y + (by - a.y) * f; } // in or out: straight to the goal
      else { const v = 1 - e, m = (a.y + by) / 2; x = a.x * (v * v * v + 3 * v * v * e) + bx * (3 * v * e * e + e * e * e); y = a.y * v * v * v + 3 * m * v * v * e + 3 * m * v * e * e + by * e * e * e; k = K * (1 - .4 * clamp(far / w - .5, 0, 1) * Math.sin(Math.PI * u)); } // along the line
      if (u >= 1){ dive.fly = false; dive.t = 0; x = bx; y = by; k = K; const next = dive.i + 1 < n ? diveBox(dive.i, dive.i + 1) : null, r = devicePixelRatio || 1; dive.wide = next && next[2] * next[3] * r * r < 26e6 && Math.max(next[2], next[3]) * r < 8000; dive.box = dive.wide ? next : diveBox(dive.i); }
      Object.assign(cam, {x: w / 2 - x * k, y: h / 2 - y * k, k}); flushCam(); if (diveEnd()){ divePlay(false); return; }
    } else if (dive.t > rest){ dive.i++; dive.fly = true; dive.t = 0; dive.from = diveSpot(); if (!dive.wide) dive.box = diveBox(dive.i); diveSay(); }
    dive.at = {...cam}; dive.raf = requestAnimationFrame(run);
  };
  dive.raf = requestAnimationFrame(run);
}
function endDive(quiet){ cancelAnimationFrame(dive.raf); dive.on = dive.play = false; dive.box = null; $('#diveCard')?.remove(); stage.classList.remove('diving'); if (!quiet) fitView(); else applyCam(); }
function diveKey(e){
  if (e.key === ' ' && document.activeElement?.tagName !== 'BUTTON') divePlay(!dive.play); else if (e.key === 'ArrowUp' || e.key === 'ArrowRight') diveTo(dive.i + 1); else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') diveTo(dive.i - 1); else return false; e.preventDefault(); return true;
}

/* ---------- start ---------- */
{
  // decorative fan on the welcome screen: a believable, partly-known pedigree
  const known = (n, g) => n >= 1 && (g < 3 || ((n * 2654435761) >>> 0) % 100 > (g - 2) * 13);
  $('#deco').innerHTML = `${fanSVG(null, 5, 250, known).html}`;
}
applyCam();
let resizeRaf = 0;
new ResizeObserver(() => { cancelAnimationFrame(resizeRaf); resizeRaf = requestAnimationFrame(() => { if (D && onFan() && lastBounds) Object.assign(cam, fitBounds(lastBounds, 1.2)); applyCam(); }); }).observe(stage);
(async () => {
  // text is measured while drawing, so the fonts come first
  try { await Promise.all(['500 14px Figtree', '600 17px Fraunces'].map(f => document.fonts.load(f, 'aå'))); } catch (e) {}
  if (location.hash === '#sample'){ loadSample(); return; }
  const last = await idb.get();
  if (last && last.text){ await loadText(last.text, last.name, {save: false}); }
})();
}
