// Scout Golf: the 10 handmade holes (v2, flight golf), easiest first. Browser global: window.GolfHoles. Node: require('./holes.js').
//
// Hole format (metres; x right, y up the course; the boundary is a low rail round [0,0]..size):
//   id, name, par, size: [W, H], tee: [x, y], cup: [x, y]
//   fairway: [shape], green: shape, sand: [shape], water: [shape]   later layers win; anything else is rough
//   walls: [[x1, y1, x2, y2]]  low rails      posts: [[x, y, r]]  trees (height 3.6 r: a lob clears them, a punch does not)
//   slopes: [{ ...shape, g: [ax, ay] }]  m/s^2 pull on a rolling ball (the green arrows)      tip: one line for the player
//   shape = { rect: [x, y, w, h] } | { circle: [x, y, r] } | { poly: [[x, y], ...] }
// A full stock shot carries about 50 m and runs 5 to 8 m. Changing a ranked hole changes outcomes: add a new id instead.
(function (root) {
  const row = (x0, x1, y, step, r) => { const o = []; for (let x = x0; x <= x1 + 1e-9; x += step) o.push([Math.round(x * 10) / 10, y + ((o.length % 2) ? 1.2 : 0), r]); return o; };
  const H = [
    { id: 'tee-time', name: 'Tee Time', par: 3, size: [34, 54], tee: [17, 4], cup: [17, 45],
      fairway: [{ rect: [10, 2, 14, 36] }], green: { circle: [17, 45, 6] }, sand: [{ circle: [9.5, 41, 2.6] }, { circle: [24.5, 42, 2.4] }],
      slopes: [{ circle: [17, 45, 6], g: [0.18, 0] }], tip: 'Swipe up from the ball toward the flag. A longer swipe hits harder.' },

    { id: 'dog-leg-daisy', name: 'Dogleg Daisy', par: 4, size: [70, 92], tee: [12, 5], cup: [55, 80],
      fairway: [{ poly: [[5, 1], [22, 1], [22, 62], [66, 62], [66, 90], [5, 90]] }], green: { circle: [55, 80, 6] },
      posts: [[29, 24, 1.8], [33, 32, 2], [37, 40, 1.8], [27, 38, 1.6], [42, 50, 1.7], [30, 50, 1.5], [47, 56, 1.4]],
      sand: [{ circle: [62, 72, 2.6] }, { circle: [18, 70, 3] }], slopes: [{ circle: [55, 80, 6], g: [0, -0.22] }],
      tip: 'Trees on the corner. Tap the right side of the ball to fade it round them.' },

    { id: 'bank-job', name: 'Back Shelf', par: 3, size: [36, 58], tee: [18, 4], cup: [18, 46],
      fairway: [{ rect: [11, 2, 14, 32] }], green: { circle: [18, 46, 4.6] }, sand: [{ circle: [18, 38.6, 2.3] }],
      water: [{ rect: [5, 51.5, 26, 6] }], slopes: [{ circle: [18, 46, 4.6], g: [0, 0.3] }],
      tip: 'A small green with water behind it. Tap under the ball: a lob lands soft and stops.' },

    { id: 'the-moat', name: 'The Moat', par: 4, size: [40, 98], tee: [20, 4], cup: [22, 88],
      fairway: [{ rect: [8, 2, 24, 92] }], water: [{ rect: [0, 50, 40, 9] }], green: { circle: [22, 88, 6] },
      sand: [{ circle: [14, 82, 2.5] }, { circle: [30, 92, 2.2] }], slopes: [{ circle: [22, 88, 6], g: [-0.2, -0.1] }],
      tip: 'Lay up short of the water, then carry it. A full drive might just clear it.' },

    { id: 'sand-alley', name: 'Sand Alley', par: 4, size: [36, 102], tee: [18, 4], cup: [18, 93],
      fairway: [{ rect: [13, 2, 10, 84] }], green: { circle: [18, 93, 5.5] },
      sand: [{ circle: [10.5, 30, 3.2] }, { circle: [25.5, 42, 3.2] }, { circle: [10.5, 56, 3.2] }, { circle: [25.5, 68, 3.2] }, { circle: [18, 85.5, 2.4] }],
      slopes: [{ circle: [18, 93, 5.5], g: [0.15, 0.15] }], tip: 'A narrow fairway. Punch it low: it runs straight and the wind moves it least.' },

    { id: 'hill-climb', name: 'Hill Climb', par: 4, size: [40, 98], tee: [20, 4], cup: [20, 88],
      fairway: [{ rect: [8, 2, 24, 92] }], green: { circle: [20, 88, 6] }, sand: [{ circle: [12, 80, 2.4] }, { circle: [28, 80, 2.4] }],
      slopes: [{ rect: [0, 46, 40, 34], g: [0, -1.4] }, { circle: [20, 88, 6], g: [0.25, -0.2] }],
      tip: 'The hill pulls a rolling ball back down. Fly it up: a lob lands and stays.' },

    { id: 'the-copse', name: 'The Copse', par: 3, size: [34, 56], tee: [17, 4], cup: [17, 46],
      fairway: [{ rect: [9, 2, 16, 30] }], green: { circle: [17, 46, 5.5] }, posts: row(6.5, 27.5, 34, 3.5, 1.7),
      sand: [{ circle: [24, 50, 2.2] }], slopes: [{ circle: [17, 46, 5.5], g: [-0.2, 0] }],
      tip: 'A row of trees in front of the green. Tap under the ball and lob over them.' },

    { id: 'island-green', name: 'Island Green', par: 3, size: [40, 58], tee: [20, 4], cup: [20, 45],
      fairway: [{ rect: [10, 2, 20, 26] }], water: [{ rect: [0, 30, 40, 28] }], green: { circle: [20, 45, 6] },
      sand: [{ circle: [20, 27, 1.8] }], slopes: [{ circle: [20, 45, 6], g: [0, 0.2] }],
      tip: 'Water all round the green. A lob stops on it. A punch runs off the back.' },

    { id: 'switchback', name: 'Switchback', par: 5, size: [84, 142], tee: [14, 5], cup: [68, 132],
      fairway: [{ poly: [[6, 1], [24, 1], [26, 52], [78, 58], [80, 142], [56, 142], [58, 78], [8, 70]] }], green: { circle: [68, 132, 6.5] },
      posts: [[32, 30, 2], [38, 38, 1.8], [44, 32, 2], [36, 22, 1.6], [50, 88, 2], [44, 96, 1.8], [40, 108, 2], [48, 116, 1.6]],
      water: [{ circle: [72, 112, 4] }], sand: [{ circle: [60, 124, 2.4] }, { circle: [20, 60, 3] }],
      slopes: [{ circle: [68, 132, 6.5], g: [-0.2, 0.15] }], tip: 'Two bends. Fade the first corner, then draw the second.' },

    { id: 'grand-final', name: 'Grand Final', par: 5, size: [60, 152], tee: [30, 5], cup: [32, 142],
      fairway: [{ rect: [16, 1, 28, 66] }, { rect: [16, 86, 28, 52] }], water: [{ rect: [0, 70, 60, 12] }, { circle: [42, 132, 3.4] }],
      green: { circle: [32, 142, 6] }, sand: [{ circle: [22, 136, 2.4] }, { circle: [24, 52, 3] }, { circle: [38, 98, 3] }],
      posts: [[14, 40, 2], [46, 40, 2], [12, 110, 2], [48, 112, 2], [26, 124, 1.5]],
      slopes: [{ circle: [32, 142, 6], g: [0.25, -0.2] }], tip: 'Two shots to clear the lake, then a soft lob on to a green with water beside it.' },
  ];
  // the two par 5s are drawn at 82 per cent and stretched up the course here (rounded to 0.1 m), so a hole stays easy to edit
  const sy = (h, k) => { const Y = v => Math.round(v * k * 10) / 10, sh = s => s.rect ? Object.assign({}, s, { rect: [s.rect[0], Y(s.rect[1]), s.rect[2], Y(s.rect[3])] }) : s.circle ? Object.assign({}, s, { circle: [s.circle[0], Y(s.circle[1]), s.circle[2]] }) : Object.assign({}, s, { poly: s.poly.map(p => [p[0], Y(p[1])]) });
    h.size = [h.size[0], Y(h.size[1])]; h.tee = [h.tee[0], Y(h.tee[1])]; h.cup = [h.cup[0], Y(h.cup[1])]; ['fairway', 'sand', 'water', 'slopes'].forEach(f => { if (h[f]) h[f] = h[f].map(sh); }); if (h.green) h.green = sh(h.green);
    if (h.posts) h.posts = h.posts.map(p => [p[0], Y(p[1]), p[2]]); if (h.walls) h.walls = h.walls.map(w => [w[0], Y(w[1]), w[2], Y(w[3])]); };
  H.filter(h => h.par === 5).forEach(h => sy(h, 1.22));
  H.forEach((h, i) => { h.n = i + 1; });
  const API = { list: H, byId: id => H.find(h => h.id === id) };
  root.GolfHoles = API;
  if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
