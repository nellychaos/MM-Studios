// Foot sliding against the stride clip: sample the foot bones through one loop with the body fixed, find the stance foot's backward
// speed (the speed the clip "runs" at, timeScale 1), then the slide at each game speed: |v - timeScale * vclip| on the planted foot.
// node --experimental-websocket kick/tools/foot-slide.mjs
import { serve, launch } from '../../tools/mechanics/cdp.mjs';
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(), sleep = ms => new Promise(r => setTimeout(r, ms));
await page.size(800, 600); await page.goto(srv.url + '/kick/index.html'); await sleep(2500);
const r = await page.eval(`(async () => { const THREE = await import('three'), { GLTFLoader } = await import('../golf/assets/vendor/three-0.170.0/examples/jsm/loaders/GLTFLoader.js'), { MeshoptDecoder } = await import('../core/vendor/meshopt_decoder.module.js');
  const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder); const B = '../golf/assets/scout/'; const [m, c] = await Promise.all([L.loadAsync(B + 'scout_lod1.glb'), L.loadAsync(B + 'scout_clips.mo.glb').catch(() => L.loadAsync(B + 'scout_clips.glb'))]);
  const sc = m.scene; sc.scale.setScalar(.94); sc.updateMatrixWorld(true); const bones = {}; sc.traverse(x => { if (x.isBone) bones[x.name] = x; }); const names = Object.keys(bones);
  const feet = names.filter(n => /foot|toe|ankle/i.test(n)); const cl = c.animations.find(a => a.name === 'stride'); const mx = new THREE.AnimationMixer(sc); const a = mx.clipAction(cl); a.play();
  const N = 240, dt = cl.duration / N, v = new THREE.Vector3(), out = {}; for (const f of feet) out[f] = [];
  for (let k = 0; k <= N; k++) { mx.setTime(k * dt); sc.updateMatrixWorld(true); for (const f of feet) { bones[f].getWorldPosition(v); out[f].push([v.x, v.y, v.z]); } }
  return { dur: cl.duration, feet, out, names: names.slice(0, 80) }; })()`);
const res = {}; for (const f of r.feet) { const P = r.out[f], dt = r.dur / (P.length - 1), ymin = Math.min(...P.map(p => p[1])); let s = 0, n = 0;
  for (let k = 1; k < P.length; k++) if (P[k][1] < ymin + .03) { s += (P[k][2] - P[k - 1][2]) / dt; n++; } const zs = P.map(p => p[2]), ys = P.map(p => p[1]); res[f] = { stance: n / (P.length - 1), vz: n ? s / n : null, zrange: Math.max(...zs) - Math.min(...zs), ymin, ymax: Math.max(...ys) }; }
console.log(JSON.stringify({ dur: r.dur, feet: r.feet, res }, null, 1));
await close(); process.exit(0);
