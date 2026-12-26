<script setup>
import { D } from '../data/relations.js';

defineProps({ src: String, no: Number });
</script>

<template><button :class="no ? 'cite' : 'plc'" :data-src="D.cites.get(src)?.id || src" :title="src">{{ no || src }}</button></template>
