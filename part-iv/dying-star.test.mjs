import assert from 'node:assert/strict';
import test from 'node:test';
import {createDyingStar,stepDyingStar,actionDyingStar} from './dying-star.mjs';

const play=(s,input,count,dt=1/60)=>{for(let i=0;i<count;i++)stepDyingStar(s,input,dt); return s;};
const until=(s,input,p,count=900)=>{
  for(let i=0;i<count && !p(s) && s.status==='active';i++)stepDyingStar(s,input,1/60);
  assert.ok(p(s),s.dyingStar.hint);
};
const dock=s=>{
  actionDyingStar(s,'power-engines');
  until(s,{throttle:1,strafe:-8/27},s=>s.rescue.distance<(s.mode==='assisted'?10:11));
  until(s,{brake:true},s=>s.speed<=3);
  assert.equal(s.rescue.canDock,true);
  actionDyingStar(s,'dock');
  assert.equal(s.phase,'boarding');
  assert.equal(s.dyingStar.crewAboard,6);
};
const leave=s=>{
  actionDyingStar(s,'launch');
  assert.equal(s.phase,'escape');
  actionDyingStar(s,'power-engines');
  until(s,{throttle:-1,strafe:.23},s=>s.status==='won');
  return s.dyingStar.debrief;
};
for(const mode of ['assisted','newtonian'])test(`wins early and all-survivor escapes in ${mode}`,()=>{
  const early=createDyingStar(mode), careful=createDyingStar(mode);
  dock(early);dock(careful);
  actionDyingStar(careful,'power-shields');
  until(careful,{},s=>s.dyingStar.crewAboard===12);
  const few=leave(early), all=leave(careful);
  assert.equal(few.crewAboard,6);
  assert.equal(few.allRescued,false);
  assert.equal(all.crewAboard,12);
  assert.equal(all.allRescued,true);
  assert.ok(all.elapsed>few.elapsed+4.7);
  assert.ok(careful.shields<early.shields);
  assert.ok(careful.dyingStar.frontGap<early.dyingStar.frontGap);
});
test('missed approach or waiting too long after dock loses to the real moving front',()=>{
  const missed=createDyingStar('newtonian'), late=createDyingStar();
  until(missed,{},s=>s.status==='failed');
  assert.match(missed.dyingStar.debrief.reason,/outpost before launch/);
  assert.deepEqual(actionDyingStar(missed,'retry'),createDyingStar('newtonian'));
  dock(late);
  until(late,{throttle:-1},s=>s.status==='failed');
  assert.equal(late.dyingStar.crewAboard,12);
  assert.equal(late.dyingStar.debrief.outcome,'failed');
});
test('station housing is real: range/speed gates; no flying while docked',()=>{
  const s=createDyingStar();
  actionDyingStar(s,'dock');
  assert.match(s.events.at(-1).text,/within 5/);
  until(s,{throttle:1,strafe:-8/27},s=>s.rescue.inRange);
  actionDyingStar(s,'dock');
  assert.match(s.events.at(-1).text,/slow/);
  const a=createDyingStar();
  dock(a);
  const position=[...a.position];
  play(a,{throttle:1,strafe:1,pitch:1},60);
  assert.deepEqual(a.position,position);
  assert.equal(a.speed,0);
});
test('wave telemetry is deterministic, shield power really absorbs more',()=>{
  const e=createDyingStar(), shield=createDyingStar();
  dock(e);dock(shield);
  actionDyingStar(e,'power-engines');
  actionDyingStar(shield,'power-shields');
  play(e,{},216);play(shield,{},108,1/30);
  assert.ok(shield.shields>e.shields);
  assert.equal(shield.dyingStar.radius,e.dyingStar.radius);
  assert.equal(e.dyingStar.frontGap,shield.dyingStar.frontGap);
  assert.equal(e.dyingStar.radius,6+e.time*9.5);
});
test('launching into a front while stationary can destroy the ship',()=>{
  const s=createDyingStar();
  dock(s);
  actionDyingStar(s,'launch');
  until(s,{brake:true},s=>s.status==='failed');
  assert.equal(s.hull,0);
  assert.match(s.dyingStar.debrief.reason,/overwhelmed the hull/);
  assert.ok(s.dyingStar.frontGap<0);
});
