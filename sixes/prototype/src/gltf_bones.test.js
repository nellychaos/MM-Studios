import fs from 'fs';
import path from 'path';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
const ROOT = process.env.SCOUT_ROOT || path.resolve('assets/models');
const NEED = ['root','hips','spine','chest','neck','head','headTop','earL0','earL1','earL2','earL3','earR0','earR1','earR2','earR3','shoulderL','upperArmL','lowerArmL','handL','handEndL','shoulderR','upperArmR','lowerArmR','handR','handEndR','thighL','shinL','footL','toeL','thighR','shinR','footR','toeR'];
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
async function check(file, label) {
  const buf = fs.readFileSync(file);
  const gltf = await new Promise((res, rej) => new GLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', res, rej));
  const bones = {};
  gltf.scene.traverse(o => { if (o.isBone) bones[o.name] = o; });
  ok(NEED.every(n => bones[n]), `${label}: all ${NEED.length} bones present`);
  const missing = NEED.filter(n => !bones[n]);
  if (missing.length) console.log('  missing', missing.join(','));
  let eyes = 0; gltf.scene.traverse(o => { if (/eye/i.test(o.name)) eyes++; });
  ok(eyes >= 1, `${label}: has eye mesh(es) (${eyes})`);
  console.log(`  ${label} bones=${Object.keys(bones).length} eyes=${eyes}`);
}
await check(path.join(ROOT, 'scout.glb'), 'scout.glb');
await check(path.join(ROOT, 'fielder.glb'), 'fielder.glb');
process.exit(fails ? 1 : 0);
