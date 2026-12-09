import assert from 'node:assert/strict';
import test from 'node:test';
import {createState,step,action,FIXED_STEP,HORIZON_RADIUS} from './sim.mjs';
const run=(s,input,frames,dt=1/60)=>{ for(let i=0;i<frames;i++)step(s,input,dt); return s; };
const until=(s,input,predicate,max=800)=>{
  for(let i=0;i<max && !predicate(s);i++)step(s,input,1/60);
  assert.ok(predicate(s),'target reached before simulation deadline');
};
const magnitude=v=>Math.hypot(...v);
const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);

test('deterministic fixed-step simulation at 30, 60 and 120 frames/s',()=>{
  const inFlight={throttle:.44,strafe:.24,lift:.3,yaw:.12,pitch:-.04,roll:.2};
  assert.deepEqual(run(createState(),inFlight,120,1/120),run(createState(),inFlight,60,1/60));
  assert.deepEqual(run(createState(),inFlight,120,1/120),run(createState(),inFlight,30,1/30));
});
test('local yaw, pitch, roll and translational thrusters work without basis drift',()=>{
  const s=run(createState('newtonian'),{yaw:1},45);
  assert.ok(s.forward[0]>.9);
  run(s,{throttle:1},50);
  assert.ok(s.position[0]>4);
  const axes=run(createState(),{yaw:.6,pitch:-.72,roll:.83},600);
  for(const v of [axes.right,axes.up,axes.forward]) assert.ok(Math.abs(magnitude(v)-1)<1e-12);
  assert.ok(Math.abs(dot(axes.right,axes.up))<1e-12);
  assert.ok(Math.abs(dot(axes.right,axes.forward))<1e-12);
  assert.ok(Math.abs(dot(axes.up,axes.forward))<1e-12);
  const s2=run(createState(),{strafe:1,lift:1},45);
  assert.ok(s2.position[0]>0&&s2.position[1]>4);
});
test('assisted damping is distinct from Newtonian drift; brake works in both',()=>{
  const s=run(createState(),{strafe:1},45), n=run(createState('newtonian'),{strafe:1},45);
  run(s,{},120);run(n,{},120);
  assert.ok(n.position[0]>s.position[0]*2);
  run(n,{brake:true},60);
  assert.equal(n.speed,0);
});
test('the actual assisted escape mission enforces approach range and docking speed',()=>{
  const s=createState();
  action(s,'dock');
  assert.equal(s.phase,'approach');
  assert.match(s.events.at(-1).text,/within 5/);
  until(s,{throttle:1},s=>s.rescue.inRange);
  action(s,'dock');assert.equal(s.rescue.docked,false);assert.match(s.events.at(-1).text,/speed/);

  const mission=createState();
  until(mission,{throttle:1},s=>s.position[2]<53);
  until(mission,{brake:true},s=>s.speed<1);
  assert.equal(mission.rescue.canDock,true);
  action(mission,'dock');assert.equal(mission.phase,'escape');
  until(mission,{throttle:-1},s=>s.status==='won');
  assert.equal(mission.phase,'complete');
  assert.ok(mission.distance>=mission.escapeRadius);
});
test('the same mission can be completed in Newtonian mode with earlier braking',()=>{
  const s=createState('newtonian');
  until(s,{throttle:1},s=>s.position[2]<60);
  until(s,{brake:true},s=>s.speed<1);
  assert.ok(s.rescue.canDock);
  action(s,'dock');
  until(s,{throttle:-1},s=>s.status==='won');
});
test('the event horizon ends the mission; restart resets all mission state',()=>{
  const s=createState('newtonian');
  action(s,'beacon');
  until(s,{throttle:1},s=>s.status==='failed');
  assert.equal(s.hull,0); assert.equal(s.horizonRadius,HORIZON_RADIUS);
  assert.equal(s.phase,'failed'); assert.match(s.events.at(-1).text,/event horizon|hull/);
  action(s,'restart');assert.deepEqual(s,createState('newtonian'));
});
test('heat, stress and meaningful shield and engine allocation are exercised',()=>{
  const near=()=>Object.assign(createState(),{position:[0,0,20]});
  const a=near(),b=near(), c=near();
  action(a,'power-engines');action(b,'power-shields');
  for(const s of [a,b,c])run(s,{brake:true,throttle:.3},80);
  assert.ok(a.heat>b.heat); assert.ok(b.stress>45);
  assert.ok(a.hull<b.hull); assert.ok(b.shields<c.shields);
  const fast=createState(),slow=createState();
  action(fast,'power-engines');action(slow,'power-shields');
  run(fast,{throttle:-1},60);run(slow,{throttle:-1},60);
  assert.ok(fast.speed>slow.speed*1.5);
});
test('beacons stay at deployment point and rack has three emitters',()=>{
  const s=createState();
  action(s,'beacon');
  run(s,{throttle:-1},45);
  for(let i=0;i<3;i++)action(s,'beacon');
  assert.equal(s.beacons.length,3);
  assert.deepEqual(s.beacons[0].position,[0,4,85]);
  assert.notDeepEqual(s.beacons[0].position,s.position);
  assert.ok(s.beacons[1].time>0);
});
test('invalid and oversized time slices cannot poison state or fast-forward arbitrarily',()=>{
  const s=createState();
  step(s,{throttle:Infinity},NaN);
  step(s,{throttle:1},-1);
  assert.equal(s.time,0);
  step(s,{throttle:Infinity,yaw:Infinity},1800);
  assert.ok(Number.isFinite(s.time)&&s.time<=.25+FIXED_STEP/100);
  assert.ok(s.position.every(Number.isFinite));
});

