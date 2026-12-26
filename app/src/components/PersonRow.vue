<script setup>
import PersonAvatar from './PersonAvatar.vue';

defineProps({ p: Object, note: String });
</script>

<template>
  <button class="pr" :class="`s-${p.sex}`" :data-go="p.id">
    <PersonAvatar :p="p" /><span class="t"><span class="n">{{ p.name }}</span><span class="y">{{ note }}</span></span>
  </button>
</template>
