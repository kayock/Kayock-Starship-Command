import {validTidalSave} from './tidal.mjs';
import {validPulsarSave} from './pulsar.mjs';
import {validEngineeringSave} from './engineering.mjs';
import {validTacticsSave} from './tactics.mjs';
import {normalizeFlightShip} from './flight-design.mjs';
import {silentPatrol,SILENT_BAY,SILENT_EXIT} from './silent.mjs';
import {titansOrbit,TITANS_RELAY,TITANS_LOOKOUT,TITANS_COUNTDOWN} from './titans.mjs';
import {SURVEY_HOME,SURVEY_SITES,surveySitePosition} from './survey.mjs';
import {createDyingStar} from './dying-star.mjs';

import {DEFENSE_STATION} from './defense.mjs';
import {NEBULA_WRECK} from './nebula.mjs';

const dyingDefaults = createDyingStar();
export const CAMPAIGN_SAVE_NAMESPACE = 'kayock.part-iv.campaign';
const VERSION = 1;
const slots = [1, 2, 3];
const scenarios = new Set(['dying-star', 'last-crossing', 'nebula', 'defense', 'survey', 'titans', 'silent', 'tactics', 'engineering', 'pulsar', 'tidal']);
const modes = ['assisted', 'newtonian'];
const powers = ['balanced', 'engines', 'shields'];
const statuses = ['active', 'won', 'failed'];
const maxChars = 48_000;
const maxNumber = 1e10;
const blockedKeys = new Set(['__proto__', 'prototype', 'constructor']);
const finite = (x, low = -maxNumber, high = maxNumber) => Number.isFinite(x) && x >= low && x <= high;
const isObject = x => x !== null && typeof x === 'object' &&
  [Object.prototype, null].includes(Object.getPrototypeOf(x));
const isVector = x => Array.isArray(x) && x.length === 3 &&
  [0, 1, 2].every(i => finite(x[i]));
const shortText = x => typeof x === 'string' && x.length <= 500;
const positionKeys = new Set(['position', 'velocity', 'right', 'up', 'forward']);
const close = (a, b) => Math.abs(a - b) < 1e-5;
const dot = (a,b) => a.reduce((sum,x,i)=>sum+x*b[i],0);
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];

// Validate the JSON data tree before serialization so Infinity, array holes,
// prototype-bearing state and custom JSON conversions cannot silently change it.
function validTree(node, depth = 0, budget = {remaining: 4096}) {
  if (--budget.remaining < 0 || depth > 16) return false;
  if (node === null || typeof node === 'boolean') return true;
  if (typeof node === 'number') return finite(node);
  if (typeof node === 'string') return node.length <= 1500;
  if (Array.isArray(node)) {
    if (node.length > 128 || Object.keys(node).length !== node.length) return false;
    for (let i = 0; i < node.length; i++) {
      const item = Object.getOwnPropertyDescriptor(node, i);
      if (!item || !('value' in item) || !validTree(item.value, depth+1, budget)) return false;
    }
    return true;
  }
  if (!isObject(node)) return false;
  const keys = Reflect.ownKeys(node);
  return keys.length <= 128 && keys.every(name => {
    if (typeof name !== 'string' || blockedKeys.has(name) || name === 'toJSON') return false;
    const item = Object.getOwnPropertyDescriptor(node,name);
    return item.enumerable && 'value' in item && (!positionKeys.has(name) || isVector(item.value)) &&
      validTree(item.value, depth+1, budget);
  });
}

