import {normalizeFlightShip} from './flight-design.mjs';
import {createTraining} from './training.mjs';
import {FIXED_STEP} from './sim.mjs';

export const TRAINING_SAVE_NAMESPACE = 'kayock.part-iv.trinary.v1';
const version = 1;
const slots = [1,2,3];
const key = slot => TRAINING_SAVE_NAMESPACE + '.slot.' + slot;
const timeLimit = 1e8;
const metricLimit = 1e4;
const epsilon = 1e-5;
const keys = ['thrustSpeed','thrustTravel','brakeZone','dockingRange','dockingSpeed','courseLimit'];
const stages = ['thrust','brake','dock'];
const finite = (x,min,max) => Number.isFinite(x) && x >= min && x <= max;
const length = v => Math.hypot(...v);
const delta = (a,b) => a.map((v,i)=>v-b[i]);
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const close = (a,b) => Math.abs(a-b) <= epsilon;
const vec = v => Array.isArray(v) && v.length === 3 && [0,1,2].every(i=>finite(v[i],-metricLimit,metricLimit));
const same = (a,b) => vec(a) && a.every((v,i)=>close(v,b[i]));

function validated(s) {
  if (s?.scenario !== 'trinary' || !['assisted','newtonian'].includes(s.mode) ||
      !['balanced','engines','shields'].includes(s.power)) return null;
  const base = createTraining(s.mode);
  const {position,velocity,right,up,forward,phase,status,time} = s;
  const {training:t,rescue:r} = s;
  if (![position,velocity,right,up,forward].every(vec) ||
      ![right,up,forward].every(v=>close(length(v),1)) ||
      !same(up,cross(right,forward))) return null;
  if (!finite(time,0,timeLimit) || !finite(s._accumulator,0,0.25) || s._warning !== base._warning ||
      !['hull','shields','heat','stress','horizonRadius','escapeRadius','dockingRange','dockingSpeed'].every(k=>s[k]===base[k])) return null;
  if (!t || !r || !same(t.start,base.training.start) || !same(r.position,base.rescue.position) ||
      !keys.every(k=>t[k]===base.training[k]) || typeof r.docked !== 'boolean' ||
      typeof t.thrustComplete !== 'boolean' || typeof t.brakeComplete !== 'boolean' ||
      typeof t.hint !== 'string' || !t.hint.trim() || t.hint.length > 500 || t.stage!==phase) return null;

  const speed = length(velocity);
  const travel = length(delta(position,t.start));
  const stationDistance = length(delta(position,r.position));
  const inRange = stationDistance <= base.dockingRange;
  const checksMet = t.maxSpeed >= t.thrustSpeed && t.travel >= t.thrustTravel;
  if (!finite(t.maxSpeed,0,metricLimit) || !finite(t.travel,0,metricLimit) ||
      t.maxSpeed + epsilon < speed || t.travel + epsilon < travel ||
      (t.thrustComplete && !checksMet) || (t.brakeComplete && !t.thrustComplete)) return null;
  if (status==='active') {
    if (!stages.includes(phase) || r.docked || (phase!=='thrust') !== t.thrustComplete ||
        (phase==='dock') !== t.brakeComplete || (phase==='thrust' && checksMet) ||
        t.travel > t.courseLimit || stationDistance < 2 && speed > 7 ||
        s._accumulator >= FIXED_STEP) return null;
  } else if (status==='won') {
    if (phase!=='complete' || !t.brakeComplete || !r.docked || !inRange ||
        speed > base.dockingSpeed || t.travel > t.courseLimit || s._accumulator >= FIXED_STEP) return null;
  } else if (status==='failed') {
    if (phase!=='failed' || r.docked || !(t.travel>t.courseLimit || stationDistance<2 && speed>7)) return null;
  } else return null;
  // A terminal failure can overshoot the course boundary by at most one fixed tick.
  if (t.travel > t.courseLimit + t.maxSpeed * FIXED_STEP + epsilon) return null;

  if (!Array.isArray(s.events) || !s.events.length || s.events.length>16 ||
      !Array.isArray(s.beacons) || s.beacons.length>3) return null;
  let prev = 0;
  const events = [];
  for (const e of s.events) {
    if (!e || !finite(e.time,prev,time) || typeof e.text !== 'string' || !e.text.trim() || e.text.length>500) return null;
    events.push({time:e.time,text:e.text});
    prev=e.time;
  }
  prev=0;
  const beacons=[];
  for (const b of s.beacons) {
    if (!b || !vec(b.position) || !close(b.distance,length(b.position)) || !finite(b.time,prev,time) ||
        b.type!=='marker' || b.status!=='fixed' || b.signal!==1 || b.frequencyRatio!==1 ||
        b.velocity!==undefined || b.lostAt!==undefined ||
        length(delta(b.position,t.start))>t.travel+epsilon) return null;
    beacons.push({type:'marker',status:'fixed',position:[...b.position],distance:b.distance,time:b.time,signal:1,frequencyRatio:1});
    prev=b.time;
  }
  const flightShip=normalizeFlightShip(s.flightShip);if(!flightShip)return null;
  return Object.assign(base,{
    ...(s.flightShip===undefined?{}:{flightShip}),
    position:[...position],velocity:[...velocity],right:[...right],up:[...up],forward:[...forward],phase,status,time,
    power:s.power,_accumulator:s._accumulator,speed,distance:length(position),events,beacons,
    rescue:{position:[...base.rescue.position],docked:r.docked,distance:stationDistance,relativeSpeed:speed,inRange,
      canDock:status==='active'&&phase==='dock'&&inRange&&speed<=base.dockingSpeed},
    training:{...base.training,stage:phase,maxSpeed:t.maxSpeed,travel:t.travel,
      thrustComplete:t.thrustComplete,brakeComplete:t.brakeComplete,hint:t.hint},
  });
}

/** Independent training saves. Only save() writes; corrupt and unavailable slots are skipped. */
export function createTrainingSaveStore(storage) {
  if (storage===undefined) {
    try { storage=globalThis.localStorage; } catch { /* Optional in restricted browsers. */ }
  }
  function read(slot) {
    if (!slots.includes(slot)) return null;
    try {
      const raw=storage?.getItem(key(slot));
      if (typeof raw!=='string' || raw.length>24000) return null;
      const r=JSON.parse(raw);
      if (!r || r.version!==version || r.slot!==slot || !Number.isSafeInteger(r.savedAt) ||
          r.savedAt<0 || r.savedAt>8.64e15) return null;
      const state=validated(r.state);
      return state?{savedAt:r.savedAt,state}:null;
    } catch { return null; }
  }
  return {
    save(slot,state) {
      if (!slots.includes(slot)) return false;
      try {
        const checked=validated(state);
        if (!storage || !checked) return false;
        storage.setItem(key(slot),JSON.stringify({version,slot,savedAt:Date.now(),state:checked}));
        return true;
      } catch { return false; }
    },
    load(slot) { return read(slot)?.state ?? null; },
    list() {
      return slots.flatMap(slot=>{
        const entry=read(slot);
        if (!entry) return [];
        const {mode,phase,status,time}=entry.state;
        return [{slot,savedAt:entry.savedAt,mode,phase,status,time}];
      });
    },
  };
}
