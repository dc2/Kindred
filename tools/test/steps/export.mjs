import { writeFileSync } from 'node:fs';
export default async ({ev: ev0, shot, sleep}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(1500);
  const dir = process.argv[3];
  await ev(`$('#lensSel').value='country'; $('#lensSel').dispatchEvent(new Event('change'))`); await sleep(400);
  for (const v of ['tree', 'fan', 'time', 'ped']){
    await ev(`setView('${v}')`); await sleep(1400);
    if (v === 'fan') { await ev(`setTT(true); state.tt.year = 1900; applyTT()`); await sleep(400); }
    const svg = await ev(`exportSVG().text`);
    writeFileSync(`${dir}/ex-${v}.svg`, svg);
    const png = await ev(`(async()=>{const r=await svgToPNG(exportSVG()); const b=new Uint8Array(await r.blob.arrayBuffer()); let s=''; for(let i=0;i<b.length;i+=32768) s+=String.fromCharCode(...b.subarray(i,i+32768)); return r.w+'x'+r.h+':'+btoa(s)})()`);
    const [dim, b64] = png.split(':');
    writeFileSync(`${dir}/ex-${v}.png`, Buffer.from(b64, 'base64'));
    console.log(v, 'svg', (svg.length / 1024).toFixed(0) + 'KB', 'png', dim, (b64.length * .75 / 1024).toFixed(0) + 'KB');
    if (v === 'fan') await ev(`setTT(false)`);
  }
  await ev(`setView('tree')`); await sleep(800); await ev(`openExport()`); await sleep(900); await shot('ex-dialog');

};
