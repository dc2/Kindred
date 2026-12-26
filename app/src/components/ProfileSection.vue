<script setup>
import { useI18n } from 'vue-i18n';

defineProps({ id: String, name: String });
const { t } = useI18n();
</script>

<template>
  <section :id="`sec-${id}`" class="sec"><div class="sh"><h2>{{ t(`profile.sec.${id}`, { name }) }}</h2><slot name="extra"></slot></div><slot></slot></section>
</template>
