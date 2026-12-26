// Generates a fictional, deterministic sample family for Kindred and embeds it
// into index.html (between the <script id="sample-ged"> tags).
//   node tools/make-sample.mjs
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

let seed = 20261205;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (a) => a[Math.floor(rnd() * a.length)];
const chance = (p) => rnd() < p;

const MODERN = {
  m: ['David', 'Michael', 'Thomas', 'Peter', 'Robert', 'Daniel', 'Mark', 'Paul', 'James', 'Luc', 'Marc', 'Andrew', 'Simon', 'Martin'],
  f: ['Susan', 'Linda', 'Karen', 'Julie', 'Claire', 'Sophie', 'Emma', 'Nathalie', 'Laura', 'Hanna', 'Isabelle', 'Rachel', 'Nora'],
  s: ['Olson', 'Carter', 'Nguyen', 'Tremblay', 'Gagnon', 'Novak', 'Reyes', 'Walsh', 'Bianchi', 'Fischer', 'Larsen', 'Bouchard'],
};
const R = {
  se: {
    m: ['Johan', 'Erik', 'Lars', 'Anders', 'Nils', 'Per', 'Karl', 'Olof', 'Gustaf', 'Sven', 'Axel', 'Magnus', 'Jonas'],
    f: ['Anna', 'Maria', 'Kristina', 'Brita', 'Karin', 'Ingrid', 'Elsa', 'Sigrid', 'Hedvig', 'Margareta', 'Ebba', 'Greta', 'Stina'],
    s: ['Berg', 'Holm', 'Sjöberg', 'Åkesson', 'Nyström', 'Ekman', 'Dahl', 'Forsberg', 'Lund', 'Wikström'],
    old: ['Västerås, Västmanland, Sweden', 'Sala, Västmanland, Sweden', 'Köping, Västmanland, Sweden', 'Arboga, Västmanland, Sweden', 'Fläckebo, Västmanland, Sweden'],
    new: ['Minneapolis, Hennepin, Minnesota, USA', 'Lindström, Chisago, Minnesota, USA', 'Stillwater, Washington, Minnesota, USA'],
    mig: 1882, src: '@S1@',
    occ: ['Farmer', 'Crofter', 'Blacksmith', 'Carpenter', 'Miller', 'Soldier', 'Tenant farmer', 'Farmhand'],
    occF: ['Maid', 'Weaver', 'Dairymaid'],
    occNew: ['Lumberjack', 'Railroad worker', 'Farmer', 'Machinist', 'Grocer', 'Mill worker'],
  },
  de: {
    m: ['Heinrich', 'Johann', 'Friedrich', 'Wilhelm', 'Hermann', 'Karl', 'August', 'Ludwig', 'Otto', 'Diedrich'],
    f: ['Anna', 'Margarethe', 'Catharina', 'Sophie', 'Wilhelmine', 'Louise', 'Dorothea', 'Elise', 'Meta', 'Gesche'],
    s: ['Hoffmann', 'Becker', 'Schröder', 'Krüger', 'Vogel', 'Brandt', 'Lange', 'Wolff', 'Meyer', 'Lührs'],
    old: ['Bremen, Germany', 'Verden, Lower Saxony, Germany', 'Oldenburg, Lower Saxony, Germany', 'Achim, Lower Saxony, Germany'],
    new: ['Milwaukee, Wisconsin, USA', 'Watertown, Wisconsin, USA', 'Minneapolis, Hennepin, Minnesota, USA'],
    mig: 1868, src: '@S2@',
    occ: ['Farmer', 'Cooper', 'Shoemaker', 'Baker', 'Day labourer', 'Brewer', 'Tailor'],
    occF: ['Seamstress', 'Domestic servant'],
    occNew: ['Brewer', 'Cabinet maker', 'Farmer', 'Tanner', 'Saloon keeper'],
  },
  fr: {
    m: ['Jean', 'Pierre', 'Louis', 'Antoine', 'Joseph', 'François', 'Claude', 'Étienne', 'Henri', 'Benoît'],
    f: ['Marie', 'Jeanne', 'Françoise', 'Claudine', 'Louise', 'Anne', 'Antoinette', 'Marguerite', 'Benoîte', 'Joséphine'],
    s: ['Moreau', 'Girard', 'Lefèvre', 'Fontaine', 'Rousseau', 'Chevalier', 'Garnier', 'Perrin', 'Vial', 'Dumas'],
    old: ['Lyon, Rhône, France', 'Villeurbanne, Rhône, France', 'Vienne, Isère, France', 'Bourgoin, Isère, France', 'Givors, Rhône, France'],
    new: ['Montréal, Québec, Canada', 'Trois-Rivières, Québec, Canada', 'Sherbrooke, Québec, Canada'],
    mig: 1891, src: '@S3@',
    occ: ['Silk weaver', 'Vintner', 'Cultivateur', 'Stonemason', 'Carter', 'Dyer'],
    occF: ['Silk winder', 'Laundress', 'Seamstress'],
    occNew: ['Carpenter', 'Dock worker', 'Shoemaker', 'Notary', 'Printer'],
  },
  it: {
    m: ['Giovanni', 'Giuseppe', 'Luigi', 'Antonio', 'Francesco', 'Giacomo', 'Pietro', 'Battista', 'Lorenzo', 'Emilio'],
    f: ['Maria', 'Rosa', 'Caterina', 'Teresa', 'Angela', 'Giovanna', 'Luigia', 'Benedetta', 'Elena', 'Agnese'],
    s: ['Ricci', 'Marchetti', 'Ferraro', 'Colombo', 'Bruno', 'Galli', 'Costa', 'Rinaldi', 'Podestà', 'Repetto'],
    old: ['Genova, Liguria, Italy', 'Chiavari, Liguria, Italy', 'Savona, Liguria, Italy', 'Rapallo, Liguria, Italy'],
    new: ['Montréal, Québec, Canada', 'Laval, Québec, Canada'],
    mig: 1906, src: '@S5@',
    occ: ['Fisherman', 'Sailor', 'Olive grower', 'Ropemaker', 'Mason'],
    occF: ['Lace maker', 'Spinner'],
    occNew: ['Terrazzo worker', 'Grocer', 'Labourer', 'Barber'],
  },
};
const MODERN_OCC = ['Teacher', 'Nurse', 'Engineer', 'Architect', 'Accountant', 'Librarian', 'Software developer', 'Physician', 'Graphic designer', 'Electrician', 'Pharmacist', 'Journalist'];
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

