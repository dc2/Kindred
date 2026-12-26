<script setup>
defineProps({ p: Object });
</script>

<template><button class="link" :data-go="p.id">{{ p.name }}</button></template>
