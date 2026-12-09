import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLastCrossing,stepLastCrossing,actionLastCrossing} from './last-crossing.mjs';
const dt=1/60;
function until(s,input,goal,max=3000) {
  for(let i=0;i<max&&s.status==='active'&&!goal(s);i++)stepLastCrossing(s,input,dt);
  assert.ok(goal(s),`did not reach target: ${s.phase}, ${s.crossing.hint}`);
}
test('real rescue transfer and powered extraction save everyone but break the accord',()=>{
  const s=createLastCrossing();
  assert.equal(s.scenario,'last-crossing');
  actionLastCrossing(s,'crossing-rescue');
  actionLastCrossing(s,'dock');
  assert.equal(s.phase,'approach');
  until(s,{throttle:1},s=>s.crossing.target.distance<8);
  until(s,{brake:true},s=>s.rescue.canDock);
  actionLastCrossing(s,'dock');
  assert.equal(s.phase,'transfer');
  until(s,{},s=>s.phase==='extract');
  assert.equal(s.rescue.docked,true);
  until(s,{throttle:-1},s=>s.status==='won');
  assert.equal(s.crossing.debrief.civilianSurvivors,48);
  assert.equal(s.crossing.debrief.crewSafe,36);
  assert.match(s.crossing.debrief.diplomaticOutcome,/broke/);
});
test('negotiation and withdrawal have different achievable outcomes',()=>{
  const r=createLastCrossing();
  actionLastCrossing(r,'negotiate');
  actionLastCrossing(r,'withdraw');
  assert.equal(r.crossing.choice,'negotiate');
  until(r,{throttle:1,strafe:1,lift:3/22},r=>r.crossing.target.distance<8);
  until(r,{brake:true},r=>r.crossing.target.distance<=6&&r.speed<=3);
  until(r,{},r=>r.status==='won');
  assert.equal(r.crossing.debrief.civilianSurvivors,30);
  assert.match(r.crossing.debrief.diplomaticOutcome,/compact/);
  const w=createLastCrossing('newtonian');
  actionLastCrossing(w,'withdraw');
  until(w,{throttle:-1},w=>w.status==='won');
  assert.equal(w.crossing.debrief.civilianSurvivors,12);
  assert.equal(w.crossing.debrief.crewSafe,36);
  assert.match(w.crossing.debrief.diplomaticOutcome,/unresolved/);
});
test('deadline is deterministic, debrief is terminal, and retry preserves flight mode',()=>{
  const a=createLastCrossing('newtonian'),b=createLastCrossing('newtonian');
  actionLastCrossing(a,'withdraw');
  actionLastCrossing(b,'withdraw');
  for(let i=0;i<3200;i++)stepLastCrossing(a,{},dt);
  for(let i=0;i<1600;i++)stepLastCrossing(b,{},2*dt);
  assert.deepEqual(a,b);
  assert.equal(a.status,'failed');
  assert.equal(a.crossing.debrief.civilianSurvivors,12);
  assert.equal(a.crossing.debrief.crewSafe,30);
  actionLastCrossing(a,'negotiate');
  assert.equal(a.crossing.choice,'withdraw');
  assert.deepEqual(actionLastCrossing(a,'retry'),createLastCrossing('newtonian'));
});
