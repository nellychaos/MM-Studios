# Scout Smash — Field Editor
Standalone web tool. Schema imported from ../devvit-app/src/shared/challenge.ts (single source of truth).
npm install && npm run dev      # http://localhost:5173
npm test; npm run build         # dist/ is static, open via any web server
Drag fielders, double-click to add, right-click/Del to remove; edit pitch/outfield/wind/bowlers; live validation
(9 fielders, inside boundary, off the pitch, ≥3 m from striker, Law 28.4 max 2 leg-side behind square, powerplay ≤2 / standard ≤5 outside 30-yd ring, ≥4 inside);
presets; export/import JSON (same ChallengeConfig the app stores at daily:{date} and accepts at POST /api/field).
