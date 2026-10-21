import {
  newDraft, exportJson, importJson, nextFielderId, positionName, validateChallenge, PRESET_FIELDS,
  PITCH_HALF, PITCH_HALF_WIDTH_M, INNER_RING_M, isOutsideRing, isLegBehindSquare, maxOutsideRing, type ChallengeConfig,
} from './model';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const svg = $('ground') as unknown as SVGSVGElement;
const NS = 'http://www.w3.org/2000/svg';
let cfg: ChallengeConfig = newDraft();
let selected: string | null = null;

type Spec = { path: string; label: string; kind: 'num' | 'text' | 'select'; min?: number; max?: number; step?: number; opts?: string[] };
const SPECS: (Spec | string)[] = [
  'Challenge',
  { path: 'id', label: 'id', kind: 'text' }, { path: 'field.name', label: 'field name', kind: 'text' },
  { path: 'meta.credit', label: 'credit (u/…)', kind: 'text' },
  { path: 'field.restrictions', label: 'restrictions', kind: 'select', opts: ['standard', 'powerplay', 'none'] },
  { path: 'field.captain', label: 'captain AI', kind: 'select', opts: ['passive', 'balanced', 'aggressive'] },
  { path: 'ground.boundaryRadiusM', label: 'boundary radius m', kind: 'num', min: 45, max: 90, step: 1 },
  'Pitch & outfield',
  { path: 'pitch.greenness', label: 'greenness', kind: 'num', min: 0, max: 1, step: 0.05 },
  { path: 'pitch.wearStart', label: 'wear at start', kind: 'num', min: 0, max: 1, step: 0.05 },
  { path: 'pitch.bounceVariance', label: 'bounce variance', kind: 'num', min: 0, max: 1, step: 0.05 },
  { path: 'outfield.speed', label: 'outfield', kind: 'select', opts: ['fast', 'medium', 'slow', 'wet'] },
  { path: 'outfield.muRoll', label: 'μ roll', kind: 'num', min: 0.5, max: 1.8, step: 0.05 },
  { path: 'ballAgeOvers', label: 'ball age (overs)', kind: 'num', min: 0, max: 80, step: 1 },
  'Wind',
  { path: 'wind.speedMps', label: 'speed m/s', kind: 'num', min: 0, max: 6, step: 0.1 },
  { path: 'wind.directionDeg', label: 'from direction °', kind: 'num', min: 0, max: 360, step: 5 },
  'Bowler 1',
  { path: 'bowlers.0.name', label: 'name', kind: 'text' },
  { path: 'bowlers.0.type', label: 'type', kind: 'select', opts: ['pace', 'spin'] },
  { path: 'bowlers.0.style', label: 'style', kind: 'select', opts: ['seam', 'swing', 'offspin', 'legspin', 'leftarm-orthodox'] },
  { path: 'bowlers.0.arm', label: 'arm', kind: 'select', opts: ['R', 'L'] },
  { path: 'bowlers.0.paceKph', label: 'pace kph', kind: 'num', min: 60, max: 160, step: 1 },
  { path: 'bowlers.0.tellSalience', label: 'tell salience', kind: 'num', min: 0, max: 1, step: 0.05 },
  'Bowler 2',
  { path: 'bowlers.1.name', label: 'name', kind: 'text' },
  { path: 'bowlers.1.type', label: 'type', kind: 'select', opts: ['pace', 'spin'] },
  { path: 'bowlers.1.style', label: 'style', kind: 'select', opts: ['seam', 'swing', 'offspin', 'legspin', 'leftarm-orthodox'] },
  { path: 'bowlers.1.arm', label: 'arm', kind: 'select', opts: ['R', 'L'] },
  { path: 'bowlers.1.paceKph', label: 'pace kph', kind: 'num', min: 60, max: 160, step: 1 },
  { path: 'bowlers.1.tellSalience', label: 'tell salience', kind: 'num', min: 0, max: 1, step: 0.05 },
];
const getP = (o: unknown, p: string): unknown => p.split('.').reduce<unknown>((a, k) => (a as Record<string, unknown> | undefined)?.[k], o);
const setP = (o: unknown, p: string, v: unknown) => {
  const ks = p.split('.'); let a = o as Record<string, unknown>;
  for (const k of ks.slice(0, -1)) { a[k] ??= {}; a = a[k] as Record<string, unknown>; }
  a[ks.at(-1)!] = v;
};

