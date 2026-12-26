<script setup>
import { useI18n } from 'vue-i18n';

// Shown until a file is open. main.js draws the fan in #deco.
const { t } = useI18n();
</script>

<template>
  <div class="welcome" id="welcome">
    <div class="hero">
      <div>
        <h1>{{ t('shell.welcome.title') }}</h1>
        <p>{{ t('shell.welcome.lead') }}</p>
        <div class="acts">
          <button class="btn primary lg" data-act="open">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" /></svg>
            {{ t('shell.welcome.open') }}
          </button>
          <button class="btn lg" data-act="sample">{{ t('shell.welcome.sample') }}</button>
        </div>
        <div class="fine"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>{{ t('shell.welcome.privacy') }}</div>
        <div class="feat">
          <div><b>{{ t('shell.welcome.deep') }}</b><span>{{ t('shell.welcome.deepText') }}</span></div>
          <div><b>{{ t('shell.welcome.page') }}</b><span>{{ t('shell.welcome.pageText') }}</span></div>
          <div><b>{{ t('shell.welcome.related') }}</b><span>{{ t('shell.welcome.relatedText') }}</span></div>
        </div>
      </div>
      <div class="pic"><svg class="deco" id="deco" viewBox="-575 -575 1150 905" aria-hidden="true"></svg></div>
    </div>
  </div>
</template>