const people = [];
const fams = [];
const newPerson = (o) => {
  const p = { id: `@I${people.length + 1}@`, famc: null, fams: [], events: [], notes: [], ...o };
  people.push(p);
  return p;
};
const newFam = (o) => {
  const f = { id: `@F${fams.length + 1}@`, children: [], ...o };
  fams.push(f);
  return f;
};

const place = (reg, y) => (y >= R[reg].mig ? pick(R[reg].new) : pick(R[reg].old));
const given = (reg, sex, y) => (y >= 1945 ? pick(MODERN[sex]) : pick(R[reg][sex]));

function date(y, prec) {
  // prec: 'auto' picks a precision appropriate for the era
  const m = ri(1, 12), d = ri(1, 28);
  if (prec === 'full' || y >= 1900) return { y, m, d };
  if (y < 1800) {
    if (chance(0.45)) return { y, q: 'ABT' };
    if (chance(0.35)) return { y, m };
    return { y, m, d };
  }
  if (chance(0.12)) return { y, q: pick(['ABT', 'ABT', 'EST']) };
  return chance(0.85) ? { y, m, d } : { y, m };
}
const addDays = (dt, n) => {
  if (!dt.d) return { ...dt };
  const t = new Date(Date.UTC(dt.y, dt.m - 1, dt.d + n));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
};
const fmt = (dt) => [dt.q, dt.d, dt.m && MON[dt.m - 1], dt.y].filter(Boolean).join(' ');

function lifeEvents(p, minDeathYear) {
  const by = p.birth.date.y;
  const reg = p.region;
  if (by < 1925 && chance(0.7)) {
    p.events.push({ tag: 'CHR', date: addDays(p.birth.date, ri(1, 9)), place: p.birth.place });
  }
  let dead = by < 1932 || (by < 1950 && chance(0.5)) || chance(0.02);
  let dy = null;
  if (dead) {
    let age = minDeathYear ? Math.max(ri(48, 93), minDeathYear - by + ri(0, 25)) : chance(by < 1900 ? 0.14 : 0.03) ? ri(0, 6) : ri(38, 94);
    dy = by + age;
    if (dy > 2025) dy = minDeathYear && minDeathYear > 2018 ? null : 2025 - ri(0, 6);
    if (dy !== null && dy < by) dy = by;
    if (dy === null) dead = false;
  }
  p.deathYear = dy;
  // occupation (adults only)
  const adult = !dy || dy - by >= 16;
  if (adult && by < 2005) {
    const y = by + 25;
    let occ = null;
    if (by >= 1940) occ = pick(MODERN_OCC);
    else if (p.sex === 'm') occ = y >= R[reg].mig ? pick(R[reg].occNew) : pick(R[reg].occ);
    else if (chance(0.45)) occ = by >= 1915 ? pick(['Teacher', 'Nurse', 'Secretary', 'Telephone operator', 'Seamstress']) : pick(R[reg].occF);
    if (occ) p.events.push({ tag: 'OCCU', value: occ });
  }
  // emigration
  const mig = R[reg].mig;
  const ageAtMig = mig - by;
  if (ageAtMig >= 14 && ageAtMig <= 48 && (!dy || dy > mig + 1)) {
    const yy = mig + ri(-1, 1);
    const from = pick(R[reg].old), to = pick(R[reg].new);
    p.events.push({ tag: 'EMIG', date: { y: yy, m: ri(3, 6) }, place: from });
    p.events.push({ tag: 'IMMI', date: { y: yy, m: ri(6, 9) }, place: to });
    p.notes.push(
      `Left ${from.split(',')[0]} in ${yy} and settled in ${to.split(',')[0]}. ` +
        pick([
          'Letters home describe a long crossing and a hard first winter.',
          'Travelled with a cousin who had gone ahead two years earlier.',
          'The family Bible records the date of departure on its inside cover.',
          'Worked for several years to repay the cost of the passage.',
        ]),
    );
  }
  // census residence
  if ((reg === 'se' || reg === 'de') && by < 1895 && (!dy || dy > 1901) && 1900 >= mig) {
    p.events.push({ tag: 'RESI', date: { y: 1900 }, place: pick(R[reg].new), src: '@S4@' });
  }
  if (dead && dy !== null) {
    const dd = date(dy);
    const dplace = place(reg, dy);
    p.death = { date: dd, place: dplace };
    if (chance(0.6)) p.events.push({ tag: 'BURI', date: addDays(dd, ri(3, 8)), place: dplace });
  }
}

