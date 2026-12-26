<script setup>
import { avatarInner } from '../ui/photos.js';

defineProps({ p: Object });
</script>

<template><span class="av sm" v-html="avatarInner(p)"></span></template>
