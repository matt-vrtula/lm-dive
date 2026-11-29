import { Euler, Quaternion, Vector3 } from 'three';
import { DPS, G0, G_MOON, LIMITS, LM, LOW_LEVEL_FRACTION, RCS, START, TARGET, deg, toDeg } from './config';

/** Per-step player input. Axes are -1, 0 or +1. */
export interface Controls {
  /** +1 = nose up (pitch back) */
  pitch: number;
  /** +1 = roll right */
  roll: number;
  /** +1 = yaw left */
  yaw: number;
  /** +1 = throttle up */
  throttle: number;
  /** fine rates for attitude and throttle */
  fine: boolean;
  /** latching engine stop */
  engineStop: boolean;
}

export const NO_INPUT: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 0, fine: false, engineStop: false };

export type Failure = 'vVert' | 'vHoriz' | 'tilt' | 'hull';

export interface Outcome {
  landed: boolean;
  failures: Failure[];
  vVert: number; // m/s, positive = downward
  vHoriz: number; // m/s
  tiltDeg: number;
  fuel: number; // kg
  time: number; // s
  engineRunning: boolean;
  contactLight: boolean;
  rangeError: number; // m from target
}

export interface Telemetry {
  altitude: number; // m, footpads above ground (level attitude)
  altRate: number; // m/s, positive up
  fwdVel: number; // m/s, horizontal along LM heading
  latVel: number; // m/s, horizontal to the LM's right
  pitchDeg: number;
  rollDeg: number;
  yawDeg: number;
  lever: number;
  throttle: number; // actual thrust fraction
  thrust: number; // N
  fuel: number; // kg
  mass: number; // kg
  time: number;
  downrange: number; // m remaining to target along +X
  crossrange: number; // m right of target track
  engineOn: boolean;
  contactLight: boolean;
  lowLevel: boolean;
}

export type GroundFn = (x: number, z: number) => number;

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const R = LM.padRadius;
const H = LM.comHeight;

/** Footpad bottoms in body frame. Index 0 = forward (+X) leg, which carries the ladder and no probe. */
export const PAD_LOCAL: readonly Vector3[] = [v(R, -H, 0), v(-R, -H, 0), v(0, -H, R), v(0, -H, -R)];
export const PROBE_LOCAL: readonly Vector3[] = PAD_LOCAL.slice(1).map((p) => v(p.x, p.y - LM.probeLength, p.z));
/** Points on the vehicle body that must never touch the ground. */
const HULL_LOCAL: readonly Vector3[] = [
  v(2.1, -2.2, 0), v(-2.1, -2.2, 0), v(0, -2.2, 2.1), v(0, -2.2, -2.1), // descent stage bottom
  v(0, -2.8, 0), // engine bell exit
  v(1.4, 1.9, 1.6), v(1.4, 1.9, -1.6), v(-1.4, 1.9, 1.6), v(-1.4, 1.9, -1.6), // ascent stage top corners
];

/** Maps the throttle lever position to the commanded thrust fraction, honouring the 60–92.5 % gap. */
export function effectiveThrottle(lever: number): number {
  if (lever >= DPS.ftpLeverThreshold) return DPS.ftp;
  return Math.min(Math.max(lever, DPS.minThrottle), DPS.maxThrottle);
}

const clamp = (x: number, lo: number, hi: number) => Math.min(Math.max(x, lo), hi);

export class LMSim {
  readonly pos = new Vector3();
  readonly vel = new Vector3();
  readonly q = new Quaternion();
  /** Body rates (rad/s): x = roll, y = yaw, z = pitch. */
  readonly omega = new Vector3();
  fuel = 0;
  lever = 0;
  thrustFrac = 0;
  engineOn = true;
  time = 0;
  contactLight = false;
  outcome: Outcome | null = null;

  private holdQ: Quaternion | null = null;
  private readonly tA = new Vector3();
  private readonly tB = new Vector3();
  private readonly tQ = new Quaternion();
  private readonly tE = new Euler();

  constructor(private readonly ground: GroundFn = () => 0) {
    this.reset();
  }

  /** Resets to the start state; `start` overrides individual values (used by test scenarios). */
  reset(start: Partial<typeof START> = {}): void {
    const s = { ...START, ...start };
    const x = TARGET.x - s.downrange;
    this.pos.set(x, this.ground(x, 0) + s.altitude + H, 0);
    this.vel.set(s.fwdVel, s.vertVel, 0);
    this.q.setFromAxisAngle(v(0, 0, 1), deg(s.pitchDeg));
    this.omega.set(0, 0, 0);
    this.fuel = s.fuel;
    this.lever = s.lever;
    this.thrustFrac = effectiveThrottle(this.lever);
    this.engineOn = true;
    this.time = 0;
    this.contactLight = false;
    this.outcome = null;
    this.holdQ = this.q.clone();
  }

  /** Makes the current attitude the attitude-hold reference (use after setting q directly). */
  captureHold(): void {
    this.holdQ = this.q.clone();
  }

  get mass(): number {
    return LM.dryMass + this.fuel;
  }

  get thrust(): number {
    return this.thrustFrac * DPS.maxThrust;
  }

  step(dt: number, c: Controls): void {
    if (this.outcome) return;
    this.time += dt;
    this.updateEngine(dt, c);
    this.updateAttitude(dt, c);

    const acc = this.tA.set(0, 1, 0).applyQuaternion(this.q).multiplyScalar(this.thrust / this.mass);
    acc.y -= G_MOON;
    this.vel.addScaledVector(acc, dt);
    this.pos.addScaledVector(this.vel, dt);

    this.checkContact();
  }