function makeChild(fam, father, by, sex, minDeathYear) {
  const reg = father.region;
  const p = newPerson({
    sex,
    given: given(reg, sex, by),
    surname: father.surname,
    region: reg,
    birth: { date: date(by), place: place(reg, by), src: by < 1900 ? R[reg].src : null },
  });
  p.famc = fam;
  fam.children.push(p);
  lifeEvents(p, minDeathYear);
  return p;
}

const MISSING = [0, 0, 0, 0, 0.05, 0.12, 0.2, 0.32];
function addAncestors(child, fReg, mReg, gen) {
  if (gen > 7) return;
  if (chance(MISSING[gen])) return;
  const by = child.birth.date.y;
  const fy = by - ri(25, 40);
  const my = Math.min(by - ri(19, 36), fy + ri(-2, 8));
  const childDeath = by; // parents survive at least until the child's birth
  const father = newPerson({
    sex: 'm', given: given(fReg, 'm', fy), surname: child.surname, region: fReg,
    birth: { date: date(fy), place: place(fReg, fy), src: fy < 1900 ? R[fReg].src : null },
  });
  lifeEvents(father, childDeath);
  let mSur = pick(R[mReg].s);
  if (mSur === child.surname) mSur = pick(R[mReg].s);
  const motherOnly = gen >= 5 && chance(0.08);
  const fatherOnly = !motherOnly && gen >= 5 && chance(0.08);
  const mother = fatherOnly ? null : newPerson({
    sex: 'f', given: given(mReg, 'f', my), surname: mSur, region: mReg,
    birth: { date: date(my), place: place(mReg, my), src: my < 1900 ? R[mReg].src : null },
  });
  if (mother) lifeEvents(mother, childDeath);
  if (motherOnly) people.splice(people.indexOf(father), 1);
  const fam = newFam({ husb: motherOnly ? null : father, wife: mother });
  const marrY = Math.max(Math.max(fy, my) + 19, by - ri(0, 4));
  if (marrY <= by) fam.marr = { date: date(Math.min(marrY, by)), place: place(mReg, marrY) };
  if (!motherOnly) father.fams.push(fam);
  if (mother) mother.fams.push(fam);
  child.famc = fam;
  fam.children.push(child);
  // siblings
  // the parents' and grandparents' generations always get siblings, so the file has cousins to discover
  const n = gen === 2 ? ri(2, 3) : gen === 3 ? ri(2, 4) : by < 1900 ? ri(0, 5) : by < 1950 ? ri(0, 3) : ri(0, 2);
  const lastY = Math.min(my + 43, 2024);
  for (let i = 0; i < n; i++) {
    const sy = ri(Math.max(marrY, my + 18), Math.max(lastY, marrY + 1));
    if (Math.abs(sy - by) < 1) continue;
    if (motherOnly) continue;
    const s = makeChild(fam, father, sy, chance(0.5) ? 'm' : 'f');
    if (gen === 2 && sy < 1978 && chance(0.85)) addFamily(s, sy, 1);
    else if (gen === 3 && sy < 1950 && chance(0.6)) addFamily(s, sy, 2);
  }
  fam.children.sort((a, b) => a.birth.date.y - b.birth.date.y || (a.birth.date.m || 0) - (b.birth.date.m || 0));
  if (motherOnly) {
    // mother-only family: child keeps the line via the mother
  }
  if (!motherOnly) addAncestors(father, fReg, fReg, gen + 1);
  if (mother) addAncestors(mother, mReg, mReg, gen + 1);
}

