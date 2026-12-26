<script setup>
import { useI18n } from 'vue-i18n';
import GodNote from './GodNote.vue';
import PeopleList from './PeopleList.vue';
import PersonLink from './PersonLink.vue';

defineProps({ list: Array });
const { t } = useI18n();
</script>

<template>
  <dl class="exd gn-l">
    <div v-for="(x, i) in list" :key="i">
      <dt>{{ x.date?.text || t('profile.noDate') }}</dt>
      <dd>
        <PersonLink v-if="x.child" :p="x.child" /><template v-else>{{ x.name || t('god.noName') }}</template><template v-if="x.parents.length">, {{ t('god.childOf') }} <PeopleList :ps="x.parents" /></template>
        <div>{{ t('net.god') }} <button v-if="x.who" class="link" :data-godnet="x.who.id">{{ x.god }}</button><template v-else>{{ x.god || t('god.noName') }} <small>{{ t('god.bare') }}</small></template><GodNote :g="x.g" /><small v-if="!x.sure"> {{ t('net.keyMaybe') }}</small></div>
      </dd>
    </div>
  </dl>
</template>
