<script setup>
import { P, lifespan } from '../data/relations.js';
import { firstName } from '../pages/pages.js';

defineProps({ ids: Array }); // one line, from parent to child
</script>

<template>
  <div class="pt-l"><div><button v-for="p in ids.map(P)" :key="p.id" :class="`s-${p.sex}`" :data-go="p.id"><b>{{ firstName(p) }} {{ p.surname }}</b><span>{{ lifespan(p) }}</span></button></div></div>
</template>