function addFamily(person, by, depth = 0) {
  const sex = person.sex === 'm' ? 'f' : 'm';
  const sy = by + ri(-4, 4);
  const sp = newPerson({
    sex, given: pick(MODERN[sex].concat(R[person.region][sex])), surname: pick(MODERN.s), region: person.region,
    birth: { date: date(sy), place: place(person.region, sy) },
  });
  lifeEvents(sp);
  const fam = person.sex === 'm' ? newFam({ husb: person, wife: sp }) : newFam({ husb: sp, wife: person });
  const my = Math.max(by, sy) + ri(21, 30);
  fam.marr = { date: date(my), place: person.birth.place };
  person.fams.push(fam);
  sp.fams.push(fam);
  const father = fam.husb;
  const n = ri(1, 3);
  for (let i = 0; i < n; i++) makeChild(fam, father, Math.min(my + ri(1, 12), 2024), chance(0.5) ? 'm' : 'f');
  fam.children.sort((a, b) => a.birth.date.y - b.birth.date.y);
  if (depth > 0) for (const c of fam.children) {
    const cy = c.birth.date.y;
    if (cy < 1992 && !(c.death && c.death.date.y - cy < 24) && chance(0.6)) addFamily(c, cy, depth - 1);
  }
  return fam;
}

// ---------- the core family (hand-placed) ----------
const maja = newPerson({
  sex: 'f', given: 'Maja', surname: 'Lindqvist', region: 'se',
  birth: { date: { y: 1991, m: 4, d: 17 }, place: 'Minneapolis, Hennepin, Minnesota, USA', src: '@S6@' },
});
maja.events.push({ tag: 'OCCU', value: 'Landscape architect' });
maja.events.push({ tag: 'GRAD', date: { y: 2014, m: 5, d: 23 }, place: 'St. Paul, Ramsey, Minnesota, USA', value: 'University degree' });
maja.notes.push('Started collecting the family papers in 2015 after a summer spent with her grandmother Margit, whose recollections fill many gaps in the Swedish line.\nThis is a fictional sample family generated for Kindred; any resemblance to real people is coincidental.');

const erik = newPerson({
  sex: 'm', given: 'Erik', surname: 'Lindqvist', region: 'se',
  birth: { date: { y: 1958, m: 9, d: 2 }, place: 'Minneapolis, Hennepin, Minnesota, USA' },
});
erik.events.push({ tag: 'OCCU', value: 'Civil engineer' });
const claire = newPerson({
  sex: 'f', given: 'Claire', surname: 'Moreau', region: 'fr',
  birth: { date: { y: 1962, m: 1, d: 29 }, place: 'Montréal, Québec, Canada' },
});
claire.events.push({ tag: 'OCCU', value: 'Translator' });
claire.events.push({ tag: 'IMMI', date: { y: 1986, m: 8 }, place: 'Minneapolis, Hennepin, Minnesota, USA' });

const karen = newPerson({
  sex: 'f', given: 'Karen', surname: 'Olson', region: 'se',
  birth: { date: { y: 1960, m: 6, d: 11 }, place: 'Duluth, St. Louis, Minnesota, USA' },
});
const f0 = newFam({ husb: erik, wife: karen, marr: { date: { y: 1981, m: 6, d: 20 }, place: 'Duluth, St. Louis, Minnesota, USA' }, div: { date: { y: 1986, m: 2 } } });
erik.fams.push(f0); karen.fams.push(f0);
const jonas = makeChild(f0, erik, 1983, 'm');
jonas.given = 'Jonas';

const f1 = newFam({ husb: erik, wife: claire, marr: { date: { y: 1988, m: 7, d: 9 }, place: 'Montréal, Québec, Canada' } });
erik.fams.push(f1); claire.fams.push(f1);
const anders = makeChild(f1, erik, 1989, 'm'); anders.given = 'Anders';
maja.famc = f1; f1.children.push(maja);
const sofie = makeChild(f1, erik, 1995, 'f'); sofie.given = 'Sofie';
f1.children.sort((a, b) => a.birth.date.y - b.birth.date.y);
for (const p of [anders, sofie, jonas]) { p.death = null; p.events = p.events.filter((e) => e.tag !== 'BURI'); }
addFamily(anders, 1989);

