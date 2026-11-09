// node core/consistency-test.js: the shared surfaces stay shared (CONSISTENCY.md at the repo root). No browser: it reads the source.
// Locks that both games build the result, the pause, How to play and the settings with the core parts, use the core words for the
// same things, and that the menu copy keeps the copy rules. tools/consistency_ui.test.mjs checks the same surfaces in a browser.
const fs = require('fs'), path = require('path');
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };

const UI = R('core/mm-studios-ui.js'), SMASH = R('smash/game.js'), SIXES = R('sixes/prototype/src/ui/menu.js'), BUNDLE = R('sixes/prototype/app3d.bundle.js'), SWING = R('golf-v3/ui/ui.js');

// ---- the core parts exist and are exported ----
const exported = (UI.match(/root\.MMStudiosUI = \{([\s\S]*?)\};/) || [])[1] || '';
for (const k of ['WORDS', 'resultCard', 'result', 'pause', 'howto', 'settings', 'title', 'board', 'tabbar', 'share'])
  ok(new RegExp(`\\b${k}\\b`).test(exported), `core exports MMStudiosUI.${k}`);
ok(/function result\(mount, o\)[\s\S]*?resultCard\(mount,/.test(UI), 'the daily result is built on the core result card');
for (const [part, mark] of [['resultCard', 'data-core="result"'], ['pause', "dataset.core = 'pause'"], ['howto', 'data-core="howto"'], ['settings', 'data-core="settings"']])
  ok(UI.includes(mark), `core ${part} marks its root (${mark}), so the browser test can find it`);

// ---- the words: one word for one thing ----
const W = (() => { const m = UI.match(/const WORDS = (\{[\s\S]*?\});/); return m ? Function(`return ${m[1]}`)() : {}; })();
const WANT = { play: 'Play', again: 'Play again', share: 'Share', boards: 'Boards', practice: 'Practice', stats: 'Stats', settings: 'Settings', howto: 'How to play',
  paused: 'Paused', resume: 'Resume', leave: 'Leave', leaveSure: 'Tap again to leave', menu: 'Menu', feedback: 'Send feedback', helper: 'Assist' };
for (const [k, v] of Object.entries(WANT)) ok(W[k] === v, `WORDS.${k} is "${v}" (${JSON.stringify(W[k])})`);

// ---- both games use the core parts for the shared surfaces ----
const uses = (src, name, obj) => ok(new RegExp(`\\b${obj}\\.${name}\\(`).test(src), `${obj === 'UI' ? 'Smash' : 'Sixes'} uses the core ${name}()`);
for (const n of ['title', 'result', 'resultCard', 'pause', 'howto', 'settings', 'board', 'tabbar']) { uses(SMASH, n, 'UI'); uses(SIXES, n, 'MUI'); }
// Scout Swing (core/GAME-CONTRACT.md): the title, both result cards, the settings, the board and the tab bar are the core ones. Its pause
// keeps Restart and Re-tee and its How to play keeps the golf cards, so those two are not locked here yet
for (const n of ['title', 'result', 'resultCard', 'settings', 'board', 'tabbar', 'pause', 'howto']) ok(new RegExp(`\\bUI\\.${n}\\(`).test(SWING), `Swing uses the core ${n}()`);
ok(!/UI\.sheet\(\{\s*title:\s*'Paused'/.test(SWING) && /UI\.pause\(\{[\s\S]{0,300}?extra: \{ label: md === 'practice' \? 'Re-tee' : 'Restart'/.test(SWING), 'Swing pauses on the core sheet, with Restart or Re-tee as its one extra action');
ok(!/UI\.appbar\(\{ title: 'How to play'/.test(SWING) && /'Strike pad'/.test(SWING) && /'Tempo'/.test(SWING) && /'Green read'/.test(SWING), 'Swing How to play is the core screen, with the swing, strike pad, tempo, putt and green read cards');
ok(/o\.extra \? qb\(o\.extra\.label/.test(UI), 'the core pause takes one extra action of the game\'s own');
ok(/TABS = \[\{ id: 'title', label: 'Today'[^\]]*id: 'practice', label: 'Practice'[^\]]*id: 'board', label: 'Boards'[^\]]*id: 'you', label: 'You'/.test(SWING), 'the Swing tab bar is Today, Practice, Boards, You');
ok(!/window\.SSPB|ui\/pb\.js/.test(SWING) && /MMStudiosBests\.create\(\{ game: 'swing' \}\)/.test(SWING), 'Swing keeps its personal bests in the core module');
for (const n of ['resultCard', 'pause', 'howto', 'settings']) ok(new RegExp(`\\.${n}\\(`).test(BUNDLE), `the Sixes bundle is rebuilt with the core ${n}() (run the esbuild line in sixes/prototype/build.sh)`);

// ---- no game builds its own copy of a shared surface ----
const own = [
  [/UI\.sheet\(\{\s*title:\s*'Paused'/, 'its own pause sheet'], [/class="mms-x" data-home[\s\S]{0,400}?class="mms-res__h"[\s\S]{0,400}?Play again/, 'its own match result card'],
  [/appbar\('How to bat'|title: 'How to play', onBack/, 'its own How to play header'], [/'<p class="mms-sect">Access<\/p>'/, 'its own Access rows'],
  [/mms-res__hd/, 'its own result card header (every result, the tour, the weekly event and the drill, is the core resultCard)']];
for (const [re, what] of own) { ok(!re.test(SMASH), `Smash does not build ${what}`); ok(!re.test(SIXES), `Sixes does not build ${what}`); }
// where a tour stop or a weekly event stands goes in the card's status slot (under the score), the same place in both games
ok(/function showTourResult[\s\S]{0,1600}?UI\.resultCard\([\s\S]{0,600}?status:/.test(SMASH) && /function showEventResult[\s\S]{0,1600}?UI\.resultCard\([\s\S]{0,600}?status:/.test(SMASH), 'Smash tour and event results put the stop or the week in the core status slot');
ok(/function progParts\(/.test(SIXES) && /MUI\.resultCard\([\s\S]{0,400}?status: P\.status, earned: P\.earned/.test(SIXES) && !/progCard\(\)/.test(SIXES), 'Sixes series and event results put the stop or the week in the core status slot, the awards under the buttons');
ok(/o\.status/.test(UI) && /data-status/.test(UI), 'the core result card has the status slot');

// ---- the old words for shared things are gone from both games ----
const OLD = ['How to bat', 'Leave the court', 'Walk back to the pavilion', 'Pad up again', 'Go again', "cta: 'Bat'", '>Bat</button>', '} helper`', 'Copied. Paste it into your feedback.', '>Again<', 'Board</button>'];
for (const w of OLD) ok(!SMASH.includes(w) && !SIXES.includes(w) && !UI.includes(w), `no game says "${w}" for a shared thing`);
// Smash adds ", first daily" when a new player's daily played at Coach because the guided match was not done (game.js firstDaily, Nelson 2026-10-30)
ok(/metaRight: `\$\{UI\.assistText\(r\.helper\)\}(\$\{r\.firstDaily \? ', first daily' : ''\})?`/.test(SMASH) && /metaRight: MUI\.assistText\(state\.helper\)/.test(SIXES), 'the daily result meta reads "Assist: <setting>" in both games (Smash: and ", first daily" for a first daily)');
// one word for one meaning (Nelson 2026-11-09): "Assist" is the setting in every game, "Level" only the player level ("Level 7")
{ const strs = src => { const out = []; const re = /(['"`])((?:\\.|(?!\1)[^\\\n])*?)\1/g; let m; while ((m = re.exec(src.replace(/(^|\s)\/\/.*$/gm, '')))) out.push(m[2]); return out; };
  const SWINGG = R('golf-v3/game.js'), HUB = R('index.html'), STATS = R('smash/stats.js');
  const bad = [['core UI', UI], ['Smash', SMASH], ['Smash stats', STATS], ['Sixes', SIXES], ['Swing', SWING], ['Swing game', SWINGG], ['hub', HUB]].flatMap(([n, src]) => strs(src)
    .filter(t => /\b(Level for the daily|level for the daily)\b|\$\{n\} level|>Level<|(Beginner|Amateur|Pro|Elite) level\b|levelText\(/.test(t)).map(t => `${n}: ${t.slice(0, 60)}`));
  ok(!bad.length, 'no player copy uses "level" for the assist' + (bad.length ? ': ' + bad.slice(0, 4).join(' | ') : ''));
  ok(/assistText = h => \{[^}]*`Assist: \$\{n\}`/.test(UI) && /DOT \+ 'Assist: ' \+ levelName\(r\.helper\)/.test(R('core/games.js')), 'results, the share line and the meta say "Assist: Amateur"'); }
// the assist levels (docs/systems-design.md 1.1 and 1.2): Beginner, Amateur, Pro, Elite on every screen, one board with two chips
const Games = require('./games.js');
ok(['Coach', 'Hints', 'Light', 'Off'].map(Games.levelName).join() === 'Beginner,Amateur,Pro,Elite' && ['beginner', 'amateur', 'pro', 'elite'].map(Games.levelName).join() === 'Beginner,Amateur,Pro,Elite', 'the stored helper ids (and the new ids) show as Beginner, Amateur, Pro, Elite');
ok(Games.BOARD_CHIPS.map(c => c.label).join() === 'Everyone,Pro and Elite' && /aria-label="Who to rank"/.test(UI) && !/d\.label \+ ' board'/.test(UI), 'the core board has the chips Everyone and Pro and Elite, not the division tabs');
ok(/levelBadge\(r\.level\)/.test(UI), 'each board row shows its level badge');
for (const [n, src] of [['Smash', SMASH], ['Sixes', SIXES]]) ok(!/'Coach'\s*,\s*'Big|title: 'Helper'|>Helper<|Helper<br>|'Assisted board'|'Pro board'|Light or Off|helper Off/.test(src), `${n} shows no old level or board names`);

// ---- copy rules on the menu copy (CLAUDE.md): no em or en dashes, no emojis, no exclamation marks, "MM Studios" ----
const strings = src => { const out = []; const re = /(['"`])((?:\\.|(?!\1)[^\\\n])*?)\1/g; let m; while ((m = re.exec(src))) out.push(m[2]); return out; };
for (const [name, src] of [['core UI', UI], ['Smash game.js', SMASH], ['Sixes menu.js', SIXES], ['Swing ui.js', SWING]]) {
  ok(!/[\u2013\u2014]|&[mn]dash;/.test(src), `${name}: no em or en dashes`);
  ok(!/\p{Extended_Pictographic}/u.test(src), `${name}: no emojis`);
  const bangs = strings(src).filter(s => /[a-z]![\s<`'"]|[a-z]!$/i.test(s) && !/!==?|!\w/.test(s.replace(/[a-z]!([\s<`'"]|$)/gi, '')));
  ok(!bangs.length, `${name}: no exclamation marks in the copy${bangs.length ? ': ' + bangs.slice(0, 3).join(' | ') : ''}`);
  ok(!/Magic Markets|MMStudios'|'MM studios|Mm Studios/.test(strings(src).join('\n')), `${name}: the label is "MM Studios"`);
}
ok(UI.includes('Published by MM Studios'), 'the publisher line says "Published by MM Studios"');

console.log(`\n${pass} passed, ${fail} failed (shared surfaces)`);
process.exit(fail ? 1 : 0);
