import {action, advanceFlight, createState, FIXED_STEP, telemetry} from './sim.mjs';

// Practice rules live here; rescue remains unchanged even when switching modes.
const STATION=[18,7,44];
const THRUST_SPEED=8;
const THRUST_TRAVEL=8;
const BRAKE_ZONE=25;
const DOCK_RANGE=5;
const DOCK_SPEED=3;
const IMPACT_RANGE=2;
const IMPACT_SPEED=7;
const COURSE_LIMIT=155;
const norm=v=>Math.hypot(...v);
const separation=(a,b)=>norm(a.map((v,i)=>v-b[i]));
function record(s,text) {
  s.events.push({time:s.time,text});
  if(s.events.length>16) s.events.shift();
}
function stage(s,next,hint) {
  s.phase=next;
  s.training.stage=next;
  s.training.hint=hint;
  record(s,hint);
}
function refresh(s) {
  telemetry(s);
  s.rescue.inRange=s.rescue.distance<=DOCK_RANGE;
  s.rescue.canDock=s.status==='active' && s.phase==='dock' &&
    s.rescue.inRange && s.speed<=DOCK_SPEED;
}
export function createTraining(mode='assisted') {
  const s=createState(mode);
  s.scenario='trinary';
  s.horizonRadius=0;
  s.escapeRadius=0;
  s.dockingRange=DOCK_RANGE;
  s.dockingSpeed=DOCK_SPEED;
  s.rescue={position:[...STATION],docked:false};
  s.training={
    start:[...s.position], stage:'thrust', maxSpeed:0, travel:0,
    thrustSpeed:THRUST_SPEED,thrustTravel:THRUST_TRAVEL,brakeZone:BRAKE_ZONE,
    dockingRange:DOCK_RANGE,dockingSpeed:DOCK_SPEED,courseLimit:COURSE_LIMIT,
    thrustComplete:false,brakeComplete:false,hint:'',
  };
  s.events=[];
  stage(s,'thrust','First Flight: steer toward the training station, then thrust to 8 units/sec and travel 8 units.');
  refresh(s);
  return s;
}
function tick(s,input) {
  s.time+=FIXED_STEP;
  advanceFlight(s,input,FIXED_STEP,0);
  const training=s.training;
  training.maxSpeed=Math.max(training.maxSpeed,s.speed);
  training.travel=Math.max(training.travel,separation(s.position,training.start));
  if(training.travel>COURSE_LIMIT) {
    s.status='failed';
    stage(s,'failed','Course reset required: you left the marked flight area. Retry when ready.');
  } else if(s.rescue.distance<IMPACT_RANGE && s.speed>IMPACT_SPEED) {
    s.status='failed';
    stage(s,'failed','Training safety cutoff: you entered the station at unsafe speed. Retry and brake earlier.');
  } else if(s.phase==='thrust' && training.maxSpeed>=THRUST_SPEED && training.travel>=THRUST_TRAVEL) {
    training.thrustComplete=true;
    stage(s,'brake','Thrust check complete. Apply the brake within 25 units of the station and slow to 3 units/sec or less.');
  } else if(s.phase==='brake' && input.brake && s.rescue.distance<=BRAKE_ZONE && s.speed<=DOCK_SPEED) {
    training.brakeComplete=true;
    stage(s,'dock','Brake check complete. Enter docking range (5 units) at 3 units/sec or less and request docking.');
  }
  refresh(s);
}
export function stepTraining(s,input={},dt=FIXED_STEP) {
  if(s.status!=='active' || !Number.isFinite(dt) || dt<=0)return s;
  s._accumulator+=Math.min(dt,.25);
  while(s._accumulator+1e-10>=FIXED_STEP && s.status==='active') {
    s._accumulator=Math.max(0,s._accumulator-FIXED_STEP);
    tick(s,input||{});
  }
  if(s._accumulator<1e-10)s._accumulator=0;
  return s;
}
export function actionTraining(s,name) {
  if(name==='restart'||name==='retry')return Object.assign(s,createTraining(s.mode));
  if(name==='assisted'||name==='newtonian')return action(s,name);
  if(s.status!=='active')return s;
  if(name==='dock'){
    refresh(s);
    if(s.phase!=='dock')record(s,'Docking locked until the thrust and brake checks are complete.');
    else if(!s.rescue.inRange)record(s,'Docking denied: get within 5 units of the station.');
    else if(!s.rescue.canDock)record(s,'Docking denied: reduce relative speed to 3 units/sec or less.');
    else {
      s.rescue.docked=true;
      s.status='won';
      stage(s,'complete','First Flight complete. You’ve demonstrated controlled thrust, braking, and docking.');
      refresh(s);
    }
  } else if(name==='drop-probe'){
    record(s,'Infall probes are available in Beyond the Brink. There is no event horizon on this course.');
  } else return action(s,name);
  return s;
}