const tomas = newPerson({
  sex: 'm', given: 'Tomás', surname: 'Reyes', region: 'se',
  birth: { date: { y: 1989, m: 11, d: 3 }, place: 'San Antonio, Bexar, Texas, USA' },
});
tomas.events.push({ tag: 'OCCU', value: 'Cellist' });
const f2 = newFam({ husb: tomas, wife: maja, marr: { date: { y: 2017, m: 8, d: 26 }, place: 'Stillwater, Washington, Minnesota, USA' } });
tomas.fams.push(f2); maja.fams.push(f2);
for (const [g, s, y, m, d] of [['Elsa', 'f', 2019, 3, 14], ['Leo', 'm', 2022, 10, 1]]) {
  const c = newPerson({ sex: s, given: g, surname: 'Reyes', region: 'se', birth: { date: { y, m, d }, place: 'Minneapolis, Hennepin, Minnesota, USA' } });
  c.famc = f2; f2.children.push(c);
}

addAncestors(erik, 'se', 'de', 2);
addAncestors(claire, 'fr', 'it', 2);
// the grandmother whose recollections are cited
const gm = erik.famc?.wife;
if (gm) { gm.given = 'Margit'; gm.notes.push('Her recollections, recorded on cassette in 1998, are the main source for the family stories of the Swedish and German lines.'); }

// ---------- deep ancestry: generations 9 to 17, counting Maja as generation 1 ----------
// Appended after everything else so the people above keep their ids and details.
// Real pedigrees thin out going back, so each generation keeps a set number of researched couples.
const COUPLES = [34, 30, 28, 25, 22, 19, 15, 11, 8];
const MERGE = new Set([2, 4, 6]); // here one line runs into an existing family: cousins married
{
  const merged = new Set();
  const climb = (p, g) => { if (!p) return []; if (g === 0) return [p]; const f = p.famc; return f ? [...climb(f.husb, g - 1), ...climb(f.wife, g - 1)] : []; };
  let gen = climb(maja, 7);
  COUPLES.forEach((n, i) => {
    const pool = gen.slice(), next = [], made = [];
    for (let k = 0; k < n && pool.length; k++){
      const child = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
      if (child.famc) continue;
      const by = child.birth.date.y, reg = child.region;
      const join = MERGE.has(i) && k > 4 && child.sex === 'f' && made.find((f) => f.husb && f.wife && !child.fams.some((x) => x.husb && x.husb.famc === f) && f.husb.region === reg && f.wife.birth.date.y + 18 < by && f.wife.birth.date.y + 42 > by && f.husb.birth.date.y + 20 < by);
      if (join && !merged.has(i)){
        merged.add(i);
        child.surname = join.husb.surname; child.famc = join; join.children.push(child);
        for (const p of [join.husb, join.wife]) if (p.deathYear < by) { p.deathYear = by + 2; if (p.death) p.death.date = { y: by + 2, q: 'ABT' }; p.events = p.events.filter((e) => e.tag !== 'BURI'); }
        join.children.sort((a, b) => a.birth.date.y - b.birth.date.y);
        continue;
      }
      const parent = (sex, y, surname) => {
        const p = newPerson({ sex, given: given(reg, sex, y), surname, region: reg, birth: { date: date(y), place: place(reg, y), src: y < 1650 ? '@S7@' : R[reg].src } });
        lifeEvents(p, by);
        return p;
      };
      const fy = by - ri(25, 38), my = Math.min(by - ri(19, 34), fy + ri(-2, 8));
      const only = i > 1 && chance(0.12) ? pick(['m', 'f']) : null;
      const father = only === 'f' ? null : parent('m', fy, child.surname);
      const mother = only === 'm' ? null : parent('f', my, pick(R[reg].s.filter((x) => x !== child.surname)));
      const fam = newFam({ husb: father, wife: mother });
      if (father && mother && chance(0.75)) fam.marr = { date: date(by - ri(0, 3)), place: place(reg, by) };
      for (const p of [father, mother]) if (p){ p.fams.push(fam); next.push(p); }
      child.famc = fam; fam.children.push(child);
      if (father && mother) for (let j = ri(0, 2); j > 0; j--){ const sy = by + ri(1, 6); if (sy < my + 44) makeChild(fam, father, sy, chance(0.5) ? 'm' : 'f'); }
      fam.children.sort((a, b) => a.birth.date.y - b.birth.date.y);
      made.push(fam);
    }
    gen = next;
  });
}

// ---------- things families have: twins, and a name given again after a child died ----------
// No random numbers here, so everyone else stays as they are.
{
  const old = fams.filter((f) => f.husb && f.wife && f.children.length > 2 && f.children.every((c) => c.birth.date.y < 1900)), free = (c) => !c.fams.length && !c.notes.length;
  let twins = 0, again = 0;
  for (const f of old) {
    const k = f.children;
    for (let i = 1; i < k.length; i++) {
      const a = k[i - 1], b = k[i], gap = b.birth.date.y - a.birth.date.y;
      if (twins < 4 && gap <= 1 && free(b) && a.birth.date.d && !a.birth.date.q && a.given !== b.given && !f.twins && !f.again) {
        b.birth.date = { ...a.birth.date }; b.birth.place = a.birth.place; b.events = b.events.filter((e) => e.tag !== 'CHR'); f.twins = true; twins++;
      } else if (again < 5 && gap >= 2 && free(a) && a.sex === b.sex && !f.twins && !f.again) {
        a.given = b.given; a.death = { date: { y: a.birth.date.y + 1 }, place: a.birth.place }; a.deathYear = a.birth.date.y + 1; a.events = a.events.filter((e) => e.tag === 'CHR'); f.again = true; again++;
      }
    }
  }
}

