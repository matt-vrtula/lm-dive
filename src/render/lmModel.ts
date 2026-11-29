import {
  CylinderGeometry, BoxGeometry, Group, Mesh, MeshStandardMaterial, Object3D, Quaternion, Vector3, DoubleSide,
  type BufferGeometry, type Material,
} from 'three';
import { LM } from '../sim/config';

/**
 * Placeholder LM built from primitives (replaced by the NASA model in M4).
 * Body frame matches the simulation: +X forward (windows), +Y up, +Z right; origin = centre of mass.
 */
export function createPlaceholderLM(): Group {
  const root = new Group();
  root.name = 'LM';

  const gold = new MeshStandardMaterial({ color: 0xc8a040, metalness: 0.35, roughness: 0.45 });
  const silver = new MeshStandardMaterial({ color: 0x8c8c88, metalness: 0.2, roughness: 0.7 });
  const dark = new MeshStandardMaterial({ color: 0x2a2a2a, metalness: 0.4, roughness: 0.5 });
  const bell = new MeshStandardMaterial({ color: 0x555555, metalness: 0.6, roughness: 0.4, side: DoubleSide });
  const strut = new MeshStandardMaterial({ color: 0x8a7a50, metalness: 0.4, roughness: 0.5 });

  const add = (geo: BufferGeometry, mat: Material, x = 0, y = 0, z = 0, parent: Object3D = root) => {
    const m = new Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const padY = -LM.comHeight;

  // Descent stage: octagonal box, flats facing the leg directions.
  const ds = add(new CylinderGeometry(2.1, 2.1, 1.65, 8), gold, 0, -1.38, 0);
  ds.rotation.y = Math.PI / 8;

  // Engine bell.
  add(new CylinderGeometry(0.32, 0.75, 0.75, 24, 1, true), bell, 0, -2.45, 0);

  // Ascent stage: cabin box, slanted front face with windows, tunnel on top.
  add(new BoxGeometry(2.6, 2.3, 3.2), silver, -0.1, 0.65, 0);
  add(new BoxGeometry(0.9, 1.3, 2.4), silver, 1.45, 0.75, 0); // front cabin
  const win = new BoxGeometry(0.05, 0.45, 0.55);
  add(win, dark, 1.92, 1.05, 0.6);
  add(win, dark, 1.92, 1.05, -0.6);
  add(new BoxGeometry(0.06, 0.8, 0.8), dark, 1.92, 0.2, 0); // forward hatch
  add(new CylinderGeometry(0.42, 0.42, 0.45, 16), silver, 0, 2.0, 0); // docking tunnel
  add(new CylinderGeometry(0.03, 0.03, 1.2, 6), silver, -0.6, 2.3, 1.0); // antennas
  add(new CylinderGeometry(0.03, 0.03, 1.2, 6), silver, -0.6, 2.3, -1.0);

  // Legs along body axes: forward (+X, ladder, no probe), aft, right, left.
  const dirs = [new Vector3(1, 0, 0), new Vector3(-1, 0, 0), new Vector3(0, 0, 1), new Vector3(0, 0, -1)];
  dirs.forEach((d, i) => {
    const pad = d.clone().multiplyScalar(LM.padRadius).setY(padY + 0.12);
    const upper = d.clone().multiplyScalar(2.05).setY(-0.75);
    const lower = d.clone().multiplyScalar(2.05).setY(-2.1);
    const knee = upper.clone().lerp(pad, 0.55);
    addRod(root, upper, pad, 0.09, strut);
    addRod(root, lower, knee, 0.05, strut);
    const side = new Vector3(-d.z, 0, d.x).multiplyScalar(1.1);
    addRod(root, lower.clone().add(side), knee, 0.04, strut);
    addRod(root, lower.clone().sub(side), knee, 0.04, strut);
    add(new CylinderGeometry(0.47, 0.47, 0.14, 20), gold, pad.x, padY + 0.07, pad.z);
    if (i !== 0) {
      addRod(root, new Vector3(pad.x, padY, pad.z), new Vector3(pad.x, padY - LM.probeLength, pad.z), 0.015, silver);
    } else {
      // ladder rails on the forward leg
      const off = new Vector3(0, 0, 0.25);
      addRod(root, upper.clone().add(off), knee.clone().add(off), 0.02, strut);
      addRod(root, upper.clone().sub(off), knee.clone().sub(off), 0.02, strut);
    }
  });

  return root;
}

const Y = new Vector3(0, 1, 0);

function addRod(parent: Object3D, a: Vector3, b: Vector3, r: number, mat: Material): Mesh {
  const dir = b.clone().sub(a);
  const len = dir.length();
  const m = new Mesh(new CylinderGeometry(r, r, len, 8), mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.copy(new Quaternion().setFromUnitVectors(Y, dir.normalize()));
  m.castShadow = true;
  parent.add(m);
  return m;
}
