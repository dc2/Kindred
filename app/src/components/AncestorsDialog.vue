<script setup>
import { reactive } from 'vue';
import { useI18n } from 'vue-i18n';
import { PED } from '../charts/pedigree.js';
import { slotTree } from '../charts/slots.js';
import { genOf, genTag, yearSpan } from '../charts/tree.js';
import { P, lifespan, shortPlace } from '../data/relations.js';
import { genName } from '../locales/kin.js';
import { saveAncestors } from '../pages/lines.js';
import { state } from '../ui/dom.js';

const { t, n } = useI18n();
const { name } = P(state.root), { gens } = slotTree(state.root, PED.max), base = genOf(state.root);
const total = new Set(gens.slice(1).flat().map((s) => s.pid)).size;
const opened = reactive(new Set()); // a generation is only written out when it is opened
const about = (p) => [lifespan(p), shortPlace(p.birth?.place)].filter(Boolean).join(' · ');
</script>

<template>
  <h2>{{ t('ancestors.title', { name }) }}</h2>
  <div class="alhead">
    <p class="missing">{{ t('ancestors.lead', { people: t('ancestors.people', { n: n(total) }, total), gens: t('ancestors.gens', gens.length - 1) }) }}</p>
    <button class="btn" data-csv @click="saveAncestors(gens, base, name)">{{ t('ancestors.csv') }}</button>
  </div>
  <details v-for="(gen, i) in gens.slice(1)" :key="i" @toggle="opened.add(i)">
    <summary>
      <b>{{ genTag(base + i + 1) }}</b> {{ genName(i + 1) }}<span>{{ t('ancestors.of', { n: n(gen.length), max: n(2 ** (i + 1)) }) }} · {{ yearSpan(gen.map((s) => s.pid)) || t('common.noDates') }}</span>
    </summary>
    <div>
      <template v-if="opened.has(i)">
        <button v-for="s in gen" :key="s.n" class="pr" :class="`s-${P(s.pid).sex}`" :data-go="s.pid">
          <span class="no">{{ n(s.n) }}</span><span class="t"><span class="n">{{ P(s.pid).name }}</span><span class="y">{{ about(P(s.pid)) }}</span></span>
        </button>
      </template>
    </div>
  </details>
</template>