// ---------- where the four branches meet ----------
// Two kinds: a daughter who moved and became an ancestor in another branch, so that her parents are ancestors twice,
// and brothers and sisters of ancestors who married across branches. No random numbers and no new people here either.
{
  const at = new Map(); // ancestor -> generations above Maja
  const climb = (p, g) => { if (!p || at.get(p) >= g) return; at.set(p, g); if (p.famc) { climb(p.famc.husb, g + 1); climb(p.famc.wife, g + 1); } };
  climb(maja, 0);
  const above = (p) => (p && p.famc ? 1 + Math.max(above(p.famc.husb), above(p.famc.wife)) : 0);
  const has = (p, x) => !!p && (p === x || (!!p.famc && (has(p.famc.husb, x) || has(p.famc.wife, x))));
  const daughter = (from, to, y1, y2, note) => {
    const women = [...at.keys()].filter((p) => p.region === to && p.sex === 'f' && !p.famc && p.birth.date.y >= y1 && p.birth.date.y <= y2).sort((a, b) => at.get(a) - at.get(b) || a.birth.date.y - b.birth.date.y);
    const homes = fams.filter((f) => f.husb && f.wife && at.has(f.husb) && at.has(f.wife) && f.husb.region === from && f.wife.region === from).sort((a, b) => at.get(a.husb) - at.get(b.husb));
    for (const w of women) for (const f of homes) {
      const y = w.birth.date.y, m = f.wife.birth.date.y;
      if (m + 19 > y || m + 42 < y || f.husb.birth.date.y + 20 > y || at.get(w) + 1 + Math.max(above(f.husb), above(f.wife)) > 16 || has(f.husb, w) || has(f.wife, w)) continue;
      if (f.children.some((c) => Math.abs(c.birth.date.y - y) < 1)) continue;
      w.surname = f.husb.surname; w.given = R[from].f.find((g) => !f.children.some((c) => c.given === g)); w.famc = f; f.children.push(w);
      f.children.sort((a, b) => a.birth.date.y - b.birth.date.y);
      w.birth.place = f.children.find((c) => c !== w).birth.place; w.birth.src = R[from].src;
      for (const e of w.events) if (e.tag === 'CHR') e.place = w.birth.place;
      for (const p of [f.husb, f.wife]) if (p.deathYear < y) { p.deathYear = y + 2; if (p.death) p.death.date = { y: y + 2, q: 'ABT' }; p.events = p.events.filter((e) => e.tag !== 'BURI'); }
      w.notes.push(note);
      console.log(`  ${from} -> ${to}: ${w.given} ${w.surname}, born ${y}, ${at.get(w)} generations back; parents also ${at.get(f.husb)} back`);
      return;
    }
    throw new Error(`no daughter found from ${from} to ${to}`);
  };
  daughter('se', 'de', 1648, 1719, 'Came to Bremen while the duchy belonged to Sweden; her father is said to have served in the garrison. Through her, the Swedish and the German branch share ancestors.');
  daughter('fr', 'de', 1640, 1700, 'From a Huguenot family that left the Dauphiné for northern Germany. Through her, the French and the German branch share ancestors.');
  daughter('it', 'fr', 1560, 1760, 'Daughter of a Genoese family who settled in Lyon with the silk trade. Through her, the Italian and the French branch share ancestors.');
  const couple = (a, b, y1, y2, town, note) => {
    const free = (reg, sex) => people.filter((p) => p.region === reg && p.sex === sex && !at.has(p) && !p.fams.length && p.famc && at.has(p.famc.husb) && at.has(p.famc.wife) && p.birth.date.y >= y1 && p.birth.date.y <= y2 && (!p.deathYear || p.deathYear > p.birth.date.y + 40));
    for (const h of free(a, 'm')) for (const w of free(b, 'f')) {
      const y = Math.max(h.birth.date.y, w.birth.date.y) + 24; if (Math.abs(h.birth.date.y - w.birth.date.y) > 9) continue;
      const f = newFam({ husb: h, wife: w, marr: { date: { y, m: 6, d: 12 }, place: town } }); h.fams.push(f); w.fams.push(f); h.notes.push(note);
      console.log(`  ${h.given} ${h.surname} (${a}) and ${w.given} ${w.surname} (${b}) married ${y}`);
      return;
    }
    throw new Error(`no couple found between ${a} and ${b}`);
  };
  couple('se', 'de', 1890, 1910, 'Minneapolis, Hennepin, Minnesota, USA', 'Married into the German side of the family, long before the two lines met again.');
  couple('it', 'fr', 1885, 1910, 'Montréal, Québec, Canada', 'The French and the Italian families knew each other from the same parish in Montréal.');
}

