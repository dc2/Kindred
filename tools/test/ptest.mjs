import { readFileSync } from 'node:fs';
const html = readFileSync(process.argv[2], 'utf8');
const js = html.slice(html.indexOf("const ANSEL_SP"), html.indexOf("/* ---------- relations"));
const api = new Function(js + '; return {decode, parseTree, buildData, parseDate, ageBetween};')();
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
// dates
const d = s => { const r = api.parseDate(s); return r && r.text + ' | ' + r.short; };
for (const [i, o] of [['12 JAN 1900','12 Jan 1900 | 1900'],['ABT 1850','c. 1850 | c. 1850'],['BET 1800 AND 1810','1800 – 1810 | 1800–1810'],['BEF MAR 1700','before Mar 1700 | bef. 1700'],['@#DJULIAN@ 5 FEB 1650/51','5 Feb 1650 | 1650'],['FROM 1900 TO 1910','1900 – 1910 | 1900–1910'],['INT 1870 (around the war)','1870 | 1870'],['(unknown)','unknown | '],['Spring 1881','Spring 1881 | c. 1881'],['EST 1720','est. 1720 | c. 1720']])
  ok(d(i) === o, `date ${i} -> ${d(i)}`);
ok(api.ageBetween(api.parseDate('17 APR 1991'), api.parseDate('16 APR 2017')).y === 25, 'age before birthday');
// ANSEL
const ansel = Buffer.concat([Buffer.from('0 HEAD\n1 CHAR ANSEL\n0 @I1@ INDI\n1 NAME J'), Buffer.from([0xE8]), Buffer.from('urgen /M'), Buffer.from([0xE8]), Buffer.from('uller/\n1 BIRT\n2 PLAC K'), Buffer.from([0xE8]), Buffer.from('oln\n0 TRLR\n')]);
const t1 = api.decode(ansel); ok(t1.includes('Jürgen /Müller/') && t1.includes('Köln'), 'ANSEL diacritics');
// UTF-16 with BOM
const u16 = Buffer.concat([Buffer.from([0xFF,0xFE]), Buffer.from('0 HEAD\n0 @I1@ INDI\n1 NAME Zoë /Ånström/\n0 TRLR\n','utf16le')]);
ok(api.decode(u16).includes('Zoë /Ånström/'), 'UTF-16LE BOM');
// latin1 fallback
ok(api.decode(Buffer.from('0 HEAD\n1 NAME Jos\xe9\n', 'latin1')).includes('José'), 'Windows-1252 fallback');
// structure
const g = `0 HEAD\r\n1 GEDC\r\n2 VERS 7.0\r\n1 _ROOT @I3@\r\n0 @N1@ NOTE Shared note\r\n1 CONT second line\r\n0 @I1@ INDI\r\n1 NAME John /SMITH/ Jr.\r\n1 SEX M\r\n1 NOTE Long note that is\r\n2 CONC  continued.\r\n1 NOTE @N1@\r\n1 FAMS @F1@\r\n0 @I2@ INDI\r\n1 NAME\r\n2 GIVN Mary\r\n2 SURN Jones\r\n1 SEX F\r\n0 @I3@ INDI\r\n1 NAME Kid /Smith/\r\n1 BIRT\r\n2 DATE ABT 1880\r\n1 FAMC @F1@\r\n1 FAMC @F9@\r\n0 @I4@ INDI\r\n1 NAME Second /Smith/\r\n1 BIRT\r\n2 DATE 1878\r\n0 @F1@ FAM\r\n1 HUSB @I1@\r\n1 WIFE @I2@\r\n1 CHIL @I4@\r\n1 CHIL @I99@\r\n1 MARR\r\n2 DATE 1877\r\n0 TRLR\r\n`;
const D = api.buildData(api.parseTree(g));
const john = D.people.get('@I1@'), mary = D.people.get('@I2@'), fam = D.families.get('@F1@');
ok(john.name === 'John Smith Jr.', 'caps surname title-cased: ' + john.name);
ok(john.notes[0] === 'Long note that is continued.' && john.notes[1] === 'Shared note\nsecond line', 'CONC/CONT + shared note');
ok(mary.name === 'Mary Jones', 'name from GIVN/SURN');
ok(mary.fams.includes('@F1@'), 'FAMS reconciled from FAM side');
ok(JSON.stringify(fam.children) === '["@I4@","@I3@"]', 'children reconciled, missing dropped, sorted by birth: ' + fam.children);
ok(D.people.get('@I3@').famc.length === 1, 'dangling FAMC dropped');
ok(D.home === '@I3@', 'home person from _ROOT');
ok(D.version === '7.0', 'version');
// godparents: GEDCOM 7 under the christening, 5.5.1 under the person
const G = (chr, indi) => { const d = api.buildData(api.parseTree(['0 @K@ INDI', '1 NAME Kid /Elm/', ...indi, '1 CHR', '2 DATE 9 FEB 1763', ...chr, '0 @P@ INDI', '1 NAME Pat /Oak/', '0 TRLR'].join('\n'))); return JSON.stringify(d.people.get('@K@').gods.map(g => [g.id, g.name, g.as, g.date && g.date.text])); };
const g7 = G(['2 ASSO @P@', '3 ROLE GODP'], []), g5 = G([], ['1 ASSO @P@', '2 RELA Godparent']);
ok(g7 === g5 && g7 === '[["@P@","","","9 Feb 1763"]]', 'both forms give the same godparent: ' + g7 + ' ' + g5);
const gv = G(['2 ASSO @VOID@', '3 PHRASE Pat Oak', '3 ROLE GODP', '4 PHRASE avus', '2 ASSO @P@', '3 ROLE WITN'], ['1 ASSO @P@', '2 RELA Friend']);
ok(gv === '[[null,"Pat Oak","avus","9 Feb 1763"]]', 'a bare name is matched to nobody, other roles are no godparents: ' + gv);
// sample
const sample = /<script id="sample-ged" type="text\/plain">([\s\S]*?)<\/script>/.exec(html)[1];
let t = performance.now(); const S = api.buildData(api.parseTree(sample));
ok(S.people.size > 200, `sample ${S.people.size} people in ${(performance.now()-t).toFixed(1)} ms`);
// big synthetic file
let big = '0 HEAD\n'; for (let i = 1; i <= 60000; i++) big += `0 @I${i}@ INDI\n1 NAME Person${i} /Fam${i%500}/\n1 SEX ${i%2?'M':'F'}\n1 BIRT\n2 DATE ${i%28+1} MAR ${1700+i%300}\n2 PLAC Town ${i%700}, Region, Country\n1 FAMC @F${Math.floor(i/3)}@\n`;
for (let f = 1; f < 20000; f++) big += `0 @F${f}@ FAM\n1 HUSB @I${f*3}@\n1 WIFE @I${f*3+1}@\n`;
t = performance.now(); const B = api.buildData(api.parseTree(big));
ok(B.people.size === 60000, `60k people (${(big.length/1048576).toFixed(1)} MB) parsed in ${(performance.now()-t).toFixed(0)} ms`);
