// Scout Swing collectibles (Nelson 2026-12-02): cosmetic items earned by playing. Four kinds, each a small procedural three.js model
// (no downloads): golf balls, club finishes, Scout's hats and ball trails. Everything here is looks only: nothing reaches the sim,
// the rules or the stroke log, so a ranked round and its server replay are the same whatever is equipped. The club *sets*
// (sim.js SETS, the Bag) stay the earned equipment that changes play; a finish only tints the set's own club model.
// Storage: localStorage ss.col.v1 = { v, own: [ids], eq: { ball, club, hat, trail }, st: { counters }, seen: [ids] }.
// In play: game.js calls sync() every frame (cheap compares; the hat is one mesh, one draw call, no shadow) and the tracer takes the
// trail's colours. The Locker (ui/locker.js) shows the catalog on one shared preview renderer (one WebGL context, reused, never leaked).
import * as THREE from 'three';
import { clubGeometry, clubMaterial } from './clubs3d.js';
import { clubSpec } from './scout.js';

export const CATS = [{ id: 'ball', label: 'Balls' }, { id: 'club', label: 'Clubs' }, { id: 'hat', label: 'Hats' }, { id: 'trail', label: 'Trails' }];
export const RARITY = { common: '#B9BEC6', rare: '#5FA8FF', epic: '#B57CFF', legendary: '#F4C04A' };
const AUG = c => c === 'augusta' || c === 'augusta_front', LAKES = c => c === 'lakes' || c === 'lakes_front', AMEN = ['au2', 'au3', 'au4']; // Augusta 11, 12, 13
// unlock: { k: counter, n: target, t: the words }. A starter item has no unlock.
export const ITEMS = [
  // ---- balls: the ball in play (unlit, so the colour and pattern read at any distance) and the studio model (dimples, sheen) ----
  { id: 'ball-white', cat: 'ball', name: 'Tour White', rarity: 'common', desc: 'The classic. Clean white cover, orange alignment line.', look: { base: '#FFFFFF', pat: 'line', acc: '#FF5408', met: 0, rough: .35 } },
  { id: 'ball-gold', cat: 'ball', name: 'Gold Pro', rarity: 'epic', desc: 'Polished gold urethane. For rounds under par.', look: { base: '#F2C24A', base2: '#B98522', pat: 'grad', acc: '#FFF1BE', met: .75, rough: .22 }, unlock: { k: 'under', n: 1, t: 'Finish a round under par' } },
  { id: 'ball-azalea', cat: 'ball', name: 'Azalea Pink', rarity: 'rare', desc: 'Pink as the banks of the thirteenth.', look: { base: '#F59AC6', pat: 'dots', acc: '#FFFFFF', met: 0, rough: .4 }, unlock: { k: 'c_augusta', n: 1, t: 'Finish a round at Augusta National' } },
  { id: 'ball-emerald', cat: 'ball', name: 'Links Emerald', rarity: 'rare', desc: 'Deep green with a white equator, for the coast.', look: { base: '#1E9E62', pat: 'band', acc: '#F4F4EE', met: .1, rough: .35 }, unlock: { k: 'c_saltmarsh', n: 1, t: 'Finish a round at Saltmarsh' } },
  { id: 'ball-neon', cat: 'ball', name: 'Sunset Neon', rarity: 'epic', desc: 'Orange to magenta, glowing in flight.', look: { base: '#FF7A2E', base2: '#D6208F', pat: 'grad', acc: '#FFE07A', met: 0, rough: .3, glow: .35 }, unlock: { k: 'daily', n: 3, t: 'Play 3 Daily rounds' } },
  { id: 'ball-magma', cat: 'ball', name: 'Magma Core', rarity: 'legendary', desc: 'Black shell, molten cracks. Earned with an eagle.', look: { base: '#22110B', pat: 'cracks', acc: '#FF6A1A', met: .2, rough: .5, glow: .9 }, unlock: { k: 'eagle', n: 1, t: 'Make an eagle (or better)' } },
  // ---- club finishes: a tint over the set's own club, on the club Scout swings ----
  { id: 'club-steel', cat: 'club', name: 'Classic Steel', rarity: 'common', desc: "The set's own factory finish.", look: { tint: null } },
  { id: 'club-black', cat: 'club', name: 'Tour Blackout', rarity: 'rare', desc: 'Black PVD over every head. Quiet at address.', look: { tint: '#3B3D44' }, unlock: { k: 'rounds', n: 5, t: 'Finish 5 rounds' } },
  { id: 'club-gold', cat: 'club', name: 'Augusta Gold', rarity: 'legendary', desc: 'Gold-plated heads for a Georgia birdie.', look: { tint: '#FFC95A' }, unlock: { k: 'b_augusta', n: 1, t: 'Make a birdie at Augusta National' } },
  { id: 'club-cobalt', cat: 'club', name: 'Sydney Cobalt', rarity: 'epic', desc: 'Harbour blue anodised heads.', look: { tint: '#6E97FF' }, unlock: { k: 'oneputt', n: 5, t: 'Hole 5 one-putts' } },
  { id: 'club-persimmon', cat: 'club', name: 'Vintage Persimmon', rarity: 'rare', desc: 'Warm oiled-wood tone, an old pro\'s bag.', look: { tint: '#B5703A' }, unlock: { k: 'c_heron', n: 1, t: 'Finish a round at Heron Pines' } },
  // ---- hats: on Scout's head, one vertex-coloured mesh each ----
  { id: 'hat-none', cat: 'hat', name: 'No Hat', rarity: 'common', desc: 'Ears out, wind in the fur.', look: { model: 'none' } },
  { id: 'hat-cap', cat: 'hat', name: 'Classic Cap', rarity: 'common', desc: 'MM orange crown, dark peak.', look: { model: 'cap', c1: '#FF5408', c2: '#1B1714' } },
  { id: 'hat-bucket', cat: 'hat', name: 'Bucket Hat', rarity: 'rare', desc: 'Soft khaki bucket for your first birdie.', look: { model: 'bucket', c1: '#C9B68A', c2: '#5E5134' }, unlock: { k: 'birdie', n: 1, t: 'Make a birdie' } },
  { id: 'hat-visor', cat: 'hat', name: 'Green Visor', rarity: 'epic', desc: 'Champion green, earned round Amen Corner.', look: { model: 'visor', c1: '#0B6B43', c2: '#F2EBE8' }, unlock: { k: 'amen', n: 1, t: 'Play Amen Corner (Augusta 11, 12, 13)' } },
  { id: 'hat-akubra', cat: 'hat', name: 'Aussie Akubra', rarity: 'epic', desc: 'Wide felt brim for the Sydney sun.', look: { model: 'akubra', c1: '#7A5233', c2: '#2A1C12' }, unlock: { k: 'c_lakes', n: 1, t: 'Finish a round at The Lakes' } },
  { id: 'hat-crown', cat: 'hat', name: 'Crown', rarity: 'legendary', desc: 'For the king of the course.', look: { model: 'crown', c1: '#F4C04A', c2: '#D23A4E' }, unlock: { k: 'under', n: 3, t: 'Finish 3 rounds under par' } },
  // ---- trails: the flight tracer's core and edge ----
  { id: 'trail-white', cat: 'trail', name: 'Crisp White', rarity: 'common', desc: 'The broadcast tracer.', look: { core: '#FFFFFF', edge: '#FFE0A8', w: 1 } },
  { id: 'trail-gold', cat: 'trail', name: 'Golden Ribbon', rarity: 'epic', desc: 'A wider gold ribbon behind every shot.', look: { core: '#FFF0B0', edge: '#F2A81E', w: 1.3 }, unlock: { k: 'parstreak', n: 3, t: 'Par or better on 3 holes in a row' } },
  { id: 'trail-azalea', cat: 'trail', name: 'Azalea Petals', rarity: 'rare', desc: 'Petal pink, blush edge.', look: { core: '#FFE6F2', edge: '#F2609F', w: 1.1, petals: true }, unlock: { k: 'c_augusta_b', n: 1, t: 'Finish a round on Augusta\'s Back 9' } },
  { id: 'trail-mist', cat: 'trail', name: 'Coastal Mist', rarity: 'rare', desc: 'Sea-spray blue, soft as fog.', look: { core: '#EEF9FF', edge: '#5DBFE0', w: 1.15 }, unlock: { k: 'c_alpine', n: 1, t: 'Finish a round at Arvenwald' } },
  { id: 'trail-ember', cat: 'trail', name: 'Ember', rarity: 'legendary', desc: 'A hot orange streak. Ten rounds in.', look: { core: '#FFD9A0', edge: '#FF4A08', w: 1.25 }, unlock: { k: 'rounds', n: 10, t: 'Finish 10 rounds' } }];
