import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTraining,actionTraining,stepTraining} from './training.mjs';
import {createState} from './sim.mjs';
import {createTrainingSaveStore,TRAINING_SAVE_NAMESPACE} from './training-saves.mjs';

const namespaceKey = n => TRAINING_SAVE_NAMESPACE+'.slot.'+n;
const rescueKey = 'kayock.part-iv.flight.v1.slot.1';
const fake = () => {
  const data=new Map([[rescueKey,'old rescue save']]);
  return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
};
const json = v => JSON.parse(JSON.stringify(v));
const direct={throttle:1,strafe:18/41,lift:3/41};
function until(s,input,check) {
  for(let i=0;i<900&&!check(s)&&s.status==='active';i++) stepTraining(s,input,1/60);
  assert.ok(check(s),'did not reach condition from '+s.phase);
}
test('independent slots round-trip live manual training and continue deterministically',()=>{
  const f=fake(),store=createTrainingSaveStore(f),s=createTraining('newtonian');
  actionTraining(s,'power-engines');
  until(s,direct,v=>v.rescue.distance<24);
  actionTraining(s,'beacon');
  actionTraining(s,'drop-probe');
  assert.equal(s.beacons.length,1);
  assert.equal(s.phase,'brake');
  assert.ok(store.save(2,s));
  const again=createTrainingSaveStore(f);
  const r=again.load(2);
  assert.deepEqual(r,json(s));
  stepTraining(s,{brake:true},.1);
  stepTraining(r,{brake:true},.1);
  assert.deepEqual(r,s);
  assert.deepEqual(again.list().map(x=>[x.slot,x.mode,x.phase]),[[2,'newtonian','brake']]);
  assert.equal(f.data.get(rescueKey),'old rescue save');
  assert.equal(store.save(1,createState()), false);
});
test('round-trips genuine training completion and each safety cutoff',()=>{
  const store=createTrainingSaveStore(fake());
  const s=createTraining('assisted');
  until(s,direct,v=>v.rescue.distance<24);
  until(s,{brake:true},v=>v.phase==='dock');
  until(s,direct,v=>v.rescue.distance<6);
  until(s,{brake:true},v=>v.speed<=3);
  assert.ok(s.rescue.canDock);
  actionTraining(s,'dock');
  assert.equal(s.status,'won');
  assert.ok(store.save(1,s));
  assert.deepEqual(store.load(1),json(s));
  const a=createTraining('newtonian'),b=createTraining('assisted');
  until(a,direct,s=>s.status==='failed');
  until(b,{throttle:-1},s=>s.status==='failed');
  assert.ok(store.save(2,a));
  assert.ok(store.save(3,b));
  assert.deepEqual(store.load(2),json(a));
  assert.deepEqual(store.load(3),json(b));
});
test('rejects corrupt/nonfinite and inconsistent training saves without replacing good slots',()=>{
  const f=fake(),store=createTrainingSaveStore(f);
  assert.ok(store.save(1,createTraining()));
  const before=f.data.get(namespaceKey(1));
  const edits=[
    s=>{s.training.thrustComplete=true;s.training.brakeComplete=true;},
    s=>{s.status='won';s.phase='complete';s.training.stage='complete';},
    s=>{s.rescue.position=[0,0,0];},s=>{s.training.dockingSpeed=99;},
    s=>{s.position[0]=Infinity;},s=>{s.right=[1,0,1];},
    s=>{s.training.maxSpeed=NaN;},s=>{s.events[0].time=1;},
    s=>{s.beacons.push({type:'probe'});},s=>{s.status='failed';s.phase='failed';s.training.stage='failed';},
  ];
  for(const edit of edits){const s=createTraining();edit(s);assert.equal(store.save(1,s),false);}
  assert.equal(f.data.get(namespaceKey(1)),before);
  f.data.set(namespaceKey(2),'{');
  f.data.set(namespaceKey(3),before);
  assert.deepEqual(store.list().map(x=>x.slot),[1]);
  assert.equal(store.save('1',createTraining()),false);
  assert.equal(store.load(0),null);
  const unavailable=createTrainingSaveStore({getItem(){throw Error('denied');},setItem(){throw Error('full');}});
  assert.deepEqual(unavailable.list(),[]);
  assert.equal(unavailable.save(1,createTraining()),false);
});
