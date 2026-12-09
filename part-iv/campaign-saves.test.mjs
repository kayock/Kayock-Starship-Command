import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCampaignSaveStore} from './campaign-saves.mjs';
import {createDyingStar,stepDyingStar,actionDyingStar} from './dying-star.mjs';
import {createLastCrossing,stepLastCrossing,actionLastCrossing} from './last-crossing.mjs';

const makeStorage = () => {
  const map = new Map();
  return {map,getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
};
const stores = () => {
  const storage = makeStorage();
  return [storage,createCampaignSaveStore(storage,'dying-star'),createCampaignSaveStore(storage,'last-crossing')];
};
test('three slots per scenario, no interaction with other Part IV namespaces',()=>{
  const [storage,dying,crossing]=stores();
  storage.map.set('kayock.part-iv.flight.v1.slot.1','flight');
  storage.map.set('kayock.part-iv.trinary.v1.slot.1','training');
  for(const slot of [1,2,3]) {
    assert.equal(dying.save(slot,createDyingStar()),true);
    assert.equal(crossing.save(slot,createLastCrossing()),true);
  }
  assert.deepEqual(dying.list().map(x=>x.slot),[1,2,3]);
  assert.deepEqual(crossing.list().map(x=>x.slot),[1,2,3]);
  assert.equal(dying.save('1',createDyingStar()),false);
  assert.equal(crossing.save(4,createLastCrossing()),false);
  assert.equal(crossing.save(1,createDyingStar()),false);
  assert.equal(dying.load(1).scenario,'dying-star');
  assert.equal(crossing.load(1).scenario,'last-crossing');
  assert.equal(storage.map.get('kayock.part-iv.flight.v1.slot.1'),'flight');
  assert.equal(storage.map.get('kayock.part-iv.trinary.v1.slot.1'),'training');
});
test('preserve flight and mission state with no shared nested mutable data',()=>{
  const [,dying,crossing]=stores();
  const d=createDyingStar('newtonian');
  const c=createLastCrossing();
  stepDyingStar(d,{throttle:0.5,yaw:-0.25},0.19);
  stepLastCrossing(c,{},0.12);
  for (const [store,state] of [[dying,d],[crossing,c]]) {
    assert.equal(store.save(2,state),true);
    assert.deepEqual(store.load(2),JSON.parse(JSON.stringify(state)));
    const x=store.load(2);
    x.position[0]=9999;
    assert.notEqual(store.load(2).position[0],9999);
  }
});
test('rescue boarding, terminal loss and progress survive separate slots',()=>{
  const [,dying]=stores();
  const d=createDyingStar();
  d.position=[...d.rescue.position];
  actionDyingStar(d,'dock');
  assert.equal(d.phase,'boarding');
  const saved = dying.save(1,d);
  assert.equal(saved,true);
  assert.equal(dying.load(1).dyingStar.crewAboard,d.dyingStar.minCrew);
  const lost=createDyingStar();
  for(let i=0;i<60;i++)stepDyingStar(lost,{},0.25);
  assert.equal(lost.status,'failed');
  assert.equal(dying.save(2,lost),true);
  assert.deepEqual(dying.load(2).dyingStar.debrief,lost.dyingStar.debrief);
});
test('invalid nested state, corrupt metadata and unavailable storage fail closed',()=>{
  const [storage,dying,crossing]=stores();
  for (const tamper of [
    x=>x.position[0]=Infinity,x=>delete x.position[0],x=>x.right[0]=0,
    x=>x.dyingStar.center[0]=1,x=>x.dyingStar.totalCrew=-1,x=>x.dyingStar.debrief={},
    x=>x.status='won',x=>x.toJSON=()=>({}),x=>x.events[0].time=10,
  ]) {
    const d=createDyingStar();
    tamper(d);
    assert.equal(dying.save(1,d),false);
  }
  const c=createLastCrossing();
  c.crossing.target.position=[0,1];
  assert.equal(crossing.save(1,c),false);
  assert.equal(dying.save(1,createDyingStar()),true);
  const key=[...storage.map.keys()][0], raw=storage.getItem(key);
  for(const record of ['{{', JSON.stringify({...JSON.parse(raw),version:99}),
      raw.replace('"scenario":"dying-star"','"scenario":"last-crossing"')]) {
    storage.map.set(key,record);
    assert.equal(dying.load(1),null);
    assert.deepEqual(dying.list(),[]);
  }
  const broken=createCampaignSaveStore({getItem(){throw new Error();},setItem(){throw new Error();}},'dying-star');
  assert.equal(broken.save(1,createDyingStar()),false);
  assert.equal(broken.load(1),null);
  assert.deepEqual(broken.list(),[]);
  const invalid=createCampaignSaveStore(storage,'trinary');
  assert.equal(invalid.save(1,createDyingStar()),false);
});

test('Last Crossing saves exit targets with no speed limit and real no-choice timeout',()=>{
  const [, , crossing]=stores();
  const s=createLastCrossing();
  actionLastCrossing(s,'crossing-withdraw');
  assert.equal(s.crossing.target.speedLimit,null);
  assert.equal(crossing.save(1,s),true);
  assert.equal(crossing.load(1).crossing.target.speedLimit,null);
  const other=createLastCrossing();
  for(let i=0;i<200;i++) stepLastCrossing(other,{},0.25);
  assert.equal(other.status,'failed');
  assert.equal(other.crossing.choice,null);
  assert.equal(crossing.save(2,other),true);
  assert.equal(crossing.load(2).crossing.debrief.crewSafe,36);
});
