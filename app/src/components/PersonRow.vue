<script setup>
import PersonAvatar from './PersonAvatar.vue';

defineProps({ p: Object, note: String, rel: String });
</script>

<template>
  <button class="pr" :class="`s-${p.sex}`" :data-go="p.id">
    <PersonAvatar :p="p" /><span class="t"><span class="n">{{ p.name }}</span><span class="y">{{ note }}</span></span><span v-if="rel" class="rel">{{ rel }}</span>
  </button>
</template>
