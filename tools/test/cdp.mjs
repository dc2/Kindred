// usage: node cdp.mjs <url> <outdir> <w> <h>   — runs the steps below, writes PNGs
import { spawn } from 'node:child_process';
import { writeFileSync, rmSync } from 'node:fs';
const [url, out, W = 1440, H = 900] = process.argv.slice(2);
rmSync(out + '/cprof', {recursive: true, force: true});
const chrome = spawn('chromium', ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9333', `--user-data-dir=${out}/cprof`, `--window-size=${W},${H}`, 'about:blank'], {stdio: 'ignore'});
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws;
for (let i = 0; i < 50; i++){ try { const r = await fetch('http://127.0.0.1:9333/json'); const t = (await r.json()).find(x => x.type === 'page'); ws = new WebSocket(t.webSocketDebuggerUrl); break; } catch { await sleep(200); } }
await new Promise(r => ws.onopen = r);
let id = 0; const pend = new Map();
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)){ pend.get(d.id)(d); pend.delete(d.id); }
  if (d.method === 'Runtime.exceptionThrown') console.log('EXCEPTION', d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
  if (d.method === 'Runtime.consoleAPICalled' && ['error','warning'].includes(d.params.type)) console.log('CONSOLE', d.params.args.map(a => a.value ?? a.description).join(' ')); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({id: i, method, params})); });
const ev = async expr => { const r = await send('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true}); if (r.result.exceptionDetails) console.log('EVAL ERR', expr.slice(0, 80), r.result.exceptionDetails.exception?.description); return r.result.result?.value; };
const shot = async name => { const r = await send('Page.captureScreenshot', {format: 'png'}); writeFileSync(`${out}/${name}.png`, Buffer.from(r.result.data, 'base64')); console.log('shot', name); };
await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', {width: +W, height: +H, deviceScaleFactor: 1, mobile: +W < 600});
globalThis.ctx = {send, ev, shot, sleep};
await send('Page.navigate', {url}); await sleep(1500);
const steps = (await import(process.env.STEPS)).default;
await steps(globalThis.ctx);
chrome.kill(); process.exit(0);
