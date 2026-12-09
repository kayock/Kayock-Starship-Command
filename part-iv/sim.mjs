// Standalone game physics. All distances and rates are in game units, not physical predictions.
export const FIXED_STEP = 1 / 120;
export const HORIZON_RADIUS = 12;
const ESCAPE_RADIUS = 103;
const RESCUE_POSITION = [0, 4, 46];
const DOCK_RANGE = 5;
const DOCK_SPEED = 4;
const MU = 1800;
const MAX_FRAME = 0.25;
const DEPLOY_LIMIT = 3;
const PROBE_INWARD_SPEED = 10;
const GAME_LIGHT_SPEED = 45;
const MODES = new Set(['assisted','newtonian']);
const POWER = {
  balanced: { thrust: 1, absorption: 1, recharge: 5 },
  engines: { thrust: 1.42, absorption: 0.65, recharge: 2 },
  shields: { thrust: 0.72, absorption: 1.4, recharge: 9 },
};
const add = (a,b) => a.map((v,i) => v + b[i]);
const scale = (a,s) => a.map(v => v*s);
const sub = (a,b) => add(a,scale(b,-1));
const dot = (a,b) => a.reduce((sum,v,i) => sum+v*b[i],0);
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const length = a => Math.hypot(...a);
const unit = a => scale(a,1/(length(a)||1));
const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
const axis = v => Number.isFinite(v) ? clamp(v,-1,1) : 0;
const rotate = (v,a,t) => add(add(scale(v,Math.cos(t)),scale(cross(a,v),Math.sin(t))),scale(a,dot(v,a)*(1-Math.cos(t))));
function event(s,text) {
  s.events.push({time:s.time,text});
  if(s.events.length>16) s.events.shift();
}
export function telemetry(s) {
  s.speed=length(s.velocity);
  s.distance=length(s.position);
  s.rescue.distance=length(sub(s.position,s.rescue.position));
  s.rescue.relativeSpeed=s.speed; // The rescue pod keeps station; no hidden orbit or teleport.
  s.rescue.inRange=s.rescue.distance<=DOCK_RANGE;
  s.rescue.canDock=s.status==='active' && s.phase==='approach' && s.rescue.inRange && s.speed<=DOCK_SPEED;
}
export function createState(mode='assisted') {
  const s={
    mode:MODES.has(mode)?mode:'assisted',
    position:[0,4,85],velocity:[0,0,0],
    right:[1,0,0],up:[0,1,0],forward:[0,0,-1],
    hull:100,shields:100,heat:0,stress:0,power:'balanced',
    phase:'approach',status:'active',time:0,events:[],beacons:[],
    rescue:{position:[...RESCUE_POSITION],docked:false},
    horizonRadius:HORIZON_RADIUS,escapeRadius:ESCAPE_RADIUS,dockingRange:DOCK_RANGE,dockingSpeed:DOCK_SPEED,
    speed:0,distance:0,_accumulator:0,_warning:'',
  };
  telemetry(s);
  event(s,'Beyond the Brink: reach the rescue pod, match its speed, dock, and bring the survivors safely out.');
  return s;
}
function fail(s,text) {
  s.status='failed';
  s.phase='failed';
  s.rescue.canDock=false;
  event(s,text);
}
function probeTelemetry(probe) {
  // A gameplay proxy for reception by a far-away observer. Combine a static
  // Schwarzschild redshift factor with a receding-source Doppler factor.
  // Probe motion itself is Newtonian game motion, not a relativistic orbit.
  const lapse=Math.sqrt(Math.max(0,1-HORIZON_RADIUS/probe.distance));
  const beta=clamp(-dot(probe.velocity,unit(probe.position))/GAME_LIGHT_SPEED,0,0.97);
  probe.frequencyRatio=lapse*Math.sqrt((1-beta)/(1+beta));
  probe.signal=probe.frequencyRatio**2;
}
function updateProbes(s,dt) {
  for(const probe of s.beacons) {
    if(probe.status!=='falling') continue;
    const radius=probe.distance;
    probe.velocity=add(probe.velocity,scale(probe.position,-MU*dt/radius**3));
    const next=add(probe.position,scale(probe.velocity,dt));
    const distance=length(next);
    if(distance<=HORIZON_RADIUS || dot(probe.position,next)<=0) {
      probe.position=scale(unit(probe.position),HORIZON_RADIUS);
      probe.distance=HORIZON_RADIUS;
      probe.velocity=[0,0,0];
      probe.frequencyRatio=0;
      probe.signal=0;
      probe.status='lost';
      probe.lostAt=s.time;
      event(s,'Probe signal lost at the game horizon.');
    } else {
      probe.position=next;
      probe.distance=distance;
      probeTelemetry(probe);
    }
  }
}
export function advanceFlight(s,input,dt,gravityMu=MU) {
  const yaw=axis(input.yaw)*1.65*dt;
  const pitch=axis(input.pitch)*1.65*dt;
  const roll=axis(input.roll)*1.85*dt;
  let f=rotate(s.forward,s.up,-yaw), r=rotate(s.right,s.up,-yaw);
  f=rotate(f,r,pitch);
  r=rotate(r,f,-roll);
  s.forward=unit(f);
  s.right=unit(sub(r,scale(s.forward,dot(r,s.forward))));
  s.up=unit(cross(s.right,s.forward));

  const throttle=axis(input.throttle), strafe=axis(input.strafe), lift=axis(input.lift);
  const command=add(add(scale(s.forward,throttle),scale(s.right,strafe)),scale(s.up,lift));
  const commandSize=length(command);
  const throttleLoad=Math.min(commandSize,1);
  const radius=length(s.position);
  const power=POWER[s.power];
  const acceleration=add(
    scale(command,15*power.thrust*(1-s.heat/250)/Math.max(commandSize,1)),
    scale(s.position,-gravityMu/Math.pow(Math.max(radius,3),3)),
  );
  s.velocity=add(s.velocity,scale(acceleration,dt));
  // Assisted mode damps sideways drift even while under power, and in all axes at idle.
  if(s.mode==='assisted') {
    if(throttleLoad<0.01) s.velocity=scale(s.velocity,Math.exp(-1.25*dt));
    else {
      const direction=unit(command), along=scale(direction,dot(s.velocity,direction));
      s.velocity=add(along,scale(sub(s.velocity,along),Math.exp(-2.1*dt)));
    }
  }
  // Braking is a finite retro-thrust capability in either mode, never teleportation.
  if(input.brake) {
    const speed=length(s.velocity);
    s.velocity=scale(s.velocity,Math.max(0,1-30*power.thrust*dt/Math.max(speed,1e-9)));
  }
  s.position=add(s.position,scale(s.velocity,dt));
  telemetry(s);
  return {throttleLoad,power,turn:Math.abs(yaw)+Math.abs(pitch)+Math.abs(roll)};
}
function fixedStep(s,input,dt) {
  s.time+=dt;
  updateProbes(s,dt);
  const {throttleLoad,power,turn}=advanceFlight(s,input,dt);
  if(s.distance<=HORIZON_RADIUS) {
    s.hull=0;
    fail(s,'Mission lost: the ship crossed the game’s event horizon.');
    return;
  }

  const tidal=Math.pow(HORIZON_RADIUS/s.distance,3);
  const stressTarget=clamp(tidal*470 + turn*(s.speed*42),0,100);
  s.stress+=(stressTarget-s.stress)*(1-Math.exp(-2*dt));
  s.heat=clamp(s.heat+dt*(tidal*116+throttleLoad*(s.power==='engines'?9:3.5)-8),0,100);
  const damage=(Math.max(0,s.heat-55)*0.3+Math.max(0,s.stress-45)*0.44)*dt;
  if(damage>0) {
    const blocked=Math.min(s.shields,damage*power.absorption);
    s.shields=clamp(s.shields-blocked,0,100);
    s.hull=clamp(s.hull-Math.max(0,damage-blocked),0,100);
  } else if(s.distance>30) {
    s.shields=clamp(s.shields+power.recharge*dt,0,100);
  }
  if(s.hull<=0) {
    fail(s,'Mission lost: the hull could not withstand the heat and tidal load.');
    return;
  }
  const warning=s.distance<21?'danger':s.distance<32?'caution':'';
  if(warning!==s._warning){
    if(warning==='danger')event(s,'Critical tidal region. Turn or brake before crossing the horizon.');
    if(warning==='caution' && !s._warning)event(s,'Caution: rising tidal load inside the safe approach corridor.');
    s._warning=warning;
  }
  if(s.phase==='escape' && s.distance>=ESCAPE_RADIUS && dot(s.velocity,s.position)>0) {
    s.status='won'; s.phase='complete';
    event(s,'Mission complete: the rescued crew crossed the safe boundary.');
  }
}
export function step(s,input={},dt=FIXED_STEP) {
  if(s.status!=='active'||!Number.isFinite(dt)||dt<=0) return s;
  s._accumulator+=Math.min(dt,MAX_FRAME);
  while(s._accumulator+1e-10>=FIXED_STEP && s.status==='active') {
    s._accumulator=Math.max(0,s._accumulator-FIXED_STEP);
    fixedStep(s,input||{},FIXED_STEP);
  }
  if(s._accumulator<1e-10) s._accumulator=0;
  return s;
}
export function action(s,name) {
  if(name==='restart')return Object.assign(s,createState(s.mode));
  if(MODES.has(name)) { s.mode=name; return s; }
  if(s.status!=='active')return s;
  if(name?.startsWith?.('power-') && Object.hasOwn(POWER,name.slice(6))) {
    s.power=name.slice(6);
    event(s,`Power allocation: ${s.power}.`);
  } else if(name==='dock') {
    telemetry(s);
    if(s.rescue.docked) return s;
    if(!s.rescue.inRange)event(s,`Docking denied: close to within ${DOCK_RANGE} units of the rescue pod.`);
    else if(!s.rescue.canDock)event(s,`Docking denied: reduce relative speed below ${DOCK_SPEED} units/sec.`);
    else {
      s.rescue.docked=true; s.phase='escape'; s.rescue.canDock=false;
      event(s,'Survivors aboard. Fly outward beyond the safety boundary.');
    }
  } else if(name==='beacon' || name==='drop-probe') {
    if(s.beacons.length>=DEPLOY_LIMIT)event(s,'Beacon rack empty: all three transmitters are deployed.');
    else {
      const position=[...s.position];
      const distance=length(position);
      const entry={position,distance,time:s.time,type:'marker',status:'fixed',signal:1,frequencyRatio:1};
      if(name==='drop-probe') {
        Object.assign(entry,{type:'probe',status:'falling',velocity:scale(unit(position),-PROBE_INWARD_SPEED)});
        probeTelemetry(entry);
      }
      s.beacons.push(entry);
      event(s,name==='drop-probe'
        ? `Probe ${s.beacons.length} launched toward the black hole. Tracking signal and frequency shift.`
        : `Beacon ${s.beacons.length} transmitting from your deployment point.`);
    }
  }
  return s;
}
