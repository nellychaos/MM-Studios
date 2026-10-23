// Character toon shading (ART_DIRECTION_BRIEF §4.7, §12.2-12.3). One patched MeshToonMaterial program:
// two-band ramp (terminator N·L 0.35, soft edge 0.04) tinted to an art-directed SHADE colour (not a grey multiply),
// Fresnel rim (fur only, sky-tintable), optional stepped specular (kit/bat only), vertex-colour AO.
// Outline: inverted hull, width scaled by camera distance (≈ constant px, capped), coloured as a deep shade, never black.
import * as THREE from 'three';
export const RIM_SKY = new THREE.Color(0xffffff); // venue can tint: RIM_SKY.setHex(sky) — shared uniform across all characters
const uRimSky = { value: RIM_SKY };
const cache = new Map();
export function charToon(color, o = {}) {
  const key = [color, o.shade, o.rim, o.rimK, o.spec, o.vc, o.side, o.sss].join('|'); if (!o.unique && cache.has(key)) return cache.get(key);
  const m = new THREE.MeshToonMaterial({ color, vertexColors: !!o.vc, side: o.side || THREE.FrontSide });
  const lit = new THREE.Color(color), sh = new THREE.Color(o.shade != null ? o.shade : lit.clone().multiplyScalar(0.78).getHex());
  const ratio = new THREE.Color(sh.r / Math.max(lit.r, 1e-3), sh.g / Math.max(lit.g, 1e-3), sh.b / Math.max(lit.b, 1e-3));
  const U = { uSSS: { value: new THREE.Color(o.sss != null ? o.sss : 0x000000) }, uShade: { value: ratio }, uRim: { value: new THREE.Color(o.rim != null ? o.rim : 0xffffff) }, uRimK: { value: o.rimK != null ? o.rimK : 0.0 }, uSpec: { value: o.spec || 0 }, uRimSky };
  m.userData.toon = U;
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.fragmentShader = s.fragmentShader.replace('#include <lights_toon_pars_fragment>', `
varying vec3 vViewPosition; uniform vec3 uShade; uniform float uSpec; uniform vec3 uSSS;
struct ToonMaterial { vec3 diffuseColor; };
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
  float nl = dot( geometryNormal, directLight.direction ); float band = smoothstep( 0.31, 0.39, nl );
  vec3 ramp = mix( uShade, vec3( 1.0 ), band ) + uSSS * smoothstep( -0.25, 0.33, nl ) * ( 1.0 - band ); // warm scatter bleeding into the shadow side of the terminator
  reflectedLight.directDiffuse += ramp * directLight.color * BRDF_Lambert( material.diffuseColor ) * 1.15;
  if ( uSpec > 0.0 ) { vec3 h = normalize( directLight.direction + geometryViewDir ); float sp = smoothstep( 0.90, 0.93, dot( geometryNormal, h ) ) * band; reflectedLight.directSpecular += sp * uSpec * directLight.color * 0.35; }
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
  reflectedLight.indirectDiffuse += mix( uShade, vec3( 1.0 ), 0.35 ) * irradiance * BRDF_Lambert( material.diffuseColor ) * 0.8;
}
#define RE_Direct RE_Direct_Toon
#define RE_IndirectDiffuse RE_IndirectDiffuse_Toon
uniform vec3 uRim; uniform float uRimK; uniform vec3 uRimSky;`)
      .replace('#include <opaque_fragment>', `{ float fr = 1.0 - clamp( dot( normalize( normal ), normalize( vViewPosition ) ), 0.0, 1.0 ); float rim = smoothstep( 0.55, 0.63, fr ) * uRimK; outgoingLight = mix( outgoingLight, uRim * uRimSky, rim * 0.7 ); }
#include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'charToon';
  if (!o.unique) cache.set(key, m); return m;
}
const olCache = new Map();
// thick = local-space width at ~6 m; grows with distance so it stays ≈ 1.5 px, capped at 2.5x
export function toonOutline(color, thick, fuzzy = false) {
  const key = color + '|' + thick + '|' + fuzzy; if (olCache.has(key)) return olCache.get(key);
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `float olD = -( modelViewMatrix * vec4( position, 1.0 ) ).z; vec3 transformed = vec3( position ) + normal * ${thick.toFixed(4)} * clamp( olD / 6.0, 0.7, 2.5 )${fuzzy ? ' * ( 0.7 + 0.6 * fract( sin( dot( floor( position * 70.0 ), vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 ) )' : ''};`); };
  m.customProgramCacheKey = () => 'toonOl' + thick.toFixed(4) + fuzzy; // fuzzy = per-vertex jitter -> soft fur-break tufts on the silhouette
  olCache.set(key, m); return m;
}
// Brand tokens
export const TOK = {
  furLit: 0xff5408, furShade: 0xd9420a, furOcc: 0xa8320a, furRim: 0xff8f52, furLine: 0x7a2a06,
  eye: 0x160d08, catch: 0xfff6ee,
  white: 0xf7f4ef, whiteShade: 0xd9d3ca, whiteLine: 0x8c8579, whiteRim: 0xffffff,
  oat: 0xbfb3a7, oatShade: 0x9c8f82, oatLine: 0x5e5449,
  pad: 0xf4f0e7, padShade: 0xcfc6b4, rib: 0xd8d0c0, strap: 0xc9b89a, buckle: 0x8a8378, padLine: 0x8c8579,
  willow: 0xe7cd9a, willowShade: 0xc4a66e, willowEdge: 0xcdae74, grip: 0x2a211c, batLine: 0x5a4422, leather: 0xd9cdb6,
};
