// Scout Swing v4 front end and round UI: title, modes, course picker, practice, club bag, settings, pause,
// onboarding, HUD extras and the end-of-round screen. Presentation only; the sim, rules and the harness submit stay in game.js.
import * as SC from './scorecard.js'; // the printed scorecard (game.js's card between holes uses it too)
import { pickGhost } from './ghost.js'; // play a ghost in the Daily: the picker and the match chip (ui/ghost.js)
import * as SCARD from './sharecard.js'; import * as HP from './hole-preview.js'; // the PNG share card and the tee mini-map with the elevation badge (sprint track 2)
import * as SOC from './social.js'; // Beat my score links, the vs chip, the career and the next-round loop (ui/social.js on career.js)
const $ = id => document.getElementById(id), G = window.V3, A = G.api, SIM = window.GolfSim, AU = window.GolfAudio || { settings: () => ({}), set() {}, music() {} };
const ls = localStorage, el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
// the assist levels (rules.js LEVELS): the name, then what each does, then the help in the shot (Beginner and Amateur)
const LV = window.GolfRules.LEVELS, LV_NOTE = { beginner: ['Every aid. Draws a near miss to your line and steadies your putts.', 'Helps the shot'],
  intermediate: ['Aim ring and distance ring. A little help with aim and putts.', 'Helps the shot'], advanced: ['Aim ring only. No help with the shot.', ''], elite: ['No aids.', ''] };
const COURSES = [
  { id: 'scout', name: 'Longwater', sub: 'Autumn parkland', col: ['#D27434', '#6C9446'] },
  { id: 'saltmarsh', name: 'Saltmarsh', sub: 'Coastal links', col: ['#6E9BB0', '#B3A766'] },
  { id: 'heron', name: 'Heron Pines', sub: 'Heathland', col: ['#9C5BA8', '#5E7A3A'] },
  { id: 'alpine', name: 'Arvenwald Golf Club', sub: 'Alpine valley', col: ['#3E5FC8', '#6FA04A'] },
  { id: 'augusta_front', name: 'Augusta National · Front 9', sub: 'Georgia parkland, holes 1-9', col: ['#00563B', '#F2C230'], group: 'augusta' },
  { id: 'augusta', name: 'Augusta National · Back 9', sub: 'Georgia parkland, holes 10-18', col: ['#00563B', '#E8A0BF'], group: 'augusta', start: 10 },
  { id: 'lakes_front', name: 'The Lakes · Front 9', sub: 'Sydney sandbelt, holes 1-9', col: ['#2A7A7A', '#F0E2B4'], group: 'lakes' },
  { id: 'lakes', name: 'The Lakes · Back 9', sub: 'Sydney wetlands, holes 10-18', col: ['#2A7A7A', '#E4D2A0'], group: 'lakes', start: 10 },
  { id: 'pebble_front', name: 'Pebble Beach · Front 9', sub: 'Monterey cliffs, holes 1-9', col: ['#1E5E7E', '#E8DEC2'], group: 'pebble' },
  { id: 'pebble', name: 'Pebble Beach · Back 9', sub: 'Carmel Bay, holes 10-18', col: ['#1E5E7E', '#7CAE4E'], group: 'pebble', start: 10 }];
// the real 18-hole courses (Nelson 2026-12-02): one card each in Free play with Front 9, Back 9 and Full 18 (holes 1-9 then 10-18 in one round,
// par 72, Out / In / Total on the card). ?mode=augusta18 / lakes18 / pebble18 opens a Full 18 straight away
const GROUPS = [
  { id: 'augusta', name: 'Augusta National', sub: 'Georgia parkland', col: ['#00563B', '#F2C230'], front: 'augusta_front', back: 'augusta' },
  { id: 'lakes', name: 'The Lakes', sub: 'Sydney sandbelt and wetlands', col: ['#2A7A7A', '#F0E2B4'], front: 'lakes_front', back: 'lakes' },
  { id: 'pebble', name: 'Pebble Beach Golf Links', sub: 'Monterey Peninsula, on the Pacific', col: ['#1E5E7E', '#E8DEC2'], front: 'pebble_front', back: 'pebble' }];   // v11: ?mode=pebble18
// Amen Corner: Augusta's 11th, 12th and 13th (au2 White Dogwood, au3 Golden Bell, au4 Azalea; par 4-3-5 = 12) as a 3-hole challenge.
// ?mode=amen opens it; the share ends with that link so a friend plays the same three holes
const AMEN = { ids: ['au2', 'au3', 'au4'], label: 'Amen Corner', start: 11 };
const swingUrl = q => location.origin + location.pathname + '?mode=' + q;
const amenRound = () => round('course', AMEN.ids, null, { label: AMEN.label, start: AMEN.start, link: swingUrl('amen') });
// a part of a grouped course: 'front', 'back' or 'full'
function groupRound(g, part) { const f = holesOf(g.front).map(h => h.id), b = holesOf(g.back).map(h => h.id);
  if (part === 'front') return round('course', f, null, { label: `${g.name}${DOT}Front 9`, start: 1 });
  if (part === 'back') return round('course', b, null, { label: `${g.name}${DOT}Back 9`, start: 10 });
  return round('course', f.concat(b), null, { label: `${g.name}${DOT}Full 18`, start: 1, link: swingUrl(g.id + '18') }); }
const RAR = { common: '#B9BEC6', rare: '#5FA8FF', epic: '#B57CFF', legendary: '#F4C04A' };
// personal bests (core/mm-studios-bests.js): one best per hole and pin, keyed to the hole's layout (its holes.js spec without the name
// and note, plus the green version), so a redesigned hole starts fresh and a renamed one keeps its best. Range bests are kept apart.
// Strokes, coloured against par the family way (orange under, cream level, quiet over).
const PB = (() => { const B = window.MMStudiosBests.create({ game: 'swing' }), HO = window.GolfHoles;
  const split = id => { const t = String(id), at = t.indexOf('@'); return at < 0 ? [t, ''] : [t.slice(0, at), t.slice(at + 1)]; };
  const spec = b => ({ hole: HO.SPECS.find(x => x.id === b) || null, greens: HO.GREENS || '' });
  const key = id => { const [b, pin] = split(id); return [b + (pin ? '#' + pin : ''), spec(b)]; };
  const roundKey = ids => ['course:' + ids.join(','), ids.map(id => spec(split(id)[0]))];
  const v = r => (r ? r.v : null), st = r => (r.status === 'best' ? 'pb' : r.status);
  // once: the bests from the old Swing store (ss.pb.v1, the same layout rule) move to the core store, so testers keep them
  try { const old = JSON.parse(ls.getItem('ss.pb.v1') || 'null'); if (old && !ls.getItem('mms.bests.swing.moved')) {
    const fnv = t => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); };
    const oldFp = id => { const [b, pin] = split(id), x = HO.SPECS.find(y => y.id === b); if (!x) return id; const f = b + '@' + fnv(JSON.stringify(x, (k, w) => k === 'name' || k === 'note' || /_$/.test(k) ? undefined : w) + (HO.GREENS || '')); return pin ? f + '#' + pin : f; };
    for (const x of HO.SPECS) for (const id of [x.id].concat((HO.PIN_KEYS || []).map(k => x.id + '@' + k))) { const r = old[oldFp(id)]; if (!r) continue;
      if (r.b != null) B.record(...key(id), r.b, { lower: true }); if (r.p != null) B.record(...key(id), r.p, { lower: true, practice: true }); }
    for (const c of [...new Set(HO.SPECS.map(x => x.course))]) { const ids = HO.SPECS.filter(x => x.course === c).map(x => x.id), t = old['course:' + ids.map(oldFp).join(',')]; if (t != null) B.record(...roundKey(ids), t, { lower: true }); }
    ls.setItem('mms.bests.swing.moved', '1'); } } catch (e) { /* the old bests stay in ss.pb.v1 */ }
  return { hole(id, strokes, mode) { return strokes > 0 ? st(B.record(...key(id), strokes, { lower: true, practice: mode === 'practice' })) : ''; },
    best: id => v(B.best(...key(id))), range: id => v(B.best(...key(id), { practice: true })),
    round(ids, total) { return st(B.record(...roundKey(ids), total, { lower: true })); }, roundBest: ids => v(B.best(...roundKey(ids))) }; })();
const pbCls = (b, par) => b < par ? 'u' : b === par ? 'e' : 'o';
const fmtR = d => d === 0 ? 'E' : d > 0 ? '+' + d : String(d), pbCell = (b, par) => b == null ? '<i class="ss-pbc">\u00b7</i>' : `<i class="ss-pbc ss-pb--${pbCls(b, par)}">${b}</i>`;
const sumBest = hs => { let t = 0, n = 0; for (const h of hs) { const b = PB.best(h.id); if (b != null) { t += b; n++; } } return { t, n }; };
const holesOf = c => A.holeIds().filter(h => h.course === c);
// the club sets are earned equipment (REWARDS.md, Nelson 2026-11-03): the rewards inventory decides what is owned and what is in the bag.
// With no rewards module (an old build) the device list stays as it was
const RWS = () => window.MMStudiosRewards && MMStudiosRewards.shared(), setItem = id => 'swing.clubs.' + id, RW_ITEM = id => window.MMStudiosRewards && MMStudiosRewards.item(id);
const bagSet = () => { const R = RWS(); return R ? SIM.setOf((RW_ITEM(R.equipped('swing', 'clubs')) || {}).equip || G.set) : G.set; }, bagName = () => (SIM.SETS[bagSet()] || SIM.SETS.starter).name;
const owned = id => (RWS() ? RWS().owns(setItem(id)) : id === 'starter' || ls.getItem('ss.unlockAll') === '1' || (JSON.parse(ls.getItem('ss.owned') || '[]')).includes(id));

