// All physics runs in SI units. Conversion constants are used only for display.

export const G_MOON = 1.62; // m/s^2
export const G0 = 9.80665; // m/s^2, for Isp

export const FT = 0.3048; // m per ft
export const LB = 0.45359237; // kg per lb
export const LBF = 4.4482216; // N per lbf

export const deg = (d: number): number => (d * Math.PI) / 180;
export const toDeg = (r: number): number => (r * 180) / Math.PI;

/** Descent Propulsion System (descent engine). */
export const DPS = {
  maxThrust: 10500 * LBF, // 100% rated thrust
  isp: 311, // s
  minThrottle: 0.1,
  maxThrottle: 0.6, // upper end of the throttleable range
  ftp: 0.925, // Fixed Throttle Position (full thrust)
  /** Lever positions at or above this select FTP; 60–92.5 % is not available. */
  ftpLeverThreshold: 0.65,
  throttleTau: 0.3, // s, first-order engine response lag
  leverRate: 0.2, // lever travel per second (arrow key held)
  leverRateFine: 0.04,
};

/** Lunar Module mass and geometry. Body frame: +X forward (windows), +Y up (thrust axis), +Z right. Origin = centre of mass. */
export const LM = {
  dryMass: 6850, // kg, everything except remaining descent propellant
  fuelCapacity: 8248, // kg, full usable descent propellant load (for % gauge)
  comHeight: 3.2, // m, centre of mass above footpad bottoms
  padRadius: 4.7, // m, footpad centre distance from vertical axis
  probeLength: 1.73, // m (67 in) lunar surface sensing probes
};

/** Reaction Control System, rate-command / attitude-hold. Vectors are (roll, yaw, pitch) = body (X, Y, Z). */
export const RCS = {
  maxRate: deg(10), // rad/s commanded with a key held
  fineRate: deg(2), // with Shift held
  angAccel: [deg(8), deg(6), deg(8)] as const, // rad/s^2
  holdGain: 1.0, // 1/s, attitude-hold proportional gain
  captureRate: deg(0.5), // capture hold attitude once rates are below this
};

/** Safe touchdown limits. */
export const LIMITS = {
  vVert: 10 * FT,
  vHoriz: 4 * FT,
  tiltDeg: 12,
};

export const LOW_LEVEL_FRACTION = 0.056;

/** M1 start: roughly the end of P63 (high gate). Tuned against Apollo 11 later (M7). */
export const START = {
  altitude: 7000 * FT,
  fwdVel: 400 * FT,
  vertVel: -100 * FT,
  pitchDeg: 50, // pitched back (thrust tilted against direction of travel)
  fuel: 1250, // kg
  lever: 0.55,
  downrange: 7000, // m from start to target
};

/** Nominal landing target (world origin is the nominal start point). */
export const TARGET = { x: 7000, z: 0 };

/** Quick-test scenario: low hover over the target (`?start=low`). */
export const START_LOW: Partial<typeof START> = {
  altitude: 300 * FT,
  fwdVel: 20 * FT,
  vertVel: -5 * FT,
  pitchDeg: 5,
  fuel: 600,
  lever: 0.26, // ~hover
  downrange: 60,
};
