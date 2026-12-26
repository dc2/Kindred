<script setup>
import { P, lifespan } from '../data/relations.js';
import { firstName } from '../pages/pages.js';

const { ids } = defineProps({ ids: Array, title: String }); // people down the generations, on one thread
const ps = ids.map(P);
</script>

<template>
  <div class="pt-l"><h4>{{ title }}</h4><div><button v-for="p in ps" :key="p.id" :class="`s-${p.sex}`" :data-go="p.id"><b>{{ firstName(p) }}</b><span>{{ lifespan(p) || p.surname }}</span></button></div></div>
</template>