// ---------- the family menus (core/MENUS-REDESIGN.md "Matchday"): core/mm-studios-ui.js + core/brand/mm-studios.css ----------
// Title = logo top left, the daily as a lower third (kicker, serif headline, streak cell, icon facts, one orange button) and a tab bar:
// Today, Practice, Boards, You (core/GAME-CONTRACT.md). The bag is a row in Practice and You. Sub-screens are sheets over the live course.
// Pause is the core sheet. Boards, clubs, leagues and challenges are the core ones (MMStudiosUI.board, settings, acceptLinks, SOCIAL.md).
const UI = window.MMStudiosUI, MM = window.MMStudios, MMG = window.MMStudiosGames, DOT = ' · ', qs = new URLSearchParams(location.search);
// the Swing wordmark, drawn the same way as Smash and Sixes: Scout in orange, Instrument Serif outlined in cream
const SS_LOGO = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="785" height="462" viewBox="0 0 785 462" role="img" aria-label="Scout Swing"><title>Scout Swing</title><g transform="translate(79.2 79.2)"><path fill="%23FF5408" transform="translate(-115.80 -29.54) scale(0.36644)" d="M630.0,909.5C620.2,909.7 595.5,910.2 585.0,909.5C574.5,908.8 571.5,906.9 567.0,905.4C562.5,903.9 560.9,903.1 558.0,900.5C555.1,898.0 552.5,893.4 549.5,890.0C546.5,886.6 542.8,882.8 540.0,880.4C537.2,878.0 535.0,876.6 533.0,875.6C531.0,874.6 532.0,874.4 528.0,874.4C524.0,874.4 516.3,875.4 509.0,875.6C501.7,875.8 490.0,875.8 484.0,875.6C478.0,875.4 477.0,874.6 473.0,874.4C469.0,874.2 463.0,874.2 460.0,874.4C457.0,874.6 457.1,874.4 455.0,875.7C452.9,876.9 450.4,878.4 447.3,882.0C444.2,885.6 439.2,893.6 436.5,897.0C433.8,900.4 433.1,900.8 431.0,902.4C428.9,904.0 426.5,905.5 424.0,906.5C421.5,907.6 418.3,908.2 416.0,908.7C413.7,909.2 420.7,909.4 410.0,909.5C399.3,909.6 362.8,909.9 352.0,909.5C341.2,909.1 346.7,908.4 345.0,907.3C343.3,906.3 342.2,905.1 341.7,903.0C341.2,900.9 341.4,897.1 342.0,895.0C342.5,892.9 342.3,892.6 345.0,890.5C347.7,888.5 353.5,885.0 358.0,882.6C362.5,880.3 367.5,878.8 372.0,876.2C376.5,873.7 381.8,869.7 385.0,867.3C388.2,865.0 389.6,863.7 391.2,862.0C392.8,860.3 393.9,858.3 394.6,857.0C395.3,855.7 395.8,856.5 395.5,854.0C395.1,851.5 394.1,846.3 392.4,842.0C390.7,837.7 388.6,833.8 385.4,828.0C382.2,822.2 376.6,813.7 373.0,807.0C369.4,800.3 366.2,794.2 363.7,788.0C361.2,781.8 359.8,776.8 358.1,770.0C356.4,763.2 354.5,753.5 353.7,747.0C352.9,740.5 353.5,734.0 353.3,731.0C353.1,728.0 352.4,732.0 352.5,729.0C352.5,726.0 352.7,718.8 353.7,713.0C354.7,707.2 356.4,701.3 358.6,694.0C360.9,686.7 365.3,675.5 367.4,669.0C369.4,662.5 371.4,656.7 371.1,655.0C370.9,653.3 369.6,655.5 366.0,658.9C362.4,662.2 353.0,672.0 349.8,675.0C346.7,678.0 348.3,676.4 347.0,677.0C345.7,677.6 344.7,678.5 342.0,678.5C339.3,678.4 334.3,677.8 331.0,676.9C327.7,676.1 324.1,674.7 322.0,673.5C319.9,672.3 319.2,671.1 318.3,670.0C317.4,668.9 317.0,668.7 316.6,667.0C316.3,665.3 316.0,663.3 316.5,660.0C317.0,656.7 319.1,651.8 319.4,647.0C319.8,642.2 318.3,634.8 318.5,631.0C318.7,627.2 319.5,626.8 320.7,624.0C321.8,621.2 321.2,621.2 325.7,614.0C330.1,606.8 341.0,592.5 347.4,581.0C353.7,569.5 356.4,558.5 363.7,545.0C371.0,531.5 384.5,512.0 391.0,500.0C397.5,488.0 397.0,484.3 402.6,473.0C408.1,461.7 420.7,439.7 424.4,432.0C428.0,424.3 424.8,428.7 424.4,427.0C424.1,425.3 423.2,423.5 422.3,422.0C421.5,420.5 421.4,420.2 419.3,418.0C417.2,415.8 411.7,411.5 409.6,409.0C407.5,406.5 407.4,405.3 406.6,403.0C405.7,400.7 405.0,398.3 404.5,395.0C404.0,391.7 403.5,387.7 403.7,383.0C404.0,378.3 405.1,371.3 405.9,367.0C406.8,362.7 407.0,361.8 408.7,357.0C410.5,352.2 414.2,345.2 416.6,338.0C418.9,330.8 421.2,319.5 422.9,314.0C424.6,308.5 425.2,308.0 426.8,305.0C428.3,302.0 431.2,299.7 432.1,296.0C433.0,292.3 432.5,286.8 432.1,283.0C431.6,279.2 430.5,276.7 429.2,273.0C427.9,269.3 428.5,268.3 424.3,261.0C420.0,253.7 407.7,236.0 403.5,229.0C399.3,222.0 400.4,223.8 398.8,219.0C397.2,214.2 395.2,207.0 393.9,200.0C392.7,193.0 391.7,185.0 391.3,177.0C390.9,169.0 391.2,160.7 391.8,152.0C392.3,143.3 393.6,132.2 394.6,125.0C395.5,117.8 396.4,114.0 397.5,109.0C398.7,104.0 400.3,98.2 401.7,95.0C403.1,91.8 404.6,90.3 406.0,89.5C407.4,88.7 408.2,89.2 410.0,90.4C411.8,91.7 413.4,92.7 416.6,97.0C419.9,101.3 424.1,106.5 429.3,116.0C434.4,125.5 440.5,140.7 447.6,154.0C454.7,167.3 466.7,185.9 472.0,196.0C477.3,206.2 477.7,208.5 479.4,215.0C481.1,221.5 481.5,228.5 482.2,235.0C482.9,241.5 482.9,249.8 483.6,254.0C484.2,258.2 484.6,258.4 486.0,260.0C487.4,261.6 489.2,262.7 492.0,263.5C494.8,264.3 500.5,264.7 503.0,264.8C505.5,265.0 505.7,265.4 507.0,264.3C508.3,263.1 509.9,260.5 511.0,258.0C512.0,255.5 512.6,252.2 513.1,249.0C513.5,245.8 513.1,242.7 513.6,239.0C514.2,235.3 514.3,233.7 516.5,227.0C518.8,220.3 523.2,210.3 527.2,199.0C531.2,187.7 536.7,169.0 540.6,159.0C544.5,149.0 546.9,145.2 550.6,139.0C554.3,132.8 557.6,128.1 562.6,122.0C567.7,115.9 575.1,107.8 581.0,102.4C586.9,97.0 594.5,91.7 598.0,89.6C601.5,87.4 601.0,89.1 602.0,89.5C603.0,89.9 604.0,80.6 603.9,92.0C603.7,103.4 602.0,145.3 601.3,158.0C600.5,170.7 599.9,160.8 599.6,168.0C599.3,175.2 600.2,191.7 599.7,201.0C599.1,210.3 597.8,217.7 596.4,224.0C595.0,230.3 593.2,234.7 591.4,239.0C589.6,243.3 588.0,246.2 585.4,250.0C582.9,253.8 580.3,257.7 576.3,262.0C572.3,266.3 564.8,272.5 561.7,276.0C558.5,279.5 558.4,281.0 557.5,283.0C556.6,285.0 556.2,286.2 556.1,288.0C556.0,289.8 555.7,291.5 556.7,294.0C557.8,296.5 560.3,299.0 562.5,303.0C564.7,307.0 565.8,308.8 570.0,318.0C574.2,327.2 584.1,349.3 587.5,358.0C590.9,366.7 590.1,366.8 590.6,370.0C591.1,373.2 590.4,375.5 590.5,377.0C590.7,378.5 591.5,376.3 591.4,379.0C591.3,381.7 590.6,389.0 589.9,393.0C589.2,397.0 588.4,399.8 587.2,403.0C586.0,406.2 585.4,408.7 582.6,412.0C579.8,415.3 572.8,420.3 570.4,423.0C568.0,425.7 568.4,426.0 568.0,428.0C567.7,430.0 565.3,428.3 568.2,435.0C571.1,441.7 582.0,461.5 585.6,468.0C589.3,474.5 587.4,471.0 590.0,473.8C592.6,476.7 598.2,481.6 601.1,485.0C603.9,488.4 603.4,485.7 607.3,494.0C611.3,502.3 616.5,518.7 624.5,535.0C632.5,551.3 647.0,577.3 655.5,592.0C664.0,606.7 671.4,616.5 675.3,623.0C679.3,629.5 678.4,628.5 679.4,631.0C680.4,633.5 681.2,631.3 681.5,638.0C681.8,644.7 682.1,664.5 681.5,671.0C680.8,677.5 679.4,675.3 677.6,677.0C675.9,678.7 674.3,680.6 671.0,681.3C667.7,682.1 661.3,681.7 658.0,681.3C654.7,681.0 653.2,680.1 651.0,679.2C648.8,678.3 646.8,677.4 645.0,676.1C643.2,674.9 642.7,674.6 640.0,671.8C637.3,668.9 629.7,658.1 629.0,659.0C628.2,659.9 633.1,668.0 635.6,677.0C638.2,686.0 642.8,702.5 644.3,713.0C645.8,723.5 645.0,733.8 644.8,740.0C644.6,746.2 644.6,743.2 643.4,750.0C642.1,756.8 639.1,773.5 637.3,781.0C635.4,788.5 634.4,790.8 632.4,795.0C630.4,799.2 630.4,799.3 625.5,806.0C620.5,812.7 607.2,828.8 602.7,835.0C598.2,841.2 599.3,841.0 598.5,843.0C597.6,845.0 597.4,845.2 597.5,847.0C597.7,848.8 598.2,851.9 599.1,854.0C600.0,856.1 597.0,855.3 603.0,859.5C609.0,863.8 628.5,875.5 635.0,879.3C641.5,883.2 639.9,881.4 642.0,882.6C644.1,883.9 646.1,885.3 647.4,887.0C648.7,888.7 649.3,890.5 649.7,893.0C650.1,895.5 649.9,899.9 649.7,902.0C649.4,904.1 648.9,904.8 648.0,905.8C647.1,906.9 647.0,907.6 644.0,908.2C641.0,908.8 639.8,909.3 630.0,909.5Z"/><path fill="%23F2EBE8" d="M284.96 136.71Q281.16 136.71 276.505 135.95Q271.85 135.19 267.765 134.05Q263.68 132.91 261.4 131.58Q260.07 130.82 259.405 129.965Q258.74 129.11 258.74 127.02L257.79 97.19Q257.79 93.39 260.26 93.39Q262.35 93.39 263.11 96.81L264.82 104.03Q271.28 131.2 288.95 131.2Q298.45 131.2 304.055 124.835Q309.66 118.47 309.66 106.88Q309.66 95.67 303.865 85.97999999999999Q298.07 76.28999999999999 285.34000000000003 66.79Q271.28 56.72 264.82 47.315Q258.36 37.91 258.36 27.269999999999996Q258.36 13.209999999999994 268.145 4.755000000000003Q277.93 -3.6999999999999886 293.13 -3.6999999999999886Q298.83 -3.6999999999999886 304.15 -2.3699999999999903Q309.47 -1.039999999999992 312.89 1.4300000000000068Q314.03 2.1899999999999977 314.695 3.1400000000000006Q315.36 4.090000000000003 315.36 5.609999999999985L315.93 34.3Q315.93 37.53 313.46 37.53Q311.75 37.53 310.99 34.870000000000005L309.66 30.120000000000005Q305.48 15.489999999999995 301.015 8.744999999999997Q296.55 2.0 288.19 2.0Q280.02 2.0 275.17499999999995 7.32Q270.33 12.64 270.33 22.33Q270.33 30.5 275.65 37.91Q280.97 45.31999999999999 294.27 55.959999999999994Q308.52 67.55 315.075 78.285Q321.63 89.02 321.63 101.18Q321.63 111.82 316.88 119.8Q312.13 127.78 303.865 132.245Q295.6 136.71 284.96 136.71ZM361.53 136.71Q353.16999999999996 136.71 346.42499999999995 131.10500000000002Q339.68 125.5 335.69 115.05Q331.7 104.6 331.7 90.16Q331.7 74.00999999999999 336.54499999999996 62.03999999999999Q341.39 50.06999999999999 349.75 43.51499999999999Q358.11 36.959999999999994 368.37 36.959999999999994Q377.11 36.959999999999994 382.04999999999995 40.379999999999995Q383.95 41.709999999999994 383.95 44.56L384.33 67.74Q384.33 70.59 382.04999999999995 70.59Q379.96 70.59 379.39 68.12Q376.72999999999996 57.67 374.26 51.97Q371.78999999999996 46.269999999999996 369.13 44.085Q366.46999999999997 41.900000000000006 363.24 41.900000000000006Q359.44 41.900000000000006 355.355 46.27Q351.27 50.64 348.515 60.425Q345.76 70.21 345.76 86.17Q345.76 106.5 350.985 116.75999999999999Q356.21 127.02 364.57 127.02Q371.21999999999997 127.02 375.68499999999995 121.50999999999999Q380.15 116.0 383.38 101.56Q383.95 99.47 385.65999999999997 99.47Q387.94 99.47 387.37 103.27Q385.28 116.57 381.575 123.88499999999999Q377.87 131.2 372.835 133.95499999999998Q367.79999999999995 136.71 361.53 136.71ZM430.31 136.71Q420.62 136.71 412.925 130.155Q405.23 123.6 400.67 112.19999999999999Q396.11 100.8 396.11 86.74000000000001Q396.11 72.68 400.67 61.470000000000006Q405.23 50.260000000000005 413.02 43.61Q420.81 36.959999999999994 430.31 36.959999999999994Q440.0 36.959999999999994 447.695 43.61Q455.39 50.260000000000005 459.95 61.470000000000006Q464.51 72.68 464.51 86.74000000000001Q464.51 100.8 460.045 112.19999999999999Q455.58000000000004 123.6 447.79 130.155Q440.0 136.71 430.31 136.71ZM430.31 131.96Q450.07 131.96 450.07 86.74000000000001Q450.07 41.709999999999994 430.31 41.709999999999994Q410.55 41.709999999999994 410.55 86.74000000000001Q410.55 131.96 430.31 131.96ZM501.75 136.71Q497.0 136.71 492.63 134.62Q488.26 132.53 485.40999999999997 127.97Q482.56 123.41 482.56 115.81V49.69Q482.56 46.269999999999996 481.515 44.94Q480.46999999999997 43.61 477.81 43.42L474.58 43.03999999999999Q471.34999999999997 42.66 471.34999999999997 40.56999999999999Q471.34999999999997 38.099999999999994 474.96 38.099999999999994H492.63Q495.48 38.099999999999994 495.48 40.95V111.82Q495.48 120.56 498.805 124.265Q502.13 127.97 508.02 127.97Q513.91 127.97 518.47 124.645Q523.03 121.32 525.785 115.715Q528.54 110.11 528.54 103.46000000000001V49.69Q528.54 46.269999999999996 527.495 44.94Q526.45 43.61 523.79 43.42L520.56 43.03999999999999Q517.33 42.66 517.33 40.56999999999999Q517.33 38.099999999999994 520.9399999999999 38.099999999999994H538.61Q541.46 38.099999999999994 541.46 40.95V114.67Q541.46 118.09 542.505 119.325Q543.55 120.56 546.21 120.94L550.2 121.51Q552.67 121.7 552.67 123.41Q552.67 125.12 549.63 125.69Q543.74 126.45 540.225 128.73Q536.71 131.01 534.05 134.24Q532.34 135.95 531.2 135.95Q529.49 135.95 529.49 133.67V124.93Q529.49 123.41 528.4449999999999 123.125Q527.4 122.84 526.26 123.98Q519.23 131.01 513.815 133.86Q508.4 136.71 501.75 136.71ZM583.4499999999999 136.71Q576.8 136.71 572.525 132.055Q568.25 127.4 568.25 116.75999999999999V45.7Q568.25 43.42 565.97 43.42H560.46Q557.42 43.42 557.42 41.14Q557.42 39.620000000000005 559.13 38.480000000000004Q565.4 34.11 569.2 29.074999999999996Q573.0 24.039999999999992 575.85 15.299999999999997Q577.18 11.310000000000002 579.0799999999999 11.310000000000002Q581.17 11.310000000000002 581.17 14.349999999999994V35.44Q581.17 38.099999999999994 583.8299999999999 38.099999999999994H596.18Q599.22 38.099999999999994 599.22 40.760000000000005Q599.22 43.42 596.18 43.42H583.8299999999999Q581.17 43.42 581.17 46.08V116.95Q581.17 121.13 582.5 123.505Q583.8299999999999 125.88 587.4399999999999 125.88Q591.43 125.88 593.9949999999999 121.89Q596.56 117.9 597.3199999999999 108.97Q597.6999999999999 106.31 599.79 106.31Q602.0699999999999 106.31 602.0699999999999 109.16Q601.5 123.78999999999999 596.085 130.25Q590.67 136.71 583.4499999999999 136.71Z M284.96 301.71Q281.16 301.71 276.505 300.95Q271.85 300.19 267.765 299.05Q263.68 297.91 261.4 296.58Q260.07 295.82 259.405 294.96500000000003Q258.74 294.11 258.74 292.02L257.79 262.19Q257.79 258.39 260.26 258.39Q262.35 258.39 263.11 261.81L264.82 269.03Q271.28 296.2 288.95 296.2Q298.45 296.2 304.055 289.83500000000004Q309.66 283.47 309.66 271.88Q309.66 260.67 303.865 250.98000000000002Q298.07 241.29 285.34000000000003 231.79000000000002Q271.28 221.72 264.82 212.315Q258.36 202.91 258.36 192.26999999999998Q258.36 178.20999999999998 268.145 169.755Q277.93 161.3 293.13 161.3Q298.83 161.3 304.15 162.63Q309.47 163.96 312.89 166.43Q314.03 167.19 314.695 168.14Q315.36 169.09 315.36 170.60999999999999L315.93 199.3Q315.93 202.53 313.46 202.53Q311.75 202.53 310.99 199.87L309.66 195.12Q305.48 180.49 301.015 173.745Q296.55 167.0 288.19 167.0Q280.02 167.0 275.17499999999995 172.32Q270.33 177.64 270.33 187.32999999999998Q270.33 195.5 275.65 202.91Q280.97 210.32 294.27 220.95999999999998Q308.52 232.55 315.075 243.285Q321.63 254.01999999999998 321.63 266.18Q321.63 276.82 316.88 284.79999999999995Q312.13 292.78 303.865 297.245Q295.6 301.71 284.96 301.71ZM362.86 301.71Q360.39 301.71 359.44 297.91L336.45 215.82999999999998Q335.12 211.26999999999998 333.885 209.94Q332.65 208.61 329.99 208.04L327.14 207.47Q324.66999999999996 206.9 324.66999999999996 205.0Q324.66999999999996 203.1 327.33 203.1H358.11Q360.77 203.1 360.77 205.0Q360.77 207.09 358.29999999999995 207.47L355.26 207.85Q350.7 208.42000000000002 349.55999999999995 210.03500000000003Q348.41999999999996 211.65 349.56 215.82999999999998L364.57 271.12Q365.14 273.02 366.375 273.02Q367.61 273.02 368.18 271.12L381.09999999999997 221.91Q381.47999999999996 220.39 381.57499999999993 218.87Q381.66999999999996 217.35 381.09999999999997 215.64Q379.77 211.07999999999998 378.53499999999997 209.845Q377.29999999999995 208.61 374.64 208.04L371.78999999999996 207.47Q369.32 206.9 369.32 205.0Q369.32 203.1 371.97999999999996 203.1H402.76Q405.41999999999996 203.1 405.41999999999996 205.0Q405.41999999999996 207.09 402.95 207.47L399.90999999999997 207.85Q395.34999999999997 208.42000000000002 394.4 210.03500000000003Q393.45 211.65 394.21 215.82999999999998L406.37 270.74Q406.75 272.64 407.985 272.64Q409.21999999999997 272.64 409.78999999999996 270.74L424.23 219.25Q425.75 214.12 425.085 211.555Q424.41999999999996 208.99 419.66999999999996 208.23000000000002L415.67999999999995 207.47Q413.21 206.9 413.21 205.0Q413.21 203.1 415.87 203.1H439.62Q442.28 203.1 442.28 205.19Q442.28 207.09 440.0 207.85L438.28999999999996 208.42000000000002Q435.44 209.37 433.35 211.84Q431.26 214.31 429.54999999999995 220.39L407.89 297.91Q406.94 301.71 404.28 301.71Q402.0 301.71 401.04999999999995 297.91L386.22999999999996 237.11Q385.65999999999997 235.01999999999998 384.42499999999995 234.92499999999998Q383.19 234.82999999999998 382.62 237.11L366.28 297.91Q365.33 301.71 362.86 301.71ZM462.42 185.05Q458.43 185.05 455.675 182.2Q452.92 179.35 452.92 174.98000000000002Q452.92 170.60999999999999 455.675 167.855Q458.43 165.1 462.42 165.1Q466.40999999999997 165.1 469.07 167.855Q471.73 170.60999999999999 471.73 174.98000000000002Q471.73 179.35 469.07 182.2Q466.40999999999997 185.05 462.42 185.05ZM446.46 300.0Q443.61 300.0 443.61 297.91Q443.61 296.2 446.08 295.63L448.36 295.25Q453.11 294.49 454.44 292.875Q455.77 291.26 455.77 287.27V223.43Q455.77 220.01 454.725 218.77499999999998Q453.68 217.54 451.02 217.16L447.03 216.59Q444.56 216.4 444.56 214.5Q444.56 212.98000000000002 447.59999999999997 212.41Q453.49 211.45999999999998 457.1 209.37Q460.71 207.28 464.13 204.24Q465.84 202.53 466.98 202.53Q468.69 202.53 468.69 204.81V287.27Q468.69 291.26 469.83 292.97Q470.96999999999997 294.68 474.2 295.06L478.95 295.63Q481.03999999999996 296.01 481.03999999999996 297.72Q481.03999999999996 300.0 478.19 300.0ZM488.83 300.0Q485.98 300.0 485.98 297.91Q485.98 296.2 488.45 295.63L490.73 295.25Q494.71999999999997 294.49 495.955 292.875Q497.19 291.26 497.19 287.27V223.43Q497.19 220.01 496.145 218.77499999999998Q495.1 217.54 492.44 217.16L488.45 216.59Q485.98 216.4 485.98 214.5Q485.98 212.98000000000002 489.02 212.41Q494.90999999999997 211.45999999999998 498.04499999999996 209.37Q501.18 207.28 504.6 204.24Q506.31 202.53 507.45 202.53Q509.15999999999997 202.53 509.15999999999997 204.81V213.36Q509.15999999999997 215.07 510.395 215.545Q511.63 216.01999999999998 513.15 214.5Q520.75 207.28 526.5450000000001 204.62Q532.34 201.95999999999998 538.8 201.95999999999998Q547.35 201.95999999999998 552.48 207.945Q557.61 213.93 557.61 225.51999999999998V287.27Q557.61 291.26 558.845 292.875Q560.08 294.49 564.0699999999999 295.06L568.25 295.63Q570.34 296.01 570.34 297.91Q570.34 300.0 568.06 300.0H536.14Q533.48 300.0 533.48 297.91Q533.48 296.01 535.5699999999999 295.63L538.23 295.25Q542.22 294.68 543.455 292.97Q544.69 291.26 544.69 287.27V227.61Q544.69 218.3 541.27 214.5Q537.85 210.7 531.58 210.7Q525.5 210.7 520.655 214.215Q515.81 217.73000000000002 512.96 223.525Q510.11 229.32 510.11 236.35V287.27Q510.11 291.26 511.345 292.97Q512.58 294.68 516.5699999999999 295.06L521.7 295.63Q523.79 296.01 523.79 297.72Q523.79 300.0 520.94 300.0ZM606.25 340.85Q591.81 340.85 583.4499999999999 335.055Q575.0899999999999 329.26 575.0899999999999 321.09Q575.0899999999999 317.67 576.04 314.915Q576.9899999999999 312.16 580.125 308.55Q583.26 304.94 589.7199999999999 299.24Q592.0 297.15 592.0 295.345Q592.0 293.54 589.7199999999999 292.59Q582.88 289.74 581.55 285.275Q580.2199999999999 280.81 584.78 277.01L598.4599999999999 265.23Q600.7399999999999 263.33 598.27 262.0Q590.4799999999999 258.2 585.9199999999998 250.22Q581.3599999999999 242.24 581.3599999999999 233.12Q581.3599999999999 224.38 585.1599999999999 217.35Q588.9599999999999 210.32 595.42 206.14Q601.88 201.95999999999998 609.8599999999999 201.95999999999998Q614.42 201.95999999999998 618.5999999999999 203.48000000000002Q621.26 204.43 621.8299999999999 201.76999999999998Q623.54 194.55 628.1949999999999 190.465Q632.8499999999999 186.38 637.41 186.38Q641.78 186.38 644.535 188.945Q647.29 191.51 647.29 195.31Q647.29 198.54 645.39 200.44Q643.49 202.34 640.64 202.34Q638.17 202.34 637.03 201.39Q635.89 200.44 634.94 199.49Q633.99 198.54 631.9 198.54Q627.3399999999999 198.54 626.1999999999999 203.48000000000002Q625.63 205.38 626.295 206.70999999999998Q626.9599999999999 208.04 628.29 209.37Q632.8499999999999 213.74 635.415 220.01Q637.9799999999999 226.28 637.9799999999999 233.88Q637.9799999999999 243.0 634.2749999999999 250.22Q630.5699999999999 257.44 624.2049999999999 261.62Q617.8399999999999 265.8 609.8599999999999 265.8Q606.4399999999999 265.8 603.97 267.225Q601.5 268.65 599.03 271.31L595.8 274.92Q593.3299999999999 277.96 594.375 280.71500000000003Q595.42 283.47 599.5999999999999 283.47H615.9399999999999Q629.6199999999999 283.47 637.5999999999999 290.21500000000003Q645.5799999999999 296.96 645.5799999999999 308.74Q645.5799999999999 318.05 640.26 325.27Q634.9399999999999 332.49 626.105 336.67Q617.27 340.85 606.25 340.85ZM609.67 261.05Q616.51 261.05 620.5 253.64Q624.49 246.23 624.49 233.5Q624.49 221.15 620.405 213.64499999999998Q616.3199999999999 206.14 609.67 206.14Q603.02 206.14 598.935 213.64499999999998Q594.8499999999999 221.15 594.8499999999999 233.5Q594.8499999999999 246.23 598.8399999999999 253.64Q602.8299999999999 261.05 609.67 261.05ZM608.53 336.67Q615.3699999999999 336.67 621.0699999999999 333.63Q626.77 330.59 630.095 325.17499999999995Q633.42 319.76 633.42 312.92Q633.42 304.37 628.385 299.71500000000003Q623.3499999999999 295.06 614.2299999999999 295.06H609.8599999999999Q603.9699999999999 295.06 601.0249999999999 296.2Q598.0799999999999 297.34 595.42 300.19Q589.53 306.46 588.01 310.26Q586.4899999999999 314.06 586.4899999999999 318.05Q586.4899999999999 326.41 592.2849999999999 331.54Q598.0799999999999 336.67 608.53 336.67Z"/></g></svg>';
const conn = G.conn, mstore = G.mstore; // game.js's connection and store: the ranked go, the result card and the challenge replies share them
const menu = $('fam'), TABS = [{ id: 'title', label: 'Today', icon: 'today' }, { id: 'practice', label: 'Practice', icon: 'practice' }, { id: 'board', label: 'Boards', icon: 'boards' }, { id: 'you', label: 'You', icon: 'you' }];
// play events, error reports and feedback (core/TELEMETRY.md); nothing goes to analytics without a PostHog key, and nothing reaches the sim
const TM = window.MMStudiosTelemetry || null;
if (TM) TM.init({ game: 'swing', conn, version: G.client || '', store: mstore, screen: () => (menu.classList.contains('hide') ? 'play' : last), settings: { 'ss.lowfx': ['low_fx', '0'], 'ss.lefty': ['left_handed', '0'], 'ss.units': ['units', 'm'] } });
let last = 'title', lastRound = null, ret = null, pTab = 'course', pSheet = null;
const TB = UI.tabbar({ items: TABS, current: 'title', onPick: id => { ret = null; show(id); } }); menu.append(TB.el);
function show(name) { last = name; if (pSheet) { const p = pSheet; pSheet = null; p.close('nav'); }
  menu.classList.remove('hide'); document.querySelectorAll('#fam .screen').forEach(e => e.classList.toggle('on', e.id === 's-' + name));
  const look = name === 'title' ? 'title' : 'sheet', tabbed = TABS.some(t => t.id === name) && !ret;
  menu.classList.remove('mms-stage--title', 'mms-stage--sheet', 'mms-stage--full'); menu.classList.add('mms-stage--' + look); menu.classList.toggle('tabbed', tabbed); TB.show(tabbed); TB.set(name);
  FILL[name](); const t = menu.querySelector('.screen.on .mms-appbar__t'); if (t) t.focus({ preventScroll: true }); }
