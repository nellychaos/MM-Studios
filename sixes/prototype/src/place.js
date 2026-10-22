// Single handedness/placement transform: Scout-local (X toward bowler, Y up, Z off side; L limbs toward bowler) -> three world.
// three world = (sim x, -sim y, sim z). BASIS is a proper rotation (det +1): no mirroring anywhere else.
import * as THREE from 'three';
import { rootSim } from './anim.js';
export const BASIS = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));
export function placeScout(sc, C, shift, root) { const r = rootSim(C, shift); const yawQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), root.yaw);
  sc.group.quaternion.copy(BASIS).multiply(yawQ); sc.group.position.set(r.x, -r.y, 0).add(new THREE.Vector3(root.dx, root.dy, root.dz).applyQuaternion(BASIS)); sc.group.updateMatrixWorld(true); }
