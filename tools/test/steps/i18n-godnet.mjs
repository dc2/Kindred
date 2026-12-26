import { both } from '../both.mjs';
export default async ({ev: ev0, shot, sleep}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  await both({ev, shot, sleep}, {whole: `openGodNet()`, around: `openGodNet(busiest()[0][0].id)`}, 'pageEl'); };
