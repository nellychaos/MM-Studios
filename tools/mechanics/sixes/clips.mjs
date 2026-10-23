// Sixes clip bench driver: node tools/mechanics/sixes/clips.mjs [--json out.json]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from '../cdp.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), j = process.argv.indexOf('--json');
const srv = await serve(ROOT), ch = await launch();
try {
  await ch.page.goto(srv.url + '/tools/mechanics/sixes/clips.html');
  let r = null; for (let i = 0; i < 200 && !r; i++) { r = await ch.page.eval('window.result || null'); if (!r) await new Promise(q => setTimeout(q, 300)); }
  if (!r) throw new Error('clip bench did not finish: ' + ch.page.errors.join(' | '));
  if (j > 0) fs.writeFileSync(process.argv[j + 1], JSON.stringify(r, null, 1)); console.log(JSON.stringify(r, null, 1));
} finally { ch.close(); srv.close(); setTimeout(() => process.exit(process.exitCode || 0), 50); }
