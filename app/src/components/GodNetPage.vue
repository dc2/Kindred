<script setup>
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { P } from '../data/relations.js';
import { state } from '../ui/dom.js';
import { BACK_IC, firstName } from '../pages/pages.js';
import { busiest, contacts, nameNet, starNet } from '../pages/godnet.js';
import GodContacts from './GodContacts.vue';
import GodNames from './GodNames.vue';
import GodStar from './GodStar.vue';
import PageClose from './PageClose.vue';

const { pid, sur } = defineProps({ pid: String, sur: String });
const { t } = useI18n();
const p = pid && P(pid), near = P(pid || state.focus);
const net = pid ? null : nameNet(), star = pid ? starNet(pid) : null;
const node = sur && net?.at.get(sur);
const list = pid ? star.list : sur ? contacts().filter((x) => x.sur === sur || x.gsur === sur) : [];
const all = ref(false), shown = computed(() => (all.value ? list : list.slice(0, 60)));
</script>

<template>
  <nav class="pnav">
    <div class="wrap">
      <button class="tb" data-navback><span class="ic" v-html="BACK_IC"></span>{{ t('pageBar.back') }}</button>
      <div class="chips">
        <button data-godnet="" :aria-current="!pid">{{ t('net.whole') }}</button>
        <button :data-godnet="near.id" :aria-current="!!pid">{{ t('net.around', { name: firstName(near) }) }}</button>
      </div>
      <PageClose />
    </div>
  </nav>
  <div class="wrap body gn">
    <h1>{{ p ? t('net.titleOf', { name: p.name }) : t('net.title') }}</h1>
    <p class="lead">{{ t(p ? 'net.leadOf' : 'net.lead') }}</p>
    <template v-if="p">
      <GodStar v-if="star.list.length" :net="star" :p="p" />
      <p v-else class="hint">{{ t('net.nobody', { name: p.name }) }}</p>
      <div v-if="star.both.length || star.back.length" class="gn-k">
        <p v-if="star.both.length"><b>{{ t('net.both') }}</b> <button v-for="n in star.both" :key="n.k" class="link" :data-godnet="n.k">{{ n.name }}</button></p>
        <p v-if="star.back.length"><b>{{ t('net.again') }}</b> <button v-for="[s, n] in star.back" :key="s" class="link" :data-godname="s">{{ s }} {{ n }}×</button> <small>{{ t('net.againHint') }}</small></p>
      </div>
    </template>
    <template v-else>
      <GodNames v-if="net.nodes.length" :net="net" :sur="sur" />
      <p v-else class="hint">{{ t('net.empty') }}</p>
      <p v-if="net.left" class="hint">{{ t('net.left', { n: net.left }, net.left) }}</p>
    </template>
    <template v-if="sur"><h2>{{ t('net.name', { name: sur }) }}</h2><p class="hint">{{ t(node ? 'net.nameHint' : 'net.nameAlone') }}</p></template>
    <h2 v-else-if="list.length">{{ t('net.list') }}</h2>
    <GodContacts v-if="list.length" :list="shown" />
    <button v-if="shown.length < list.length" class="btn more-btn" @click="all = true">{{ t('net.more', { n: list.length - shown.length }) }}</button>
    <template v-if="!list.length && busiest().length"><h2>{{ t('net.busy') }}</h2><div class="gn-b"><button v-for="[x, n] in busiest()" :key="x.id" class="btn sm" :data-godnet="x.id">{{ x.name }} <small>{{ n }}</small></button></div></template>
  </div>
</template>
