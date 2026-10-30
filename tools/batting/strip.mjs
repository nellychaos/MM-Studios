// Batting strip (BATTING.md): every frame of a flick, from before the swing to after the contact, from a fixed camera at square leg,
// on the lab's virtual clock (tools/batting/labpage.mjs). Each frame carries a label: page ms from the finger's onset, the sim tick,
// the stroke clip's time against its contact frame, and SIM HIT on the sim's contact frame. ffmpeg tiles them into one sheet and
// makes a slow-motion mp4 (5 frames a second).
// node tools/batting/strip.mjs --out dir [--bowler quick] [--helper Hints] [--fps 60] [--balls 2] [--want straight|cover|ondrive] [--skill median]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from '../mechanics/cdp.mjs';
import { CLOCK, LAB } from './labpage.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const OUT = path.resolve(opt('out', path.join(ROOT, 'tools/batting/out/strip'))), FPS = +opt('fps', 60), BALLS = +opt('balls', 2), WANT = new RegExp(opt('want', 'straight|cover|ondrive'));
const CAM = { id: 'bench', label: 'bench', eye: opt('eye', '4.6,8.7,1.3').split(',').map(Number), tgt: opt('tgt', '0.1,8.7,0.8').split(',').map(Number), fov: +opt('fov', 34) }; // --eye/--tgt: another fixed camera (a close fielder can stand in front of point) CAM.hitEye = CAM.eye; CAM.hitFov = CAM.fov; // point, level with the popping crease (a right-hander faces the off side)
const W = 844, H = 390, sleep = ms => new Promise(r => setTimeout(r, ms));
const LABEL = `(() => { let el = document.getElementById('lablbl'); if (!el) { el = document.createElement('div'); el.id = 'lablbl'; el.style.cssText = 'position:fixed;left:218px;top:34px;z-index:99999;font:bold 13px monospace;color:#fff;background:rgba(0,0,0,.6);padding:4px 8px;white-space:pre'; document.body.appendChild(el); }
  const L = window.__lab, cur = L.cur, S = window.__G.S, D = window.__batterDbg || {}, B = window.__batLab && window.__batLab(); if (!cur || !cur.plan) { el.textContent = ''; return null; }
  const t = cur.onset != null ? Math.round(L.F - cur.onset) : null, hit = S.hit && S.hit.tick === S.tick ? '  SIM HIT' : S.hit ? '  after hit' : '';
  el.textContent = (t == null ? 'waiting' : 'finger +' + t + ' ms') + '  tick ' + S.tick + (S.bat.swing ? '  swing on' : '') + hit + '\\n' + (D.clip || '') + ' ' + (D.time != null ? D.time.toFixed(3) : '') + (B && B.tc != null ? ' / contact ' + B.tc.toFixed(3) : '');
  return { tick: S.tick, hit: S.hit ? S.hit.tick : null, sw: !!S.bat.swing, onset: cur.onset, reg: cur.reg, F: L.F, phase: S.phase, rel: S.tick >= S.releaseTick }; })()`;

fs.mkdirSync(OUT, { recursive: true });
const srv = await serve(ROOT), ch = await launch();
try {
  await ch.page.size(W, H);
  await ch.page.send('Page.addScriptToEvaluateOnNewDocument', { source: CLOCK });
  await ch.page.goto(srv.url + `/sixes/prototype/index.html?nomenu&nohelp&touch&nopre&mute&scheme=react&venue=aussie`);
  for (let i = 0; i < 300 && !(await ch.page.eval('!!(window.__G && window.__G.S && window.__sceneReady && window.__sceneReady() && window.__batLab && window.__batLab())')); i++) await sleep(200);
  await ch.page.eval(`window.__vc.take(); window.__G.attract = false; window.__G.mode = "innings"; window.__CAM_OVERRIDE = ${JSON.stringify(CAM)}; true`);
  await ch.page.eval(LAB);
  await ch.page.eval(`window.__lab.config(${JSON.stringify({ fps: FPS, dig: FPS >= 120 ? 240 : 120, bowler: opt('bowler', 'quick'), helper: opt('helper', 'Hints'), skill: opt('skill', 'median'), seed: +opt('seed', 5) })}); window.__lab.run(1)`);
  let kept = 0, tries = 0;
  while (kept < BALLS && tries++ < 40) {
    const frames = []; let k0 = await ch.page.eval('window.__lab.recs.length'), lastHitIdx = null;
    for (let i = 0; i < 2000; i++) {
      await ch.page.eval('window.__lab.tick(), true'); const st = await ch.page.eval(LABEL);
      if ((await ch.page.eval('window.__lab.recs.length')) > k0) break; // the ball is over
      if (!st || !st.rel) continue;
      if (st.onset != null && st.F > st.onset - 140 && (lastHitIdx == null || frames.length <= lastHitIdx + 8)) { const f = path.join(OUT, `f_${String(frames.length).padStart(3, '0')}.png`); await ch.page.shot(f); frames.push({ f, ...st }); if (st.hit != null && lastHitIdx == null) lastHitIdx = frames.length - 1; }
    }
    const rec = await ch.page.eval(`(r => r && { shot: r.shot, contact: r.contact, gram: r.sw && r.sw.gram, err: r.timingErrMs, slow: r.rows.some(x => x[3] < 0.99 && x[6] == null) })(window.__lab.recs[window.__lab.recs.length - 1])`);
    const ok = rec && lastHitIdx != null && (argv.includes('--slow') ? rec.slow : !rec.slow) && WANT.test(rec.gram || '') && (!opt('late') || rec.err > +opt('late'));
    process.stderr.write(`ball: ${JSON.stringify(rec)} frames ${frames.length} ${ok ? 'kept' : 'skipped'}\n`);
    if (ok) { const tag = `${opt('bowler', 'quick')}_${rec.gram}_${kept}`, n = frames.length, cols = Math.min(6, n), rows = Math.ceil(n / cols);
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '5', '-i', path.join(OUT, 'f_%03d.png'), '-vf', `crop=420:330:212:30,tile=${cols}x${rows}:padding=4:color=white`, '-frames:v', '1', path.join(OUT, `sheet_${tag}.png`)]);
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '5', '-i', path.join(OUT, 'f_%03d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-vf', 'scale=844:-2', path.join(OUT, `slow_${tag}.mp4`)]);
      fs.writeFileSync(path.join(OUT, `frames_${tag}.json`), JSON.stringify({ rec, frames: frames.map(({ f, ...x }) => x) }, null, 1)); kept++; }
    for (const fr of frames) fs.rmSync(fr.f, { force: true });
  }
  console.log(`kept ${kept} balls in ${OUT}; page errors ${ch.page.errors.length}`);
} finally { ch.close(); srv.close(); setTimeout(() => process.exit(0), 50); }
