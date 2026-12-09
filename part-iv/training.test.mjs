import test from 'node:test';
import assert from 'node:assert/strict';
import {createTraining,stepTraining,actionTraining} from './training.mjs';

const direct={throttle:1,strafe:18/41,lift:3/41};
const until=(s,input,check,max=900,dt=1/60)=>{
  for(let i=0;i<max&&!check(s)&&s.status==='active';i++)stepTraining(s,input,dt);
  assert.ok(check(s),`condition not reached: ${s.phase} at ${s.position}`);
};
const repeat=(s,fn,n,dt=1/60)=>{
  for(let i=0;i<n;i++)stepTraining(s,fn,dt);
  return s;
};
for(const mode of ['assisted','newtonian'])test(`completes thrust, brake, and dock in ${mode}`,()=>{
  const s=createTraining(mode);
  assert.equal(s.phase,'thrust');
  actionTraining(s,'dock');
  assert.match(s.events.at(-1).text,/locked/);
  until(s,direct,x=>x.rescue.distance<24);
  assert.equal(s.phase,'brake');
  assert.equal(s.training.thrustComplete,true);
  until(s,{brake:true},x=>x.phase==='dock');
  assert.equal(s.training.brakeComplete,true);
  assert.equal(s.rescue.canDock,false);
  actionTraining(s,'dock');
  assert.match(s.events.at(-1).text,/within/);
  until(s,direct,x=>x.rescue.distance<6);
  until(s,{brake:true},x=>x.speed<=3);
  assert.ok(s.rescue.canDock);
  assert.equal(actionTraining(s,'dock').status,'won');
  assert.equal(s.phase,'complete');
  assert.equal(s.rescue.docked,true);
});
test('neutral idle does not pull ship inward and legacy near-horizon damage is absent',()=>{
  const s=createTraining();
  repeat(s,{},180);
  assert.deepEqual(s.position,[0,4,85]);
  s.position=[0,0,0];
  repeat(s,{},180);
  assert.deepEqual(s.position,[0,0,0]);
  assert.deepEqual([s.hull,s.shields,s.heat,s.stress],[100,100,0,0]);
  assert.equal(s.status,'active');
});
test('real yaw, drift and lateral translation; fixed-step replay',()=>{
  const input={throttle:.54,strafe:.21,lift:.14,yaw:.23,pitch:.14,roll:.42};
  const a=repeat(createTraining(),input,120,1/120);
  const b=repeat(createTraining(),input,30,1/30);
  assert.deepEqual(a,b);
  assert.ok(a.position[0]>0);
  assert.ok(a.forward[0]>0);
});
test('station collision and leaving course fail independently; retry honors mode',()=>{
  const a=createTraining('newtonian'), b=createTraining();
  until(a,direct,s=>s.status==='failed');
  assert.match(a.training.hint,/unsafe speed/);
  assert.deepEqual(actionTraining(a,'retry'),createTraining('newtonian'));
  until(b,{throttle:-1},s=>s.status==='failed');
  assert.match(b.training.hint,/left the marked flight area/);
  assert.deepEqual(actionTraining(b,'restart'),createTraining());
});