export const BY = Object.fromEntries(ITEMS.map(i => [i.id, i]));
const STARTER = ['ball-white', 'club-steel', 'hat-none', 'hat-cap', 'trail-white'], DEF = { ball: 'ball-white', club: 'club-steel', hat: 'hat-cap', trail: 'trail-white' };
const KEY = 'ss.col.v1', ls = (() => { try { return localStorage; } catch (e) { return null; } })();
let S = null;
function load() { if (S) return S; let d = null; try { d = JSON.parse(ls && ls.getItem(KEY) || 'null'); } catch (e) { d = null; }
  S = { v: 1, own: [], eq: { ...DEF }, st: {}, seen: [] }; if (d && typeof d === 'object') { S.own = Array.isArray(d.own) ? d.own.filter(id => BY[id]) : []; S.st = d.st && typeof d.st === 'object' ? d.st : {}; S.seen = Array.isArray(d.seen) ? d.seen : [];
    for (const c of CATS) if (d.eq && BY[d.eq[c.id]] && BY[d.eq[c.id]].cat === c.id) S.eq[c.id] = d.eq[c.id]; }
  for (const id of STARTER) if (!S.own.includes(id)) S.own.push(id);
  for (const c of CATS) if (!owns(S.eq[c.id])) S.eq[c.id] = DEF[c.id]; return S; }
