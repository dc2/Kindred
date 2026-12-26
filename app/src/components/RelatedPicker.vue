<script setup>
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { P, lifespan } from '../data/relations.js';
import { search } from '../ui/search.js';
import PersonAvatar from './PersonAvatar.vue';

const props = defineProps({ id: String });
defineEmits(['pick']);
const { t } = useI18n();
const text = ref('');
const p = computed(() => P(props.id));
const hits = computed(() => (text.value.trim() ? search(text.value).slice(0, 6) : []));
watch(() => props.id, () => { text.value = ''; });
</script>

<template>
  <div class="rpick">
    <div class="rp-card" :class="`s-${p.sex}`"><PersonAvatar :key="p.id" :p="p" /><span class="t"><span class="n">{{ p.name }}</span><span class="y">{{ lifespan(p) }}</span></span></div>
    <input v-model="text" type="search" :placeholder="t('related.pick')" :aria-label="t('related.pickLabel')" autocomplete="off" spellcheck="false">
    <div class="rp-res">
      <button v-for="h in hits" :key="h.id" class="res" :class="`s-${h.sex}`" @click="$emit('pick', h.id)">
        <PersonAvatar :p="h" /><span class="t"><span class="n">{{ h.name }}</span><span class="y">{{ lifespan(h) }}</span></span>
      </button>
    </div>
  </div>
</template>
