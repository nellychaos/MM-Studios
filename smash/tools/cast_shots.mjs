#!/usr/bin/env node
// Screenshots of opponents at the walk-on and in play, at phone (375x812, touch, LOD1) and desktop (1280x800) size, in a throwaway
// headless Chrome (tools/smoke.mjs). Serves this checkout on a free port. smash/CAST.md "How to check".
//   node smash/tools/cast_shots.mjs --out <dir> [--opps fluffderer,nadill] [--only phone|desktop]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, openPage, sleep } from '../../tools/smoke.mjs';
import { serve } from '../../tools/mechanics/cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; };
const OUT = opt('out') || fs.mkdtempSync('/tmp/cast-shots-'), OPPS = (opt('opps') || 'fluffderer,nadill,willyams,mcbunroe,oatsaka').split(',');
const COURT = { fluffderer: 'grass', nadill: 'clay', willyams: 'nyc', mcbunroe: 'carpet', oatsaka: 'hard' };
const SIZES = { phone: { width: 375, height: 812, dpr: 2, mobile: true, cpu: 1, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' },
  desktop: { width: 1280, height: 800, dpr: 1, mobile: false, cpu: 1 } };
fs.mkdirSync(OUT, { recursive: true });
const srv = await serve(ROOT), base = srv.url;
const { cdp, kill } = await launch(), report = [];
try {
  for (const [size, prof] of Object.entries(SIZES)) {
    if (opt('only') && opt('only') !== size) continue;
    const P = await openPage(cdp, prof);
    for (const opp of OPPS) {
      await P.send('Page.navigate', { url: base + '/smash/index.html' });
      await P.ev(`(async () => { for (let i = 0; i < 300 && !(window.__smash && window.SmashR3 && window.SmashR3.ready); i++) await new Promise(r => setTimeout(r, 100)); return !!window.SmashR3.ready; })()`);
      const shot = async name => { const { data } = await P.send('Page.captureScreenshot', { format: 'jpeg', quality: 82 }); const f = path.join(OUT, `${opp}_${name}_${size}.jpg`); fs.writeFileSync(f, Buffer.from(data, 'base64')); return f; };
      // the walk-on: the match set up, before the first serve (the walk-on item shows); a close camera on the opponent
      const w = await P.ev(`(async () => { const c = (await import('/smash/tools/cast_check.js')).default; window.c = c; await c.hold('${opp}', '${COURT[opp]}'); await new Promise(r => setTimeout(r, 900));
        c.face(${prof.mobile ? 4.2 : 3.4}, 1.45, 1.0, 1.0, ${prof.mobile ? 55 : 40}); await new Promise(r => setTimeout(r, 500)); const R = window.SmashR3, p = R.players.O, s = R.stats();
        return { calls: s.calls, tris: s.tris, item: p.item && p.item.userData.tris, walk: p.itemWalk ? p.itemWalk.visible : null, mirror: p.holder.scale.x < 0 }; })()`);
      await shot('walkon');
      // in play: the bots rally (G.demo); the game camera, then a close camera on the opponent
      const g = await P.ev(`(async () => { const G = window.__smash, R = window.SmashR3; c.off(); window.SmashR3.noLook = false; G.demo = true; G.paused = false; let calls = 0;
        for (let i = 0; i < 260; i++) { await new Promise(r => requestAnimationFrame(r)); calls = Math.max(calls, R.stats().calls); }
        const p = R.players.O; return { callsMax: calls, walk: p.itemWalk ? p.itemWalk.visible : null, phase: G.S.phase, log: G.match ? G.match.log.length : null }; })()`);
      await shot('play');
      await P.ev(`(async () => { c.face(${prof.mobile ? 5.2 : 4.4}, 1.6, 1.8, 1.0, ${prof.mobile ? 55 : 42}); for (let i = 0; i < 40; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
      await shot('play_close');
      report.push({ size, opp, walkOn: w, play: g });
      console.log(size, opp, JSON.stringify(w), JSON.stringify(g));
    }
    if (P.errors.length) console.log('page errors:', P.errors.slice(0, 5).join(' | '));
  }
} finally { kill(); srv.close(); }
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
console.log('shots in', OUT);
process.exit(0);