function save() { try { ls && ls.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode: this session only */ } }
const unlockAll = () => { try { return ls && ls.getItem('ss.unlockAll') === '1'; } catch (e) { return false; } };
export function owns(id) { load(); return !!BY[id] && (S.own.includes(id) || unlockAll()); }
export function equipped(cat) { load(); return BY[S.eq[cat]] || BY[DEF[cat]]; }
export function count(k) { load(); return +S.st[k] || 0; }
export function progress(it) { if (!it.unlock) return { n: 1, of: 1 }; return { n: Math.min(it.unlock.n, count(it.unlock.k)), of: it.unlock.n }; }
export function stats() { load(); const n = ITEMS.filter(i => owns(i.id)).length; return { own: n, of: ITEMS.length, fresh: ITEMS.filter(i => owns(i.id) && i.unlock && !S.seen.includes(i.id)).length }; }
export function markSeen(id) { load(); if (!S.seen.includes(id)) { S.seen.push(id); save(); } }
export function isNew(id) { load(); return owns(id) && !!BY[id].unlock && !S.seen.includes(id); }
const subs = new Set(); export const onChange = f => (subs.add(f), () => subs.delete(f)); const emit = w => subs.forEach(f => { try { f(w); } catch (e) { /* a listener's own fault */ } });
export function equip(id) { load(); const it = BY[id]; if (!it || !owns(id)) return false; S.eq[it.cat] = id; markSeen(id); save(); emit({ equip: id }); return true; }
// the counters: bump them, then every item whose target is met and is not owned yet is unlocked; returns the new ones
function bump(k, by = 1, max) { S.st[k] = max ? Math.max(+S.st[k] || 0, by) : (+S.st[k] || 0) + by; }
function grant() { const got = []; for (const it of ITEMS) if (it.unlock && !S.own.includes(it.id) && count(it.unlock.k) >= it.unlock.n) { S.own.push(it.id); got.push(it); } if (got.length) { save(); emit({ got }); } else save(); return got; }
let streak = 0, amen = new Set();
// a hole is out (ui/ui.js SSUI.holeOut): h the hole, st its state, mode the round's mode. Practice counts too (the Range is a real hole)
export function noteHole(h, st, mode) { load(); if (!h || !st || st.picked) { streak = 0; return []; } const d = st.strokes - h.par, c = (h.spec || {}).course || '';
  if (d <= -1) { bump('birdie'); if (AUG(c)) bump('b_augusta'); } if (d <= -2) bump('eagle'); if (st.putts === 1) bump('oneputt');
  streak = d <= 0 ? streak + 1 : 0; bump('parstreak', streak, true);
  if (AMEN.includes(h.id.split('@')[0])) { amen.add(h.id.split('@')[0]); if (amen.size >= 3) bump('amen', 1, true); }
  return grant(); }