function checked(state, scenario) {
  if (!isObject(state) || !validTree(state) || !normalizeFlightShip(state.flightShip) || state.scenario !== scenario ||
      !modes.includes(state.mode) || !powers.includes(state.power) ||
      !statuses.includes(state.status) || !shortText(state.phase) || !state.phase.trim() ||
      !finite(state.time, 0, maxNumber) ||
      !['hull','shields','heat','stress'].every(k=>finite(state[k],0,100)) ||
      !['position','velocity','right','up','forward'].every(k=>isVector(state[k]))) return false;
  const {right,up,forward} = state;
  if (![right,up,forward].every(v=>close(Math.hypot(...v),1)) || !close(dot(right,forward),0) ||
      !cross(right,forward).every((x,i)=>close(x,up[i]))) return false;
  if (state._accumulator !== undefined && !finite(state._accumulator,0,0.25)) return false;
  if (!Array.isArray(state.events) || state.events.length > 16 ||
      !Array.isArray(state.beacons) || state.beacons.length > 3) return false;
  let previous = 0;
  if (!state.events.every(e=>{
    if (!isObject(e) || !finite(e.time,previous,state.time) || !shortText(e.text) || !e.text.trim()) return false;
    previous=e.time;
    return true;
  })) return false;
  return validMission(state, scenario);
}

