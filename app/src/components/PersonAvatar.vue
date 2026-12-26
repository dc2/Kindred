<script setup>
import { avatarInner } from '../ui/photos.js';

defineProps({ p: Object, size: { type: String, default: 'sm' } });
</script>

<template><span class="av" :class="size" v-html="avatarInner(p)"></span></template>
