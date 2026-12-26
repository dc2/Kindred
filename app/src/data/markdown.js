import { esc } from '../ui/dom.js';

// Markdown as far as it is safe in genealogical notes: "* 1720" means born, "1. March" is a date and one line is one line,
// so lists start with "-" only, there are no numbered ones, and line breaks stay. Words in brackets and capitals ([PROVEN]) are marks.
const inline = s => esc(s)
  .replace(/`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|https?:\/\/[^\s)<>]*[^\s)<>.,;:]/g, (all, code, text, url) => code ? `<code>${code}</code>` : `<a href="${url || all}" target="_blank" rel="noopener noreferrer">${text || all}</a>`)
  .replace(/\*\*(\S|\S.*?\S)\*\*/g, '<strong>$1</strong>')
  .replace(/(^|[\s(])\*(\p{L}(?:[^*]*[^\s*])?)\*(?![\p{L}\d*])/gu, '$1<em>$2</em>')
  .replace(/\[(\p{Lu}[\p{Lu} ,-]{3,40})\]/gu, '<span class="mark">$1</span>');
export function md(text){
  const out = []; let kind = '', lines = [];
  const close = () => {
    if (lines.length) out.push(kind === 'ul' ? `<ul>${lines.map(l => `<li>${l}</li>`).join('')}</ul>` : kind === 'quote' ? `<blockquote>${lines.join('<br>')}</blockquote>` : `<p>${lines.join('<br>')}</p>`);
    lines = [];
  };
  const put = (k, l) => { if (k !== kind) close(); kind = k; lines.push(inline(l)); };
  for (const l of text.split('\n').map(l => l.trim())){
    const m = /^(#{1,6} |- |> ?)(.+)/.exec(l);
    if (!l || l === '---') close();
    else if (!m) put('p', l);
    else if (m[1][0] === '#'){ close(); out.push(`<h4>${inline(m[2])}</h4>`); }
    else put(m[1][0] === '-' ? 'ul' : 'quote', m[2]);
  }
  close(); return out.join('');
}