const sameVector = (a,b) => isVector(a) && a.every((x,i)=>close(x,b[i]));
const nonnegative = x => finite(x,0,maxNumber);
const intBetween = (x,a,b) => Number.isInteger(x) && x>=a && x<=b;
const requiredText = x => shortText(x) && !!x.trim();
const distance = (a,b) => Math.hypot(...a.map((x,i)=>x-b[i]));
function validMission(s, scenario) {
  if(scenario==='tidal')return validTidalSave(s);
  if(scenario==='pulsar')return validPulsarSave(s);
  if(scenario==='engineering')return validEngineeringSave(s);
  if(scenario==='tactics')return validTacticsSave(s);
  if(scenario==='silent'){
    const q=s.silent,r=s.rescue;
    if(!isObject(q)||!isObject(r)||!sameVector(r.position,q.repaired?SILENT_EXIT:SILENT_BAY)||
      r.docked!==false||s.beacons.length||s.horizonRadius!==0||s.escapeRadius!==0||s.dockingRange!==7||s.dockingSpeed!==3||
      !['repaired','quiet','canRepair'].every(k=>typeof q[k]==='boolean')||
      !finite(q.charge,0,100)||!finite(q.detection,0,100)||!finite(q.signature,0,1)||!finite(q.repairing,0,3)||
      q.engines!==(q.repaired?82:34)||!intBetween(q.decoys,0,1)||!nonnegative(q.decoyUntil)||
      !finite(q.decoyLeft,0,8+1e-6)||!close(q.decoyLeft,Math.max(0,q.decoyUntil-s.time))||
      (q.decoys?q.distractPosition!==null||q.decoyUntil!==0:!isVector(q.distractPosition))||
      !sameVector(q.patrol,silentPatrol(s.time))||!close(q.patrolRange,distance(q.patrol,s.position))||
      !close(q.bayRange,distance(SILENT_BAY,s.position))||!close(q.exitRange,distance(SILENT_EXIT,s.position))||
      !requiredText(q.hint)||!shortText(q.reason)||q.repaired&&q.repairing!==0)return false;
    if(s.status==='active')return !q.reason&&s.phase===(q.repaired?'escape':q.repairing>0?'repair':'approach');
    return requiredText(q.reason)&&(s.status==='won'?q.repaired&&s.phase==='complete'&&q.exitRange<=6:s.phase==='failed');
  }
  if(scenario==='titans'){
    const m=s.titans,r=s.rescue;
    if(!isObject(m)||!isObject(r)||m.armedAt!==null&&!finite(m.armedAt,0,s.time)||
      !sameVector(r.position,m.armedAt===null?TITANS_RELAY:TITANS_LOOKOUT)||r.docked!==false||s.beacons.length||
      s.horizonRadius!==0||s.escapeRadius!==0||s.dockingRange!==8||s.dockingSpeed!==4||
      !nonnegative(m.radius)||!close(m.radius,Math.hypot(...s.position))||!finite(m.angle,0,180)||
      !finite(m.capture,0,2.4)||!requiredText(m.hint)||!shortText(m.reason)||
      !['startedCapture','canDeploy','canObserve','merged'].every(k=>typeof m[k]==='boolean'))return false;
    const e=m.armedAt===null?0:s.time-m.armedAt,o=titansOrbit(e);
    if(!sameVector(m.first,o.first)||!sameVector(m.second,o.second)||m.merged!==o.merged||
      !close(m.progress,o.progress)||!close(m.remaining,Math.max(0,TITANS_COUNTDOWN-e))||
      !close(m.after,Math.max(0,e-TITANS_COUNTDOWN))||m.startedCapture&&(!m.canObserve||s.status!=='active'))return false;
    if(s.status==='active')return !m.reason&&s.phase===(m.merged?'observe':m.armedAt===null?'deploy':'retreat');
    return requiredText(m.reason)&&(s.status==='won'?m.merged&&m.capture===2.4&&s.phase==='complete':s.phase==='failed');
  }
  if(scenario==='survey'){
    const q=s.survey,r=s.rescue;
    if(!isObject(q)||!isObject(r)||!intBetween(q.selected,0,3)||
      !Array.isArray(q.found)||q.found.length>4||new Set(q.found).size!==q.found.length||
      !q.found.every(i=>intBetween(i,0,3))||!finite(q.hold,0,SURVEY_SITES[q.selected].period)||
      !finite(q.azimuth,-180,180)||!finite(q.elevation,-90,90)||!finite(q.error,0,180)||
      !nonnegative(q.range)||!nonnegative(q.homeRange)||!requiredText(q.hint)||!shortText(q.reason)||
      typeof r.docked!=='boolean'||typeof q.canDock!=='boolean'||s.beacons.length||s.horizonRadius!==0||s.escapeRadius!==0||
      !close(q.homeRange,distance(s.position,SURVEY_HOME))||!close(q.range,distance(s.position,r.position)))return false;
    const all=[0,1,2].every(i=>q.found.includes(i));
    const home=s.phase==='return'||s.phase==='complete';
    const site=surveySitePosition(q.selected,s.time);
    if(!(s.phase==='failed'?[SURVEY_HOME,site].some(p=>sameVector(r.position,p)):sameVector(r.position,home?SURVEY_HOME:site)))return false;
    if(q.hold&&(q.found.includes(q.selected)||home||s.status!=='active'))return false;
    if(s.status==='active')return !r.docked&&!q.reason&&(s.phase==='survey'||s.phase==='return'&&all);
    return requiredText(q.reason)&&(s.status==='won'?all&&r.docked&&s.phase==='complete':!r.docked&&s.phase==='failed');
  }
  if(scenario==='defense'){
    const d=s.defense,r=s.rescue;
    if(!isObject(d)||!isObject(r)||!sameVector(r.position,DEFENSE_STATION)||s.beacons.length||r.docked!==false||
       !['station','escort','engines','weapons','shields'].every(k=>finite(d[k],0,100))||
       !intBetween(d.wave,1,2)||!intBetween(d.defeated,0,5)||!intBetween(d.torpedoes,0,4)||!intBetween(d.repairKit,0,2)||
       !finite(d.repairing,0,3)||!isVector(d.escortPosition)||!nonnegative(d.stationRange)||!requiredText(d.hint)||!shortText(d.reason)||
       !['shieldUp','onBearing','canRepair'].every(k=>typeof d[k]==='boolean')||
       !(d.range===null||nonnegative(d.range))||!(d.relativeSpeed===null||nonnegative(d.relativeSpeed))||!['fireAt','torpedoAt','escortAt','respawn'].every(k=>nonnegative(d[k]))||
       !Array.isArray(d.enemies)||d.enemies.length!==(d.wave===1?2:3)||!intBetween(d.selected,0,d.enemies.length-1)||
       !d.enemies.every((e,i)=>isObject(e)&&e.id===i&&e.name==='Raider '+(i+1)&&isVector(e.position)&&isVector(e.heading)&&finite(e.hp,0,100)&&nonnegative(e.shotAt))||
       !(d.flash===null||(isObject(d.flash)&&isVector(d.flash.from)&&isVector(d.flash.to)&&finite(d.flash.until,0,maxNumber)&&['torpedo','escort','phaser','enemy'].includes(d.flash.kind))))return false;
    if(s.status==='active')return !d.reason&&['defend','regroup'].includes(s.phase);
    return requiredText(d.reason)&&(s.status==='won'?d.wave===2&&d.defeated===5&&s.phase==='complete':s.phase==='failed');
  }
  if(scenario==='nebula'){
    const n=s.nebula,r=s.rescue;
    if(!isObject(n)||!isObject(r)||!sameVector(r.position,NEBULA_WRECK)||s.beacons.length||
       typeof n.acquired!=='boolean'||typeof r.docked!=='boolean'||typeof r.canDock!=='boolean'||typeof r.inRange!=='boolean'||
       !finite(n.signal,0,1)||!finite(n.interference,0,1)||!finite(n.lastScan,-1.25,s.time)||
       !finite(n.azimuth,-180,180)||!finite(n.elevation,-90,90)||!finite(n.bearingError,0,180)||
       !nonnegative(n.entryRange)||!finite(n.scanCooldown,0,1.25)||!requiredText(n.hint)||!shortText(n.reason)||
       !nonnegative(r.distance)||!nonnegative(r.relativeSpeed)||s.dockingRange!==5||s.dockingSpeed!==3||
       r.docked&&!n.acquired)return false;
    if(s.status==='active')return !n.reason&&s.phase===(r.docked?'return':n.acquired?'approach':'search');
    return requiredText(n.reason)&&(s.status==='won'?r.docked&&s.phase==='complete':s.phase==='failed');
  }
  const dying = scenario === 'dying-star';
  const r = s.rescue;
  if (!isObject(r) || !sameVector(r.position,dying?dyingDefaults.rescue.position:[0,4,54]) ||
      typeof r.docked !== 'boolean' || typeof r.inRange !== 'boolean' || typeof r.canDock !== 'boolean' ||
      !nonnegative(r.distance) || !nonnegative(r.relativeSpeed) || !nonnegative(s.distance) || !nonnegative(s.speed) ||
      s.horizonRadius !== 0 || s.escapeRadius !== (dying?dyingDefaults.escapeRadius:0) || s.dockingRange !== 5 || s.dockingSpeed !== 3 ||
      !finite(s._accumulator,0,0.25) || !['','caution','danger'].includes(s._warning)) return false;
  const phases = dying?['approach','boarding','escape']:['decision','approach','transfer','negotiate','withdraw','extract'];
  if (s.status==='active'?!phases.includes(s.phase):s.phase!==(s.status==='won'?'complete':'failed')) return false;
  if (!s.beacons.every(b=>isObject(b) && isVector(b.position) && finite(b.time,0,s.time) &&
      b.type==='marker' && b.status==='fixed' && finite(b.distance,0,maxNumber) &&
      b.signal===1 && b.frequencyRatio===1)) return false;
  if (dying) {
    const d=s.dyingStar, base=dyingDefaults.dyingStar;
    if (!isObject(d) || s.crossing !== undefined || !sameVector(d.center,base.center) ||
        d.escapeRadius!==base.escapeRadius || d.frontSpeed!==base.frontSpeed || d.minCrew!==base.minCrew || d.totalCrew!==base.totalCrew ||
        !finite(d.frontGap) || !close(d.outpostDistance,distance(d.center,r.position)) ||
        !close(d.secondsToOutpost,Math.max(0,(d.outpostDistance-d.radius)/d.frontSpeed)) ||
        !close(d.radius,base.radius+s.time*d.frontSpeed) || !finite(d.boardingSeconds,0,base.remainingToFull) ||
        !close(d.remainingToFull,Math.max(0,base.remainingToFull-d.boardingSeconds)) || !intBetween(d.crewAboard,0,base.totalCrew) ||
        !requiredText(d.hint) || typeof d._frontWarned!=='boolean' ||
        (r.docked ? d.crewAboard<base.minCrew : d.crewAboard!==0)) return false;
    if (s.status==='active') return d.debrief===null && r.docked===(s.phase!=='approach');
    const report=d.debrief;
    return isObject(report) && report.outcome===s.status && report.crewAboard===d.crewAboard &&
      report.totalCrew===d.totalCrew && report.allRescued===(s.status==='won' && d.crewAboard===d.totalCrew) &&
      report.elapsed===s.time && report.hull===s.hull && requiredText(report.reason) &&
      (s.status!=='won' || r.docked);
  }
  const c=s.crossing, t=c?.target;
  const points = {
    'Civilian freighter':[[0,4,54],5,3],
    'Neutral relay':[[22,7,63],6,3],
    'Safe corridor exit':[[0,4,108],8,null],
  };
  if (!isObject(c) || s.dyingStar !== undefined || ![null,'rescue','negotiate','withdraw'].includes(c.choice) ||
      c.deadline!==45 || !finite(c.remaining,0,45) || !nonnegative(c.hold) ||
      !nonnegative(c.holdRequired) || c.civilians!==48 || c.shipCrew!==36 ||
      !requiredText(c.hint) || !isObject(t) || !requiredText(t.label) || !isVector(t.position) ||
      !nonnegative(t.distance) || s.beacons.length) return false;
  const expected = c.choice==='negotiate'?'Neutral relay':
    (c.choice==='withdraw'||r.docked)?'Safe corridor exit':'Civilian freighter';
  const [position,range,speedLimit]=points[expected];
  const allowedHold = c.choice==='negotiate'?[4]:(r.docked||s.phase==='transfer')?[3]:
    (s.status==='failed'&&c.choice==='rescue')?[0,3]:[0];
  if (t.label!==expected || !sameVector(t.position,position) || t.range!==range ||
      t.speedLimit!==speedLimit || !close(t.distance,distance(s.position,position)) ||
      !close(c.remaining,Math.max(0,c.deadline-s.time)) || c.hold > c.holdRequired ||
      !allowedHold.includes(c.holdRequired)) return false;
  if (s.status==='active') {
    const choicePhases={decision:null,approach:'rescue',transfer:'rescue',negotiate:'negotiate',withdraw:'withdraw',extract:'rescue'};
    return c.debrief===null && c.choice===choicePhases[s.phase] && r.docked===(s.phase==='extract');
  }
  const report=c.debrief;
  return (c.choice!==null || s.status==='failed') && isObject(report) && requiredText(report.outcome) &&
    report.civiliansTotal===48 && report.crewTotal===36 && intBetween(report.civilianSurvivors,0,48) &&
    intBetween(report.crewSafe,0,36) && requiredText(report.diplomaticOutcome) &&
    (!r.docked || c.choice==='rescue');
}

