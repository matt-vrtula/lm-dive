import { describe, expect, it } from 'vitest';
import { DPS, G0, G_MOON, LM, deg, toDeg } from './config';
import { LMSim, NO_INPUT, effectiveThrottle, type Controls } from './lm';

const DT = 1 / 120;
const run = (sim: LMSim, seconds: number, c: Controls = NO_INPUT) => {
  for (let i = 0; i < Math.round(seconds / DT); i++) sim.step(DT, c);
};

/** Puts the LM level and stationary at the given altitude (m above pads). */
const levelAt = (sim: LMSim, alt: number) => {
  sim.q.identity();
  sim.omega.set(0, 0, 0);
  sim.vel.set(0, 0, 0);
  sim.pos.set(0, alt + LM.comHeight, 0);
  sim.captureHold();
};

describe('throttle', () => {
  it('honours the throttleable range and the FTP gap', () => {
    expect(effectiveThrottle(0.05)).toBe(0.1);
    expect(effectiveThrottle(0.4)).toBe(0.4);
    expect(effectiveThrottle(0.62)).toBe(0.6);
    expect(effectiveThrottle(0.7)).toBe(DPS.ftp);
    expect(effectiveThrottle(1)).toBe(DPS.ftp);
  });

  it('burns propellant at thrust / (Isp * g0)', () => {
    const sim = new LMSim();
    levelAt(sim, 1000);
    sim.lever = 1;
    sim.thrustFrac = DPS.ftp;
    const before = sim.fuel;
    run(sim, 10);
    const expected = ((DPS.ftp * DPS.maxThrust) / (DPS.isp * G0)) * 10;
    expect(before - sim.fuel).toBeCloseTo(expected, 0);
  });
});

describe('translation', () => {
  it('hovers when thrust equals weight', () => {
    const sim = new LMSim();
    levelAt(sim, 500);
    const frac = (sim.mass * G_MOON) / DPS.maxThrust;
    sim.lever = frac;
    sim.thrustFrac = frac;
    run(sim, 2);
    expect(Math.abs(sim.vel.y)).toBeLessThan(0.1);
  });

  it('free-falls at lunar gravity with the engine stopped', () => {
    const sim = new LMSim();
    levelAt(sim, 500);
    sim.thrustFrac = 0;
    run(sim, 3, { ...NO_INPUT, engineStop: true });
    expect(sim.vel.y).toBeCloseTo(-G_MOON * 3, 1);
  });
});

describe('attitude', () => {
  it('holds attitude with no input', () => {
    const sim = new LMSim();
    const before = sim.q.clone();
    run(sim, 5);
    expect(toDeg(sim.q.angleTo(before))).toBeLessThan(0.1);
  });

  it('pitches at the commanded rate and stops when released', () => {
    const sim = new LMSim();
    levelAt(sim, 1000);
    run(sim, 3, { ...NO_INPUT, pitch: 1 });
    expect(sim.omega.z).toBeCloseTo(deg(10), 3);
    run(sim, 3);
    expect(Math.abs(sim.omega.z)).toBeLessThan(deg(0.1));
    const t = sim.telemetry();
    // 10 deg/s for ~1.75 s after spin-up plus ramps ~ 25 deg
    expect(t.pitchDeg).toBeGreaterThan(20);
    expect(t.pitchDeg).toBeLessThan(32);
  });

  it('positive roll banks right and positive yaw turns left', () => {
    const roll = new LMSim();
    levelAt(roll, 1000);
    run(roll, 2, { ...NO_INPUT, roll: 1 });
    expect(roll.telemetry().rollDeg).toBeGreaterThan(0);

    const yaw = new LMSim();
    levelAt(yaw, 1000);
    run(yaw, 2, { ...NO_INPUT, yaw: 1 });
    expect(yaw.telemetry().yawDeg).toBeGreaterThan(0);
  });
});

describe('touchdown', () => {
  const dropFrom = (alt: number, vy: number, vx = 0) => {
    const sim = new LMSim();
    levelAt(sim, alt);
    sim.vel.set(vx, vy, 0);
    sim.thrustFrac = 0;
    run(sim, 20, { ...NO_INPUT, engineStop: true });
    return sim;
  };

  it('lights the contact light before the pads touch', () => {
    const sim = new LMSim();
    levelAt(sim, 3);
    sim.thrustFrac = 0;
    sim.step(DT, { ...NO_INPUT, engineStop: true });
    expect(sim.contactLight).toBe(false);
    levelAt(sim, 1.5);
    sim.step(DT, { ...NO_INPUT, engineStop: true });
    expect(sim.contactLight).toBe(true);
    expect(sim.outcome).toBeNull();
  });

  it('accepts a gentle vertical touchdown', () => {
    const sim = dropFrom(1, -0.5);
    expect(sim.outcome?.landed).toBe(true);
  });

  it('rejects a hard touchdown', () => {
    const sim = dropFrom(1, -4);
    expect(sim.outcome?.landed).toBe(false);
    expect(sim.outcome?.failures).toContain('vVert');
  });

  it('rejects excessive horizontal speed', () => {
    const sim = dropFrom(0.5, -0.5, 2);
    expect(sim.outcome?.failures).toContain('vHoriz');
  });
});
