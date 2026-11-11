// Tutorial in the browser: the title, the lesson list, then every lesson played through the real game (frozen clock, Go after the
// arrival wait, the same lines as tutorial.js run) to its result card. node --experimental-websocket kick/tools/tutorial-shots.mjs [outdir] [url]
import { serve, launch } from '../../tools/mechanics/cdp.mjs';
import fs from 'fs';
const out = process.argv[2] || '/tmp/kick-tutorial', url = process.argv[3]; fs.mkdirSync(out, { recursive: true });
const srv = url ? null : await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), base = url || srv.url + '/kick/';
const { page, close } = await launch(), sleep = ms => new Promise(r => setTimeout(r, ms)), ev = s => page.eval(s);
const res = { title: null, lessons: [] }, [w, h] = (process.env.SIZE || '390x844').split('x').map(Number);
await page.size(w, h); await page.goto(base + (base.includes('?') ? '&' : '?') + 'noloader'); for (let i = 0; i < 400 && !(await ev('!!window.__kickReady && __kick.ready()')); i++) await sleep(150);
await ev('localStorage.clear()'); await sleep(800);
res.title = await ev('JSON.stringify([...document.querySelectorAll("#title button")].map(b=>b.textContent))'); await page.shot(`${out}/1-title.png`);
await ev('__kick.tutMenu()'); await sleep(500); await page.shot(`${out}/2-lessons.png`);
const n = await ev('__kick.TUT.LESSONS.length');
for (let i = 0; i < n; i++) { const id = await ev(`__kick.TUT.LESSONS[${i}].id`), r = { i: i + 1, id };
  await ev(`__kick.tutPlay(${i})`); await sleep(1400); if (i < 3 || process.env.ALLSHOTS) await page.shot(`${out}/3-${i + 1}-${id}-ready.png`);
  r.hud = await ev('document.getElementById("touch").textContent+" | "+document.getElementById("state").textContent');
  await ev('__kick.playOn()'); const demo = JSON.parse(await ev(`JSON.stringify(__kick.TUT.LESSONS[${i}].demo)`));
  for (let k = 0; k < demo.length; k++) {
    let ready = false; for (let t = 0; t < 300; t++) { const st = JSON.parse(await ev('JSON.stringify({ph:__kick.ST.phase,fz:!!__kick.ST.frozen,end:document.getElementById("tutEnd").classList.contains("on")})')); if (st.end || (st.ph === 'live' && st.fz)) { ready = !st.end; break; } await sleep(100); }
    if (await ev('document.getElementById("tutEnd").classList.contains("on")')) break;
    if (!ready) { r.stuck = await ev('__kick.ST.phase+" fz="+__kick.ST.frozen+" clock="+__kick.ST.clock'); break; }
    if (k === 0) { await sleep(600); await page.shot(`${out}/4-${i + 1}-${id}-live.png`); }
    const a = demo[k]; await ev(`(()=>{const S=__kick.ST,c=S.clock+${a.wait || 0};S.clock=c;__kick.submit({aim:{dx:${a.dx},dz:${a.dz},curve:0,type:'${a.type}'},t:Math.round((c+.3)*10)/10,hold:.3},.3)})()`);
    if (k === demo.length - 1) { await sleep(900); await page.shot(`${out}/5-${i + 1}-${id}-ball.png`); } }
  for (let t = 0; t < 300 && !(await ev('document.getElementById("tutEnd").classList.contains("on")')); t++) await sleep(100);
  await sleep(300); r.card = await ev('document.getElementById("tutTitle").textContent+" | "+document.getElementById("tutLine").textContent+" | "+document.getElementById("tutProg").textContent');
  await page.shot(`${out}/6-${i + 1}-${id}-result.png`); res.lessons.push(r); console.log(JSON.stringify(r)); }
await ev('__kick.tutMenu()'); await sleep(500); await page.shot(`${out}/7-lessons-done.png`); res.saved = await ev('localStorage.getItem("kick.tutorial")');
res.err = await ev('document.body.dataset.err||""'); console.log(JSON.stringify({ title: res.title, saved: res.saved, err: res.err })); await close(); if (srv && srv.close) srv.close(); process.exit(0);
