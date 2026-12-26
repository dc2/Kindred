<script setup>
import PersonAvatar from './PersonAvatar.vue';

// One person in a list: name, a line below it, and something at the end. All three can be slots.
defineProps({ p: Object, note: String, end: String });
</script>

<template>
  <button class="row" :class="`s-${p.sex}`" :data-go="p.id">
    <PersonAvatar :p="p" /><span class="a"><b><slot name="name">{{ p.name }}</slot></b><small><slot>{{ note }}</slot></small></span><span class="b"><slot name="end">{{ end }}</slot></span>
  </button>
</template>
