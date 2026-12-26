<script setup>
import { hits, hl, look } from '../ui/search.js';
import PersonAvatar from './PersonAvatar.vue';
</script>

<template>
  <div v-if="!hits.length" class="empty">{{ look.empty }}</div>
  <template v-for="(x, i) in hits" :key="i">
    <div v-if="look.heads[i]" class="rh">{{ look.heads[i] }}</div>
    <button class="res" :class="x.open ? 'lst' : `s-${x.sex}`" role="option" :data-i="i" :aria-selected="i === look.sel">
      <span v-if="x.open" class="av sm" v-html="x.icon"></span><PersonAvatar v-else :p="x" />
      <span class="t"><span class="n" v-html="hl(x.name, look.toks)"></span><span class="y">{{ look.subs[i] }}</span></span>
    </button>
  </template>
</template>
