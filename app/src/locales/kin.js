// Words for kinship. They are put together by rule, not looked up, so each language has functions of its own.
// a and b: generations from the two people up to the common ancestor; X was a up from the one asked about, b down to X.
import { i18n } from '../i18n.js';

export const ORD = n => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
export const greats = n => n <= 0 ? '' : n === 1 ? 'great-' : `${n}× great-`;
const by = (sex, m, f, u) => sex === 'M' ? m : sex === 'F' ? f : u;

const en = {
  blood(a, b, sex, half){
    const g = (m, f, u) => by(sex, m, f, u);
    if (b === 0) return a === 1 ? g('father', 'mother', 'parent') : greats(a - 2) + g('grandfather', 'grandmother', 'grandparent');
    if (a === 0) return b === 1 ? g('son', 'daughter', 'child') : greats(b - 2) + g('grandson', 'granddaughter', 'grandchild');
    const h = half ? 'half-' : '', hw = half ? 'half ' : '';
    if (a === 1 && b === 1) return h + g('brother', 'sister', 'sibling');
    if (a === 1) return (b === 2 ? h : hw + greats(b - 3) + 'grand') + g('nephew', 'niece', 'niece or nephew');
    if (b === 1) return (a === 2 ? h : hw + greats(a - 2)) + g('uncle', 'aunt', 'aunt or uncle');
    const c = Math.min(a, b) - 1, r = Math.abs(a - b);
    return `${hw}${ORD(c)} cousin${r ? ' ' + (r === 1 ? 'once' : r === 2 ? 'twice' : r + ' times') + ' removed' : ''}`;
  },
  cousins: (a, b, half) => en.blood(a, b, 'U', half).replace('cousin', 'cousins'), // a couple who are cousins
  ancestors: g => g === 1 ? 'Parents' : g === 2 ? 'Grandparents' : g === 3 ? 'Great-grandparents' : `${g - 2}× great-grandparents`,
  descendants: g => g === 1 ? 'Children' : g === 2 ? 'Grandchildren' : g === 3 ? 'Great-grandchildren' : `${g - 2}× great-grandchildren`,
  // g generations above (or below, less than 0) someone
  generation: (g, name) => `${name}’s ${g ? (g > 0 ? en.ancestors(g) : en.descendants(-g)).toLowerCase() + (g < 0 ? '’s' : '’') + ' ' : ''}generation`,
  ancestorOf: (g, sex, name) => `${en.ancestors(g).toLowerCase().replace(/s$/, '')} of ${name}`,
  partner: (sex, former) => (former ? 'former ' : '') + by(sex, 'husband', 'wife', 'partner'),
  futurePartner: sex => `future ${en.partner(sex)}`,
  theirPartner: (whose, sex) => `${by(whose, 'his', 'her', 'the')} ${en.partner(sex)}`,
  child: sex => by(sex, 'son', 'daughter', 'child'),
  parent: (sex, pedi) => (pedi ? pedi + ' ' : '') + en.blood(1, 0, sex), // pedi: adopted, foster… as the file says
  parentInLaw: sex => by(sex, 'father', 'mother', 'parent') + '-in-law',
  siblingInLaw: sex => by(sex, 'brother', 'sister', 'sibling') + '-in-law',
  childInLaw: sex => by(sex, 'son', 'daughter', 'child') + '-in-law',
  stepChild: sex => by(sex, 'stepson', 'stepdaughter', 'stepchild'),
  stepParent: sex => by(sex, 'stepfather', 'stepmother', 'step-parent'),
  byMarriage: label => `${label} by marriage`,
  partnersKin: (sex, label) => `${en.partner(sex)}’s ${label}`,
  of: (label, name) => `${name}’s ${label}`,
  kinsPartner: (sex, name, label) => `${en.partner(sex)} of ${name}’s ${label}`,
  kinsPartnerText: (sex, name, label, who) => `the ${en.partner(sex)} of ${name}’s ${label}, ${who}`,
  maybe: (label) => `possibly ${label}`,
  same: 'same person', sameText: 'the same person',
  distant: 'relative by marriage', distantText: (name, n) => `connected to ${name}’s family by marriage, ${n} steps away`,
  none: 'not connected', noneText: name => `not connected to ${name} in this file`,
};