// a round is over (SSUI.end): o.rec the record, o.R the round, o.holes the holes
export function noteRound(o) { load(); streak = 0; amen = new Set(); if (!o || !o.rec || !o.R) return []; const c = ((o.holes && o.holes[0] && o.holes[0].spec) || {}).course || '';
  bump('rounds'); if (o.R.mode === 'daily') bump('daily'); if (o.rec.toPar < 0) bump('under');
  if (o.R.mode === 'course' && c) { bump('c_' + (AUG(c) ? 'augusta' : LAKES(c) ? 'lakes' : c)); if (c === 'augusta') bump('c_augusta_b'); }
  return grant(); }
export function _reset() { S = null; try { ls && ls.removeItem(KEY); } catch (e) { /* */ } load(); emit({}); } // dev and tests

// ---------- the models ----------
// merge parts into one non-indexed geometry with vertex colours: one mesh, one draw call
function merge(parts) { const P = [], N = [], C = [], col = new THREE.Color();
  for (const [g0, hex, m] of parts) { const g = (g0.index ? g0.toNonIndexed() : g0); if (m) g.applyMatrix4(m); g.computeVertexNormals(); col.set(hex); const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(col.r, col.g, col.b); } if (g !== g0) g.dispose(); g0.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeBoundingSphere(); return g; }
const M4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
// a hat in head units: the skull is a unit sphere whose top is the origin (its centre at y = -1); +z is the way Scout faces
const HATG = {};
export function hatGeometry(model, c1, c2) { const k = model + c1 + c2; if (HATG[k]) return HATG[k]; let parts = [];
  if (model === 'cap') parts = [[new THREE.SphereGeometry(1.07, 22, 10, 0, Math.PI * 2, 0, Math.PI * .5), c1, M4(0, -.93, 0, 0, 0, 0, 1, .86, 1.02)],
    [new THREE.CylinderGeometry(.82, .82, .05, 22, 1, false, -Math.PI * .5, Math.PI), c2, M4(0, -.9, .62, -.16, 0, 0, 1, 1, 1.25)],
    [new THREE.SphereGeometry(.11, 8, 6), c1, M4(0, .02, 0)], [new THREE.TorusGeometry(1.06, .045, 6, 28), c2, M4(0, -.93, 0, Math.PI / 2)]];
  else if (model === 'visor') parts = [[new THREE.CylinderGeometry(1.06, 1.1, .34, 26, 1, true), c1, M4(0, -.78, 0)], [new THREE.TorusGeometry(1.08, .05, 6, 28), c2, M4(0, -.62, 0, Math.PI / 2)],
    [new THREE.CylinderGeometry(1.0, 1.0, .05, 22, 1, false, -Math.PI * .5, Math.PI), c1, M4(0, -.9, .68, -.12, 0, 0, 1, 1, 1.32)], [new THREE.TorusGeometry(1.1, .035, 6, 28), c2, M4(0, -.95, 0, Math.PI / 2)]];
  else if (model === 'bucket') parts = [[new THREE.CylinderGeometry(.78, 1.05, .78, 22, 1), c1, M4(0, -.36, 0)], [new THREE.SphereGeometry(.78, 18, 6, 0, Math.PI * 2, 0, Math.PI * .5), c1, M4(0, .02, 0, 0, 0, 0, 1, .22, 1)],
    [new THREE.CylinderGeometry(1.04, 1.62, .32, 26, 1, true), c1, M4(0, -.88, 0)], [new THREE.CylinderGeometry(1.04, 1.07, .16, 22, 1, true), c2, M4(0, -.66, 0)]];
  else if (model === 'akubra') { const crown = new THREE.CylinderGeometry(.8, .96, .82, 22, 3); const p = crown.attributes.position; // the pinch: the crown's top dented down the middle, front to back
    for (let i = 0; i < p.count; i++) if (p.getY(i) > .4) { const x = p.getX(i); p.setY(i, p.getY(i) - .18 * Math.max(0, 1 - Math.abs(x) / .5)); }
    parts = [[crown, c1, M4(0, -.3, 0)], [new THREE.CylinderGeometry(.97, 1.0, .2, 22, 1, true), c2, M4(0, -.6, 0)], [new THREE.CylinderGeometry(2.0, 2.0, .07, 30), c1, M4(0, -.74, 0, .08, 0, 0, 1, 1, .96)],
      [new THREE.TorusGeometry(2.0, .045, 5, 34), c2, M4(0, -.74, 0, Math.PI / 2 + .08)]]; }
  else if (model === 'crown') { parts = [[new THREE.CylinderGeometry(.9, .86, .42, 24, 1, true), c1, M4(0, -.62, 0)], [new THREE.TorusGeometry(.9, .07, 6, 28), c1, M4(0, -.42, 0, Math.PI / 2)], [new THREE.TorusGeometry(.87, .06, 6, 28), c1, M4(0, -.84, 0, Math.PI / 2)]];
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, x = Math.sin(a) * .88, z = Math.cos(a) * .88;
      parts.push([new THREE.ConeGeometry(.2, .52, 4), c1, M4(x, -.16, z, 0, a, 0)], [new THREE.SphereGeometry(.09, 8, 6), '#FFF6D8', M4(x * 1.0, .14, z * 1.0)], [new THREE.OctahedronGeometry(.12), i % 2 ? '#3E7BFF' : c2, M4(x * 1.07, -.62, z * 1.07, 0, a, 0, .7, 1, .5)]); } }
  return HATG[k] = parts.length ? merge(parts) : null; }
