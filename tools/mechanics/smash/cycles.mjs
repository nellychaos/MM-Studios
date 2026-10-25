// Smash gait cycles driver: serves the repo, runs cycles.html in a throwaway headless Chrome, prints each loop clip's hips and racquet-hand
// travel over its cycle. node tools/mechanics/smash/cycles.mjs [--json out.json]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from '../cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), j = process.argv.indexOf('--json');
const srv = await serve(ROOT, {}), ch = await launch();
try {
  await ch.page.goto(srv.url + '/tools/mechanics/smash/cycles.html');
  let r = null; for (let i = 0; i < 100 && !r; i++) { r = await ch.page.eval('window.result || null'); if (!r) await new Promise(q => setTimeout(q, 300)); }
  if (!r) throw new Error('cycles.html did not finish: ' + ch.page.errors.join(' | '));
  if (j > 0) fs.writeFileSync(process.argv[j + 1], JSON.stringify(r, null, 1));
  for (const [k, v] of Object.entries(r)) { const { curveZ, ...rest } = v; console.log(k, JSON.stringify(rest)); }
} finally { ch.close(); srv.close(); setTimeout(() => process.exit(0), 50); }