function hide() { menu.classList.add('hide'); if (pSheet) { const p = pSheet; pSheet = null; p.close('nav'); } }
const goBack = () => { const r = ret; ret = null; if (r === 'pause') { hide(); pause(); } else show(r || 'title'); };
const mount = id => { const m = $(id); m.innerHTML = ''; return m; };
const sw = (on, label, k) => UI.switchHtml(on, label, `data-sw="${k}"`);
const FILL = {
  title() { const m = $('titleMount');
    UI.title(m, { game: 'swing', logo: { src: SS_LOGO, alt: 'Scout Swing' }, store: mstore, cta: 'Tee off',
      facts: T => { const d = MMG.get('swing').describe({ key: T.key }); return [{ icon: 'flag', text: (d.pars || [3, 4, 5]).map(p => 'P' + p).join(' ') }, d.sky ? { icon: 'motion', text: `${d.sky.mph} mph` } : null]; },
      onPlay: () => daily(), onReplay: () => daily(), onBoard: () => show('board'), onArchive: day => daily(day) }); // the archive: an earlier Daily as practice
    { const lg = m.querySelector('.mms-logo'); if (lg) { const i = new Image(); i.className = 'mms-logo'; i.alt = 'Scout Swing'; i.src = SS_LOGO; lg.replaceWith(i); } }
    // the Swing wordmark: Scout in the display face over the game name, Scout's silhouette in orange (the family logo lockup)
    const rec = m.querySelector('.mms-l3__done'); if (rec) { const p = m.querySelector('[data-play]'); if (p) p.hidden = true; const r = m.querySelector('[data-replay]'); if (r) { r.classList.remove('mms-qb--ghost'); r.classList.add('mms-cta'); } }
    SOC.title(m); SOC.titleChip(m); // a Beat my score link's banner, and the tier and streak chip (one tap: the career)
  },
  practice() { const m = mount('practiceMount');
    m.append(UI.appbar({ title: 'Practice' }));
    const seg = UI.segmented({ label: 'Practice', value: pTab, items: [{ id: 'course', label: 'Free play' }, { id: 'range', label: 'Range' }], onChange: v => { pTab = v; FILL.practice(); } }); m.append(seg);
    const bag = UI.el(UI.rows([{ icon: 'cube', title: 'Your bag', value: bagName(), chevron: true, attrs: 'data-bag' }])); bag.querySelector('[data-bag]').onclick = () => openBag('practice'); m.append(bag);
    if (pTab === 'course') { // Amen Corner first: the quick challenge
      const ah = AMEN.ids.map(id => holesOf('augusta').find(h => h.id === id)).filter(Boolean), apar = ah.reduce((a, h) => a + h.par, 0), arb = PB.roundBest(AMEN.ids);
      const r = UI.el(`<div class="mms-rows"><button type="button" class="mms-r ss-amen" data-amen><i class="mms-swatch ss-sw" style="background:linear-gradient(135deg,#00563B,#E8A0BF)"></i><span class="mms-r__t">Amen Corner<small>Augusta National 11-12-13${DOT}par ${apar}${DOT}3-hole challenge</small><span class="ss-strip" aria-label="Best per hole">${ah.map(h => pbCell(PB.best(h.id), h.par)).join('')}</span></span>${arb != null ? `<span class="mms-r__v ss-rb"><small>Best</small>${fmtR(arb - apar)}</span>` : ''}${UI.icon('next', 'mms-r__c')}</button></div>`);
      r.querySelector('button').onclick = () => { hide(); amenRound(); }; m.append(r); }
    const seen = new Set();
    for (const c of COURSES) { const hs = holesOf(c.id), par = hs.reduce((a, h) => a + h.par, 0);
      if (pTab === 'course' && c.group) { if (seen.has(c.group)) continue; seen.add(c.group); const g = GROUPS.find(x => x.id === c.group);
        const fh = holesOf(g.front), bh = holesOf(g.back), P = hs => hs.reduce((a, h) => a + h.par, 0), all = fh.concat(bh);
        const best = hs => { const rb = PB.roundBest(hs.map(h => h.id)); return rb != null ? `${DOT}best ${fmtR(rb - P(hs))}` : ''; };
        const pill = (part, label, hs) => `<button type="button" class="mms-qb ss-part" data-part="${part}" aria-label="${g.name}, ${label}, par ${P(hs)}"><b>${label}</b><small>par ${P(hs)}${best(hs)}</small></button>`;
        const r = UI.el(`<section class="mms-plate ss-group" data-group="${g.id}"><p class="mms-kicker"><i class="mms-swatch ss-sw" style="background:linear-gradient(135deg,${g.col[0]},${g.col[1]})"></i>${g.name}</p>
          <p class="mms-hint ss-gsub">${g.sub}${DOT}18 holes${DOT}par ${P(all)}</p><span class="ss-strip ss-strip18" aria-label="Best per hole">${all.map(h => pbCell(PB.best(h.id), h.par)).join('')}</span>
          <div class="ss-parts">${pill('front', 'Front 9', fh)}${pill('back', 'Back 9', bh)}${pill('full', 'Full 18', all)}</div></section>`);
        r.querySelectorAll('[data-part]').forEach(b => b.onclick = () => { hide(); groupRound(g, b.dataset.part); }); m.append(r); continue; }
      if (pTab === 'course') { const r = UI.el(`<div class="mms-rows"><button type="button" class="mms-r" data-c="${c.id}"><i class="mms-swatch ss-sw" style="background:linear-gradient(135deg,${c.col[0]},${c.col[1]})"></i><span class="mms-r__t">${c.name}<small>${c.sub}${DOT}par ${par}</small><span class="ss-strip" aria-label="Best per hole">${hs.map(h => pbCell(PB.best(h.id), h.par)).join('')}</span></span>${(() => { const rb = PB.roundBest(hs.map(h => h.id)); return rb != null ? `<span class="mms-r__v ss-rb"><small>Best</small>${fmtR(rb - par)}</span>` : ''; })()}${UI.icon('next', 'mms-r__c')}</button></div>`);
        r.querySelector('button').onclick = () => { hide(); round('course', hs.map(h => h.id), null, c.start ? { label: c.name, start: c.start } : undefined); }; m.append(r); }
      else { const r = UI.el(`<section class="mms-plate ss-range"><p class="mms-kicker"><i class="mms-swatch" style="background:${c.col[0]}"></i>${c.name}</p><div class="ss-holes">${hs.map((h, i) => `<button type="button" class="mms-qb" data-h="${h.id}" aria-label="${c.name} hole ${i + (c.start || 1)}, ${h.name}, par ${h.par}"><b>${i + (c.start || 1)}</b>${(() => { const b = PB.best(h.id) != null ? PB.best(h.id) : PB.range(h.id); return b != null ? `<small class="ss-pb--${pbCls(b, h.par)}">${b}</small>` : `<small>P${h.par}</small>`; })()}</button>`).join('')}</div></section>`);
        r.querySelectorAll('[data-h]').forEach(b => b.onclick = () => { hide(); round('practice', [pinNext(b.dataset.h)]); }); m.append(r); } }
    if (pTab === 'range') m.append(UI.el('<p class="mms-hint" style="text-align:center">Unlimited balls. Shows your best on each hole.</p>')); },
  // Boards (core/GAME-CONTRACT.md): the core board with its scopes, Today, Friends, Clubs, Leagues (in Week) and Week
  board() { const m = mount('boardMount'); m.append(UI.appbar({ title: 'Boards' })); const b = UI.el('<div style="width:100%"></div>'); m.append(b);
    UI.board(b, { conn, game: 'swing' }); },
  bag() { const m = mount('bagMount'); m.append(UI.appbar({ title: 'Bag', onBack: ret ? goBack : null }));
    const R = RWS(), cur = bagSet();
    for (const [id, S] of Object.entries(SIM.SETS)) { const md = SIM.modsFor(id), own = owned(id), col = RAR[S.rarity] || '#ccc';
      const st = [['Forgive', (md.forg + .15) / .5], ['Shape', md.work / .3], ['Spin', (md.spin + .06) / .12], ['Distance', md.dist / .03]];
      const x = UI.el(`<button type="button" class="mms-plate ss-set${own ? '' : ' lock'}${id === cur ? ' eq' : ''}" ${own ? '' : 'aria-disabled="true"'} style="--rar:${col}"><div class="mdl">${model(S.look, id)}</div>
        <div class="si"><span class="mms-kicker" style="color:${col}">${S.rarity}</span><b>${S.name}</b>${st.map(([k, v]) => `<span class="st"><span>${k}</span>${UI.bars(Math.max(1, Math.round(Math.min(1, Math.max(0, v)) * 4)), k)}</span>`).join('')}</div>
        <span class="mms-chip${id === cur ? ' mms-chip--good' : ''}">${id === cur ? 'In the bag' : own ? 'Use' : 'Locked'}</span></button>`);
      if (own && R) x.onclick = () => { R.equip('swing', 'clubs', setItem(id)); G.set = SIM.setOf(id); FILL.bag(); if ((RW_ITEM(setItem(id)) || {}).ranked === false) UI.toast(`${S.name}: practice and the Weekend 9. The Daily uses the Starter set`); };
      else if (own) x.onclick = () => { G.set = SIM.setOf(id); ls.setItem('ss.set', G.set); const q = new URLSearchParams(location.search); if (G.set === 'starter') q.delete('set'); else q.set('set', G.set); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '')); FILL.bag(); };
      else x.onclick = () => (R ? UI.kitSheet({ onClose: () => FILL.bag() }) : UI.toast('Win weeklies to earn it'));
      m.append(x); }
    if (R) { const up = UI.el(UI.rows([{ icon: 'bag', title: 'Kit and upgrades', sub: 'Earn sets in kit bags, or get one with thread. Upgrade each set.', chevron: true, attrs: 'data-kit' }]));
      up.querySelector('[data-kit]').onclick = () => UI.kitSheet({ onClose: () => FILL.bag() }); m.append(up); }
    m.append(UI.el(`<p class="mms-hint" style="text-align:center">${R ? 'Sets are earned, never bought. Starter is yours.' : 'Rare sets are earned. Starter is yours.'}</p>`)); },
  you() { const m = mount('youMount'); m.append(UI.appbar({ title: 'You', onBack: ret ? goBack : null }));
    const s = AU.settings(), U = ls.getItem('ss.units') || 'm', wrap = UI.el('<div class="mms-col" style="width:100%;gap:12px"></div>'); m.append(wrap);
    const bestRows = COURSES.map(c => { const hs = holesOf(c.id), par = hs.reduce((a, h) => a + h.par, 0), rb = PB.roundBest(hs.map(h => h.id)), sb = sumBest(hs);
        return { icon: 'flag', title: c.name, sub: sb.n ? `${sb.n}/9 holes${sb.n === 9 ? DOT + 'best holes ' + fmtR(sb.t - par) : ''}` : 'Not played', value: rb != null ? 'Round ' + fmtR(rb - par) : '' }; });
    { const am = SOC.amen(), ab = am ? PB.roundBest(am.ids) : null; if (ab != null) bestRows.push({ icon: 'flag', title: 'Amen Corner', sub: 'Augusta 11, 12, 13', value: 'Round ' + fmtR(ab - am.par) }); }
    const cr = UI.el(`<div class="mms-col" style="width:100%"><p class="mms-sect">Career</p>${UI.rows([SOC.careerRow()])}</div>`); cr.querySelector('[data-career]').onclick = () => SOC.sheet(); wrap.append(cr);
    wrap.append(UI.el(`<div class="mms-col" style="width:100%"><p class="mms-sect">Personal bests</p>${UI.rows(bestRows)}</div>`));
    const box = UI.el('<div style="width:100%"></div>'); wrap.append(box);
    // the core settings panel (the same order and words in every game): Play, Sound, Access, More (How to play, Your player, Clubs,
    // Leagues, Send feedback, Privacy), the build. The bag is not a row during a round: a set changes only between rounds
    const body = UI.settings(box, { conn, sport: 'golf', foot: ['Scout Swing', G.client || ''],
      play: [G.R ? null : { icon: 'star', title: 'Assist', value: (LV[ls.getItem('ss.level')] || LV.intermediate).name, chevron: true, attrs: 'data-level' }, G.R ? null : { icon: 'cube', title: 'Bag', value: bagName(), chevron: true, attrs: 'data-bag' }, { icon: 'flag', title: 'Units', html: '<span data-units></span>' },
        { icon: 'hand', title: 'Left-handed', html: sw(ls.getItem('ss.lefty') === '1', 'Left-handed', 'lefty') },
        { icon: 'cube', title: 'Low FX', sub: ls.getItem('ss.lowfx') === '1' !== /lowfx=1/.test(location.search) ? 'Applies on reload' : '', html: sw(ls.getItem('ss.lowfx') === '1', 'Low FX', 'lowfx') },
        { icon: 'again', title: 'Tutorial', value: ls.getItem('ss.tut') ? 'Replay' : 'Next round', attrs: 'data-tut' }].filter(Boolean),
      // the core Sound group, as in Smash and Sixes: one volume, Sound, Music (Swing has no umpire, so no Calls row)
      sound: [{ icon: 'sound', title: 'Volume', html: `<input type="range" min="0" max="1" step="0.05" value="${s.volume == null ? 0.8 : s.volume}" data-vol aria-label="Volume">` },
        { icon: 'mix', title: 'Sound', html: sw(s.sound !== false, 'Sound', 'sound') }, { icon: 'music', title: 'Music', html: sw(s.music !== false, 'Music', 'music') }],
      onHowto: () => { const r = ret; show('how'); ret = r || 'you'; menu.classList.remove('tabbed'); TB.show(false); FILL.how(); }, onChange: () => FILL.you(),
      feedback: () => ({ screen: ret === 'pause' ? 'settings in a round' : 'settings', device: { lite: !!(window.MMStudiosInfra && window.MMStudiosInfra.lite) } }),
      details: () => [`Scout Swing ${G.client || ''}`, `${innerWidth}x${innerHeight} at ${devicePixelRatio || 1}x`, window.MMStudiosInfra && window.MMStudiosInfra.lite ? 'lite graphics' : 'full graphics', navigator.userAgent].join('\n') });
    body.querySelector('[data-units]').append(UI.segmented({ label: 'Units', value: U, items: [{ id: 'm', label: 'm' }, { id: 'yd', label: 'yd' }], onChange: v => { ls.setItem('ss.units', v); A.setUnits(); } }));
    body.querySelectorAll('[data-sw]').forEach(b => b.onclick = () => { const on = b.getAttribute('aria-checked') !== 'true', k = b.dataset.sw; b.setAttribute('aria-checked', on);
      if (k === 'sound') AU.set({ sound: on }); if (k === 'music') { AU.set({ music: on }); AU.music(on && !!G.R); }
      if (k === 'lefty') { ls.setItem('ss.lefty', on ? '1' : '0'); document.documentElement.classList.toggle('lefty', on); }
      if (k === 'lowfx') { ls.setItem('ss.lowfx', on ? '1' : '0'); FILL.you(); } });
    const vol = body.querySelector('[data-vol]'); if (vol) { vol.oninput = () => AU.set({ volume: +vol.value }); vol.onchange = () => AU.play && AU.play('ui', 'ok'); }   // a short tone at the new level
    const bg = body.querySelector('[data-bag]'); if (bg) bg.onclick = () => openBag(ret || 'you');
    // the assist level for the next round (a round keeps the level it started with); the first Daily plays at Beginner until the guided hole is done
    const lv = body.querySelector('[data-level]'); if (lv) lv.onclick = () => UI.picker({ title: 'Assist', value: LV[ls.getItem('ss.level')] ? ls.getItem('ss.level') : 'intermediate',
      onPick: v => { ls.setItem('ss.level', v); FILL.you(); }, items: Object.keys(LV).map(k => ({ id: k, title: LV[k].name, meta: LV_NOTE[k][1], desc: LV_NOTE[k][0] })) });
    body.querySelector('[data-tut]').onclick = () => { ls.removeItem('ss.tut'); UI.toast('The tutorial plays next round'); FILL.you(); }; },
  // How to play: the core screen (core/GAME-CONTRACT.md), the same header and Touch or Desktop choice as Smash and Sixes. Swing plays the
  // same way with a thumb or a mouse; only the words change
  how() { const m = mount('howMount'), mode = HOWMODE || (matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys');
    UI.howto(m, { mode, onMode: v => { HOWMODE = v; }, onBack: () => { ret = ret === 'you' ? null : ret; if (ret) goBack(); else show('you'); },
      cards: md => { const t = md === 'touch', drag = t ? 'Drag your thumb' : 'Drag the mouse', tap = t ? 'Tap' : 'Click';
        return [{ svg: HOW.aim, title: 'Aim', text: `${tap} the course where the ball should land.` },
          { svg: HOW.swing, title: 'Swing', text: `${drag} down to take it back: longer is harder. Then sweep up through the ball. Wedges: flick up, with no backswing.` },
          { svg: HOW.pad, title: 'Strike pad', text: `${tap} the ball icon, bottom left. Under the ball: high, with backspin. On top: a low punch. To one side: a draw or a fade.` },
          { svg: HOW.tempo, title: 'Tempo', text: 'A smooth swing that speeds up through the ball strikes it flush. A slow or wobbly swing mishits. Curve the swipe to draw or fade.' },
          { svg: HOW.putt, title: 'Putt', text: `${t ? 'Push' : 'Drag'} forward from the ball. The speed is the pace. There is no aim line.` },
          { svg: HOW.read, title: 'Green read', text: 'White arrows run downhill; a longer arrow is steeper. Gold arrows show the grain. The light band runs faster on a steeper slope.' }]; } }); },
  pause() {} };
