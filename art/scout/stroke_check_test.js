// node art/scout/stroke_check_test.js: no paw and no bat or racquet inside Scout's body, on any frame of any stroke.
// The measure needs Blender, so art/scout/scripts/stroke_check.py runs it on every frame and writes
// renders/stroke_check.json with the sha1 of scout_anims.json; this test reads that file. It fails on a bad frame in
// a stroke clip that stroke_check_allow.json does not list (the frames still to fix), on a listed frame that is clean
// now, on a stroke clip that was not checked, and on a result from an older build (run stroke_check.py again after
// every build: /Applications/Blender.app/Contents/MacOS/Blender -b --python art/scout/scripts/stroke_check.py).
// Same PASS/FAIL style as core/conformance.js.
const path = require('path'), fs = require('fs'), crypto = require('crypto');
const ART = __dirname;
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + msg); };

const animsRaw = fs.readFileSync(path.join(ART, 'scout_anims.json'));
const clips = JSON.parse(animsRaw).clips;
const resPath = path.join(ART, 'renders', 'stroke_check.json');
ok(fs.existsSync(resPath), 'renders/stroke_check.json exists');
const res = fs.existsSync(resPath) ? JSON.parse(fs.readFileSync(resPath)) : { clips: {} };
ok(res.anims_sha1 === crypto.createHash('sha1').update(animsRaw).digest('hex'), 'the check ran on this build of scout_anims.json');
ok(!res.rebaked, 'the check ran on the saved build, not on clips baked in memory');

// the strokes: every clip with a bat or racquet contact, the leave, and the batting guard clips the game blends
// into and out of the strokes
const GUARD = ['bat_stance', 'take_guard', 'watch_through', 'call_no', 'call_no_guard', 'leave'];
const strokes = Object.keys(clips).filter(n => (['bat', 'racquet'].includes(clips[n].prop) && clips[n].contact != null) || GUARD.includes(n)).sort();
ok(strokes.length >= 28, strokes.length + ' stroke clips (22 with a contact and the 6 guard clips)');
// stroke_check_allow.json lists the frames still to fix: a ratchet. Any other bad frame fails, and so does a listed
// frame that is now clean (take it off the list), so the list only shrinks. The goal is an empty list.
const allowPath = path.join(ART, 'stroke_check_allow.json');
const allow = fs.existsSync(allowPath) ? JSON.parse(fs.readFileSync(allowPath)).clips : {};
let known = 0;
for (const n of strokes) {
  const r = res.clips[n];
  if (!r) { ok(false, n + ': not checked'); continue; }
  ok(r.frames === clips[n].frames, n + ': every frame checked (' + r.frames + ')');
  const bad = [...new Set([...r.paw_frames, ...r.prop_frames])].sort((a, b) => a - b), ok_ = new Set(allow[n] || []);
  const extra = bad.filter(f => !ok_.has(f)), fixed = [...ok_].filter(f => !bad.includes(f));
  ok(!extra.length, n + ': no paw inside the torso and no ' + r.prop + ' inside the body' + (extra.length ? ' (new frames ' + extra.join(',') + '; paws ' + r.paw_frames.join(',') + ', ' + r.prop + ' ' + r.prop_frames.join(',') + ')' : '') + (ok_.size ? ' outside the ' + ok_.size + ' listed frames' : ''));
  ok(!fixed.length, n + ': the list of frames to fix is current' + (fixed.length ? ' (frames ' + fixed.join(',') + ' are clean now: remove them from stroke_check_allow.json)' : ''));
  known += bad.length - extra.length;
}
for (const n of Object.keys(allow)) ok(strokes.includes(n), n + ' in stroke_check_allow.json is a stroke clip');
console.log(known + ' listed stroke frames still to fix (stroke_check_allow.json)');
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
