import './style.css';
import { Keyboard } from './input';
import { World } from './render/scene';
import { START_LOW } from './sim/config';
import { LMSim } from './sim/lm';
import { Hud } from './ui/hud';

const STEP = 1 / 120; // fixed physics timestep, s
const MAX_FRAME = 0.1; // s, avoid spiral of death after tab switches

const world = new World(document.getElementById('app')!);
const sim = new LMSim();
const keys = new Keyboard();
const hud = new Hud();

let paused = false;
let acc = 0;
let last = performance.now();
let shownOutcome = false;
let pendingStop = false;

const syncModel = () => {
  world.lm.position.copy(sim.pos);
  world.lm.quaternion.copy(sim.q);
};

const scenario = new URLSearchParams(location.search).get('start') === 'low' ? START_LOW : {};

const restart = () => {
  sim.reset(scenario);
  syncModel();
  world.resetCamera();
  hud.showOutcome(null);
  shownOutcome = false;
  pendingStop = false;
  acc = 0;
};

restart();

function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, MAX_FRAME);
  last = now;

  if (keys.take('KeyP')) paused = !paused;
  if (keys.take('KeyH')) hud.toggleHelp();
  if (keys.take('KeyC')) world.resetCamera();
  if (keys.take('Enter') && sim.outcome) restart();

  const c = keys.controls();
  if (!paused && !sim.outcome) {
    if (c.engineStop) pendingStop = true;
    acc += dt;
    while (acc >= STEP) {
      sim.step(STEP, { ...c, engineStop: pendingStop });
      pendingStop = false;
      acc -= STEP;
    }
  }

  syncModel();
  world.update();
  hud.update(sim.telemetry(), paused);

  if (sim.outcome && !shownOutcome) {
    hud.showOutcome(sim.outcome);
    shownOutcome = true;
  }
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