// the How to play drawings, on the same 140 x 92 grid and in the same strokes as the Smash and Sixes cards
let HOWMODE = null;
const HOW = {
  aim: '<svg viewBox="0 0 140 92" aria-hidden="true"><ellipse class="mms-draw mms-draw--hot" cx="96" cy="26" rx="22" ry="8"/><circle cx="96" cy="26" r="3" fill="#FF5408"/><path class="mms-draw mms-draw--mid mms-draw--dash" d="M34 80L92 30"/><circle class="mms-draw" cx="34" cy="80" r="5"/></svg>',
  swing: '<svg viewBox="0 0 140 92" aria-hidden="true"><path class="mms-draw mms-draw--dim" d="M70 12v58"/><path class="mms-draw mms-draw--hot" d="M58 24l12-12 12 12M58 58l12 12 12-12"/><circle class="mms-draw" cx="70" cy="84" r="4"/><text class="mms-draw-t" x="88" y="22">Through</text><text class="mms-draw-t" x="88" y="72">Back</text></svg>',
  pad: '<svg viewBox="0 0 140 92" aria-hidden="true"><circle class="mms-draw mms-draw--mid" cx="70" cy="46" r="28"/><circle cx="70" cy="64" r="5" fill="#FF5408"/><circle cx="70" cy="28" r="3" fill="#C2BAB8"/><circle cx="48" cy="46" r="3" fill="#C2BAB8"/><circle cx="92" cy="46" r="3" fill="#C2BAB8"/><text class="mms-draw-t" x="70" y="91" text-anchor="middle">Under: high</text><text class="mms-draw-t" x="70" y="9" text-anchor="middle">On top: low</text></svg>',
  tempo: '<svg viewBox="0 0 140 92" aria-hidden="true"><path class="mms-draw mms-draw--dim" d="M16 70H124"/><circle cx="24" cy="62" r="2.5" fill="#C2BAB8"/><circle cx="40" cy="58" r="2.5" fill="#C2BAB8"/><circle cx="60" cy="50" r="3" fill="#C2BAB8"/><circle cx="86" cy="38" r="3.5" fill="#FF5408"/><circle cx="118" cy="20" r="4" fill="#FF5408"/><text class="mms-draw-t" x="16" y="88">Slow</text><text class="mms-draw-t" x="94" y="88">Fast</text></svg>',
  putt: '<svg viewBox="0 0 140 92" aria-hidden="true"><path class="mms-draw mms-draw--hot" d="M70 78V30"/><path class="mms-draw mms-draw--hot" d="M60 40l10-10 10 10"/><circle class="mms-draw" cx="70" cy="84" r="4"/><ellipse class="mms-draw mms-draw--mid" cx="70" cy="14" rx="12" ry="4"/></svg>',
  read: '<svg viewBox="0 0 140 92" aria-hidden="true"><path class="mms-draw mms-draw--dim" d="M14 30Q70 18 126 30M14 50Q70 38 126 50M14 70Q70 58 126 70"/><path class="mms-draw" d="M40 22v22M34 38l6 6 6-6M96 22v30M90 46l6 6 6-6"/><path class="mms-draw mms-draw--hot" d="M58 74h24M76 68l6 6-6 6"/></svg>' };