/** Three campaign-only slots. Reading never changes storage. */
export function createCampaignSaveStore(storage, scenario) {
  if (storage === undefined) {
    try { storage = globalThis.localStorage; } catch { /* Storage can be disabled. */ }
  }
  const validSlot = slot => scenarios.has(scenario) && slots.includes(slot);
  const key = slot => `${CAMPAIGN_SAVE_NAMESPACE}.${scenario}.v${VERSION}.slot.${slot}`;
  function read(slot) {
    if (!validSlot(slot)) return null;
    try {
      const raw = storage?.getItem(key(slot));
      if (typeof raw !== 'string' || raw.length > maxChars) return null;
      const record = JSON.parse(raw);
      if (!isObject(record) || record.version !== VERSION || record.scenario !== scenario ||
          record.slot !== slot || !Number.isSafeInteger(record.savedAt) ||
          record.savedAt < 0 || record.savedAt > 8.64e15 || !checked(record.state,scenario)) return null;
      return record;
    } catch { return null; }
  }
  return {
    save(slot,state) {
      if (!validSlot(slot)) return false;
      try {
        if (!storage || !checked(state,scenario)) return false;
        const raw = JSON.stringify({version:VERSION,scenario,slot,savedAt:Date.now(),state});
        if (raw.length > maxChars) return false;
        storage.setItem(key(slot),raw);
        return true;
      } catch { return false; }
    },
    load(slot) { return read(slot)?.state ?? null; },
    list() {
      return slots.flatMap(slot=>{
        const record=read(slot);
        if (!record) return [];
        const {mode,phase,status,time}=record.state;
        return [{slot,savedAt:record.savedAt,mode,phase,status,time}];
      });
    },
  };
}