  private updateEngine(dt: number, c: Controls): void {
    if (c.engineStop) this.engineOn = false;
    const rate = c.fine ? DPS.leverRateFine : DPS.leverRate;
    this.lever = clamp(this.lever + c.throttle * rate * dt, DPS.minThrottle, 1);

    const cmd = this.engineOn && this.fuel > 0 ? effectiveThrottle(this.lever) : 0;
    this.thrustFrac += (cmd - this.thrustFrac) * (1 - Math.exp(-dt / DPS.throttleTau));

    const mdot = this.thrust / (DPS.isp * G0);
    this.fuel = Math.max(0, this.fuel - mdot * dt);
    if (this.fuel <= 0) this.engineOn = false;
  }

  private updateAttitude(dt: number, c: Controls): void {
    const rate = c.fine ? RCS.fineRate : RCS.maxRate;
    const desired = this.tA.set(c.roll * rate, c.yaw * rate, c.pitch * rate);
    const anyInput = c.roll !== 0 || c.yaw !== 0 || c.pitch !== 0;

    if (anyInput) {
      this.holdQ = null; // axes without input are rate-damped to zero
    } else {
      if (!this.holdQ && this.omega.length() < RCS.captureRate) this.holdQ = this.q.clone();
      if (this.holdQ) {
        // Rotation from current to hold attitude, expressed in body frame.
        const err = this.tQ.copy(this.q).invert().multiply(this.holdQ);
        const s = err.w < 0 ? -2 : 2;
        desired.set(err.x * s, err.y * s, err.z * s).multiplyScalar(RCS.holdGain);
        if (desired.length() > rate) desired.setLength(rate);
      }
    }

    const w = this.omega;
    w.x += clamp(desired.x - w.x, -RCS.angAccel[0] * dt, RCS.angAccel[0] * dt);
    w.y += clamp(desired.y - w.y, -RCS.angAccel[1] * dt, RCS.angAccel[1] * dt);
    w.z += clamp(desired.z - w.z, -RCS.angAccel[2] * dt, RCS.angAccel[2] * dt);

    const mag = w.length();
    if (mag > 1e-9) {
      const dq = this.tQ.setFromAxisAngle(this.tB.copy(w).divideScalar(mag), mag * dt);
      this.q.multiply(dq).normalize();
    }
  }

  private worldY(local: Vector3): { y: number; g: number } {
    const p = this.tB.copy(local).applyQuaternion(this.q).add(this.pos);
    return { y: p.y, g: this.ground(p.x, p.z) };
  }

  private checkContact(): void {
    if (!this.contactLight && PROBE_LOCAL.some((p) => { const w = this.worldY(p); return w.y <= w.g; })) {
      this.contactLight = true;
    }
    const padHit = PAD_LOCAL.some((p) => { const w = this.worldY(p); return w.y <= w.g; });
    const hullHit = HULL_LOCAL.some((p) => { const w = this.worldY(p); return w.y <= w.g; });
    if (padHit || hullHit) this.outcome = this.evaluate(hullHit);
  }

  private evaluate(hullHit: boolean): Outcome {
    const vVert = -this.vel.y;
    const vHoriz = Math.hypot(this.vel.x, this.vel.z);
    const up = this.tA.set(0, 1, 0).applyQuaternion(this.q);
    const tiltDeg = toDeg(Math.acos(clamp(up.y, -1, 1)));
    const failures: Failure[] = [];
    if (vVert > LIMITS.vVert) failures.push('vVert');
    if (vHoriz > LIMITS.vHoriz) failures.push('vHoriz');
    if (tiltDeg > LIMITS.tiltDeg) failures.push('tilt');
    if (hullHit) failures.push('hull');
    return {
      landed: failures.length === 0,
      failures,
      vVert,
      vHoriz,
      tiltDeg,
      fuel: this.fuel,
      time: this.time,
      engineRunning: this.engineOn,
      contactLight: this.contactLight,
      rangeError: Math.hypot(this.pos.x - TARGET.x, this.pos.z - TARGET.z),
    };
  }

  telemetry(): Telemetry {
    // Yaw about world up, then pitch about body right, then roll about body forward.
    const e = this.tE.setFromQuaternion(this.q, 'YZX');
    const yaw = e.y;
    const fx = Math.cos(yaw), fz = -Math.sin(yaw); // horizontal heading
    return {
      altitude: this.pos.y - H - this.ground(this.pos.x, this.pos.z),
      altRate: this.vel.y,
      fwdVel: this.vel.x * fx + this.vel.z * fz,
      latVel: this.vel.x * -fz + this.vel.z * fx,
      pitchDeg: toDeg(e.z),
      rollDeg: toDeg(e.x),
      yawDeg: toDeg(yaw),
      lever: this.lever,
      throttle: this.thrustFrac,
      thrust: this.thrust,
      fuel: this.fuel,
      mass: this.mass,
      time: this.time,
      downrange: TARGET.x - this.pos.x,
      crossrange: this.pos.z - TARGET.z,
      engineOn: this.engineOn,
      contactLight: this.contactLight,
      lowLevel: this.fuel <= LM.fuelCapacity * LOW_LEVEL_FRACTION,
    };
  }
}