const HATM = {}; export function hatMaterial(model) { const gold = model === 'crown', k = gold ? 'g' : 'f'; return HATM[k] || (HATM[k] = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: gold ? .32 : .82, metalness: gold ? .6 : 0, side: THREE.DoubleSide })); }
// a ball's cover: a small equirect canvas (base, pattern, dimple shading), shared by the ball in play and its preview
const BALLT = {};
export function ballTexture(id) { if (BALLT[id]) return BALLT[id]; const L = (BY[id] || BY['ball-white']).look; if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const x = cv.getContext('2d');
  if (L.pat === 'grad') { const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, L.base); g.addColorStop(1, L.base2 || L.base); x.fillStyle = g; } else x.fillStyle = L.base; x.fillRect(0, 0, 256, 128);
  x.fillStyle = L.acc; x.strokeStyle = L.acc;
  if (L.pat === 'line') { x.fillRect(0, 61, 256, 6); x.font = '800 15px sans-serif'; x.fillStyle = '#1B1714'; x.fillText('SCOUT', 100, 56); }
  else if (L.pat === 'band') x.fillRect(0, 54, 256, 20);
  else if (L.pat === 'grad') { x.globalAlpha = .55; x.fillRect(0, 62, 256, 4); x.globalAlpha = 1; }
  else if (L.pat === 'dots') for (let i = 0; i < 26; i++) { const px = (i * 97) % 256, py = 18 + (i * 53) % 92; x.beginPath(); for (let p = 0; p < 5; p++) { const a = p / 5 * Math.PI * 2; x.ellipse(px + Math.cos(a) * 4, py + Math.sin(a) * 4, 3.4, 2.2, a, 0, 7); } x.fill(); }
  else if (L.pat === 'cracks') { x.lineWidth = 2.2; x.shadowColor = L.acc; x.shadowBlur = 6; let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 16; i++) { let px = r() * 256, py = r() * 128; x.beginPath(); x.moveTo(px, py); for (let j = 0; j < 6; j++) { px += (r() - .5) * 40; py += (r() - .5) * 26; x.lineTo(px, py); } x.stroke(); } x.shadowBlur = 0; }
  // the dimples: a faint dark ring with a light centre on a hex lattice, so the cover reads as a golf ball up close
  for (let j = 0; j < 18; j++) for (let i = 0; i < 36; i++) { const px = (i + (j % 2) * .5) * 7.1, py = 4 + j * 7.1; x.fillStyle = 'rgba(0,0,0,.09)'; x.beginPath(); x.arc(px, py, 2.6, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.08)'; x.beginPath(); x.arc(px - .6, py - .6, 1.2, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; return BALLT[id] = t; }
// a club finish's material: the set's club material with a colour tint (its per-vertex metal and roughness kept)
const CLUBM = {};
export function clubFinishMaterial(id, kind = 'play') { const L = (BY[id] || {}).look || {}, base = clubMaterial(kind); if (!L.tint) return base; const k = id + kind; if (CLUBM[k]) return CLUBM[k];
  const m = base.clone(); m.onBeforeCompile = base.onBeforeCompile; m.customProgramCacheKey = base.customProgramCacheKey; m.color.set(L.tint); return CLUBM[k] = m; }

// ---------- in play ----------
const HAT = { mesh: null, id: null, fit: null, local: null }, ZQ = new THREE.Quaternion(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
// the top of Scout's skull in the head bone's frame, and the skull's size: from the body's vertices that follow the head bone most (the
// ears have bones of their own, so they are not in it), once, at the pose he stands in
function fitHead(sc) { const hb = sc.B && sc.B.head; if (!hb || !sc.model) return null; let best = null, top = -1e9, lo = 1e9, xs = [];
  sc.model.updateMatrixWorld(true); const p = new THREE.Vector3();
  sc.model.traverse(o => { if (!o.isSkinnedMesh || !o.skeleton) return; const bi = o.skeleton.bones.indexOf(hb); if (bi < 0) return; const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight;
    for (let i = 0; i < si.count; i++) { let b = si.getX(i), w = sw.getX(i); if (sw.getY(i) > w) { b = si.getY(i); w = sw.getY(i); } if (sw.getZ(i) > w) { b = si.getZ(i); w = sw.getZ(i); } if (sw.getW(i) > w) { b = si.getW(i); w = sw.getW(i); }
      if (b !== bi || w < .6) continue; o.getVertexPosition(i, p); o.localToWorld(p); const r = p.clone(); sc.root.worldToLocal(r); xs.push(r); if (r.y > top) { top = r.y; best = r.clone(); } lo = Math.min(lo, r.y); } });
  if (!best || xs.length < 20) return null;
  // the skull's half-width round its top: the spread of the head vertices in the top 40 % of the head
  const band = xs.filter(r => r.y > top - (top - lo) * .4); let rx = 0; for (const r of band) rx = Math.max(rx, Math.hypot(r.x - best.x, r.z - best.z)); 
  return { top: best, r: Math.max(.03, rx * .92) }; }
function dressHat(sc) { const it = equipped('hat'); if (HAT.id === it.id && HAT.mesh && HAT.mesh.parent === sc.B.head) return; if (HAT.mesh && HAT.mesh.parent) HAT.mesh.parent.remove(HAT.mesh);
  HAT.id = it.id; HAT.mesh = null; const g = hatGeometry(it.look.model, it.look.c1, it.look.c2); if (!g) return; if (!HAT.fit) HAT.fit = fitHead(sc); if (!HAT.fit) return;
  const m = new THREE.Mesh(g, hatMaterial(it.look.model)); m.name = 'hat-' + it.id; m.castShadow = false; m.frustumCulled = false; m.renderOrder = 1;
  // stand it on the skull's top in Scout's own frame (y up, z the way he faces), then hand it to the head bone, so it nods with him
  // once (the first hat, at address): placed in the world, attached, and its place in the bone's frame kept for every later hat, so a hat
  // put on mid-swing still sits where it would at address
  if (HAT.local) { m.position.copy(HAT.local.p); m.quaternion.copy(HAT.local.q); m.scale.copy(HAT.local.s); sc.B.head.add(m); HAT.mesh = m; return; }
  const f = HAT.fit, R = sc.root; R.updateMatrixWorld(true); _v.copy(f.top); _v.y -= f.r * .12; R.localToWorld(_v); m.position.copy(_v); R.getWorldQuaternion(m.quaternion); m.scale.setScalar(f.r * R.getWorldScale(new THREE.Vector3()).x);
  R.parent ? R.parent.add(m) : R.add(m); m.updateMatrixWorld(true); sc.B.head.attach(m); HAT.local = { p: m.position.clone(), q: m.quaternion.clone(), s: m.scale.clone() }; HAT.mesh = m; }
// every frame, from game.js: the hat on Scout, the finish on his club, the cover on the ball, the colours of the tracer and putt line
export function sync(o) { load(); const sc = o.scout;
  if (sc && sc.ready && sc.B && sc.B.head && sc.root.visible) { if (!HAT.fit && sc.phase === 0) HAT.fit = fitHead(sc); if (HAT.fit) dressHat(sc); }
  if (sc && sc.club) { const want = clubFinishMaterial(equipped('club').id); if (sc.club.material !== want) sc.club.material = want; }
  if (o.ball) { const it = equipped('ball'), t = ballTexture(it.id), m = o.ball.material; if (m.map !== t) { m.map = t; m.needsUpdate = true; } const c = o.inCup ? .85 : 1, g = 1 + (it.look.glow || 0) * .25; if (m.color.r !== c * g) m.color.setScalar(c * g); }
  const tr = equipped('trail'); if (o.fx && o.fx.tint && o.fx._trail !== tr.id) { o.fx.tint(tr.look.core, tr.look.edge, tr.look.w); o.fx._trail = tr.id; }
  if (o.line && o.line.material.userData.col !== tr.id) { o.line.material.color.set(tr.look.edge === '#FFE0A8' ? '#FFFFFF' : tr.look.edge); o.line.material.userData.col = tr.id; } }
export const trailLook = () => equipped('trail').look;

// ---------- the studio: one renderer for the Locker's turntable, the tiles and the unlock card ----------
let ST = null;
export function studio() { if (ST) return ST; if (typeof document === 'undefined') return null; const cv = document.createElement('canvas'); let r;
  try { r = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, powerPreference: 'low-power', preserveDrawingBuffer: true }); } catch (e) { return null; }
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1; r.outputColorSpace = THREE.SRGBColorSpace; r.setClearColor(0, 0);
  const sc = new THREE.Scene(), key = new THREE.DirectionalLight('#fff3e4', 2.6); key.position.set(1.4, 2.4, 2); const rim = new THREE.DirectionalLight('#9fc4ff', 1.2); rim.position.set(-2, 1, -1.6);
  sc.add(key, rim, new THREE.HemisphereLight('#f4f6ff', '#3a3028', .9));
  const pm = new THREE.PMREMGenerator(r), env = new THREE.Scene(); env.add(new THREE.Mesh(new THREE.SphereGeometry(5, 16, 8), new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: false, color: '#8c8680' })));
  const lamp = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.4), new THREE.MeshBasicMaterial({ color: '#ffffff' })); lamp.position.set(0, 3, 1); lamp.lookAt(0, 0, 0); env.add(lamp);
  const lamp2 = lamp.clone(); lamp2.position.set(-3, .5, -2); lamp2.lookAt(0, 0, 0); env.add(lamp2); sc.environment = pm.fromScene(env, .02).texture; pm.dispose();
  const pivot = new THREE.Group(); sc.add(pivot); const cam = new THREE.PerspectiveCamera(30, 1, .01, 50);
  return ST = { r, cv, sc, pivot, cam, cur: null, ctxLost: false }; }
