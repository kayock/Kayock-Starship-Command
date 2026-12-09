import {action, advanceFlight, createState, FIXED_STEP, telemetry} from './sim.mjs';

const PEOPLE = 48;
const CREW = 36;
const WINDOW = 45;
const TRANSFER = 3;
const CONTACT = 4;
const FREIGHTER = {label:'Civilian freighter',position:[0,4,54],range:5,speedLimit:3};
const RELAY = {label:'Neutral relay',position:[22,7,63],range:6,speedLimit:3};
const EXIT = {label:'Safe corridor exit',position:[0,4,108],range:8,speedLimit:null};
const briefing = 'A disabled civilian freighter is drifting in a disputed corridor. Choose rescue, a negotiated passage, or withdrawal before the corridor closes.';
const distance = (a,b) => Math.hypot(...a.map((v,i)=>v-b[i]));

function record(s,text) {
  s.events.push({time:s.time,text});
  if(s.events.length>16) s.events.shift();
}
function cue(s,hint) {
  s.crossing.hint=hint;
  record(s,hint);
}
function aim(s,point) {
  s.crossing.target={...point,position:[...point.position],distance:distance(s.position,point.position)};
}
function refresh(s) {
  telemetry(s);
  s.rescue.inRange=s.rescue.distance<=FREIGHTER.range;
  s.rescue.canDock=s.status==='active'&&s.phase==='approach'&&s.rescue.inRange&&s.speed<=FREIGHTER.speedLimit;
  s.crossing.target.distance=distance(s.position,s.crossing.target.position);
  s.crossing.remaining=Math.max(0,s.crossing.deadline-s.time);
}
function conclude(s,outcome,civilianSurvivors,crewSafe,diplomaticOutcome,won) {
  s.status=won?'won':'failed';
  s.phase=won?'complete':'failed';
  s.crossing.debrief={outcome,civilianSurvivors,civiliansTotal:PEOPLE,crewSafe,crewTotal:CREW,diplomaticOutcome};
  cue(s,`${outcome}. ${civilianSurvivors} of ${PEOPLE} civilians safe; ${crewSafe} of ${CREW} crew safe. ${diplomaticOutcome}`);
  refresh(s);
}

/** Original command exercise; outcomes are fixed by route and actual flight performance. */
export function createLastCrossing(mode='assisted') {
  const s=createState(mode);
  s.scenario='last-crossing';
  s.horizonRadius=0;
  s.escapeRadius=0;
  s.dockingRange=FREIGHTER.range;
  s.dockingSpeed=FREIGHTER.speedLimit;
  s.rescue={position:[...FREIGHTER.position],docked:false};
  s.phase='decision';
  s.events=[];
  s.crossing={choice:null,target:null,hint:briefing,deadline:WINDOW,remaining:WINDOW,
    hold:0,holdRequired:0,civilians:PEOPLE,shipCrew:CREW,debrief:null};
  aim(s,FREIGHTER);
  refresh(s);
  record(s,briefing);
  return s;
}

function timedOut(s) {
  if(s.rescue.docked) {
    conclude(s,'Emergency recovery',36,27,'A unilateral crossing broke the corridor accord.',false);
  } else if(s.crossing.choice==='rescue') {
    conclude(s,'Rescue window missed',12,36,'A unilateral crossing broke the corridor accord.',false);
  } else if(s.crossing.choice==='negotiate') {
    conclude(s,'Talks expired before safe passage',12,36,'The existing accord held, but no new agreement was reached.',false);
  } else if(s.crossing.choice==='withdraw') {
    conclude(s,'Withdrawal corridor closed before arrival',12,30,'No border violation was recorded; the dispute remains unresolved.',false);
  } else {
    conclude(s,'Corridor closed without a decision',12,36,'The existing accord held; no passage was arranged.',false);
  }
}

function tick(s,input) {
  s.time+=FIXED_STEP;
  advanceFlight(s,input,FIXED_STEP,0);
  refresh(s);
  if(s.crossing.remaining<=1e-9) {
    s.crossing.remaining=0;
    timedOut(s);
    return;
  }
  if(s.phase==='transfer'||s.phase==='negotiate') {
    const t=s.crossing.target;
    const onStation=t.distance<=t.range&&s.speed<=t.speedLimit;
    s.crossing.hold=onStation?Math.min(s.crossing.holdRequired,s.crossing.hold+FIXED_STEP):0;
    if(s.crossing.hold+1e-9>=s.crossing.holdRequired) {
      s.crossing.hold=s.crossing.holdRequired;
      if(s.phase==='negotiate') {
        conclude(s,'Negotiated passage secured',30,36,'A limited safe-passage compact preserved the accord. Its window was too short for all 48.',true);
      } else {
        s.rescue.docked=true;
        s.phase='extract';
        aim(s,EXIT);
        cue(s,'All 48 civilians are aboard. Take them through the safe exit before the corridor closes.');
        refresh(s);
      }
    }
  } else if((s.phase==='withdraw'||s.phase==='extract') &&
      s.crossing.target.distance<=EXIT.range && s.velocity[2]>0) {
    if(s.phase==='extract') {
      conclude(s,'Freighter evacuated',48,36,'A unilateral crossing broke the corridor accord.',true);
    } else {
      conclude(s,'Ship recovered without crossing the border',12,36,'No border violation was recorded; the dispute remains unresolved.',true);
    }
  }
}
export function stepLastCrossing(s,input={},dt=FIXED_STEP) {
  if(s.status!=='active'||!Number.isFinite(dt)||dt<=0)return s;
  s._accumulator+=Math.min(dt,0.25);
  while(s._accumulator+1e-10>=FIXED_STEP&&s.status==='active') {
    s._accumulator=Math.max(0,s._accumulator-FIXED_STEP);
    tick(s,input||{});
  }
  if(s._accumulator<1e-10)s._accumulator=0;
  return s;
}
export function actionLastCrossing(s,name) {
  if(name==='restart'||name==='retry')return Object.assign(s,createLastCrossing(s.mode));
  if(name==='assisted'||name==='newtonian') return action(s,name);
  if(s.status!=='active') return s;
  if(typeof name!=='string') return s;
  if(name.startsWith('power-')) return action(s,name);
  const order=name.startsWith('crossing-')?name.slice(9):name;
  if(['rescue','negotiate','withdraw'].includes(order)) {
    if(s.crossing.choice) {
      record(s,'That order cannot be changed after the corridor authorities acknowledge it.');
      return s;
    }
    s.crossing.choice=order;
    if(order==='rescue') {
      s.phase='approach';
      aim(s,FREIGHTER);
      cue(s,'Rescue committed: the unilateral crossing will break the accord. Match the freighter’s speed and request docking.');
    } else if(order==='negotiate') {
      s.phase='negotiate';
      s.crossing.holdRequired=CONTACT;
      aim(s,RELAY);
      cue(s,'Negotiation committed: the compact can protect 30 of 48. Hold within six units of the relay at three units/sec or less for four seconds.');
    } else {
      s.phase='withdraw';
      aim(s,EXIT);
      cue(s,'Withdrawal committed: the local tender can take only 12 of 48. Fly outbound through the marked exit.');
    }
  } else if(name==='dock') {
    refresh(s);
    if(!s.rescue.canDock) {
      if(s.phase==='approach')record(s,'Docking requires a range of five units and speed at or below three units/sec.');
      else record(s,'Docking is not available at this stage of the command exercise.');
    } else {
      s.phase='transfer';
      s.crossing.holdRequired=TRANSFER;
      cue(s,'Transfer started. Hold within five units at three units/sec or less for three seconds.');
    }
  }
  refresh(s);
  return s;
}
