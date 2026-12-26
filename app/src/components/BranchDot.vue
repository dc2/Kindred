<script setup>
defineProps({ b: Object }); // from branchInfo()
</script>

<template><span class="mt-d" :style="{ '--c': `var(--b${b.i})` }"><i></i>{{ b.name }}</span></template>
