<script setup>
import { useI18n } from 'vue-i18n';
import { justDeleted } from '../pages/notebook.js';

const { t } = useI18n();
</script>

<template><p v-if="justDeleted()" class="missing" role="status">{{ t('notes.deleted') }} <button class="link" data-note="undo">{{ t('notes.undo') }}</button></p></template>