// the model of an item, sized to a unit radius round its centre; cached
const MODELS = {};
export function model(id) { if (MODELS[id]) return MODELS[id]; const it = BY[id], L = it.look, g = new THREE.Group(); let R = 1;
  if (it.cat === 'ball') { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.MeshPhysicalMaterial({ map: ballTexture(id), roughness: L.rough, metalness: L.met, clearcoat: 1, clearcoatRoughness: .12, emissive: L.glow ? new THREE.Color(L.acc) : new THREE.Color(0), emissiveIntensity: (L.glow || 0) * .35, emissiveMap: L.glow ? ballTexture(id) : null }));
    m.rotation.z = .35; g.add(m); }
  else if (it.cat === 'club') { const sp = clubSpec('7i', 'starter'), cg = clubGeometry(sp, 'starter', { headOnly: true, shaftLen: .14 }); cg.computeBoundingBox(); const b = cg.boundingBox, c = b.getCenter(new THREE.Vector3()), s = 1.7 / b.getSize(new THREE.Vector3()).length();
    const m = new THREE.Mesh(cg, clubFinishMaterial(id, 'studio')); m.position.copy(c).multiplyScalar(-s); m.scale.setScalar(s); const w = new THREE.Group(); w.add(m); w.rotation.set(.15, -.6, 0); g.add(w); }
  else if (it.cat === 'hat') { const hg = hatGeometry(L.model, L.c1, L.c2);
    if (hg) { const m = new THREE.Mesh(hg, hatMaterial(L.model)); hg.computeBoundingBox(); const b = hg.boundingBox, c = b.getCenter(new THREE.Vector3()), s = 1.75 / b.getSize(new THREE.Vector3()).length(); m.scale.setScalar(s); m.position.copy(c).multiplyScalar(-s); m.rotation.x = .18; g.add(m); }
    else { const m = new THREE.Mesh(new THREE.TorusGeometry(.62, .07, 8, 40), new THREE.MeshStandardMaterial({ color: '#8A817C', roughness: .6 })); const bar = new THREE.Mesh(new THREE.BoxGeometry(1.36, .1, .1), m.material); bar.rotation.z = -Math.PI / 4; g.add(m, bar); } }
  else if (it.cat === 'trail') { // a shot's arc: the ribbon from the core to the edge colour, the ball at its head
    const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40; pts.push(new THREE.Vector3(-1.1 + t * 2.2, -.65 + Math.sin(t * Math.PI) * 1.05 - t * .25, (t - .5) * .5)); }
    const cur = new THREE.CatmullRomCurve3(pts), tg = new THREE.TubeGeometry(cur, 80, .055 * L.w, 10), cA = new THREE.Color(L.edge), cB = new THREE.Color(L.core), col = [], P = tg.attributes.position;
    for (let i = 0; i < P.count; i++) { const t = Math.min(1, Math.max(0, (P.getX(i) + 1.1) / 2.2)); const c = cA.clone().lerp(cB, t); col.push(c.r, c.g, c.b); } tg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const tm = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .95, toneMapped: false }); g.add(new THREE.Mesh(tg, tm));
    const glow = new THREE.Mesh(new THREE.TubeGeometry(cur, 60, .13 * L.w, 8), new THREE.MeshBasicMaterial({ color: L.edge, transparent: true, opacity: .22, depthWrite: false, toneMapped: false })); g.add(glow);
    const end = pts[pts.length - 1], b = new THREE.Mesh(new THREE.SphereGeometry(.12, 20, 14), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .3 })); b.position.copy(end); g.add(b);
    if (L.petals) { const pg = new THREE.CircleGeometry(.07, 6), pmt = new THREE.MeshBasicMaterial({ color: '#F7A3C8', side: THREE.DoubleSide, toneMapped: false }); for (let i = 0; i < 14; i++) { const p = cur.getPoint(.1 + i * .06); const q = new THREE.Mesh(pg, pmt); q.position.set(p.x + Math.sin(i * 7) * .14, p.y - .1 - (i % 3) * .07, p.z + Math.cos(i * 5) * .14); q.rotation.set(i, i * 2, 0); q.scale.set(1, .6, 1); g.add(q); } } R = 1.2; }
  return MODELS[id] = { g, R }; }
