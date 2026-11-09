// One heavy job at a time on this machine (REGRESSION.md): the gate, perf, the baselines and the nightly take ~/.mms-heavy.lock, so two
// of them from different sessions or worktrees never overlap (an overlap broke perf and the baselines and caused reruns). A job that
// finds the lock taken waits, and says who holds it; a lock whose process has ended is taken over. A job started under another one
// (perf or the baselines inside the gate) sees MMS_HEAVY_LOCK and does not wait for its own parent.
//   import { heavyLock } from './regress/lock.mjs'; const release = await heavyLock('perf');   (release() at the end; exit releases too)
//   --no-wait (the caller's argv): stop at once when the lock is taken. MMS_HEAVY_LOCK_FILE: another lock file (tests).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const LOCK = process.env.MMS_HEAVY_LOCK_FILE || path.join(os.homedir(), '.mms-heavy.lock');
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const read = () => { try { return JSON.parse(fs.readFileSync(LOCK, 'utf8')); } catch (e) { return null; } };

export async function heavyLock(job, { wait = !process.argv.includes('--no-wait'), pollMs = 10000 } = {}) {
  if (process.env.MMS_HEAVY_LOCK) return () => {}; // inside a job that holds it (the gate runs perf and the baselines)
  const me = { job, pid: process.pid, cwd: process.cwd(), started: new Date().toISOString() };
  const t0 = Date.now(); let told = 0;
  for (;;) {
    try { fs.writeFileSync(LOCK, JSON.stringify(me), { flag: 'wx' }); break; }
    catch (e) {
      if (e.code !== 'EEXIST') throw e;
      const h = read();
      if (h && !alive(h.pid)) { try { fs.rmSync(LOCK); } catch (e2) { /* another job took it over first */ } console.log(`  lock: ${h.job} (pid ${h.pid}) has ended without releasing ${LOCK}; taken over`); continue; }
      if (!h) { await new Promise(r => setTimeout(r, 200)); if (!read() && fs.existsSync(LOCK)) { try { fs.rmSync(LOCK); } catch (e2) { /* gone */ } } continue; } // half written, or unreadable
      if (!wait) { console.log(`\n${job} STOPPED: another heavy job holds ${LOCK}: ${h.job} (pid ${h.pid}, ${h.cwd}, since ${h.started}). Run again when it ends.`); process.exit(2); }
      if (Date.now() - told > 120000 || !told) { told = Date.now(); console.log(`  lock: waiting for ${h.job} (pid ${h.pid}, ${h.cwd}, since ${h.started}) to end; ${Math.round((Date.now() - t0) / 60000)} min so far`); }
      await new Promise(r => setTimeout(r, pollMs));
    }
  }
  process.env.MMS_HEAVY_LOCK = String(process.pid); // the steps this job starts inherit it
  const waited = Math.round((Date.now() - t0) / 1000); if (waited > 1) console.log(`  lock: ${job} waited ${waited} s for the lock`);
  let held = true; const release = () => { if (!held) return; held = false; const h = read(); if (h && h.pid === process.pid) { try { fs.rmSync(LOCK); } catch (e) { /* gone */ } } };
  process.on('exit', release); // a job killed by a signal leaves the file, and the next job takes it over (its pid has ended)
  return release;
}
