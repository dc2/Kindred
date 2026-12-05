export default async ({ev: ev0, shot, sleep}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(1500);
  for (const n of ['Maja Lindqvist','Per Lindqvist','Erik Lindqvist']){
    console.log('---', n); console.log(await ev(`(()=>{const p=[...D.people.values()].find(p=>p.name==='${n}'); return storyOf(p).split('</p>').map(x=>x.replace(/<[^>]+>/g,'')).join('\\n¶ ')})()`));
  }
  console.log('errors:', await ev(`(()=>{let e=0,first='';for(const p of D.people.values()){try{storyOf(p)}catch(x){e++;first=first||p.name+': '+x.message}}return e+' '+first})()`));
  await ev(`goTo([...D.people.values()].find(p=>p.name==='Per Lindqvist').id)`); await sleep(900); await shot('story');
};
