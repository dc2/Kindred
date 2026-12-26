import { reactive } from 'vue';
import RelatedDialog from '../components/RelatedDialog.vue';
import { openDialog } from './dialogs.js';
import { state } from './dom.js';
import { nav, relink } from './steps.js';

export const relPair = reactive({a: null, b: null});
const relKey = () => `related\n${relPair.a}\n${relPair.b}`;
export function openRelate(a, b){
  relPair.a = a || state.root; relPair.b = b || state.focus;
  openDialog(RelatedDialog, 'wide', relKey());
}
export function relNow(){ // someone else was picked: the same step, another pair
  state.dlg = relKey(); const s = nav.list[nav.i]; if (s?.dlg) s.dlg = state.dlg; relink();
}