// Godparents: a brother or sister of a parent where one was old enough and alive, and someone known by name only.
// No random numbers here, so everyone else in the sample stays as they are.
const KIN = { mm: 'patruus', mf: 'amita', fm: 'avunculus', ff: 'matertera' };
people.forEach((p, i) => {
  const chr = p.events.find((e) => e.tag === 'CHR'); if (!chr || !p.famc || i % 2) return;
  const y = chr.date.y, kin = [p.famc.husb, p.famc.wife].filter((x) => x && x.famc).flatMap((x) => x.famc.children.filter((s) => s !== x && people.includes(s) && s.birth.date.y + 14 < y && (!s.deathYear || s.deathYear > y)).map((s) => ({ p: s, as: KIN[x.sex + s.sex] })));
  const r = R[p.region], sex = i % 4 ? 'm' : 'f';
  chr.gods = [{ name: `${r[sex][i % r[sex].length]} ${r.s[(i >> 2) % r.s.length]}` }];
  if (kin.length) chr.gods.unshift({ p: kin[i % kin.length].p, as: i % 3 ? '' : kin[i % kin.length].as });
});

// ---------- write GEDCOM ----------
const L = [];
const line = (lvl, tag, val) => L.push(`${lvl} ${tag}${val !== undefined && val !== '' ? ' ' + val : ''}`);
const longText = (lvl, tag, text) => {
  const parts = text.split('\n');
  parts.forEach((part, i) => {
    const chunks = part.match(/.{1,120}(\s|$)|.{1,120}/g) || [''];
    chunks.forEach((c, j) => {
      if (i === 0 && j === 0) line(lvl, tag, c);
      else line(lvl + 1, j === 0 ? 'CONT' : 'CONC', c);
    });
  });
};
const evt = (lvl, tag, e) => {
  line(lvl, tag, e.value);
  if (e.date) line(lvl + 1, 'DATE', fmt(e.date));
  if (e.place) line(lvl + 1, 'PLAC', e.place);
  if (e.src) line(lvl + 1, 'SOUR', e.src);
  for (const g of e.gods || []) {
    line(lvl + 1, 'ASSO', g.p ? g.p.id : '@VOID@');
    if (g.name) line(lvl + 2, 'PHRASE', g.name);
    line(lvl + 2, 'ROLE', 'GODP');
    if (g.as) line(lvl + 3, 'PHRASE', g.as);
  }
};

line(0, 'HEAD');
line(1, 'SOUR', 'KINDRED');
line(2, 'NAME', 'Kindred sample generator');
line(1, 'DATE', '5 DEC 2026');
line(1, 'GEDC'); line(2, 'VERS', '5.5.1'); line(2, 'FORM', 'LINEAGE-LINKED');
line(1, 'CHAR', 'UTF-8');
line(1, 'LANG', 'English');
longText(1, 'NOTE', 'A fictional family generated for the Kindred GEDCOM viewer. Any resemblance to real persons, living or dead, is coincidental.');