function buildForm() {
  const form = $('params'); form.innerHTML = '';
  let fs: HTMLElement = form;
  for (const s of SPECS) {
    if (typeof s === 'string') { fs = document.createElement('fieldset'); fs.innerHTML = `<legend>${s}</legend>`; form.append(fs); continue; }
    if (s.path.startsWith('bowlers.1') && cfg.bowlers.length < 2) continue;
    const lab = document.createElement('label'); lab.textContent = s.label;
    const el = s.kind === 'select' ? document.createElement('select') : document.createElement('input');
    if (el instanceof HTMLSelectElement) el.innerHTML = s.opts!.map((o) => `<option>${o}</option>`).join('');
    else { el.type = s.kind === 'num' ? 'number' : 'text'; if (s.min !== undefined) el.min = String(s.min); if (s.max !== undefined) el.max = String(s.max); if (s.step) el.step = String(s.step); }
    el.value = String(getP(cfg, s.path) ?? '');
    el.addEventListener('input', () => { setP(cfg, s.path, s.kind === 'num' ? Number(el.value) : el.value); refresh(false); });
    fs.append(lab, el);
  }
}

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, parent: Element = svg) {
  const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); parent.append(e); return e;
}

function drawGround(badIds: Set<string>) {
  svg.innerHTML = '';
  const R = cfg.ground.boundaryRadiusM;
  el('circle', { cx: 0, cy: 0, r: R, fill: '#2f8f3a', stroke: '#fff', 'stroke-width': 0.5 });
  el('circle', { cx: 0, cy: 0, r: INNER_RING_M, fill: 'none', stroke: '#fff', 'stroke-dasharray': '1.5 1.5', 'stroke-width': 0.3 });
  el('rect', { x: -PITCH_HALF_WIDTH_M, y: -PITCH_HALF, width: PITCH_HALF_WIDTH_M * 2, height: PITCH_HALF * 2, fill: '#d8c58a' });
  // leg-side behind-square zone (right-hander): x<0, y< -PITCH_HALF in config space => svg y > PITCH_HALF
  el('path', { d: `M0,${PITCH_HALF} L${-R},${PITCH_HALF} A${R},${R} 0 0 0 0,${R} Z`, fill: '#ff7a1a22' });
  el('text', { x: -40, y: PITCH_HALF + 6, 'font-size': 2.5, fill: '#ffb37a' }).textContent = 'leg, behind square (max 2)';
  el('text', { x: -R + 4, y: -R + 30, 'font-size': 3, fill: '#fff9' }).textContent = 'LEG';
  el('text', { x: R - 12, y: -R + 30, 'font-size': 3, fill: '#fff9' }).textContent = 'OFF';
  el('circle', { cx: 0, cy: PITCH_HALF, r: 1.2, fill: '#ff7a1a' }); // Scout (striker), svg y = -cfg.y
  el('circle', { cx: 0, cy: PITCH_HALF + 2.2, r: 0.9, fill: '#ddd' }); // keeper
  el('circle', { cx: 0, cy: -PITCH_HALF - 2, r: 0.9, fill: '#ddd' }); // bowler
  // wind arrow (direction wind blows FROM, 0 = from bowler's end)
  const w = cfg.wind, a = (w.directionDeg * Math.PI) / 180, L = 4 + w.speedMps * 2;
  const g = el('g', { transform: `translate(${R - 8},${-R + 8})` });
  el('line', { x1: Math.sin(a) * L / 2, y1: -Math.cos(a) * L / 2, x2: -Math.sin(a) * L / 2, y2: Math.cos(a) * L / 2, stroke: '#9cf', 'stroke-width': 0.8, 'marker-end': 'url(#arr)' }, g);
  const defs = el('defs', {}); const m = el('marker', { id: 'arr', viewBox: '0 0 4 4', refX: 2, refY: 2, markerWidth: 3, markerHeight: 3, orient: 'auto' }, defs);
  el('path', { d: 'M0,0 L4,2 L0,4 z', fill: '#9cf' }, m);
  el('text', { x: -4, y: L / 2 + 4, 'font-size': 2.5, fill: '#9cf' }, g).textContent = `${w.speedMps} m/s`;

  for (const f of cfg.field.fielders) {
    const gg = el('g', { class: `fielder${f.id === selected ? ' sel' : ''}${badIds.has(f.id) ? ' bad' : ''}`, transform: `translate(${f.x},${-f.y})` });
    el('circle', { r: 1.4, fill: isOutsideRing(f) ? '#1d3c8f' : '#3a6be0', stroke: '#fff', 'stroke-width': 0.2 }, gg);
    el('text', { x: 2, y: 1, 'font-size': 2.6, fill: '#fff' }, gg).textContent = f.role;
    gg.addEventListener('pointerdown', (e) => startDrag(e, f.id));
    gg.addEventListener('contextmenu', (e) => { e.preventDefault(); removeFielder(f.id); });
  }
}

