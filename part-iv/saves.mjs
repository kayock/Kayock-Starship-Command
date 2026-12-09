import {normalizeFlightShip} from './flight-design.mjs';
import {createState} from './sim.mjs';

export const SAVE_NAMESPACE = 'kayock.part-iv.flight.v1';
const VERSION = 1;
const slots = [1, 2, 3];
const modes = ['assisted', 'newtonian'];
const powers = ['balanced', 'engines', 'shields'];
const tolerance = 1e-5;
const maxVector = 1e8; // Corrupt astronomical numbers can break camera and vector arithmetic.
const maxTime = 1e8;
const maxChars = 24_000;
const isNum = (n, a = 0, b = 100) => Number.isFinite(n) && n >= a && n <= b;
const vector = (a) => Array.isArray(a) && a.length === 3 && [0,1,2].every(i => isNum(a[i], -maxVector, maxVector));
const length = (v) => Math.hypot(...v);
const dot = (a, b) => a.reduce((sum, n, i) => sum + n * b[i], 0);
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const close = (a,b) => Number.isFinite(a) && Math.abs(a - b) <= tolerance;
const same = (a,b) => vector(a) && a.every((n, i) => close(n, b[i]));
const key = slot => SAVE_NAMESPACE + '.slot.' + slot;

function checkState(s) {
  if (!s || typeof s !== 'object' || !modes.includes(s.mode) || !powers.includes(s.power)) return null;
  const {position, velocity, right, up, forward, hull, shields, heat, stress, phase, status, time} = s;
  if (![position, velocity, right, up, forward].every(vector) ||
      ![hull, shields, heat, stress].every(n => isNum(n)) ||
      !isNum(time, 0, maxTime) || !isNum(s._accumulator, 0, 0.25) ||
      !['', 'caution', 'danger'].includes(s._warning)) return null;

  const axes = [right, up, forward];
  if (!axes.every(v => close(length(v), 1)) || !close(dot(right, forward), 0) ||
      !same(up, cross(right, forward))) return null;

  const result = createState(s.mode);
  const {horizonRadius, escapeRadius, dockingRange, dockingSpeed} = result;
  if (!s.rescue || !same(s.rescue.position, result.rescue.position) ||
      typeof s.rescue.docked !== 'boolean') return null;
  const docked = s.rescue.docked;
  const distance = length(position);
  const speed = length(velocity);
  if (status === 'active') {
    if ((docked ? phase !== 'escape' : phase !== 'approach') || hull <= 0 || distance <= horizonRadius ||
        (docked && distance >= escapeRadius && dot(position, velocity) > 0)) return null;
  } else if (status === 'won') {
    if (phase !== 'complete' || !docked || hull <= 0 || distance < escapeRadius ||
        dot(position, velocity) <= 0) return null;
  } else if (status === 'failed') {
    if (phase !== 'failed' || hull !== 0) return null;
  } else return null;

  if (!Array.isArray(s.events) || s.events.length > 16 || !Array.isArray(s.beacons) || s.beacons.length > 3) return null;
  let previousTime = 0;
  const events = [];
  for (const e of s.events) {
    if (!e || !isNum(e.time, previousTime, time) || typeof e.text !== 'string' ||
        !e.text.trim() || e.text.length > 500) return null;
    events.push({time:e.time, text:e.text});
    previousTime = e.time;
  }
  previousTime = 0;
  const beacons = [];
  for (const b of s.beacons) {
    if (!b || !vector(b.position) || !isNum(b.time, previousTime, time) ||
        !isNum(b.signal, 0, 1) || !isNum(b.frequencyRatio, 0, 1)) return null;
    const r = length(b.position);
    if (!close(b.distance, r)) return null;
    const next = {position:[...b.position], distance:b.distance, time:b.time, type:b.type,
      status:b.status, signal:b.signal, frequencyRatio:b.frequencyRatio};
    if (b.type === 'marker') {
      if (b.status !== 'fixed' || r <= horizonRadius || b.signal !== 1 || b.frequencyRatio !== 1 ||
          b.velocity !== undefined || b.lostAt !== undefined) return null;
    } else if (b.type === 'probe') {
      if (!vector(b.velocity)) return null;
      next.velocity = [...b.velocity];
      if (b.status === 'lost') {
        if (!close(r, horizonRadius) || length(b.velocity) !== 0 || b.signal !== 0 || b.frequencyRatio !== 0 ||
            !isNum(b.lostAt, b.time, time)) return null;
        next.lostAt = b.lostAt;
      } else if (b.status === 'falling') {
        if (r <= horizonRadius || b.lostAt !== undefined || b.frequencyRatio <= 0 ||
            !close(b.signal, b.frequencyRatio ** 2)) return null;
      } else return null;
    } else return null;
    beacons.push(next);
    previousTime = b.time;
  }

  const podDistance = length(position.map((n, i) => n - result.rescue.position[i]));
  const inRange = podDistance <= dockingRange;
  // Only authoritative flight state is trusted. Derive the HUD/docking flags
  // from checked geometry rather than restoring stale values from a file.
  const flightShip=normalizeFlightShip(s.flightShip);if(!flightShip)return null;
  return Object.assign(result, {
    ...(s.flightShip===undefined?{}:{flightShip}),
    position:[...position], velocity:[...velocity], right:[...right], up:[...up], forward:[...forward],
    power:s.power, phase, status, hull, shields, heat, stress, time, events, beacons, speed, distance,
    _accumulator:s._accumulator, _warning:s._warning,
    rescue:{position:[...result.rescue.position], docked, distance:podDistance, relativeSpeed:speed,
      inRange, canDock:status === 'active' && phase === 'approach' && inRange && speed <= dockingSpeed},
  });
}

/** Versioned manual slots. No writes until save(); storage failures return false/null. */
export function createSaveStore(storage) {
  if (storage === undefined) {
    try { storage = globalThis.localStorage; } catch { /* Private/opaque contexts may block access. */ }
  }
  function record(slot) {
    if (!slots.includes(slot)) return null;
    try {
      const raw = storage?.getItem(key(slot));
      if (typeof raw !== 'string' || raw.length > maxChars) return null;
      const r = JSON.parse(raw);
      if (!r || r.version !== VERSION || r.slot !== slot || !Number.isSafeInteger(r.savedAt) ||
          r.savedAt < 0 || r.savedAt > 8.64e15) return null;
      const state = checkState(r.state);
      return state ? {savedAt:r.savedAt, state} : null;
    } catch { return null; }
  }
  return {
    save(slot, state) {
      if (!slots.includes(slot) || !storage) return false;
      try {
        const verified = checkState(state);
        if (!verified) return false;
        storage.setItem(key(slot), JSON.stringify({version:VERSION, slot, savedAt:Date.now(), state:verified}));
        return true;
      } catch { return false; }
    },
    load(slot) { return record(slot)?.state ?? null; },
    list() {
      return slots.flatMap(slot => {
        const r = record(slot);
        if (!r) return [];
        const {mode, phase, status, time} = r.state;
        return [{slot, savedAt:r.savedAt, mode, phase, status, time}];
      });
    },
  };
}
