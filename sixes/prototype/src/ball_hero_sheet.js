import { createBallHero } from './ball_hero.js';
const list = [['bucks', 'bucksRed', 'London NW8 · Bucks red'], ['bg', 'red', 'Kolkata Test · BG red'], ['hopaburra', 'red', 'Melbourne · Boomerang Turf red'], ['hopaburra', 'white', 'T20 · Boomerang white'], ['bucks', 'pink', 'Day-night · pink']];
const q = new URLSearchParams(location.search), one = q.get('i'), size = +(q.get('s') || 300), ang = q.get('a');
list.forEach(([st, c, l], i) => {
  if (one != null && +one !== i) return;
  const d = document.createElement('div'); d.className = 'cell'; d.innerHTML = `<p>${l}</p>`; document.body.appendChild(d);
  createBallHero(d, { style: st, colour: c, size, still: true, angle: ang != null ? +ang : undefined });
});
window.__ready = true;
