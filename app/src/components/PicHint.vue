<script setup>
import { useI18n } from 'vue-i18n';
import { pics } from '../ui/photos.js';

defineProps({ n: Number }); // how many files cannot be shown
const { t } = useI18n();
</script>

<template>
  <p class="missing">{{ pics.n ? t('docs.notFound', { files: t('common.files', n), folder: pics.name }) : t('docs.notLinked', { files: t('common.files', n) }) }} <button class="link" data-act="pics">{{ pics.wait ? t('docs.allow', { folder: pics.wait.name }) : t(pics.n ? 'docs.linkOther' : 'docs.link') }}</button></p>
</template>
