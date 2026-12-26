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
export function decode(buffer){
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

export function parseTree(text){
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
export const sub = (n, tag) => { if (!n.kids) return ''; for (const k of n.kids) if (k.tag === tag) return k.value.trim(); return ''; };
export const subNode = (n, tag) => { if (!n.kids) return null; for (const k of n.kids) if (k.tag === tag) return k; return null; };
export const isPtr = v => /^@[^@#][^@]*@$/.test(v.trim());

/* ---------- dates ---------- */
const MONTHS = {JAN:1,FEB:2,MAR:3,APR:4,MAY:5,JUN:6,JUL:7,AUG:8,SEP:9,OCT:10,NOV:11,DEC:12};
export const MN = ['','Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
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
export function parseDate(raw){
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
export function ageBetween(a, b){
  if (!a || !b || a.y == null || b.y == null) return null;
  const bad = q => q === 'before' || q === 'after' || q === 'range' || q === '?';
  if (bad(a.qual) || bad(b.qual)) return null;
  let y = b.y - a.y;
  if (a.m && b.m && (b.m < a.m || (b.m === a.m && a.d && b.d && b.d < a.d))) y--;
  if (y < 0 || y > 125) return null;
  return {y, approx: !!(a.qual || b.qual) || !a.m || !b.m};
}

/* ---------- model ---------- */
export const EV = {BIRT:'Birth',CHR:'Christening',BAPM:'Baptism',DEAT:'Death',BURI:'Burial',CREM:'Cremation',ADOP:'Adoption',BARM:'Bar mitzvah',BASM:'Bat mitzvah',BLES:'Blessing',CHRA:'Adult christening',CONF:'Confirmation',FCOM:'First communion',ORDN:'Ordination',NATU:'Naturalization',EMIG:'Emigration',IMMI:'Immigration',CENS:'Census',PROB:'Probate',WILL:'Will',GRAD:'Graduation',RETI:'Retirement',RESI:'Residence',OCCU:'Occupation',EDUC:'Education',RELI:'Religion',TITL:'Title',NATI:'Nationality',DSCR:'Description',PROP:'Property',CAST:'Caste',EVEN:'Event',FACT:'Fact',MARR:'Marriage',DIV:'Divorce',DIVF:'Divorce filed',ENGA:'Engagement',MARB:'Marriage banns',MARC:'Marriage contract',MARL:'Marriage licence',MARS:'Marriage settlement',ANUL:'Annulment',_MILT:'Military service',_MILI:'Military service',_DEG:'Degree',_ELEC:'Elected',_EMPLOY:'Employment'};
export const IMG_EXT = /\.(jpe?g|png|gif|webp|bmp|avif|svg)$/i;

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
export const isGod = k => k.tag === 'ASSO' && (sub(k, 'ROLE').toUpperCase() === 'GODP' || /^(god ?(parent|father|mother)|(tauf)?pat(e|in))$/i.test(sub(k, 'RELA')));
// Parents named at the person but not proven: ROLE FATH or MOTH, how sure it is in words under it.
export const isMaybe = k => k.tag === 'ASSO' && isPtr(k.value) && /^(FATH|MOTH)$/.test(sub(k, 'ROLE'));
const parseGod = (k, date, ctx) => ({id: k.value.trim(), name: sub(k, 'PHRASE'), as: sub(subNode(k, 'ROLE') || {}, 'PHRASE'), date,
  note: (k.kids || []).filter(c => c.tag === 'NOTE' || c.tag === 'SNOTE').map(c => noteText(c, ctx)).filter(Boolean).join('\n'), sources: citations(k, ctx)});
// Someone else's christening told at a parent (EVEN): the godparents there have ROLE OTHER and are called so in words, since GODP would make them godparents of the parent.
const GOD_WORD = /^((tauf)?pat(e|in)|god ?(parent|father|mother))\b/i;
const parseOtherGod = (k, e, ctx) => { const g = parseGod(k, e.date, ctx); g.maybe = /möglich|possibl/i.test(g.as + ' ' + e.label); g.as = g.as.split(',').slice(1).join(',').trim(); return g; };
function parseEvent(k, ctx){
  let place = sub(k, 'PLAC');
  if (!place){ const a = subNode(k, 'ADDR'); if (a) place = [a.value.trim(), sub(a, 'CITY'), sub(a, 'STAE'), sub(a, 'CTRY')].filter(Boolean).join(', '); }
  const type = sub(k, 'TYPE');
  const val = k.value.trim();
  const notes = [], docs = (k.kids || []).filter(c => c.tag === 'OBJE').flatMap(c => mediaOf(c, ctx));
  for (const c of k.kids || []) if (c.tag === 'NOTE') { const t = noteText(c, ctx); if (t) notes.push(t); }
  const e = {
    tag: k.tag, gods: [],
    label: (k.tag === 'EVEN' || k.tag === 'FACT') ? (type || EV[k.tag]) : (EV[k.tag] || k.tag),
    value: val === 'Y' ? '' : (isPtr(val) ? '' : val) || ((k.tag !== 'EVEN' && k.tag !== 'FACT') ? type : ''),
    date: parseDate(sub(k, 'DATE')), place, cause: sub(k, 'CAUS'), note: notes.join('\n'),
    sources: citations(k, ctx, docs), docs,
    weak: (l => l.length > 0 && l.every(c => /^[01]$/.test(sub(c, 'QUAY').trim())))((k.kids || []).filter(c => c.tag === 'SOUR')), // every source is marked as unreliable or questionable
  };
  if (k.tag === 'EVEN') for (const c of k.kids || []) if (c.tag === 'ASSO' && !isGod(c) && GOD_WORD.test(sub(subNode(c, 'ROLE') || {}, 'PHRASE'))) e.gods.push(parseOtherGod(c, e, ctx));
  return e;
}
function buildPerson(r, ctx){
  const p = {id: r.xref, sex: 'U', names: [], events: [], famc: [], fams: [], notes: [], media: [], docs: [], sources: [], gods: [], maybe: [], uid: ''};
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
      case 'ASSO': if (isGod(k)) p.gods.push(parseGod(k, null, ctx)); else if (isMaybe(k)) p.maybe.push({id: k.value.trim(), slot: sub(k, 'ROLE') === 'FATH' ? 'husb' : 'wife', level: sub(subNode(k, 'ROLE'), 'PHRASE')}); break;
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
export const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').replace(/[łŁ]/g, 'l').replace(/[øØ]/g, 'o').toLowerCase();

// Uncertain parents become parents like any others: in the couple's own family where there is one, else beside the known parent, else in a family of their own.
// Someone the file links as well stays where they are. A parent already known is never replaced.
function addMaybe(people, families){
  const link = (f, slot, id) => { f[slot] = id; const p = people.get(id); if (!p.fams.includes(f.id)) p.fams.push(f.id); };
  for (const p of people.values()){
    const own = p.famc.length ? families.get(p.famc[0].id) : null, list = p.maybe.filter(m => !own || !own[m.slot]); if (!list.length) continue;
    if (own){ for (const m of list){ link(own, m.slot, m.id); for (const c of own.children){ const q = people.get(c); if (q && !q.maybe.some(x => x.id === m.id)) q.maybe.push(m); } } continue; }
    const id = slot => list.find(m => m.slot === slot)?.id || null, h = id('husb'), w = id('wife');
    let f = [...families.values()].find(f => f.husb === h && f.wife === w);
    if (!f){ f = {id: `@MAYBE ${p.id.slice(1)}`, husb: null, wife: null, children: [], events: [], notes: [], sources: [], marriage: null, divorced: false}; families.set(f.id, f); if (h) link(f, 'husb', h); if (w) link(f, 'wife', w); }
    f.children.push(p.id); p.famc.push({id: f.id, pedi: ''});
  }
}
export function buildData(recs, weak = false){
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
  for (const p of people.values()) p.maybe = p.maybe.filter(m => m.id !== p.id && people.has(m.id));
  const unsure = [...people.values()].some(p => p.maybe.length); if (weak) addMaybe(people, families);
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
  for (const x of [...people.values(), ...families.values()]) for (const e of x.events) for (const g of e.gods) if (!people.has(g.id)) g.id = null;
  // search index
  const index = [];
  for (const p of people.values()){
    const names = p.names.map(n => n.full).concat(p.nick ? [p.nick] : []);
    const yrs = [p.birth?.date?.y, p.death?.date?.y].filter(Boolean).join(' ');
    index.push({id: p.id, key: norm(names.join(' ') + ' ' + yrs + ' ' + (p.birth?.place || '')), name: norm(p.name)});
  }
  let home = null;
  if (head) for (const t of ['_ROOT', '_HOME', '_HOMEPERSON']){ const v = sub(head, t); if (v && people.has(v)) { home = v; break; } }
  return {weak: unsure, people, families, index, home: home || firstId, sources: ctx.sources, cites: ctx.cites,
    source: head ? (sub(subNode(head, 'SOUR') || {kids: null}, 'NAME') || sub(head, 'SOUR')) : '',
    version: head ? sub(subNode(head, 'GEDC') || {kids: null}, 'VERS') : ''};
}
