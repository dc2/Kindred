import { lang, num, t } from '../i18n.js';
import { bloodLabel, kin } from '../locales/kin.js';
import { D, F, P } from '../data/relations.js';
import { pageEl, prefs, savePrefs, state } from '../ui/dom.js';
import { step } from '../ui/steps.js';
import { toast } from '../ui/files.js';
import { ancestorsDist, kinship } from '../data/kinship.js';
import { cap } from '../data/story.js';
import { download } from '../charts/export.js';
import { allEvents, firstName, memo, refreshPage } from './pages.js';
import { livingPeople } from './share.js';
import { nearKin } from './day.js';
import { dnaShares } from './dna.js';

/* =====================================================================
   Family calendar — birthdays, weddings and days to remember, month by month
   ===================================================================== */
export const CAL_KIND = ['BIRT', 'MARR', 'DEAT'], CAL_WHO = ['all', 'living', 'anc'];
const calDays = () => memo('calDays', () => allEvents().filter(({e}) => CAL_KIND.includes(e.tag) && e.date && !e.date.qual && e.date.m && e.date.d && e.date.d <= [0, 31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][e.date.m]).map(x => ({...x, m: x.e.date.m, d: x.e.date.d, y: x.e.date.y})));
const calLiving = () => memo('calLiving', () => livingPeople());
export function calList(){ // what the current choice shows
  const who = prefs.calWho || 'all', off = new Set(prefs.calOff || []), L = who === 'living' ? calLiving() : null, A = who === 'anc' ? ancestorsDist(state.home) : null, seen = new Set();
  return calDays().filter(x => {
    if (off.has(x.e.tag)) return false;
    if (L && (x.e.tag === 'DEAT' || !L.has(x.pid) || (x.pid2 && !L.has(x.pid2)) || (x.e.tag === 'MARR' && P(x.pid).fams.some(f => F(f).divorced && F(f).events.includes(x.e))))) return false;
    if (A && !A.has(x.pid) && !(x.pid2 && A.has(x.pid2))) return false;
    const k = `${x.e.tag} ${x.pid} ${x.pid2 || ''} ${x.y}-${x.m}-${x.d}`; if (seen.has(k)) return false; seen.add(k); return true; // the same date recorded twice
  });
}
// a month that has passed is shown for next year
export const calYear = (m, now = new Date()) => now.getFullYear() + (m < now.getMonth() + 1 ? 1 : 0), leapYear = y => !(y % 4) && (y % 100 !== 0 || !(y % 400)), calDay = (x, y) => x.m === 2 && x.d === 29 && !leapYear(y) ? 28 : x.d;
const calWho = x => x.pid2 ? t('common.and', {a: P(x.pid).name, b: P(x.pid2).name}) : P(x.pid).name;
function calWhat(x, y){
  const n = y - x.y, L = calLiving().has(x.pid) && (!x.pid2 || calLiving().has(x.pid2)), k = {BIRT: L ? n > 0 ? 'turns' : 'born' : 'bornAgo', MARR: L ? 'married' : 'marriedAgo', DEAT: 'diedAgo'}[x.e.tag];
  return t(`calendar.what.${k}`, {n: num(n)}, n);
}
const calRound = (x, y) => { const n = y - x.y; return n > 0 && (n % 25 === 0 || (n % 10 === 0 && n <= 100)); };
export function openCal(m){ if (D) step(() => { state.page = {k: 'cal', key: m || new Date().getMonth() + 1}; }); }
// what the page shows of one month: its dates in order, on: the day in the year shown
export function monthOf(m){
  const y = calYear(m), all = calList(), per = Array(13).fill(0); for (const x of all) per[x.m]++;
  const list = all.filter(x => x.m === m).map(x => ({...x, on: calDay(x, y), who: calWho(x), what: cap(calWhat(x, y)), round: calRound(x, y), short: x.pid2 ? `${firstName(P(x.pid))} & ${firstName(P(x.pid2))}` : P(x.pid).name})).sort((a, b) => a.on - b.on || a.y - b.y);
  return {y, per, list, total: all.length, len: new Date(y, m, 0).getDate(), lead: (new Date(y, m - 1, 1).getDay() + 6) % 7};
}
const icsText = s => String(s).replace(/\\/g, '\\\\').replace(/([;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
function icsFold(l){ if (l.length < 25) return l; const out = []; let cur = '', n = 0; for (const ch of l){ const c = ch.codePointAt(0), b = c < 128 ? 1 : c < 2048 ? 2 : c < 65536 ? 3 : 4; if (n + b > 74){ out.push(cur); cur = ' '; n = 1; } cur += ch; n += b; } out.push(cur); return out.join('\r\n'); } // at most 75 bytes a line, never inside a character
function icsOf(list, now = new Date()){
  const p2 = n => String(n).padStart(2, '0'), stamp = now.toISOString().replace(/[-:]|\.\d+/g, ''), today = (now.getMonth() + 1) * 100 + now.getDate(), L = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//Kindred//Family calendar//${lang().toUpperCase()}`, 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${icsText(t('calendar.fileName'))}`];
  const A = ancestorsDist(state.home), known = new Map(), near = nearKin(state.home), sh = dnaShares(state.home), hn = firstName(P(state.home)), relOf = id => { if (!known.has(id)) known.set(id, id === state.home ? '' : A.has(id) ? kin().of(bloodLabel(A.get(id).d, 0, P(id).sex), hn) : calLiving().has(id) && (near.get(id) <= 4 || sh.get(id) >= .007) ? cap(kinship(id, state.home)?.text || '') : ''); return known.get(id); }; // the others would take long and help little
  for (const x of list){
    const leap = x.m === 2 && x.d === 29, y0 = now.getFullYear(), y = y0 + (x.m * 100 + calDay(x, y0) < today ? 1 : 0), d = calDay(x, y), a = `${y}${p2(x.m)}${p2(d)}`, n = new Date(Date.UTC(y, x.m - 1, d + 1)), rel = relOf(x.pid);
    L.push('BEGIN:VEVENT', `UID:${[x.e.tag, x.pid, x.pid2, x.y, x.m, x.d].filter(Boolean).join('-').replace(/[^\w-]/g, '')}@kindred.invalid`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${a}`, `DTEND;VALUE=DATE:${n.getUTCFullYear()}${p2(n.getUTCMonth() + 1)}${p2(n.getUTCDate())}`, `RRULE:FREQ=YEARLY${leap ? ';BYMONTH=2;BYMONTHDAY=-1' : ''}`, // the last day of February, every year
      `SUMMARY:${icsText(`${t(`calendar.summary.${x.e.tag}`)}: ${calWho(x)} (${x.y})`)}`, `DESCRIPTION:${icsText([`${t(`calendar.event.${x.e.tag}`, {date: x.e.date.text})}${x.e.place ? ', ' + x.e.place : ''}`, rel].filter(Boolean).join('\n'))}`, 'TRANSP:TRANSPARENT', 'END:VEVENT');
  }
  return [...L, 'END:VCALENDAR'].map(icsFold).join('\r\n') + '\r\n';
}

export function init() {
  pageEl.addEventListener('click', async e => {
    const m = e.target.closest('[data-cal]'); if (m){ openCal(+m.dataset.cal); return; }
    const k = e.target.closest('[data-calkind]'); if (k){ const off = new Set(prefs.calOff || []); off.has(k.dataset.calkind) ? off.delete(k.dataset.calkind) : off.add(k.dataset.calkind); prefs.calOff = [...off]; savePrefs(); refreshPage(); return; }
    if (e.target.closest('[data-calact=ics]')){ const l = calList(); if (await download(new Blob([icsOf(l)], {type: 'text/calendar'}), `${t('calendar.fileName')}.ics`)) toast(t('calendar.saved', {n: num(l.length)}, l.length)); }
  });
  pageEl.addEventListener('change', e => { if (e.target.id === 'calWho'){ prefs.calWho = e.target.value; savePrefs(); refreshPage(); } });
}