test('dropped probe falls, redshifts/fades, then remains at the horizon with no signal',()=>{
  const ship=createState(), noProbe=createState();
  action(ship,'drop-probe');
  const probe=ship.beacons[0];
  assert.equal(probe.type,'probe'); assert.equal(probe.status,'falling');
  assert.deepEqual(probe.position,[0,4,85]);
  assert.ok(probe.frequencyRatio>0 && probe.frequencyRatio<1);
  let i=0;
  while(probe.status==='falling' && i++<720){
    const [r,f,p]=[probe.distance,probe.frequencyRatio,probe.signal];
    step(ship,{brake:true},1/60); step(noProbe,{brake:true},1/60);
    assert.ok(probe.distance<r);
    assert.ok(probe.frequencyRatio<f);
    assert.ok(probe.signal<p);
  }
  assert.equal(probe.status,'lost');
  assert.ok(probe.lostAt<12);
  assert.equal(probe.distance,HORIZON_RADIUS);
  assert.equal(probe.signal,0); assert.equal(probe.frequencyRatio,0);
  assert.match(ship.events.at(-1).text,/Probe signal lost/);
  assert.deepEqual(ship.position,noProbe.position);
  for(const k of ['hull','heat','stress','shields'])assert.equal(ship[k],noProbe[k]);
  const final=structuredClone(probe);
  run(ship,{brake:true},60);assert.deepEqual(probe,final);
});

test('marker and drop probe share a three-slot rack and fixed-step timing',()=>{
  const s=createState(), n=createState();
  for(const x of [s,n]){
    for(const kind of ['beacon','drop-probe','beacon','drop-probe'])action(x,kind);
    assert.equal(x.beacons.length,3);
    assert.equal(x.beacons[0].type,'marker');
    assert.equal(x.beacons[0].status,'fixed');
    assert.equal(x.beacons[0].signal,1);
    assert.match(x.events.at(-1).text,/rack empty/);
  }
  run(s,{brake:true},180,1/60);run(n,{brake:true},90,1/30);
  assert.deepEqual(s.beacons,n.beacons);
  assert.deepEqual(s.beacons[0].position,[0,4,85]);
});
