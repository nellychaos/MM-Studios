// The Scout look, shared by the games (Sixes src/rig.js, Swing golf-v3/scout.js): the Smash style. A two-band toon (MeshToonMaterial with a
// 2-texel gradient, shade 0.62), a warm rim on the shade side where the surface turns away from the camera, and an inverted-hull outline
// (a back-face copy of the mesh pushed out along its normals). The crease mask (the model's _outline vertex attribute, 0..1) thins the
// outline and the rim where they would draw over a crease (the eyes, the mouth, the paw pads).
// Each game passes its own THREE (Sixes bundles three 0.169, Swing loads 0.170 from Smash's vendor folder), so this file imports nothing.
//
//   const look = scoutLook(THREE);                      the Sixes values (the defaults below), the same shader text and program keys as before
//   const look = scoutLook(THREE, { shade: .7, key: 'swing' });   another tuning: its own program keys, so the two never share a program
//   look.toon(map, crease)    a toon material for a texture (null: a plain colour, set .color after)
//   look.hull[crease ? 1 : 0] the outline material for a mesh with or without the crease mask
//   look.dress(root, { outline })   a loaded Scout: toon on the body, the face unlit, a hull for each mesh (outline: false on phones)
// toneMapped: false keeps Scout out of the renderer's tone mapping (Swing draws with ACES, which turns his orange red and flattens the bands;
// Sixes has no tone mapping, so the default changes nothing there)
const DEFAULTS = { shade: 0.62, rim: 0xffd2b0, rimMix: 0.35, rimEdge: 0.3, outline: 0x3a1a0a, width: 0.009, toneMapped: true, key: '' };
const glsl = x => (Number.isInteger(x) ? x.toFixed(1) : String(x)); // a float literal (0.35, 1.0)

export function scoutLook(THREE, opts = {}) {
  const P = { ...DEFAULTS, ...opts }, tag = P.key ? '-' + P.key : '';
  const gradient = new THREE.DataTexture(new Uint8Array([Math.round(P.shade * 255), 255]), 2, 1, THREE.RedFormat);
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter; gradient.needsUpdate = true;
  function toon(map, crease) {
    if (map) { map.magFilter = map.minFilter = THREE.NearestFilter; map.generateMipmaps = false; map.colorSpace = THREE.SRGBColorSpace; map.needsUpdate = true; }
    const m = new THREE.MeshToonMaterial({ map, gradientMap: gradient }); if (!P.toneMapped) m.toneMapped = false;
    m.onBeforeCompile = sh => {
      sh.uniforms.uRim = { value: new THREE.Color(P.rim) };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vCrease;' + (crease ? '\nattribute float _outline;' : ''))
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrease = ' + (crease ? '_outline;' : '1.0;'));
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim;\nvarying float vCrease;')
        .replace('#include <opaque_fragment>', `{ vec3 vd = normalize(vViewPosition); float facing = abs(dot(normal, vd)); outgoingLight = mix(outgoingLight, uRim, step(facing, ${glsl(P.rimEdge)}) * ${glsl(P.rimMix)} * vCrease); }\n#include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => (crease ? 'scout-toon-crease' : 'scout-toon') + tag;
    return m;
  }
  const hullFor = crease => { const m = new THREE.MeshBasicMaterial({ color: P.outline, side: THREE.BackSide }); if (!P.toneMapped) m.toneMapped = false;
    m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + (crease ? '\nattribute float _outline;' : ''))
      .replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += normalize(normal) * ${glsl(P.width)}` + (crease ? ' * _outline;' : ';')); };
    m.customProgramCacheKey = () => (crease ? 'scout-hull-crease' : 'scout-hull') + tag; return m; };
  const hull = [hullFor(false), hullFor(true)];
  // a loaded Scout (glTF scene): the body and anything else with a texture gets the toon, the face its own texture unlit (it carries the
  // eyes and mouth, drawn over the head), and each toon mesh an outline hull unless outline is false (a phone: one draw call less per mesh)
  const mats = new Map();
  function dress(root, o = {}) {
    const meshes = []; root.traverse(x => { if (x.isMesh && !x.userData.scoutHull) meshes.push(x); });
    const hulls = [];
    for (const x of meshes) {
      if (!x.visible || /^prop_/.test(x.name) || (x.parent && /^prop_/.test(x.parent.name))) continue; // the props (bat, racquet) stay as they are
      if (x.name.startsWith('Scout_Face')) { const m = x.material; x.material = new THREE.MeshBasicMaterial({ map: m.map, transparent: m.transparent, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: P.toneMapped }); continue; }
      const map = x.material && x.material.map, crease = !!x.geometry.attributes._outline, k = (map ? map.uuid : '-') + crease;
      if (!mats.has(k)) mats.set(k, toon(map, crease)); x.material = mats.get(k);
      if (o.outline !== false) { const h = x.clone(); h.material = hull[crease ? 1 : 0]; h.userData.scoutHull = true; h.frustumCulled = x.frustumCulled; x.parent.add(h); hulls.push(h); }
    }
    return hulls;
  }
  return { P, gradient, toon, hullFor, hull, dress };
}
