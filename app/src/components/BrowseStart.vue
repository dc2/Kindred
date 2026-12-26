<script setup>
import { useI18n } from 'vue-i18n';
import { num } from '../i18n.js';
import { words } from '../locales/words.js';
import { byYear } from '../charts/lenses.js';
import { kinship } from '../data/kinship.js';
import { D, P, lifespan } from '../data/relations.js';
import { storyOf } from '../data/story.js';
import { peopleText } from '../pages/browse.js';
import { anniversaries, meetToday, records } from '../pages/discover.js';
import { deathOf, minMax } from '../pages/pages.js';
import { state } from '../ui/dom.js';
import { quick } from '../ui/quick.js';
import PersonAvatar from './PersonAvatar.vue';
import PersonItem from './PersonItem.vue';
import YearBars from './YearBars.vue';

const { t } = useI18n();
const ps = [...D.people.values()], span = minMax(ps.flatMap((p) => [byYear(p), deathOf(p)?.y])), families = D.families.size;
const size = { people: peopleText(ps.length), families: t('browse.families', { n: num(families) }, families) };
const m = meetToday(), k = m && m.id !== state.home ? kinship(m.id, state.home) : null;
const recs = records(), soon = anniversaries(), starred = quick.stars().map(P), recent = quick.recent().map(P).slice(0, 6);
const names = (p, q) => (q ? t('common.and', { a: p.name, b: q.name }) : p.name);
</script>

<template>
  <h1>{{ state.fileName.replace(/\.(ged|gedcom|txt)$/i, '') }}</h1>
  <p class="lead">{{ span ? t('browse.leadSpan', { ...size, n: span[1] - span[0], from: span[0], to: span[1] }) : t('browse.lead', size) }}</p>
  <YearBars :years="ps.map(byYear)" what="birth" />
  <div class="pa" style="margin:0 0 26px"><button class="btn" data-act="film">{{ t('browse.film') }}</button><button class="btn" data-act="chain">{{ t('browse.chain') }}</button></div>
  <section v-if="m" class="meet" :class="`s-${m.sex}`">
    <PersonAvatar :p="m" size="xl" />
    <div>
      <h3>{{ t('browse.meet') }}</h3><h2>{{ m.name }}</h2>
      <p class="hint">{{ [lifespan(m), k?.text].filter(Boolean).join(' · ') }}</p>
      <div class="prose" v-html="`${storyOf(m).split('</p>')[0]}</p>`"></div>
      <div class="pa"><button class="btn primary" :data-profile="m.id">{{ t('browse.whole') }}</button><button class="btn" data-meet>{{ t('browse.another') }}</button></div>
    </div>
  </section>
  <div class="two even">
    <div v-if="recs.length">
      <h2>{{ t('browse.records') }}</h2>
      <div class="rows"><button v-for="r in recs" :key="r.k" class="row" :class="`s-${r.p.sex}`" :data-go="r.p.id"><PersonAvatar :p="r.p" /><span class="a"><small>{{ t(`browse.record.${r.k}`) }}</small><b>{{ names(r.p, r.q) }}</b></span><span class="b">{{ r.what ? t(r.what, r.v) : r.v }}</span></button></div>
    </div>
    <div>
      <template v-if="soon.length">
        <h2>{{ t('browse.soon') }}</h2>
        <div class="rows"><button v-for="(x, i) in soon" :key="i" class="row" :class="`s-${P(x.pid).sex}`" :data-go="x.pid"><span class="w">{{ x.in === 0 ? t('browse.today') : `${words().day(x.d.d)} ${words().months[x.d.m]}` }}</span><span class="a"><b>{{ names(P(x.pid), x.pid2 && P(x.pid2)) }}</b><small>{{ t(`browse.on.${x.e.tag}`, { year: x.d.y }) }}</small></span><span class="b">{{ t('browse.ago', x.n) }}</span></button></div>
      </template>
      <template v-if="starred.length"><h2>{{ t('browse.starred') }}</h2><div class="rows"><PersonItem v-for="p in starred" :key="p.id" :p="p" /></div></template>
      <template v-if="recent.length"><h2>{{ t('browse.recent') }}</h2><div class="rows"><PersonItem v-for="p in recent" :key="p.id" :p="p" /></div></template>
    </div>
  </div>
</template>
