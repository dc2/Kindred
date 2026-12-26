// Safe sharing: nothing about living people may be left in the copy, and the rest must survive.
export default async ({ev: ev0, shot, sleep}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  await ev(`openShare()`); await sleep(200); await shot('1-dialog');
  console.log('living in sample:', await ev(`livingPeople().size + ', oldest ' + Math.min(...[...livingPeople()].map(id => byYear(P(id)) || 9999))`));
  await check('nobody recent is missed', `[...D.people.values()].every(p => p.deceased || !byYear(p) || byYear(p) <= new Date().getFullYear() - ALIVE_MAX || livingPeople().has(p.id))`);
  for (const mode of ['mask', 'drop']) for (const notes of [false, true]){
    await check(`${mode}, notes ${notes}: living people carry no details, others are unchanged`, `(() => { const r = safeCopy({mode: '${mode}', notes: ${notes}}), N = buildData(parseTree(r.text.slice(1))); const bad = [];
      for (const id of r.living){ const p = N.people.get(id); if ('${mode}' === 'drop' ? p : !p || p.name !== 'Living' || p.events.length || p.notes.length || p.sources.length || p.media.length || p.uid) bad.push(id); }
      for (const p of D.people.values()) if (!r.living.has(p.id)){ const q = N.people.get(p.id); if (!q || q.name !== p.name || q.events.length !== p.events.length || q.sources.length !== p.sources.length || JSON.stringify(q.birth?.date) !== JSON.stringify(p.birth?.date) || q.birth?.place !== p.birth?.place) bad.push('changed ' + p.id); }
      for (const f of N.families.values()) if (f.events.length && [f.husb, f.wife].some(x => r.living.has(x))) bad.push('event ' + f.id);
      for (const m of r.text.matchAll(/^\\d+ \\w+ (@[^@]+@)\\r?$/gm)) if (m[1] !== '@VOID@' && !r.text.includes('0 ' + m[1] + ' ')) bad.push('dangling ' + m[1]);
      return bad.length ? bad.slice(0, 6) : true; })()`); }
  await check('kept notes survive unchanged', `(() => { const r = safeCopy({notes: true}), N = buildData(parseTree(r.text.slice(1))); let n = 0; for (const p of D.people.values()) if (!r.living.has(p.id)) for (const t of p.notes) if (N.people.get(p.id).notes.includes(t)) n++; else if (!/Lindqvist|Moreau/.test(t)) return t; return n > 20 || n; })()`);
  // hard cases
  const G = ['0 HEAD','1 SOUR X','1 SUBM @U1@','1 FILE C:\\\\Users\\\\secret\\\\tree.ged','1 GEDC','2 VERS 5.5.1','1 CHAR ANSEL','0 @U1@ SUBM','1 NAME Submitter Person','1 EMAIL secret@example.org',
    '0 @OLD@ INDI','1 NAME Old /Oak/','1 DEAT','2 DATE 1950','1 BIRT','2 DATE 1880','1 NOTE Told by Kim Q. Oak in 2010.','1 NOTE Kept a shop.','2 CONT Second line','1 FAMS @F@','1 EVEN Visited Oak, Kim','1 ASSO @KID@','2 RELA Friend','1 NOTE @N1@','1 SOUR @S1@',
    '0 @KID@ INDI','1 NAME Kim /Oak/','2 GIVN Kim','1 SEX F','1 BIRT','2 DATE 1948','2 PLAC Secretville','1 _FSFTID ABC-SECRET','1 CHR','2 ASSO @VOID@','3 PHRASE Secret Godparent','3 ROLE GODP','2 ASSO @OLD@','3 ROLE GODP','1 FAMC @F@','2 PEDI adopted','1 FAMS @F2@','1 RESI','2 ADDR Secret street 1',
    '0 @NOD@ INDI','1 NAME Nodate /Elm/','1 FAMS @F2@','0 @ANC@ INDI','1 NAME Ancient /Elm/','1 FAMS @F3@','0 @CH@ INDI','1 NAME Child /Elm/','1 BIRT','2 DATE 1890','1 DEAT Y','1 FAMC @F3@','1 CHR','2 ASSO @VOID@','3 PHRASE Kim Oak','3 ROLE GODP','2 ASSO @KID@','3 PHRASE Aunt Kim','3 ROLE GODP','2 ASSO @VOID@','3 PHRASE Greta Ash','3 ROLE GODP',
    '0 @F@ FAM','1 HUSB @OLD@','1 CHIL @KID@','2 _FREL Secretadopted','0 @F2@ FAM','1 HUSB @NOD@','1 WIFE @KID@','1 MARR','2 DATE 1970','2 PLAC Secretchurch','0 @F3@ FAM','1 HUSB @ANC@','1 CHIL @CH@',
    '0 @N1@ NOTE Letter from kim oak','1 CONT with secret plans','0 @S1@ SOUR','1 TITL Interview with Kim Oak','1 AUTH Someone','0 TRLR'];
  await ev(`dlg.close(); loadText(${JSON.stringify(G.join('\n'))}, 'hard.ged', {save: false})`); await sleep(400);
  await check('who counts as living', `[...livingPeople()].sort().join() === '@KID@,@NOD@'`);
  for (const mode of ['mask', 'drop']) for (const notes of [false, true]) await check(`hard file, ${mode}, notes ${notes}: nothing leaks`, `(() => { const t = safeCopy({mode: '${mode}', notes: ${notes}}).text, m = t.match(/secret|kim|1948|1970|nodate|submitter/gi); return m ? [...new Set(m)].concat(t) : t.includes('Old /Oak/') && t.includes('Ancient /Elm/') && t.includes('CHAR UTF-8') && t.includes('Private source') && t.includes('PHRASE Greta Ash') && (t.match(/ASSO @VOID@/g) || []).length === 1 && (!${notes} || t.includes('Kept a shop.\\r\\n2 CONT Second line')); })()`);
  await ev(`openShare()`); await ev(`$('#dlgBody [data-sh=look]').click()`); await sleep(500); await check('the copy opens', `state.fileName === 'hard (safe copy).ged' && P('@KID@').name === 'Living'`);
};