// v5d: Range rotates through a hole's named pins (front, middle, back, tucked) each time it is opened
function pinNext(id) { const K = (window.GolfHoles && GolfHoles.PIN_KEYS) || []; if (!K.length) return id; const k = 'ss.pin.' + id; let n = 0; try { n = (+localStorage.getItem(k) || 0) + 1; localStorage.setItem(k, n); } catch (e) {} return id + '@' + K[n % K.length]; }
// the bag (a row in Practice and You, core/GAME-CONTRACT.md): its screen, with Back to where it opened
function openBag(from) { ret = from; show('bag'); }
// today's Daily Round. A challenge (SOCIAL.md) adds the sender's ghost: their real ball flights, from the challenge's stroke log
// (api/_lib/social.js). A challenge from an earlier day is a practice round of that day; it never touches today's ranked go
// An earlier day from the archive (docs/systems-design.md 2.4) is a practice round of that day too, with no ghost
async function daily(day) { hide(); const c0 = conn && conn.social ? conn.social.activeChallenge('swing') : null, past = MM.archive.past('swing', conn, day), ch = c0 && c0.day === (past || G.key) ? c0 : null; // G.key: today, or the ?day= of a test
  let inputs = null, level; if (ch && !conn.noApi) { try { const v = await Promise.race([conn.social.challenge(ch.code), new Promise(r => setTimeout(r, 3000))]); inputs = v && v.target && v.target.ghost; level = v && v.target && v.target.ghostLevel; } catch (e) { inputs = null; } } // the ghost plays at the sender's level
  round('daily', null, ch ? { key: past || G.key, mode: 'daily', name: ch.from, inputs, level } : past ? { key: past, mode: 'daily' } : null); }
