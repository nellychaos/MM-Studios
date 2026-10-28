// Scout Swing v4 boot: runs before the game modules. Applies saved settings that the engine reads from the URL
// (?lowfx=1, ?set=) without a reload, so world.js / game.js see them exactly as before. Dev: ?unlock=all opens every set.
(function () { try {
  const q = new URLSearchParams(location.search), ls = localStorage; let ch = false;
  if (ls.getItem('ss.lowfx') === '1' && !q.has('lowfx')) { q.set('lowfx', '1'); ch = true; }
  if (q.get('unlock') === 'all') ls.setItem('ss.unlockAll', '1'); if (q.get('unlock') === 'none') ls.removeItem('ss.unlockAll');
  const eq = ls.getItem('ss.set'); if (eq && eq !== 'starter' && !q.has('set')) { q.set('set', eq); ch = true; }
  if (ch) history.replaceState(null, '', location.pathname + '?' + q.toString() + location.hash);
  if (ls.getItem('ss.lefty') === '1') document.documentElement.classList.add('lefty');
} catch (e) {} })();