const ur = (n, word) => n <= 0 ? word : n <= 2 ? (n === 1 ? 'Ur' : 'Urur') + word.toLowerCase() : `${n}×Ur-${word}`;
const de = {
  blood(a, b, sex, half){
    const w = (n, m, f, u) => sex === 'M' ? ur(n, m) : sex === 'F' ? ur(n, f) : u ? ur(n, u) : `${ur(n, m)} oder ${ur(n, f)}`;
    if (b === 0) return a === 1 ? w(0, 'Vater', 'Mutter', 'Elternteil') : w(a - 2, 'Großvater', 'Großmutter', 'Großelternteil');
    if (a === 0) return b === 1 ? w(0, 'Sohn', 'Tochter', 'Kind') : w(b - 2, 'Enkel', 'Enkelin', 'Enkelkind');
    if (a === 1 && b === 1) return half ? w(0, 'Halbbruder', 'Halbschwester') : w(0, 'Bruder', 'Schwester');
    const c = Math.min(a, b) - 1, r = Math.abs(a - b);
    const word = a === 1 ? (b === 2 ? w(0, 'Neffe', 'Nichte') : w(b - 3, 'Großneffe', 'Großnichte')) : b === 1 ? (a === 2 ? w(0, 'Onkel', 'Tante') : w(a - 3, 'Großonkel', 'Großtante'))
      : `${w(0, 'Cousin', 'Cousine')} ${c}. Grades${r ? `, ${r} ${r === 1 ? 'Generation' : 'Generationen'} versetzt` : ''}`;
    return word + (half ? ' (halbbürtig)' : '');
  },
  cousins: (a, b, half) => de.blood(a, b, 'U', half).replace(' oder ', ' und '),
  ancestors: g => g === 1 ? 'Eltern' : ur(g - 2, 'Großeltern'),
  descendants: g => g === 1 ? 'Kinder' : ur(g - 2, 'Enkel'),
  generation: (g, name) => `Generation ${g ? `der ${g > 0 ? de.ancestors(g) : de.descendants(-g)} ` : ''}von ${name}`,
  ancestorOf: (g, sex, name) => `${de.blood(g, 0, sex)} von ${name}`,
  partner: (sex, former) => (former ? by(sex, 'früherer ', 'frühere ', 'früherer ') : '') + by(sex, 'Ehemann', 'Ehefrau', 'Partner'),
  futurePartner: sex => `${by(sex, 'zukünftiger', 'zukünftige', 'zukünftiger')} ${de.partner(sex)}`,
  theirPartner: (whose, sex) => `${sex === 'F' ? by(whose, 'seine', 'ihre', 'die') : by(whose, 'sein', 'ihr', 'der')} ${de.partner(sex)}`,
  child: sex => by(sex, 'Sohn', 'Tochter', 'Kind'),
  parent: (sex, pedi) => { const w = de.blood(1, 0, sex), pre = {adopted: 'Adoptiv', foster: 'Pflege'}[pedi]; return pre ? pre + w.toLowerCase() : pedi ? `${w} (${pedi})` : w; },
  parentInLaw: sex => by(sex, 'Schwiegervater', 'Schwiegermutter', 'Schwiegerelternteil'),
  siblingInLaw: sex => by(sex, 'Schwager', 'Schwägerin', 'Schwager oder Schwägerin'),
  childInLaw: sex => by(sex, 'Schwiegersohn', 'Schwiegertochter', 'Schwiegerkind'),
  stepChild: sex => by(sex, 'Stiefsohn', 'Stieftochter', 'Stiefkind'),
  stepParent: sex => by(sex, 'Stiefvater', 'Stiefmutter', 'Stiefelternteil'),
  byMarriage: label => `${label} (angeheiratet)`,
  partnersKin: (sex, label) => `${label} ${by(sex, 'des Ehemanns', 'der Ehefrau', 'des Partners')}`,
  of: (label, name) => `${label} von ${name}`,
  kinsPartner: (sex, name, label, who) => `${de.partner(sex)} von ${who} (${label} von ${name})`,
  kinsPartnerText: (sex, name, label, who) => de.kinsPartner(sex, name, label, who),
  maybe: (label) => `vielleicht ${label}`,
  same: 'dieselbe Person', sameText: 'dieselbe Person',
  distant: 'verschwägert', distantText: (name, n) => `mit der Familie von ${name} verschwägert, ${n} Schritte entfernt`,
  none: 'nicht verbunden', noneText: name => `in dieser Datei nicht mit ${name} verbunden`,
};

export const kin = () => ({ en, de })[i18n.global.locale.value];
export const bloodLabel = (a, b, sex, half) => kin().blood(a, b, sex, half);
export const genName = g => kin().ancestors(g);
