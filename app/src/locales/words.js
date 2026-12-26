// Words the parser needs: dates, events and names. Plain, without vue-i18n, so that the parser also runs on its own (tools/test/ptest.mjs).
const en = {
  months: ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  monthsFull: ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  day: d => `${d}`, bc: y => `${y} BC`,
  qual: { 'c.': 'c.', 'est.': 'est.', 'calc.': 'calc.', before: 'before', after: 'after', from: 'from', until: 'until' }, short: { before: 'bef.', after: 'aft.', about: 'c.' },
  born: s => `b. ${s}`, died: s => `d. ${s}`, deceased: 'Deceased', unknown: 'Unknown',
  ev: {BIRT:'Birth',CHR:'Christening',BAPM:'Baptism',DEAT:'Death',BURI:'Burial',CREM:'Cremation',ADOP:'Adoption',BARM:'Bar mitzvah',BASM:'Bat mitzvah',BLES:'Blessing',CHRA:'Adult christening',CONF:'Confirmation',FCOM:'First communion',ORDN:'Ordination',NATU:'Naturalization',EMIG:'Emigration',IMMI:'Immigration',CENS:'Census',PROB:'Probate',WILL:'Will',GRAD:'Graduation',RETI:'Retirement',RESI:'Residence',OCCU:'Occupation',EDUC:'Education',RELI:'Religion',TITL:'Title',NATI:'Nationality',DSCR:'Description',PROP:'Property',CAST:'Caste',EVEN:'Event',FACT:'Fact',MARR:'Marriage',DIV:'Divorce',DIVF:'Divorce filed',ENGA:'Engagement',MARB:'Marriage banns',MARC:'Marriage contract',MARL:'Marriage licence',MARS:'Marriage settlement',ANUL:'Annulment',_MILT:'Military service',_MILI:'Military service',_DEG:'Degree',_ELEC:'Elected',_EMPLOY:'Employment'},
};
const de = {
  months: ['', 'Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'],
  monthsFull: ['', 'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
  day: d => `${d}.`, bc: y => `${y} v. Chr.`,
  qual: { 'c.': 'um', 'est.': 'geschätzt', 'calc.': 'errechnet', before: 'vor', after: 'nach', from: 'ab', until: 'bis' }, short: { before: 'vor', after: 'nach', about: 'um' },
  born: s => `* ${s}`, died: s => `† ${s}`, deceased: 'Verstorben', unknown: 'Unbekannt',
  ev: {BIRT:'Geburt',CHR:'Taufe',BAPM:'Taufe',DEAT:'Tod',BURI:'Begräbnis',CREM:'Einäscherung',ADOP:'Adoption',BARM:'Bar Mizwa',BASM:'Bat Mizwa',BLES:'Segnung',CHRA:'Erwachsenentaufe',CONF:'Konfirmation',FCOM:'Erstkommunion',ORDN:'Weihe',NATU:'Einbürgerung',EMIG:'Auswanderung',IMMI:'Einwanderung',CENS:'Volkszählung',PROB:'Nachlass',WILL:'Testament',GRAD:'Abschluss',RETI:'Ruhestand',RESI:'Wohnort',OCCU:'Beruf',EDUC:'Ausbildung',RELI:'Religion',TITL:'Titel',NATI:'Nationalität',DSCR:'Beschreibung',PROP:'Besitz',CAST:'Stand',EVEN:'Ereignis',FACT:'Angabe',MARR:'Heirat',DIV:'Scheidung',DIVF:'Scheidung eingereicht',ENGA:'Verlobung',MARB:'Aufgebot',MARC:'Ehevertrag',MARL:'Heiratserlaubnis',MARS:'Ehegüterregelung',ANUL:'Annullierung',_MILT:'Militärdienst',_MILI:'Militärdienst',_DEG:'Akademischer Grad',_ELEC:'Gewählt',_EMPLOY:'Anstellung'},
};
let w = en;
export const words = () => w;
export const useWords = lang => { w = { en, de }[lang]; };