function round(md, holes, ch, opt) { lastRound = [md, holes, opt]; hide(); SOC.roundStarted(md, holes); A.startRound(md, ch || null, holes, opt); tut.start(md);
  if (TM) TM.playStart(md === 'course' ? 'free play' : md === 'practice' ? 'range' : md, { holes: holes ? holes.length : md === 'weekend' ? 9 : 3, challenge: !!ch,
    course: opt && opt.label ? opt.label : undefined, progress: () => ({ hole: G.hi + 1, strokes: (G.res || []).reduce((a, r) => a + r, 0) }) }); }
// the core pause sheet (core/GAME-CONTRACT.md, the same as Smash and Sixes): where and the score, Resume (orange), then Swing's own
// action (Restart, or Re-tee on the range), Settings and How to play, then Leave (a second tap in a ranked daily)
function pause() { if (!G.R || pSheet) return; const h = A.H(), md = G.R.mode, where = md === 'practice' ? 'Range' : md === 'daily' ? (G.ranked ? 'Ranked' : 'Daily') : G.R.label || (COURSES.find(c => c.id === h.spec.course) || {}).name || 'Round';
  const strokes = G.res.reduce((a, r) => a + r, 0), score = md === 'practice' ? h.name : `Hole ${(G.R.start || 1) + G.hi}${DOT}${strokes === 0 ? 'E' : strokes > 0 ? '+' + strokes : strokes}`;
  AU.music(false);
  pSheet = UI.pause({ where: `${where}${DOT}${score}`, ranked: !!G.ranked, standing: score,
    onClose: v => { pSheet = null; if (v !== 'nav' && v !== 'quit') resume(); },
    extra: { label: md === 'practice' ? 'Re-tee' : 'Restart', icon: 'again', disabled: !!(G.fly || G.mode === 'card'),
      onClick: () => { if (md === 'practice') A.retee(); else { const L = lastRound || [md, md === 'course' ? G.R.holes : null]; round(L[0], L[1], null, L[2]); } } },
    onSettings: () => { ret = 'pause'; show('you'); }, onHelp: () => { ret = 'pause'; show('how'); },
    onLeave: () => { if (TM) TM.playQuit('menu'); A.toMenu(); } }); }
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function resume() { const s = AU.settings(); if (G.R) AU.music(s.music !== false); }
// the set's picture: the 3D clubs from scout.js (the same models as in play, rendered once per set); a small drawing if WebGL is not there
function model(L, id) { const u = id && G.scout && G.scout.portrait ? G.scout.portrait(id) : null; if (u) return `<img src="${u}" alt="" width="132" height="84" style="width:100%;height:auto;display:block">`;
  const i = L.iron, w = L.wood;
  return `<svg viewBox="0 0 120 70"><defs><linearGradient id="g${i.body.slice(1)}" x1="0" x2="1"><stop offset="0" stop-color="${i.body}"/><stop offset=".6" stop-color="${i.face}"/><stop offset="1" stop-color="${i.body}"/></linearGradient></defs>
    <path d="M38 4 L44 4 L42 40" stroke="${L.shaft.color}" stroke-width="3" fill="none"/><path d="M20 40 Q22 36 44 38 L50 40 Q52 54 46 60 L14 62 Q8 60 10 52 Z" fill="url(#g${i.body.slice(1)})" stroke="rgba(0,0,0,.3)"/>
    <path d="M16 56 L44 54" stroke="${i.accent}" stroke-width="2"/>
    <path d="M86 4 L90 4 L92 30" stroke="${L.shaft.color}" stroke-width="3" fill="none"/><ellipse cx="96" cy="46" rx="22" ry="15" fill="${w.crown}"/><path d="M74 48 Q96 66 118 48 Q110 60 96 61 Q80 60 74 48" fill="${w.sole}"/><circle cx="104" cy="40" r="2.5" fill="${w.accent}"/></svg>`; }

