# LEM — Apollo Lunar Module Landing Game: Design

Status: gameplay and design resources locked (2026-11-29). Next: implementation plan.

## Concept
A browser game simulating the final phase of an Apollo-era lunar landing. The player takes over during the end of the braking phase and must touch down safely with the fuel provided.

## Mission flow

The game starts **30 s before the end of P63**, roughly 3.5–4 km altitude, ~200 m/s horizontal, ~40 m/s descent, LM pitched well back.

| Phase | Normal difficulty | Hard difficulty |
|---|---|---|
| **P63, last 30 s** | Computer: throttle + guidance. Player: hold commanded attitude on all 3 axes (keep FDAI error needles centred). | Same |
| **P64** (high gate → ~150 m) | Computer flies attitude + throttle. Player: redesignate the landing point only (LPD). | Player: full manual attitude **and** throttle until touchdown. |
| **P66** (~150 m → touchdown) | Player: attitude. Computer: holds descent rate; player nudges it with rate-of-descent clicks (~0.3 m/s per click). | (continues manual from P64) |

Poor attitude tracking in P63 costs fuel and/or puts the LM off the planned trajectory.

## Physics
- 3D, 6 DOF: position/velocity in 3 axes, attitude in 3 axes.
- Flat-ground approximation, constant lunar gravity 1.62 m/s² (no orbital curvature needed at this altitude/speed).
- Variable mass. Descent engine: max ~45 kN, Isp ~311 s, throttle 10–60% or fixed full-thrust (~92.5%); 60–92.5% is not available.
- Starting fuel ≈ realistic remaining propellant at that point (~1,000–1,200 kg), adjustable by difficulty.
- Fixed physics timestep, separate from rendering.

## Controls
- **Attitude:** rate command / attitude hold on roll, pitch, yaw (hold key = rotate at a fixed rate, release = hold attitude).
- **Translation:** none (no separate sideways RCS thrusters); horizontal motion only by tilting the thrust vector.
- **Keyboard:** W/S pitch, A/D roll, Q/E yaw, Shift = fine rates, ↑/↓ throttle (Hard) / descent-rate clicks (Normal P66), arrow keys landing-point redesignation (Normal P64), Space engine stop. Ctrl is avoided (Ctrl+W closes the browser tab).
- **Gamepad (later):** left stick pitch/roll, triggers yaw, right stick throttle.

## Views
- **Cockpit:** commander's window (with landing-point reticle) plus instrument panel.
- **Outside:** orbit camera around the LM centre: mouse drag rotates, wheel zooms.

## Instruments (minimum)
FDAI with error needles, altitude and altitude-rate tapes, horizontal velocity (forward/lateral), fuel %, mission clock, DSKY-style display (program number, landing-point angle, alarms), contact light.

## Units
Original Apollo units everywhere (displays, callouts, results): feet, ft/s, lbf, lb, percent fuel. Physics runs internally in SI and converts for display.

## Fuel callouts
LOW LEVEL at ~5.6% → "60 seconds" → "30 seconds" → bingo (must touch down within ~20 s or abort = fail).

## Landing criteria
- Vertical speed < 10 ft/s
- Horizontal speed < 4 ft/s
- Tilt < 12°
- Not on a boulder or steep crater slope
- Contact light at 67 in (5.6 ft) probe contact; engine cutoff expected after it

## Scoring
Touchdown softness, fuel remaining, distance from target, P63 attitude-tracking quality.

## Terrain
Procedural craters and boulder fields around the target site, so that redesignation or diverting is sometimes required.

## Flavour
Mission control / crew callouts, engine rumble that follows the throttle, 1201/1202 program alarms (harmless in Normal).

## Design resources

### LM model
NASA 3D Resources "Apollo Lunar Module" (`lunarlandernofoil-c`, 3DS, free to use per NASA guidelines). Exterior only, no foil. Convert to glTF/GLB (Blender) or load via three.js `TDSLoader`. Gold/black Kapton foil can be added as a material later.

### Terrain
- LROC NAC DTMs (32-bit float GeoTIFF, ~2 m/px) for multiple Apollo sites. Confirmed: Apollo 11 (2 m), 16 (2 m), 17 (2 m and 5 m). Apollo 12/14/15: to verify.
- Offline preprocessing script (GDAL): crop around landing site → resample → 16-bit heightmap tiles + metadata (origin, scale, landing point).
- NAC DTM strips are narrow (Apollo 11: ~4 km E-W × ~28 km N-S) while the approach is E→W, so a lower-resolution global DEM (LOLA/SLDEM, ~60 m/px) is needed for the far field, blended with the NAC DTM near the target.
- Random procedural boulders spawned in a radius around the LM once below 1,000 ft (~300 m), seeded per run.
- Ground is rendered from elevation data only (real-time lighting + generic regolith texture/detail noise). LRO orthophotos are **not** used (their baked-in shadows would conflict with the game sun).
- v1 ships with **Apollo 11 (Tranquility Base) only**; other sites follow once the terrain pipeline works.

### Cockpit
No free 3D LM interior exists (commercial ones are paid or editorial-only). Decision: build a simplified 3D cockpit (triangular commander window, LPD reticle scale on the window, instrument panel) with panel textures based on public-domain NASA / Smithsonian reference photos and the LM operations handbook panel drawings. Flight data is projected onto the window glass as a HUD.

### Audio
Synthesized voice callouts (Web Speech API) + text overlay. Quindar tones and engine rumble generated with Web Audio.

### Lighting
Sun elevation ~10.7° (Apollo 11 at landing: 10.65°, azimuth ~89°, i.e. from the east, behind the LM on its westward approach). Shadows ~90% black (ambient ≈ 10%). Same relative geometry at every site (sun behind the LM along the approach).

## Tech
TypeScript + Vite + Three.js. Static hosting.
