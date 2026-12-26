<script setup>
import { lifespan } from '../data/relations.js';
import PersonAvatar from './PersonAvatar.vue';

defineProps({ p: Object, rel: String });
</script>

<template>
  <button class="fc" :class="`s-${p.sex}`" :data-go="p.id">
    <PersonAvatar :p="p" /><span class="t"><span class="n">{{ p.name }}</span><span class="y">{{ lifespan(p) }}</span><span v-if="rel" class="r">{{ rel }}</span></span>
  </button>
</template>
