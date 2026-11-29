import {
  ACESFilmicToneMapping, AmbientLight, BufferGeometry, Color, DirectionalLight, Float32BufferAttribute, Object3D,
  PCFSoftShadowMap, PerspectiveCamera, Points, PointsMaterial, Scene, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { deg } from '../sim/config';
import { createFlatGround } from './ground';
import { createPlaceholderLM } from './lmModel';
import { mulberry32 } from './ground';

/** Apollo 11 landing: sun 10.65 deg above the horizon, behind the LM on its approach (from -X). */
const SUN_ELEVATION = deg(10.7);
const SUN_DIR = new Vector3(-Math.cos(SUN_ELEVATION), Math.sin(SUN_ELEVATION), 0); // towards the sun
const SHADOW_HALF = 14; // m, half-size of the shadow camera around the LM

export class World {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera: PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly lm: Object3D;
  private readonly sun: DirectionalLight;
  private readonly stars: Points;
  private readonly lastTarget = new Vector3();

  constructor(container: HTMLElement) {
    this.renderer = new WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    container.appendChild(this.renderer.domElement);

    this.scene.background = new Color(0x000000);

    this.camera = new PerspectiveCamera(55, container.clientWidth / container.clientHeight, 0.5, 300000);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.enablePan = false;
    this.controls.minDistance = 8;
    this.controls.maxDistance = 4000;

    // Lighting: hard low sun, ambient ~10 % of sunlit flat ground so shadows are ~90 % black.
    this.sun = new DirectionalLight(0xfff6e8, 10);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -SHADOW_HALF;
    sc.right = sc.top = SHADOW_HALF;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun, this.sun.target);
    this.scene.add(new AmbientLight(0xffffff, 0.2));

    this.scene.add(createFlatGround(this.renderer));

    this.lm = createPlaceholderLM();
    this.lm.traverse((o) => { o.renderOrder = 4; });
    this.scene.add(this.lm);

    this.stars = makeStars();
    this.scene.add(this.stars);

    window.addEventListener('resize', () => this.resize(container));
  }

  /** Puts the camera behind and slightly above the LM. */
  resetCamera(): void {
    const t = this.lm.position;
    this.camera.position.set(t.x - 28, t.y + 9, t.z + 14);
    this.controls.target.copy(t);
    this.lastTarget.copy(t);
    this.controls.update();
  }

  /** Call once per frame after the LM transform has been updated. */
  update(): void {
    const t = this.lm.position;

    // Orbit camera follows the LM: shift by the LM's motion, keep the user's orbit.
    this.camera.position.add(t.clone().sub(this.lastTarget));
    this.controls.target.copy(t);
    this.lastTarget.copy(t);
    this.controls.update();
    if (this.camera.position.y < 1.5) this.camera.position.y = 1.5;

    // Shadow camera centred on where the LM's shadow falls on the (flat) ground,
    // looking along the sun ray through the LM, so LM and its shadow are both inside.
    const toGround = Math.max(t.y, 0) / SUN_DIR.y;
    const shadowPoint = t.clone().addScaledVector(SUN_DIR, -toGround);
    this.sun.target.position.copy(shadowPoint);
    this.sun.position.copy(shadowPoint).addScaledVector(SUN_DIR, toGround + 60);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = toGround + 120;
    this.sun.shadow.camera.updateProjectionMatrix();

    this.stars.position.copy(this.camera.position);
    this.renderer.render(this.scene, this.camera);
  }

  private resize(container: HTMLElement): void {
    this.camera.aspect = container.clientWidth / container.clientHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(container.clientWidth, container.clientHeight);
  }
}

function makeStars(): Points {
  const rnd = mulberry32(1969);
  const pos: number[] = [];
  for (let i = 0; i < 2500; i++) {
    const u = rnd() * 2 - 1;
    const a = rnd() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    if (u < -0.05) continue; // nothing below the horizon
    pos.push(Math.cos(a) * s * 250000, u * 250000, Math.sin(a) * s * 250000);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  const p = new Points(geo, new PointsMaterial({ color: 0x9a9aa8, size: 1.4, sizeAttenuation: false }));
  p.frustumCulled = false;
  return p;
}

export { SUN_DIR };