// ---------- HUD extras: pause, practice re-tee, set badge ----------
{ const p = el('button', 'ghost', '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M8 5v14M16 5v14" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>'); p.id = 'bPause'; p.setAttribute('aria-label', 'Pause'); p.onclick = () => pause(); p.addEventListener('pointerdown', e => e.stopPropagation()); $('hud').append(p);
  const r = el('button', 'ghost', UI.icon('again')); r.id = 'bRetee'; r.setAttribute('aria-label', 'Re-tee'); r.onclick = () => A.retee(); r.addEventListener('pointerdown', e => e.stopPropagation()); document.body.append(r);
  const bd = el('i', '', ''); bd.id = 'cSet'; $('club').querySelector('.c').prepend(bd); }
function hudTick() { const S = SIM.SETS[G.set] || SIM.SETS.starter, bd = $('cSet'); if (bd.dataset.k !== G.set) { bd.dataset.k = G.set; bd.textContent = S.name; bd.style.color = RAR[S.rarity]; }
  document.body.classList.toggle('practice', !!(G.R && G.R.mode === 'practice')); requestAnimationFrame(hudTick); }
hudTick();

// ---------- background / foreground ----------
document.addEventListener('visibilitychange', () => { if (document.hidden) { AU.music(false); if (G.R && menu.classList.contains('hide')) pause(); } });
addEventListener('pagehide', () => AU.music(false));
addEventListener('keydown', e => { if (e.key === 'Escape' && G.R && !pSheet && menu.classList.contains('hide')) pause(); });

// ---------- onboarding: three interactive steps, skippable, remembered ----------
const tut = (() => { const box = $('tut'); let step = -1, base = 0, md = '';
  const STEPS = [['1/3', '◎ Tap where you want to land'], ['2/3', '↓↑ Drag down, then up to swing'], ['3/3', '↑ Push up to putt. Dots run downhill']];
  function draw() { if (step < 0) { box.className = ''; return; } const [n, t] = STEPS[step]; box.innerHTML = `<b>${n}</b><span>${t}</span><button class="ghost" id="tutX">Skip</button>`; box.className = 'on';
    $('tutX').onclick = e => { e.stopPropagation(); done(); }; $('tutX').addEventListener('pointerdown', e => e.stopPropagation()); }
  function done() { step = -1; ls.setItem('ss.tut', '1'); ls.setItem('g3.guided', '1'); draw(); }
  function tick() { if (step >= 0 && G.R) {
      const addr = G.mode === 'aim' || G.mode === 'putt';
      box.classList.toggle('hid', !addr || G.busy || (step === 2 && G.mode !== 'putt'));
      if (step === 0 && G.mode === 'putt') { step = 2; base = G.log.length; draw(); }
      else if (step === 0 && G.tgtSet) { step = 1; base = G.log.length; draw(); }
      else if (step === 1 && G.log.length > base) { step = 2; base = 1e9; draw(); box.classList.add('hid'); }
      else if (step === 2 && G.mode === 'putt' && base === 1e9) base = G.log.length;
      else if (step === 2 && G.log.length > base) done(); }
    else if (step >= 0 && !G.R) { step = -1; draw(); }
    requestAnimationFrame(tick); }
  tick();
  return { start(m) { md = m; if (ls.getItem('ss.tut') || m === 'practice' && 0) return; step = 0; draw(); } }; })();

// ---------- end of round (the core result layout): kicker and close, the verdict, the golf scorecard panel, one orange Share, two quiet ----------
const fmt = d => d === 0 ? 'E' : d > 0 ? '+' + d : String(d);
// the share card in the family look (core shareImage: Easter Brown ground, cream type, one orange note: the strip, the line and Scout)
// (2026-12-02: drawn by ui/sharecard.js, the 1200 x 630 scorecard card; cardOpts maps a round onto it)
const DAYF = k => { const d = new Date(k + 'T12:00:00'); return isNaN(d) ? k : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }); };
const cardOpts = o => { const cid = (o.holes[0] && o.holes[0].spec || {}).course, crs = COURSES.find(c => c.id === cid), back = /^(augusta|lakes)$/.test(cid || '') && o.holes.length <= 9;
  // one course, or one grouped course (Augusta / The Lakes Front 9 + Back 9 in a Full 18)
  const grp = c => { const x = COURSES.find(k => k.id === c); return x && x.group || c; }, same = o.holes.every(h => grp((h.spec || {}).course) === grp(cid));
  return { holes: o.holes.map((h, k) => ({ name: h.name, par: h.par, length: h.length, no: o.start ? o.start + k : k + 1 + (back && same ? 9 : 0) })), strokes: o.rec.strokes, title: o.title, sub: o.date ? DAYF(o.date) : DAYF(MM.dateKey()),
    base: same && crs ? (crs.col[0] === '#00563B' ? '#0B3D2C' : crs.col[0]) : undefined, accent: same && crs ? crs.col[1] : undefined, precision: o.rec.precision, dist: window.SSfD }; };
