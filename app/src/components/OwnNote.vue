<script setup>
import { useI18n } from 'vue-i18n';
import { md } from '../data/markdown.js';
import { P, lifespan } from '../data/relations.js';
import { dateText } from '../i18n.js';
import { isEdited } from '../pages/notebook.js';

// One note of one's own, or its editor. full: say whom it is about
const { n } = defineProps({ n: Object, full: Boolean });
const { t } = useI18n();
const p = n.id && P(n.id);
</script>

<template>
  <article class="mynote" :class="{ done: n.done && !isEdited(n) }">
    <h3 v-if="full"><button v-if="p" class="link" :data-profile="p.id">{{ p.name }}</button><template v-else>{{ n.name }}</template> <small class="hint">{{ p ? lifespan(p) : n.life }}</small></h3>
    <template v-if="isEdited(n)">
      <textarea :data-notetext="n.k" :aria-label="t('notes.editing')" maxlength="20000" :value="n.t"></textarea>
      <footer><button class="btn sm primary" data-note="keep" :data-k="n.k">{{ t('notes.save') }}</button><button class="btn sm" data-note="cancel" :data-k="n.k">{{ t('common.cancel') }}</button></footer>
    </template>
    <template v-else>
      <div class="md" v-html="md(n.t)"></div>
      <footer><span>{{ dateText(n.at, { day: 'numeric', month: 'short', year: 'numeric' }) }}</span><button class="link" data-note="done" :data-k="n.k">{{ t(n.done ? 'notes.undone' : 'notes.done') }}</button><button class="link" data-note="edit" :data-k="n.k">{{ t('notes.edit') }}</button><button class="link" data-note="drop" :data-k="n.k">{{ t('notes.drop') }}</button></footer>
    </template>
  </article>
</template>
