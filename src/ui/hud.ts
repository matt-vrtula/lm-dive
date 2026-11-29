import { DPS, FT, LB, LBF, LIMITS, LM } from '../sim/config';
import type { Failure, Outcome, Telemetry } from '../sim/lm';

const fmt = (x: number, digits = 0, width = 7) => x.toFixed(digits).padStart(width);
const signed = (x: number, digits = 0, width = 7) => ((x >= 0 ? '+' : '') + x.toFixed(digits)).padStart(width);
const clock = (s: number) => `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`;

const FAILURE_TEXT: Record<Failure, (o: Outcome) => string> = {
  vVert: (o) => `Vertical speed ${(o.vVert / FT).toFixed(1)} ft/s (limit ${(LIMITS.vVert / FT).toFixed(0)})`,
  vHoriz: (o) => `Horizontal speed ${(o.vHoriz / FT).toFixed(1)} ft/s (limit ${(LIMITS.vHoriz / FT).toFixed(0)})`,
  tilt: (o) => `Tilt ${o.tiltDeg.toFixed(1)}° (limit ${LIMITS.tiltDeg}°)`,
  hull: () => 'Vehicle structure struck the surface',
};

/** M1 debug readout, status lights and end-of-run panel. */
export class Hud {
  private readonly data = document.getElementById('hud-data')!;
  private readonly contact = document.getElementById('light-contact')!;
  private readonly low = document.getElementById('light-low')!;
  private readonly eng = document.getElementById('light-eng')!;
  private readonly paused = document.getElementById('paused')!;
  private readonly result = document.getElementById('result')!;
  private readonly help = document.getElementById('help')!;

  update(t: Telemetry, isPaused: boolean): void {
    const thrLbf = t.thrust / LBF;
    const leverNote = t.lever >= DPS.ftpLeverThreshold ? ' FTP' : t.lever > DPS.maxThrottle ? ' (gap)' : '';
    this.data.textContent = [
      `MET      ${clock(t.time).padStart(7)}`,
      ``,
      `ALT      ${fmt(t.altitude / FT)} ft`,
      `ALT RATE ${signed(t.altRate / FT, 1)} ft/s`,
      `FWD VEL  ${signed(t.fwdVel / FT, 1)} ft/s`,
      `LAT VEL  ${signed(t.latVel / FT, 1)} ft/s`,
      ``,
      `PITCH    ${signed(t.pitchDeg, 1)}°`,
      `ROLL     ${signed(t.rollDeg, 1)}°`,
      `YAW      ${signed(t.yawDeg, 1)}°`,
      ``,
      `LEVER    ${fmt(t.lever * 100)} %${leverNote}`,
      `THRUST   ${fmt(t.throttle * 100)} %  ${fmt(thrLbf, 0, 6)} lbf`,
      `FUEL     ${fmt(t.fuel / LB)} lb  ${fmt((t.fuel / LM.fuelCapacity) * 100, 1, 5)} %`,
      `MASS     ${fmt(t.mass / LB)} lb`,
      ``,
      `TGT DR   ${signed(t.downrange / FT)} ft`,
      `TGT XR   ${signed(t.crossrange / FT)} ft`,
    ].join('\n');

    this.contact.classList.toggle('on', t.contactLight);
    this.low.classList.toggle('on', t.lowLevel);
    this.eng.classList.toggle('on', !t.engineOn);
    this.paused.hidden = !isPaused;
  }

  showOutcome(o: Outcome | null): void {
    if (!o) {
      this.result.hidden = true;
      return;
    }
    const lines = [
      `<h1 class="${o.landed ? 'ok' : 'bad'}">${o.landed ? 'TOUCHDOWN — SAFE' : 'CRASH'}</h1>`,
      ...o.failures.map((f) => `<p class="bad">${FAILURE_TEXT[f](o)}</p>`),
      `<table>`,
      row('Vertical speed', `${(o.vVert / FT).toFixed(1)} ft/s`),
      row('Horizontal speed', `${(o.vHoriz / FT).toFixed(1)} ft/s`),
      row('Tilt', `${o.tiltDeg.toFixed(1)}°`),
      row('Fuel remaining', `${(o.fuel / LB).toFixed(0)} lb`),
      row('Distance from target', `${(o.rangeError / FT).toFixed(0)} ft`),
      row('Flight time', clock(o.time)),
      row('Contact light first', o.contactLight ? 'yes' : 'no'),
      row('Engine at touchdown', o.engineRunning ? 'running' : 'stopped'),
      `</table>`,
      `<p class="hint">Press Enter to fly again</p>`,
    ];
    this.result.innerHTML = lines.join('');
    this.result.hidden = false;
  }

  toggleHelp(): void {
    this.help.hidden = !this.help.hidden;
  }
}

const row = (k: string, v: string) => `<tr><td>${k}</td><td>${v}</td></tr>`;