// render an item into the studio canvas at w x h CSS px; yaw turns the turntable
export function render(id, w, h, dpr, yaw = 0, tilt = 0) { const S0 = studio(); if (!S0 || S0.ctxLost) return null; const M = model(id), it = BY[id];
  if (S0.cur !== M.g) { if (S0.cur) S0.pivot.remove(S0.cur); S0.pivot.add(M.g); S0.cur = M.g; }
  S0.pivot.rotation.set(tilt, yaw, 0); const W0 = Math.round(w * dpr), H0 = Math.round(h * dpr); if (S0.cv.width !== W0 || S0.cv.height !== H0) S0.r.setSize(W0, H0, false);
  S0.cam.aspect = w / h; const d = M.R * (it.cat === 'trail' ? 4.6 : 4.1); S0.cam.position.set(0, d * .28, d); S0.cam.lookAt(0, 0, 0); S0.cam.updateProjectionMatrix(); S0.r.render(S0.sc, S0.cam); return S0.cv; }
// a still of an item as an image URL (the Locker's tiles, the unlock card); cached per id
const THUMB = {};
export function thumb(id, px = 88) { const k = id + '|' + px; if (THUMB[k]) return THUMB[k]; const yaw = BY[id].cat === 'club' ? .5 : BY[id].cat === 'trail' ? 0 : .6; const cv = render(id, px, px, 2, yaw, BY[id].cat === 'hat' ? .25 : 0); if (!cv) return null;
  try { return THUMB[k] = cv.toDataURL('image/png'); } catch (e) { return null; } }