const alive = people.filter((p) => people.includes(p));
// ids are handed out by list length, and a few fathers are removed afterwards: renumber so they stay unique
alive.forEach((p, i) => { p.id = `@I${i + 1}@`; });
for (const p of alive) {
  line(0, `${p.id} INDI`);
  line(1, 'NAME', `${p.given} /${p.surname}/`);
  line(2, 'GIVN', p.given);
  line(2, 'SURN', p.surname);
  line(1, 'SEX', p.sex.toUpperCase());
  // a year that is only roughly known has no birth record: most of them are cited for the person as a whole, some have no source yet
  const rough = p.birth.src && p.birth.date?.q, i = alive.indexOf(p); evt(1, 'BIRT', rough ? { ...p.birth, src: null } : p.birth);
  const ev = p.events.slice();
  for (const e of ev.filter((e) => e.tag === 'CHR')) evt(1, e.tag, e);
  for (const e of ev.filter((e) => !['CHR', 'BURI'].includes(e.tag))) evt(1, e.tag, e);
  if (p.death) evt(1, 'DEAT', p.death);
  for (const e of ev.filter((e) => e.tag === 'BURI')) evt(1, e.tag, e);
  if (p.famc) line(1, 'FAMC', p.famc.id);
  for (const f of p.fams) line(1, 'FAMS', f.id);
  for (const n of p.notes) longText(1, 'NOTE', n);
  if (p === maja || p === gm) line(1, 'SOUR', '@S6@');
  if (rough && i % 4) line(1, 'SOUR', p.birth.src);
}
for (const f of fams) {
  line(0, `${f.id} FAM`);
  if (f.husb && alive.includes(f.husb)) line(1, 'HUSB', f.husb.id);
  if (f.wife) line(1, 'WIFE', f.wife.id);
  if (f.marr) evt(1, 'MARR', f.marr);
  if (f.div) evt(1, 'DIV', f.div);
  for (const c of f.children) line(1, 'CHIL', c.id);
}
const SRC = [
  ['@S1@', 'Parish registers, Västmanland', 'Household examination and birth records'],
  ['@S2@', 'Kirchenbücher, Lower Saxony', 'Lutheran church books'],
  ['@S3@', 'Registres paroissiaux et d’état civil, Rhône and Isère', 'Departmental archives'],
  ['@S4@', 'United States Federal Census, 1900', 'Population schedules'],
  ['@S5@', 'Atti di nascita, Liguria', 'Civil birth registers'],
  ['@S7@', 'Land and tax registers', 'Transcriptions of estate and tithe records before 1650'],
  ['@S6@', 'Lindqvist family papers', 'Letters, photographs and recorded recollections kept by the family'],
];
for (const [id, title, publ] of SRC) { line(0, `${id} SOUR`); line(1, 'TITL', title); line(1, 'PUBL', publ); }
// where the towns are, as shared place records; Fläckebo and Bourgoin have none, to show places known only by region
const AT = {
  'Västerås, Västmanland, Sweden': [59.6099, 16.5448], 'Sala, Västmanland, Sweden': [59.9199, 16.6066], 'Köping, Västmanland, Sweden': [59.514, 15.9926], 'Arboga, Västmanland, Sweden': [59.3939, 15.8388],
  'Bremen, Germany': [53.0793, 8.8017], 'Verden, Lower Saxony, Germany': [52.9234, 9.2349], 'Oldenburg, Lower Saxony, Germany': [53.1435, 8.2146], 'Achim, Lower Saxony, Germany': [53.0131, 9.0332],
  'Lyon, Rhône, France': [45.764, 4.8357], 'Villeurbanne, Rhône, France': [45.7719, 4.8902], 'Vienne, Isère, France': [45.5242, 4.8781], 'Givors, Rhône, France': [45.5852, 4.7717],
  'Genova, Liguria, Italy': [44.4056, 8.9463], 'Chiavari, Liguria, Italy': [44.3177, 9.3224], 'Savona, Liguria, Italy': [44.3091, 8.4772], 'Rapallo, Liguria, Italy': [44.3496, 9.2279],
  'Montréal, Québec, Canada': [45.5019, -73.5674], 'Laval, Québec, Canada': [45.6066, -73.7124], 'Trois-Rivières, Québec, Canada': [46.3432, -72.5419], 'Sherbrooke, Québec, Canada': [45.4042, -71.8929],
  'Minneapolis, Hennepin, Minnesota, USA': [44.9778, -93.265], 'Stillwater, Washington, Minnesota, USA': [45.0565, -92.8221], 'Lindström, Chisago, Minnesota, USA': [45.3894, -92.8480], 'St. Paul, Ramsey, Minnesota, USA': [44.9537, -93.09], 'Duluth, St. Louis, Minnesota, USA': [46.7867, -92.1005],
  'Milwaukee, Wisconsin, USA': [43.0389, -87.9065], 'Watertown, Wisconsin, USA': [43.1947, -88.729], 'San Antonio, Bexar, Texas, USA': [29.4241, -98.4936],
};
for (const [pl, [lat, lon]] of Object.entries(AT)) { line(0, '_PLAC', pl); line(1, 'MAP'); line(2, 'LATI', `${lat < 0 ? 'S' : 'N'}${Math.abs(lat)}`); line(2, 'LONG', `${lon < 0 ? 'W' : 'E'}${Math.abs(lon)}`); }
line(0, 'TRLR');

const ged = L.join('\n') + '\n';
writeFileSync(join(root, 'sample', 'kindred-sample.ged'), ged);

const html = join(root, 'index.html');
if (existsSync(html)) {
  const src = readFileSync(html, 'utf8');
  const re = /(<script id="sample-ged" type="text\/plain">)[\s\S]*?(<\/script>)/;
  if (!re.test(src)) throw new Error('sample-ged block not found in index.html');
  writeFileSync(html, src.replace(re, (_, a, b) => `${a}\n${ged}${b}`));
}
console.log(`${alive.length} people, ${fams.length} families, ${(ged.length / 1024).toFixed(1)} KB`);
