#!/bin/sh
# Needs three@0.169 + esbuild in a node_modules on NODE_PATH (e.g. npm i three@0.169.0 esbuild@0.24 in /tmp/pp)
set -e
export NODE_PATH=${NODE_PATH:-/tmp/pp/node_modules}
npx esbuild src/app3d.js --bundle --define:process.env.ARMDBG=undefined --format=iife --minify --outfile=app3d.bundle.js
npx esbuild src/fielder_sheet.js --bundle --define:process.env.ARMDBG=undefined --format=iife --minify --outfile=fielder_sheet.bundle.js --log-level=warning
npx esbuild src/audio.js --bundle --define:process.env.ARMDBG=undefined --format=iife --global-name=ScoutAudio --outfile=assets/audio.bundle.js --log-level=warning
npx esbuild src/anim_smooth.qa.js --bundle --define:process.env.ARMDBG=undefined --platform=node --outfile=/tmp/anim_smooth.qa.cjs --log-level=warning && node /tmp/anim_smooth.qa.cjs
for t in anim conventions; do npx esbuild src/$t.test.js --bundle --define:process.env.ARMDBG=undefined --platform=node --outfile=/tmp/$t.test.cjs --log-level=warning; node /tmp/$t.test.cjs; done
npx esbuild src/gltf_bones.test.js --bundle --define:process.env.ARMDBG=undefined --platform=node --format=esm --outfile=/tmp/gltf_bones.test.mjs --log-level=warning && node /tmp/gltf_bones.test.mjs
npx esbuild src/cast_sheet.js --bundle --define:process.env.ARMDBG=undefined --format=iife --minify --outfile=cast_sheet.bundle.js --log-level=warning
npx esbuild src/model_sheet.js --bundle --define:process.env.ARMDBG=undefined --format=iife --minify --outfile=model_sheet.bundle.js --log-level=warning
npx esbuild src/pose_probe.qa.js --bundle --define:process.env.ARMDBG=undefined --platform=node --outfile=/tmp/pose_probe.cjs --log-level=warning && { node /tmp/pose_probe.cjs > /tmp/pose_probe_$$.log || { tail -20 /tmp/pose_probe_$$.log; echo 'FAIL pose probe'; exit 1; }; } && tail -1 /tmp/pose_probe_$$.log
npx esbuild src/tutorial.test.js --bundle --define:process.env.ARMDBG=undefined --platform=node --outfile=/tmp/tutorial.test.cjs --log-level=warning && { node /tmp/tutorial.test.cjs > /tmp/tut_test_$$.log || { grep -vE '^ok ' /tmp/tut_test_$$.log; echo 'FAIL tutorial test'; exit 1; }; } && tail -1 /tmp/tut_test_$$.log # v26.1: a tutorial failure now stops the build (was: last line printed only)
npx esbuild src/arms.qa.js --bundle --define:process.env.ARMDBG=undefined --platform=node --outfile=/tmp/arms.qa.cjs --log-level=warning && N=200 OUT=/tmp/arms_build.json node /tmp/arms.qa.cjs | head -1 && node -e "const r=require('/tmp/arms_build.json'),f=r.flags,hard=['elbowBackward','elbowInward','elbowOverflex','forearmTwist'].reduce((a,k)=>a+f[k],0);if(hard>0||r.total>175||f.batThroughBody>6){console.log('FAIL arms QA: hard flags',hard,'total',r.total,'(limit 175 / 200 balls, bat-through-body <= 6)');process.exit(1)}console.log('PASS arms QA: total',r.total,'<= 175 per 200 balls, 0 joint-limit flags')"
NODE_PATH=$NODE_PATH npx esbuild src/tutorial_noisy.qa.js --bundle --define:process.env.ARMDBG=undefined --platform=node --outfile=/tmp/tut_noisy.cjs --log-level=warning && node /tmp/tut_noisy.cjs beginner 40 | head -1
node -e "const r=require('./shots/tutorial/noisy_beginner.json');const bad=r.filter(x=>x.mastered<90);console.log(bad.length?'FAIL beginner mastery <90%: '+bad.map(x=>x.lesson+' '+x.mastered).join(', '):'PASS beginner: every lesson mastered by >=90% of noisy players');process.exit(bad.length?1:0)"
(cd .. && node qa_tiers.js --rollup --n 2000) | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const m=s.match(/beginner +RPB ([\\d.]+).*?out% ([\\d.]+)/);const lr=(s.match(/let-offs[^\n]*/)||['no let-off line'])[0],real=/hit the stumps but not out: 0 · unrealistic result text: 0/.test(s);const ok=m&&+m[2]<1&&+m[1]>=1.5&&real;console.log((ok?'PASS':'FAIL')+' beginner tier @2000: RPB '+(m&&m[1])+' out% '+(m&&m[2])+' (need out<1, RPB>=1.5: runs only from calls since v31, DIFFICULTY.md) · '+lr);process.exit(ok?0:1)})"
node test.js
# v26 shot execution: every stroke in the footwork x drag table, played start to finish by a noisy human (keys + drag + real sim), per tier
node qa_exec.js --json | tail -1; node qa_exec.js >/dev/null || exit 1
# v25 field settings: 11 players, T20 circle limits, Law 28.4 leg side, no overlaps, inside/outside counts, 30-yard circle shape (field.qa.cjs; map: fieldmap.html)
node field.qa.cjs | tail -1; node field.qa.cjs >/dev/null || exit 1
# v25 result card: bowler figures = batting card (runs, balls, overs); last ball never double counted
npx esbuild src/ui/innings.test.js --bundle --platform=node --outfile=/tmp/innings.test.cjs --log-level=warning && node /tmp/innings.test.cjs > /tmp/innings_$$.log || { cat /tmp/innings_$$.log; exit 1; }; tail -1 /tmp/innings_$$.log
node qa_running.cjs > /tmp/qa_running_$$.log || { cat /tmp/qa_running_$$.log; exit 1; }; tail -1 /tmp/qa_running_$$.log # v24 sweep: running-between-wickets fuzz (stuck runners, run counts, run-outs, re-call after "no")
# v26.3 overthrows + backing up (2000 balls per tier): <=3% of throws at the stumps, mean extra <=1.5, overthrow fours <=0.2% of balls, every throw backed up, shies only on a run-out chance
node overthrow.qa.cjs > /tmp/overthrow_qa_$$.log || { cat /tmp/overthrow_qa_$$.log; exit 1; }; tail -1 /tmp/overthrow_qa_$$.log
# share build regression: leaving the Nets tutorial (pause-menu quit, Back to Nets, finished stage) fully resets; a new innings plays
PORT=$((20000 + $$ % 20000)); python3 -m http.server $PORT >/dev/null 2>&1 & SRV=$!; sleep 1
URL=http://localhost:$PORT/index.html node tut_exit.qa.cjs; R=$?
# v26.1 part e: longest commentary / coach tip / tutorial text at 390x844, 375x667, 844x390 never intersects the Footwork pad, NEXT/RUN/BACK, pause or the drag area
# v24 sweep regression: screen transitions (leaks, stuck overlays, tab hide, phone Back, end card), no pop-in on the first ball per venue, touch wording + gestures
URL=http://localhost:$PORT/index.html PARTS=${SWEEP_PARTS:-abde} node sweep.qa.cjs > /tmp/sweep_$$.log 2>&1; R2=$?; grep -vE '^PASS c[0-9]' /tmp/sweep_$$.log
kill $SRV; [ $R -eq 0 ] && [ $R2 -eq 0 ] || exit 1
