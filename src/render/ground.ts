import {
  CanvasTexture, CircleGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry,
  RepeatWrapping, RingGeometry, SRGBColorSpace, Vector3, type WebGLRenderer, Quaternion,
} from 'three';
import { TARGET } from '../sim/config';

const TILE = 100; // m covered by one texture tile
const SIZE = 240000; // m, ground plane edge (lunar horizon from 7,000 ft is ~80 km away)

/**
 * Flat test ground for M1: a gridded plane with crater decals for height and drift cues.
 * Decals are drawn without depth testing (the ground is flat and nothing but the LM can occlude them,
 * which is drawn afterwards), which avoids z-fighting at any altitude.
 */
export function createFlatGround(renderer: WebGLRenderer): Group {
  const group = new Group();

  const tex = new CanvasTexture(makeGridCanvas());
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.repeat.set(SIZE / TILE, SIZE / TILE);
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  tex.colorSpace = SRGBColorSpace;

  const plane = new Mesh(
    new PlaneGeometry(SIZE, SIZE),
    new MeshStandardMaterial({ map: tex, roughness: 1, metalness: 0 }),
  );
  plane.rotation.x = -Math.PI / 2;
  plane.position.set(TARGET.x / 2, 0, 0);
  plane.receiveShadow = true;
  plane.renderOrder = 0;
  group.add(plane);

  group.add(makeCraters());
  group.add(makeTargetMarker());
  return group;
}

function makeGridCanvas(): HTMLCanvasElement {
  const n = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  g.fillStyle = '#8e8e8a';
  g.fillRect(0, 0, n, n);
  // regolith speckle
  const rnd = mulberry32(7);
  for (let i = 0; i < 40000; i++) {
    const l = 120 + rnd() * 50;
    g.fillStyle = `rgb(${l},${l},${l - 4})`;
    g.fillRect(rnd() * n, rnd() * n, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  // 10 m minor grid, 100 m major line on the tile border
  g.strokeStyle = 'rgba(40,40,40,0.35)';
  g.lineWidth = 2;
  for (let i = 1; i < 10; i++) {
    const p = (i * n) / 10;
    g.beginPath(); g.moveTo(p, 0); g.lineTo(p, n); g.stroke();
    g.beginPath(); g.moveTo(0, p); g.lineTo(n, p); g.stroke();
  }
  g.strokeStyle = 'rgba(25,25,25,0.7)';
  g.lineWidth = 8;
  g.strokeRect(0, 0, n, n);
  return c;
}

function decalMaterial(color: number): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness: 1, metalness: 0, depthTest: false, depthWrite: false });
}

function makeCraters(): Group {
  const group = new Group();
  const rnd = mulberry32(42);
  const craters: { x: number; z: number; r: number }[] = [];
  const area = { x0: -3000, x1: TARGET.x + 4000, z0: -5000, z1: 5000 };
  for (let i = 0; i < 900; i++) {
    // power-law radius distribution: many small, few large
    const r = 4 * Math.pow(1 - rnd() * 0.999, -0.7);
    craters.push({
      x: area.x0 + rnd() * (area.x1 - area.x0),
      z: area.z0 + rnd() * (area.z1 - area.z0),
      r: Math.min(r, 350),
    });
  }
  // denser small craters around the target for low-altitude cues
  for (let i = 0; i < 300; i++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd()) * 600;
    craters.push({ x: TARGET.x + Math.cos(a) * d, z: TARGET.z + Math.sin(a) * d, r: 1.5 + rnd() * 12 });
  }

  const flat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
  const build = (geo: RingGeometry | CircleGeometry, mat: MeshStandardMaterial, order: number) => {
    const mesh = new InstancedMesh(geo, mat, craters.length);
    const m = new Matrix4();
    craters.forEach((c, i) => {
      m.compose(new Vector3(c.x, 0, c.z), flat, new Vector3(c.r, c.r, c.r));
      mesh.setMatrixAt(i, m);
    });
    mesh.receiveShadow = true;
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    group.add(mesh);
  };
  build(new CircleGeometry(0.85, 40), decalMaterial(0x6e6e6a), 1); // floor
  build(new RingGeometry(0.85, 1.0, 40), decalMaterial(0xb2b2ac), 2); // sunlit rim
  return group;
}

function makeTargetMarker(): Group {
  const g = new Group();
  const mat = new MeshStandardMaterial({
    color: 0xffb000, emissive: new Color(0xffb000), emissiveIntensity: 0.6, depthTest: false, depthWrite: false,
  });
  const flatRing = (r0: number, r1: number) => {
    const m = new Mesh(new RingGeometry(r0, r1, 64), mat);
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 3;
    g.add(m);
  };
  flatRing(28, 30);
  flatRing(4, 5);
  const bar = (w: number, d: number) => {
    const m = new Mesh(new PlaneGeometry(w, d), mat);
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 3;
    g.add(m);
  };
  bar(60, 1);
  bar(1, 60);
  g.position.set(TARGET.x, 0, TARGET.z);
  return g;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