function toWorld(e: PointerEvent | MouseEvent) {
  const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
  const p = pt.matrixTransform(svg.getScreenCTM()!.inverse());
  return { x: Math.round(p.x * 10) / 10, y: Math.round(-p.y * 10) / 10 };
}
function startDrag(e: PointerEvent, id: string) {
  e.preventDefault(); selected = id; const f = cfg.field.fielders.find((x) => x.id === id)!;
  const autoName = f.role === positionName(f.x, f.y);
  const move = (ev: PointerEvent) => { const p = toWorld(ev); f.x = p.x; f.y = p.y; if (autoName) f.role = positionName(f.x, f.y); refresh(false); };
  const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); refresh(true); };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  refresh(false);
}
function removeFielder(id: string) { cfg.field.fielders = cfg.field.fielders.filter((f) => f.id !== id); if (selected === id) selected = null; refresh(true); }
svg.addEventListener('dblclick', (e) => {
  const p = toWorld(e); const id = nextFielderId(cfg.field.fielders);
  cfg.field.fielders.push({ id, role: positionName(p.x, p.y), x: p.x, y: p.y, skill: 0.6 }); selected = id; refresh(true);
});
svg.addEventListener('pointermove', (e) => { const p = toWorld(e); $('readout').textContent = `x ${p.x}  y ${p.y}  · ${positionName(p.x, p.y)}`; });
window.addEventListener('keydown', (e) => { if ((e.key === 'Delete' || e.key === 'Backspace') && selected && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) removeFielder(selected); });

function drawTable() {
  const t = $('fielders');
  t.innerHTML = '<tr><th>id</th><th>role</th><th>x</th><th>y</th><th>skill</th><th></th></tr>';
  for (const f of cfg.field.fielders) {
    const tr = document.createElement('tr');
    for (const k of ['id', 'role', 'x', 'y', 'skill'] as const) {
      const td = document.createElement('td'); const inp = document.createElement('input');
      inp.value = String(f[k]); if (k !== 'id' && k !== 'role') { inp.type = 'number'; inp.step = k === 'skill' ? '0.05' : '0.5'; }
      inp.addEventListener('change', () => { (f as unknown as Record<string, unknown>)[k] = inp.type === 'number' ? Number(inp.value) : inp.value; refresh(false); });
      td.append(inp); tr.append(td);
    }
    const td = document.createElement('td'); const b = document.createElement('button'); b.textContent = '✕'; b.onclick = () => removeFielder(f.id); td.append(b); tr.append(td);
    t.append(tr);
  }
}

function refresh(full: boolean) {
  const issues = validateChallenge(cfg);
  const bad = new Set<string>();
  issues.forEach((i) => { const m = /^field\.fielders\[(\d+)\]/.exec(i.path); if (m && i.level === 'error') bad.add(cfg.field.fielders[Number(m[1])]?.id ?? ''); });
  drawGround(bad);
  if (full) drawTable();
  const fs = cfg.field.fielders;
  $('count').textContent = `(${fs.length}/9 · outside ring ${fs.filter(isOutsideRing).length}/${maxOutsideRing(cfg.field.restrictions)} · leg behind sq ${fs.filter(isLegBehindSquare).length}/2)`;
  $('issues').innerHTML = issues.length ? issues.map((i) => `<li class="${i.level}">${i.level === 'error' ? '✖' : '⚠'} <code>${i.path}</code> ${i.message}</li>`).join('') : '<li class="ok">✔ Valid — ready to export</li>';
  ($('json') as HTMLTextAreaElement).value = exportJson(cfg);
}

function load(c: ChallengeConfig) { cfg = c; selected = null; buildForm(); refresh(true); }

const preset = $('preset') as HTMLSelectElement;
preset.innerHTML = '<option value="">Load preset field…</option>' + Object.entries(PRESET_FIELDS).map(([k, f]) => `<option value="${k}">${f.name}</option>`).join('');
preset.onchange = () => { const f = PRESET_FIELDS[preset.value]; if (f) { cfg.field = structuredClone(f); preset.value = ''; buildForm(); refresh(true); } };
$('new').onclick = () => load(newDraft());
$('export').onclick = () => {
  const errs = validateChallenge(cfg).filter((i) => i.level === 'error');
  if (errs.length && !confirm(`${errs.length} validation error(s). Export anyway?`)) return;
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportJson(cfg)], { type: 'application/json' }));
  a.download = `scout-smash-field-${cfg.id}.json`; a.click(); URL.revokeObjectURL(a.href);
};
const file = $('file') as HTMLInputElement;
$('import').onclick = () => file.click();
const doImport = (text: string) => { const r = importJson(text); if (!r.config) { alert(r.errors.join('\n')); return; } load(r.config); if (r.errors.length) alert(`Imported with ${r.errors.length} error(s) — see Validation.`); };
file.onchange = async () => { const f = file.files?.[0]; if (f) doImport(await f.text()); file.value = ''; };
$('apply-json').onclick = () => doImport(($('json') as HTMLTextAreaElement).value);

load(cfg);
