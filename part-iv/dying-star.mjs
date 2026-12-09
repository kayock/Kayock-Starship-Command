import {action, advanceFlight, createState, FIXED_STEP, telemetry} from './sim.mjs';

// Fictional supernova timing and shielding game rules; no real astrophysical scaling.
const CENTER=[0,4,-55];
const OUTPOST=[-8,4,58];
const START_RADIUS=6, FRONT_SPEED=9.5, ESCAPE_RADIUS=198;
const WARNING_DEPTH=75, DOCK_RANGE=5, DOCK_SPEED=3;
const MIN_CREW=6, TOTAL_CREW=12, FULL_SECONDS=4.8;
const PROTECTION={balanced:1,engines:.65,shields:1.62};
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const radial=(a,b)=>a.map((v,i)=>v-b[i]);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function event(s,text) {
  s.events.push({time:s.time,text});
  if(s.events.length>16)s.events.shift();
}
function refresh(s) {
  telemetry(s);
  const d=s.dyingStar;
  d.radius=START_RADIUS+s.time*FRONT_SPEED;
  d.frontGap=distance(s.position,d.center)-d.radius;
  d.secondsToOutpost=Math.max(0,(d.outpostDistance-d.radius)/FRONT_SPEED);
  d.remainingToFull=Math.max(0,FULL_SECONDS-d.boardingSeconds);
  s.rescue.inRange=s.rescue.distance<=DOCK_RANGE;
  s.rescue.canDock=s.status==='active' && s.phase==='approach' &&
    s.rescue.inRange && s.speed<=DOCK_SPEED;
}
function stage(s,phase,hint) {
  s.phase=phase;
  s.dyingStar.hint=hint;
  event(s,hint);
}
function finish(s,won,reason) {
  s.status=won?'won':'failed';
  const d=s.dyingStar;
  d.debrief={outcome:s.status,reason,crewAboard:d.crewAboard,totalCrew:TOTAL_CREW,
    allRescued:won&&d.crewAboard===TOTAL_CREW,hull:s.hull,elapsed:s.time};
  stage(s,won?'complete':'failed',reason);
  refresh(s);
}
export function createDyingStar(mode='assisted') {
  const s=createState(mode);
  Object.assign(s,{scenario:'dying-star',horizonRadius:0,escapeRadius:ESCAPE_RADIUS,
    dockingRange:DOCK_RANGE,dockingSpeed:DOCK_SPEED,
    rescue:{position:[...OUTPOST],docked:false},events:[]});
  s.dyingStar={
    center:[...CENTER],radius:START_RADIUS,frontSpeed:FRONT_SPEED, escapeRadius:ESCAPE_RADIUS,
    outpostDistance:distance(CENTER,OUTPOST),secondsToOutpost:0,
    minCrew:MIN_CREW,totalCrew:TOTAL_CREW,crewAboard:0,boardingSeconds:0,remainingToFull:FULL_SECONDS,
    frontGap:0,hint:'',debrief:null,_frontWarned:false,
  };
  stage(s,'approach','Dying Star: reach the outpost and dock before the blast front arrives. Brake below 3 units/sec.');
  refresh(s);
  return s;
}
function tick(s,input) {
  s.time+=FIXED_STEP;
  const d=s.dyingStar;
  if(s.phase==='boarding') {
    d.boardingSeconds=Math.min(FULL_SECONDS,d.boardingSeconds+FIXED_STEP);
    const prev=d.crewAboard;
    d.crewAboard=Math.min(TOTAL_CREW,MIN_CREW+Math.floor((TOTAL_CREW-MIN_CREW)*(d.boardingSeconds/FULL_SECONDS)+1e-9));
    if(d.crewAboard===TOTAL_CREW && prev<TOTAL_CREW)event(s,'All evacuees aboard. Launch now.');
    s.velocity=[0,0,0];
  } else advanceFlight(s,input,FIXED_STEP,0);
  refresh(s);
  if((s.phase==='approach'||s.phase==='boarding')&&d.secondsToOutpost===0) {
    finish(s,false,'Mission lost: the blast front reached the outpost before launch.');
    return;
  }
  if(d.frontGap<WARNING_DEPTH && !d._frontWarned) {
    d._frontWarned=true;
    event(s,'Radiation rising ahead of the blast. Shields buy protection; engines buy distance.');
  }
  const exposure=clamp((WARNING_DEPTH-d.frontGap)/WARNING_DEPTH,0,1);
  const shieldLoad=(exposure*24+(d.frontGap<=0?52:0))*FIXED_STEP;
  const protection=PROTECTION[s.power];
  const blocked=Math.min(s.shields*protection,shieldLoad);
  s.shields=clamp(s.shields-blocked/protection+(exposure===0 ? (s.power==='shields'?7:2)*FIXED_STEP : 0),0,100);
  s.heat=clamp(s.heat+FIXED_STEP*(exposure*18+(d.frontGap<=0?42:0)-5),0,100);
  const bypass=(d.frontGap<=0 ? 16/protection*FIXED_STEP : 0);
  s.hull=clamp(s.hull-(shieldLoad-blocked)/protection-bypass-Math.max(0,s.heat-90)*.1*FIXED_STEP,0,100);
  s.stress=clamp(exposure*72+(d.frontGap<=0?28:0),0,100);
  if(s.hull<=0) {
    finish(s,false,'Mission lost: the blast and heat overwhelmed the hull.');
    return;
  }
  const away=radial(s.position,d.center).reduce((sum,v,i)=>sum+v*s.velocity[i],0)>0;
  if(s.phase==='escape' && distance(s.position,d.center)>=ESCAPE_RADIUS && d.frontGap>0 && away) {
    const all=d.crewAboard===TOTAL_CREW;
    finish(s,true,all?'Evacuation complete: all twelve survivors escaped.':`Evacuation complete: ${d.crewAboard} of ${TOTAL_CREW} survivors escaped.`);
  }
}
export function stepDyingStar(s,input={},dt=FIXED_STEP) {
  if(!Number.isFinite(dt)||dt<=0||s.status!=='active')return s;
  s._accumulator+=Math.min(.25,dt);
  while(s._accumulator+1e-10>=FIXED_STEP && s.status==='active') {
    s._accumulator=Math.max(0,s._accumulator-FIXED_STEP);
    tick(s,input||{});
  }
  if(s._accumulator<1e-10)s._accumulator=0;
  return s;
}
export function actionDyingStar(s,name) {
  if(name==='restart'||name==='retry')return Object.assign(s,createDyingStar(s.mode));
  if(name==='assisted'||name==='newtonian')return action(s,name);
  if(s.status!=='active')return s;
  if(name==='dock') {
    refresh(s);
    if(s.phase!=='approach')return s;
    if(!s.rescue.inRange)event(s,'Docking denied: get within 5 units of the outpost.');
    else if(!s.rescue.canDock)event(s,'Docking denied: slow to 3 units/sec or less.');
    else {
      s.rescue.docked=true;
      s.velocity=[0,0,0];
      s.dyingStar.crewAboard=MIN_CREW;
      stage(s,'boarding','Six survivors aboard. Launch now, or wait for six more while the front closes.');
      refresh(s);
    }
  } else if((name==='launch'||name==='depart')&&s.phase==='boarding') {
    stage(s,'escape',`Clear the star system with ${s.dyingStar.crewAboard} survivors aboard. Fly outward beyond the safety boundary.`);
    refresh(s);
  } else if(name==='drop-probe') {
    event(s,'Infall probes are available in Beyond the Brink. This mission uses fixed beacons only.');
  } else return action(s,name);
  return s;
}
