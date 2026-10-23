import { build } from 'esbuild';
const stub = { name: 'no-sculpt', setup(b) {
  b.onResolve({ filter: /scout_sculpt_(data|tex)\.js$/ }, a => ({ path: a.path, namespace: 'stub' }));
  b.onLoad({ filter: /.*/, namespace: 'stub' }, a => ({ contents: /tex/.test(a.path) ? 'export const SCULPT_TEX = {};' : 'export const SCULPT_DATA = null;', loader: 'js' })); } };
await build({ entryPoints: ['src/app3d.js'], bundle: true, format: 'iife', minify: true, outfile: process.env.OUT, plugins: [stub],
  define: { 'process.env.ARMDBG': 'undefined' }, logLevel: 'warning', nodePaths: [process.env.NODE_PATH] });
