<script setup>
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { download } from '../charts/export.js';
import { byYear } from '../charts/lenses.js';
import { D, P, lifespan } from '../data/relations.js';
import { ALIVE_MAX, livingPeople, safeCopy } from '../pages/share.js';
import { dlg, state } from '../ui/dom.js';
import { loadText, toast } from '../ui/files.js';
import PersonRow from './PersonRow.vue';

const MAX = 300;
const { t, n } = useI18n();
const living = [...livingPeople()].map(P).sort((a, b) => (byYear(a) || 9e9) - (byYear(b) || 9e9));
const others = D.people.size - living.length, unsure = living.filter((p) => !byYear(p)).length;
const mode = ref('mask'), noNotes = ref(true);

const copy = () => ({
  text: safeCopy({ mode: mode.value, notes: !noNotes.value }).text,
  name: `${state.fileName.replace(/\.(ged|gedcom|txt)$/i, '')} ${t('share.suffix')}.ged`,
});
async function look() {
  const { text, name } = copy();
  dlg.close();
  await loadText(text.slice(1), name, { save: false });
  toast(t('share.opened'));
}
async function save() {
  const { text, name } = copy();
  if (await download(new Blob([text], { type: 'text/plain' }), name)) toast(t('common.saved', { name }));
}
</script>

<template>
  <h2>{{ t('share.title') }}</h2>
  <p class="missing" style="margin-top: -8px">{{ t('share.lead') }}</p>
  <div class="kpis share">
    <div class="kpi"><b>{{ n(living.length) }}</b><span>{{ t('share.living') }}</span></div>
    <div class="kpi"><b>{{ n(others) }}</b><span>{{ t('share.full') }}</span></div>
  </div>
  <p>{{ t('share.rule', { max: ALIVE_MAX }) }}<template v-if="unsure">{{ ' ' }}{{ t('share.unsure', unsure) }}</template></p>
  <details v-if="living.length">
    <summary>{{ t('share.who') }}</summary>
    <div>
      <PersonRow v-for="p in living.slice(0, MAX)" :key="p.id" :p="p" :note="lifespan(p)" />
      <p v-if="living.length > MAX" class="missing">{{ t('common.more', { n: living.length - MAX }) }}</p>
    </div>
  </details>
  <fieldset class="ex-size">
    <legend>{{ t('share.people') }}</legend>
    <label v-for="m in ['mask', 'drop']" :key="m"><input v-model="mode" type="radio" name="shm" :value="m"><b>{{ t(`share.${m}`) }}</b><span>{{ t(`share.${m}What`) }}</span></label>
  </fieldset>
  <label class="chk"><input v-model="noNotes" type="checkbox"><span><b>{{ t('share.notes') }}</b><br>{{ t('share.notesWhat') }}</span></label>
  <p class="missing">{{ t('share.author') }}</p>
  <div class="acts2 ex-acts">
    <button class="btn" data-sh="look" @click="look">{{ t('share.look') }}</button>
    <button class="btn primary" data-sh="save" @click="save">{{ t('share.save') }}</button>
  </div>
</template>