async function scoreImage(o) { return SCARD.blob(cardOpts(o)); }
let roundPB = new Set(), goalAw = []; // goalAw: the daily goals this round finished (docs/systems-design.md 2.4), for the result card
const pbChip = () => { let c = $('hPB'); if (!c) { const sub = $('hSub'); if (!sub) return null; c = el('small', 'ss-pb'); c.id = 'hPB'; sub.after(c); } return c; };
window.SSUI = {
  pickGhost, // the card between holes opens the ghost picker (game.js holeDone)
  holeStart(h) { HP.holeStart(h); if (G.hi === 0) { roundPB = new Set(); goalAw = []; } const c = pbChip(); if (!c) return; const prac = G.R && G.R.mode === 'practice', b = PB.best(h.id), r = PB.range(h.id), v = b != null ? b : prac ? r : null;
    c.hidden = v == null; if (v == null) return; c.className = 'ss-pb ss-pb--' + pbCls(v, h.par); c.textContent = (b == null ? 'Range ' : 'Best ') + v; },
  holeOut(h, st, mode) { const r = PB.hole(h.id, st.picked ? 0 : st.strokes, mode);
    { const be = conn ? conn.backend : null, d = st.strokes - h.par, note = (k, n) => be ? MM.goals.asAwards(MM.goals.note(be, 'swing', k, n)) : []; // the daily goals: reported after the hole, never read by the sim
      const got = [].concat(note('hole'), !st.picked && st.putts === 1 ? note('oneputt') : [], !st.picked && d <= 0 ? note('par') : [], !st.picked && d <= -1 ? note('birdie') : []);
      goalAw = goalAw.concat(got); if (!G.ranked) got.forEach(a => UI.toast(`${a.chip}: ${a.name}`, 2600)); } // a ranked round shows them on its result card
    if (r === 'pb' && mode !== 'practice') { roundPB.add(G.hi); const t = document.querySelector('#card h2'); if (t) t.insertAdjacentHTML('beforeend', ' <span class="ss-pbtag">PB</span>'); }
    else if (r === 'pb') UI.toast('Range best ' + st.strokes);
    if (r) { const c = pbChip(); if (c) { c.hidden = false; c.className = 'ss-pb ss-pb--' + pbCls(st.strokes, h.par); c.textContent = (mode === 'practice' && PB.best(h.id) == null ? 'Range ' : 'Best ') + (mode === 'practice' && PB.best(h.id) != null ? PB.best(h.id) : st.strokes); } } },
  menu() { ret = null; show('title'); },
  // the end of a round, on the core cards (core/GAME-CONTRACT.md): a Daily Round on MMStudiosUI.result (the percentile line, the streaks,
  // one orange Share with the challenge link, Boards and Play again, the head-to-head of a challenge); any other round on resultCard
  // (Play again in orange, then Share and Menu). The golf scorecard is the panel of both.
  end(o) { const R = o.R, crs = (COURSES.find(c => c.id === (o.holes[0].spec || {}).course) || {}).name,
      title = R.mode === 'course' ? (R.label || `${crs || 'Free play'}${DOT}${o.holes.length} holes`) : R.mode === 'weekend' ? 'Weekend 9' : 'Round',
      par = o.holes.reduce((a, h) => a + h.par, 0), rec = o.rec, card = $('ssres'); $('card').classList.remove('on');
    const rpb = R.mode === 'course' && (o.holes.length === 9 || o.holes.length === 18 || R.label === AMEN.label) ? PB.round(o.holes.map(h => h.id), rec.total) : '';
    if (R.mode === 'daily' && R.key === MM.dateKey() && conn) goalAw = goalAw.concat(MM.goals.asAwards(MM.goals.note(conn.backend, 'swing', 'daily'))); // a daily goal
    const soc = SOC.end({ ...o, title: R.mode === 'daily' ? 'Daily round' : title }), aw = goalAw.concat(soc.earned); // the career: badges, a tier step, the vs card
    const earned = aw.length ? { list: aw, label: 'New from this round' } : undefined;
    // the match against the ghost (golf-v3/match.js): the result under the scorecard and a line in the share text ("Beat Alba_Tross 2 and 1")
    const ms = o.match && o.ghost && window.GolfMatch ? o.match : null, gname = o.ghost ? o.ghost.name || 'Friend' : '';
    const status0 = ms && ms.done ? SC.matchHTML(ms, gname, window.GolfMatch, { end: true }) : '', nextR = SOC.nextRow(soc.next, hs => { close(); round('course', hs, null, optFor(hs)); });
    const status = status0 || soc.status || nextR ? (() => { const d = UI.el(`<div style="display:flex;flex-direction:column;gap:10px">${status0}${soc.status}</div>`); if (nextR) d.append(nextR); return d; })() : undefined, shareLine = ms && ms.done ? window.GolfMatch.resultText(ms, gname) : undefined;
    const verdict = rec.toPar <= -2 ? 'A round to frame' : rec.toPar < 0 ? 'Under par' : rec.toPar === 0 ? 'Level par' : rec.toPar <= 3 ? 'Close to par' : 'Back tomorrow';
    if (TM) TM.playEnd('done', { total: rec.total, to_par: rec.toPar });
    card.hidden = false; delete document.body.dataset.card; document.body.dataset.card = 'end';
    const close = () => { card.hidden = true; card.innerHTML = ''; delete document.body.dataset.card; }, home = () => { close(); A.toMenu(); };
    const panel = p => p.append(UI.el(`<div style="display:flex;flex-direction:column;gap:12px">
      <div class="ss-score"><b>${fmt(rec.toPar)}</b>${rpb === 'pb' ? '<span class="ss-pbtag">PB</span>' : ''}<span>${rec.total} stroke${rec.total === 1 ? '' : 's'}${DOT}par ${par}${rec.precision ? `<br>${UI.icon('practice')} ${window.SSfD(rec.precision.avg)} from target` : ''}</span></div>
      ${(SC.ensureStyle(), SC.cardHTML({ holes: o.holes, strokes: rec.strokes, putts: rec.putts, title: R.mode === 'daily' ? `Daily round${DOT}${R.key}` : title, start: R.start || 1, dist: window.SSfD, pb: roundPB,
        extra: o.ghost ? [{ label: o.ghost.name || 'Friend', strokes: o.ghost.rec.strokes }] : [] }))}
      ${soc.strip}
      ${roundPB.size ? `<p class="mms-hint ss-pbkey"><i></i>Personal best on ${roundPB.size === 1 ? 'this hole' : roundPB.size + ' holes'}</p>` : ''}</div>`));
    let col;
    if (o.daily) col = UI.result(card, { game: 'swing', rec: o.daily, store: mstore, conn, practice: !o.ranked, head: verdict, panel, status, shareLine,
      onBoard: () => { home(); show('board'); }, onAgain: () => { close(); daily(R.key < MM.dateKey() ? R.key : undefined); }, onHome: home, earned }).el; // an earlier day plays again as practice
    else {
      const share = o.share.replace(/^Scout Swing · [^\n]*/, `Scout Swing${DOT}${title}`);
      const shareImg = async () => { try { const blob = await scoreImage({ rec, title, par, holes: o.holes, start: R.start || 1 }), f = new File([blob], 'scout-swing.png', { type: 'image/png' });
          if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f], text: share });
          else if (navigator.share) await navigator.share({ text: share });
          else { await navigator.clipboard.writeText(share); UI.toast('Copied'); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'scout-swing.png'; a.click(); } }
        catch (e) { if (e && e.name !== 'AbortError') UI.toast('Share is not available here'); } };
      // Challenge a friend (Amen Corner, a Full 18): the score and the link that opens the same holes
      const shareText = async () => { try { if (navigator.share) await navigator.share({ text: share }); else { await navigator.clipboard.writeText(share); UI.toast('Copied'); } }
        catch (e) { if (e && e.name !== 'AbortError') { try { await navigator.clipboard.writeText(share); UI.toast('Copied'); } catch (e2) { UI.toast('Share is not available here'); } } } };
      col = UI.resultCard(card, { game: 'swing', kicker: `${title}${DOT}Practice`, head: verdict, panel, status, sr: rec.strokes.map((s, k) => `hole ${k + 1}: ${s} on a par ${o.holes[k].par}`).join(', '),
        cta: { label: UI.WORDS.again, icon: 'again', attrs: 'data-again', onClick: () => { close(); round(lastRound ? lastRound[0] : R.mode, lastRound ? lastRound[1] : null, null, lastRound ? lastRound[2] : undefined); } },
        quiet: soc.challenge ? [{ label: soc.challenge.label, icon: 'share', attrs: 'data-challenge', onClick: soc.challenge.onClick }, { label: UI.WORDS.share, icon: 'share', attrs: 'data-share', onClick: shareImg }] // Beat my score: the link carries the score hole by hole
          : [R.link ? { label: 'Challenge a friend', icon: 'share', attrs: 'data-challenge', onClick: shareText } : null, { label: UI.WORDS.share, icon: 'share', attrs: 'data-share', onClick: shareImg }, { label: 'Menu', icon: 'today', attrs: 'data-menu', onClick: home }].filter(Boolean), onHome: home, earned }).el;
    }
    if (TM) TM.resultLink(col, { screen: o.daily ? 'daily result' : 'round result' });
    { const sp = card.querySelector('.ss-score'); if (sp) SCARD.mount(sp.parentNode, { ...cardOpts({ rec, holes: o.holes, title: R.mode === 'daily' ? 'Daily round' : title, date: R.key, start: R.start }), // the share card on every round-complete card
      text: String(o.share || '').replace(/^Scout Swing · [^\n]*/, `Scout Swing${DOT}${R.mode === 'daily' ? 'Daily ' + R.key : title}`), toast: m => UI.toast(m) }); }
    col.querySelector('.mms-res__h').focus({ preventScroll: true }); } };
// the round's name and first hole number for a list of holes (a Beat my score link or the Up next row): Amen Corner, a nine or Full 18 of a grouped course, a course
const optFor = ids => { const k = ids.join(), of = c => holesOf(c).map(h => h.id).join();
  if (k === AMEN.ids.join()) return { label: AMEN.label, start: AMEN.start, link: swingUrl('amen') };
  for (const g of GROUPS) { if (k === of(g.front)) return { label: `${g.name}${DOT}Front 9`, start: 1 }; if (k === of(g.back)) return { label: `${g.name}${DOT}Back 9`, start: 10 };
    if (k === of(g.front) + ',' + of(g.back)) return { label: `${g.name}${DOT}Full 18`, start: 1, link: swingUrl(g.id + '18') }; }
  return undefined; };
SOC.init({ UI, A, round: (md, hs) => round(md, hs, null, optFor(hs)), courses: COURSES, today: () => (MM && MM.dateKey ? MM.dateKey() : new Date().toISOString().slice(0, 10)) });
// a friend, club, league or challenge link opened this page (CLUBS.md, SOCIAL.md): a challenge's sheet starts the round that answers it
if (conn) UI.acceptLinks(conn, { onChange: () => { if (last === 'title' && !menu.classList.contains('hide')) FILL.title(); }, onChallenge: () => daily(), onBoard: () => show('board') });
show('title');
if (qs.get('auto')) hide();
// ?mode=amen: Amen Corner; ?mode=augusta18 / lakes18: that course's Full 18 (the links in the share text)
{ const md = (qs.get('mode') || '').toLowerCase(), g = GROUPS.find(x => md === x.id + '18');
  if (md === 'amen') amenRound(); else if (g) groupRound(g, 'full'); }
