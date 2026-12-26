<script setup>
// How many were alive in each year, over the slider in the slot (ui/hills.js). at: how far the slider is, in percent.
defineProps({ d: String, at: Number });
</script>

<template>
  <span class="yhills" :style="at == null ? null : { '--p': `${at}%` }"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path :d="d" /><path class="past" :d="d" /></svg><slot /></span>
</template>
