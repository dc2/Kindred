<script setup>
import { useI18n } from 'vue-i18n';
import { P } from '../data/relations.js';
import { cap } from '../data/story.js';
import { branchBits } from '../pages/browse.js';
import { median } from '../pages/patterns.js';
import { firstName, hub, kinScope } from '../pages/pages.js';
import { bornIn, statsOf } from '../pages/stats.js';
import { state } from '../ui/dom.js';
import BirthRiver from './BirthRiver.vue';
import MiniFan from './MiniFan.vue';

// The branches side by side. A row: its name, what to show, and the number behind it where a bar makes sense.
const { got } = defineProps({ got: Array });
const { t, n } = useI18n();
const all = got.map((x) => statsOf(x.i)), top = (a) => a[0]?.[0], mid = (a) => (a.length >= 5 ? median(a) : null);
const rows = [
  ['people', (s) => n(s.ppl.length), (s) => s.ppl.length], ['ancestors', (s) => n(s.anc.size), (s) => s.anc.size], ['back', (s) => s.back, (s) => s.back],
  ['first', (s) => s.first && cap(bornIn(s.first))], ['life', (s) => s.life && Math.round(s.life), (s) => s.life], ['wf', (s) => mid(s.wf)], ['wm', (s) => mid(s.wm)],
  ['kids', (s) => s.kids && n(s.kids, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), (s) => s.kids],
  ['surname', (s) => top(s.sur)], ['given', (s) => top(s.giv)], ['country', (s) => top(s.places)], ['job', (s) => top(s.jobs)],
].map(([k, show, size]) => {
  const max = size && Math.max(...all.map((s) => size(s) || 0));
  return { k, cells: all.map((s) => ({ b: s.b, v: show(s), w: max ? `${((size(s) || 0) / max * 100).toFixed(0)}%` : null })) };
});
</script>

<template>
  <BirthRiver :people="[...kinScope()].map(P).filter((p) => branchBits(p.id))" />
  <div class="stt">
    <table>
      <thead><tr><td></td><th v-for="x in got" :key="x.i" scope="col"><button :data-stats="x.i" :style="{ '--c': `var(--b${x.i})` }"><MiniFan :b="x.i" :width="110" /><i></i>{{ x.name }}<small>{{ t(`stats.role.${x.i}`) }}</small></button></th></tr></thead>
      <tbody>
        <tr v-for="r in rows" :key="r.k">
          <th scope="row">{{ t(`stats.row.${r.k}`) }}</th>
          <td v-for="c in r.cells" :key="c.b" :style="{ '--c': `var(--b${c.b})` }"><template v-if="c.v != null">{{ c.v }}</template><span v-else class="missing">–</span><u v-if="c.w" :style="{ width: c.w }"></u></td>
        </tr>
      </tbody>
    </table>
  </div>
  <p class="missing">{{ t(state.page.wide ? 'stats.branchesWide' : 'stats.branches', { name: firstName(P(hub())) }) }}</p>
</template>
