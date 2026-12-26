<script setup>
import { useI18n } from 'vue-i18n';
import DepthStepper from './DepthStepper.vue';
import ShapeButtons from './ShapeButtons.vue';
import ShellWelcome from './ShellWelcome.vue';
import YearHills from './YearHills.vue';

// The charts and what lies over them. Counts, legends and the words on #fmPlay come from the chart modules.
const { t } = useI18n();
</script>

<template>
  <section class="stage" id="stage" :aria-label="t('shell.stage')">
    <div class="dots" id="dots"></div>
    <canvas id="under" aria-hidden="true"></canvas>
    <div class="world" id="world">
      <svg id="svg" aria-hidden="true"><g id="tlLayer"></g><g id="fanLayer"></g></svg>
      <div id="cards"></div>
    </div>

    <div class="rail" id="rail" :aria-label="t('shell.generations')" hidden></div>
    <div class="genhead" id="genHead" :aria-label="t('shell.generations')" hidden></div>
    <div class="tlaxis" id="tlAxis" hidden></div>
    <div class="tlscrub" id="tlScrub" hidden></div>
    <div class="ctl ctl-lens" id="lensBox" hidden>
      <label><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="13.5" cy="6.5" r="2.5" /><circle cx="17.5" cy="13.5" r="2.5" /><circle cx="7.5" cy="10.5" r="2.5" /><path d="M12 22a10 10 0 1 1 10-10c0 2-1.5 3-3.5 3H16a2 2 0 0 0-1.5 3.3A2 2 0 0 1 12 22z" /></svg><span class="lf">{{ t('shell.colourBy') }}</span>
        <select id="lensSel" :aria-label="t('shell.colourLabel')">
          <option value="default">{{ t('shell.lens.default') }}</option><option value="century">{{ t('shell.lens.century') }}</option><option value="country">{{ t('shell.lens.country') }}</option><option value="surname">{{ t('shell.lens.surname') }}</option><option value="lifespan">{{ t('shell.lens.lifespan') }}</option><option value="complete">{{ t('shell.lens.complete') }}</option>
        </select></label>
      <button class="tog" id="weakBtn" aria-pressed="false" :title="t('shell.weakTip')" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="6" cy="18" r="3" /><circle cx="18" cy="6" r="3" stroke-dasharray="2.5 3.5" /><path d="M8.500 15.500l7-7" stroke-dasharray="2 3.5" /></svg>{{ t('shell.weak') }}</button>
      <button class="tog" id="placesBtn" aria-pressed="false" :title="t('shell.placesTip')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 21s7-6.2 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21z" /><circle cx="12" cy="9.500" r="2.400" /></svg>{{ t('shell.places') }}</button>
      <button class="tog" id="proofBtn" aria-pressed="false" :title="t('shell.proofTip')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M3 12h5M12 12h5M21 12h0M4 18h0M9.300 18h0M14.600 18h0M20 18h0" /></svg>{{ t('shell.proof') }}</button>
      <div class="legend" id="legend" hidden></div>
    </div>
    <div class="hlpill" id="hlPill" hidden><span id="hlText"></span><button id="hlClose" :title="t('shell.clearTip')" :aria-label="t('shell.clear')"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg></button></div>
    <div class="ctl ctl-tt" id="ttBar" hidden>
      <button id="ttPlay" class="tt-play" :title="t('shell.playYears')"><svg class="i-play" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z" /></svg><svg class="i-pause" viewBox="0 0 24 24" fill="currentColor"><rect x="6.5" y="5" width="4" height="14" rx="1" /><rect x="13.5" y="5" width="4" height="14" rx="1" /></svg></button>
      <div class="tt-read"><b id="ttYear"></b><span id="ttOut"></span></div>
      <YearHills><input type="range" id="ttRange" step="1" :aria-label="t('shell.year')"></YearHills>
      <button id="ttClose" :aria-label="t('shell.ttStop')" :title="t('shell.ttStopTip')"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
    </div>
    <div class="ctl ctl-gen" id="genTime" hidden>
      <button class="tog" id="tlGroup" aria-pressed="true" :title="t('shell.groupTip')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h10M8 11h12M4 16h7M9 20h9" /></svg>{{ t('shell.group') }}</button>
      <DepthStepper kind="up" />
      <DepthStepper kind="down" />
      <button class="tog" data-depth="all" :title="t('shell.allTip')">{{ t('shell.all') }}</button>
      <span class="shown" id="tlOut"></span>
    </div>
    <div class="ctl ctl-gen" id="genTree" hidden>
      <ShapeButtons />
      <button class="tog" data-both :title="t('shell.bothTip')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2.5" /><path d="M12 6V2.5M9.5 4.5 12 2l2.5 2.5M12 18v3.5M9.5 19.5 12 22l2.5-2.5" /></svg>{{ t('shell.both') }}</button>
      <button class="tog" id="resetBtn" :title="t('shell.resetTip')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>{{ t('shell.reset') }}</button>
      <DepthStepper kind="up" />
      <DepthStepper kind="down" />
      <button class="tog" data-depth="all" :title="t('shell.allTip')">{{ t('shell.all') }}</button>
      <span class="shown" id="shownOut"></span>
      <button class="tog" data-tt aria-pressed="false" :aria-label="t('shell.tt')" :title="t('shell.ttTip')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>{{ t('shell.tt') }}</button>
    </div>
    <div id="filmHud" hidden><b id="fmYear"></b><span id="fmAlive"></span><div id="fmSay" aria-hidden="true"></div></div>
    <div class="ctl ctl-gen" id="genFilm" hidden>
      <button class="tog" id="fmPlay" :title="t('shell.filmTip')"></button>
      <YearHills><input type="range" id="fmRange" step="1" :aria-label="t('shell.year')"></YearHills>
      <button class="tog" id="fmRate" :title="t('shell.speed')"></button>
      <button class="tog" id="fmAll" aria-pressed="true" :title="t('shell.everyoneTip')">{{ t('shell.everyone') }}</button>
    </div>
    <div class="ctl ctl-gen" id="genPed" hidden>
      <span class="shown" id="pedOut"></span>
      <button class="tog" data-meets hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3C3 8 3 16 12 21M12 3c9 5 9 13 0 18" /></svg><span class="lf">{{ t('shell.meets') }}</span> <i></i></button>
      <button class="tog" data-act="lines" :title="t('shell.linesTip')">{{ t('menu.lines') }}</button>
      <button class="tog" data-act="list" :title="t('shell.listTip')">{{ t('shell.list') }}</button>
      <button class="tog" data-tt aria-pressed="false" :aria-label="t('shell.tt')" :title="t('shell.ttTip')">{{ t('shell.tt') }}</button>
    </div>
    <div class="ctl ctl-gen" id="genFan" hidden>
      <ShapeButtons leafonly />
      <button class="tog" data-both :title="t('shell.bothTip')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2.5" /><path d="M12 6V2.5M9.5 4.5 12 2l2.5 2.5M12 18v3.5M9.5 19.5 12 22l2.5-2.5" /></svg>{{ t('shell.both') }}</button>
      <DepthStepper kind="up" fan />
      <DepthStepper kind="down" fan />
      <button class="tog" data-tt aria-pressed="false" :aria-label="t('shell.tt')" :title="t('shell.ttTip')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg><span class="lf">{{ t('shell.tt') }}</span></button>
      <button class="tog fanonly" data-meets hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3C3 8 3 16 12 21M12 3c9 5 9 13 0 18" /></svg><span class="lf">{{ t('shell.meets') }}</span> <i></i></button>
      <button class="tog riveronly" data-act="dive" :title="t('shell.diveTip')">{{ t('shell.dive') }}</button>
      <button class="tog" id="fanGrid" :title="t('shell.gridTip')">{{ t('shell.generations') }}</button>
      <button class="tog fanonly" id="fanSibs" :title="t('shell.sibsTip')">{{ t('shell.sibs') }}</button>
      <button class="tog fanonly" id="fanFit" :title="t('shell.fitTip')">{{ t('shell.fit') }}</button>
      <div class="seg fanonly" id="spanSeg"><button data-span="180">{{ t('shell.half') }}</button><button data-span="270">¾</button><button data-span="360">{{ t('shell.full') }}</button></div>
    </div>
    <div class="ctl ctl-mm" id="minimap" hidden :title="t('shell.mmTip')"><canvas :aria-label="t('shell.mmLabel')"></canvas></div>
    <div class="ctl ctl-zoom" id="zoomCtl" hidden>
      <button data-zoom="in" :title="t('shell.zoom.inTip')" :aria-label="t('shell.zoom.in')"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 12h12M12 6v12" /></svg></button>
      <button data-zoom="out" :title="t('shell.zoom.outTip')" :aria-label="t('shell.zoom.out')"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 12h12" /></svg></button>
      <button data-zoom="fit" :title="t('shell.zoom.fitTip')" :aria-label="t('shell.zoom.fit')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg></button>
      <button data-mm :title="t('shell.zoom.mapTip')" :aria-label="t('shell.zoom.map')" aria-pressed="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2" /><rect x="11" y="10" width="6" height="5" rx="1" fill="currentColor" stroke="none" /></svg></button>
      <button data-zoom="focus" :title="t('shell.zoom.focusTip')" :aria-label="t('shell.zoom.focus')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" /></svg></button>
    </div>

    <ShellWelcome />
  </section>
</template>
