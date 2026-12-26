import { words } from '../locales/words.js';
import { bloodLabel } from '../locales/kin.js';
import { D, F, P } from '../data/relations.js';
import { $, esc, pageEl, prefs, savePrefs, state } from '../ui/dom.js';
import { avatar } from '../ui/photos.js';
import { step } from '../ui/steps.js';
import { toast } from '../ui/files.js';
import { ancestorsDist, kinship } from '../data/kinship.js';
import { cap } from '../data/story.js';
import { download } from '../charts/export.js';
import { allEvents, firstName, memo, moreRows, plural, refreshPage, rowsHTML } from './pages.js';
import { livingPeople } from './share.js';
import { pageFrame } from './book.js';
import { nearKin } from './day.js';
import { dnaShares } from './dna.js';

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
export function openCal(m){ if (D) step(() => { state.page = {k: 'cal', key: m || new Date().getMonth() + 1}; }); }
export function calHTML(m){
  const t = new Date(), y = calYear(m, t), all = calList(), per = Array(13).fill(0); for (const x of all) per[x.m]++;
  const list = all.filter(x => x.m === m).map(x => ({...x, on: calDay(x, y)})).sort((a, b) => a.on - b.on || a.y - b.y), days = new Map(); for (const x of list) (days.get(x.on) || days.set(x.on, []).get(x.on)).push(x);
  const len = new Date(y, m, 0).getDate(), lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, now = t.getFullYear() === y && t.getMonth() + 1 === m ? t.getDate() : 0, off = new Set(prefs.calOff || []), who = prefs.calWho || 'all';
  const cell = d => { const l = days.get(d) || []; return `<${l.length ? `button data-calday="${d}"` : 'div'} class="cd${d === now ? ' today' : ''}"${l.length ? ` aria-label="${d} ${MLONG[m]}: ${plural(l.length, 'date')}"` : ''}><b>${d}</b>${l.slice(0, l.length > 3 ? 2 : 3).map(x => `<span class="k${x.e.tag}${calRound(x, y) ? ' rd' : ''}">${esc(x.pid2 ? `${firstName(P(x.pid))} & ${firstName(P(x.pid2))}` : P(x.pid).name)}</span>`).join('')}${l.length > 3 ? `<small>+${l.length - 2}</small>` : ''}</${l.length ? 'button' : 'div'}>`; };
  let last = 0; const row = x => { const h = x.on !== last ? `<h3 class="cdh" id="cal-${x.on}">${x.on} ${MLONG[m]}${x.on === now ? ' · today' : ''}</h3>` : ''; last = x.on;
    return `${h}<button class="row s-${P(x.pid).sex}" data-go="${esc(x.pid)}">${avatar(P(x.pid), 'sm')}<span class="a"><b>${esc(calWho(x))}</b><small>${esc(cap(calWhat(x, y)))}${x.d !== x.on ? ', on 29 February' : ''}${calRound(x, y) ? ' <i class="tagr">round number</i>' : ''}</small></span><span class="b">${x.y}</span></button>`; };
  return pageFrame('Family calendar', `<div class="wrap body"><div class="cal-t"><button class="btn icon" data-cal="${m === 1 ? 12 : m - 1}" aria-label="Previous month"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button><h1>${MLONG[m]} ${y}</h1><button class="btn icon" data-cal="${m === 12 ? 1 : m + 1}" aria-label="Next month"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg></button></div>
    <div class="cal-m" role="group" aria-label="Month">${words().months.slice(1).map((n, i) => `<button data-cal="${i + 1}" aria-current="${i + 1 === m}">${n}<i>${per[i + 1].toLocaleString()}</i></button>`).join('')}</div>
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

export function init() {
  pageEl.addEventListener('click', async e => {
    const m = e.target.closest('[data-cal]'); if (m){ openCal(+m.dataset.cal); return; }
    const d = e.target.closest('[data-calday]'); if (d){ while (!$(`#cal-${d.dataset.calday}`) && pageEl.querySelector('[data-more]')) moreRows(); $(`#cal-${d.dataset.calday}`)?.scrollIntoView({block: 'start'}); return; }
    const k = e.target.closest('[data-calkind]'); if (k){ const off = new Set(prefs.calOff || []); off.has(k.dataset.calkind) ? off.delete(k.dataset.calkind) : off.add(k.dataset.calkind); prefs.calOff = [...off]; savePrefs(); refreshPage(); return; }
    if (e.target.closest('[data-calact=ics]')){ const l = calList(); if (await download(new Blob([icsOf(l)], {type: 'text/calendar'}), 'Family dates.ics')) toast(`Saved ${plural(l.length, 'date')}. Open the file with your calendar app to add them.`); }
  });
  pageEl.addEventListener('change', e => { if (e.target.id === 'calWho'){ prefs.calWho = e.target.value; savePrefs(); refreshPage(); } });
}
