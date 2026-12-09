import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createState, action, step} from './sim.mjs';
import {createSaveStore, SAVE_NAMESPACE} from './saves.mjs';

const key = slot => `${SAVE_NAMESPACE}.slot.${slot}`;
const fake = () => {
  const data = new Map([['original.game.key','keep']]);
  return {data, setItem:(k,v)=>data.set(k,v), getItem:k=>data.get(k) ?? null};
};

test('saves isolated manual slots; validated restore gives independent real flight state', () => {
  const storage = fake();
  const store = createSaveStore(storage);
  const state = createState('newtonian');
  action(state, 'power-shields');
  step(state, {throttle:0.9, yaw:0.4, pitch:0.23}, 0.11);
  action(state, 'beacon');
  action(state, 'drop-probe');
  step(state, {throttle:0.3, roll:0.9}, 0.025);
  assert.equal(store.save(3,state), true);
  const copy = store.load(3);
  assert.deepEqual(copy,state);
  assert.notEqual(copy.rescue,state.rescue);
  copy.events[0].text = 'mutated';
  assert.notEqual(store.load(3).events[0].text,'mutated');
  assert.deepEqual(store.list().map(({slot,mode,phase,time})=>({slot,mode,phase,time})),
    [{slot:3,mode:'newtonian',phase:'approach',time:state.time}]);
  assert.equal(storage.data.get('original.game.key'), 'keep');
  assert.equal(store.save(0,state), false);
  assert.equal(store.load(4), null);
  // The next fixed step produces precisely the same outcome after resuming.
  assert.deepEqual(step(store.load(3), {lift:0.2}, 0.16),step(state, {lift:0.2}, 0.16));
});

test('corruption and unsupported versions fail safely without hiding healthy slots', () => {
  const storage = fake();
  const store = createSaveStore(storage);
  assert.equal(store.save(2,createState()),true);
  storage.data.set(key(1), '{ malformed json');
  storage.data.set(key(3), JSON.stringify({version:2, slot:3, savedAt:123,state:createState()}));
  assert.equal(store.load(1),null);
  assert.equal(store.load(3),null);
  assert.deepEqual(store.list().map(x=>x.slot),[2]);
  storage.data.set(key(1),storage.data.get(key(2)));
  assert.equal(store.load(1),null);
  const blocked=createSaveStore({getItem(){throw Error('blocked');},setItem(){throw Error('full');}});
  assert.equal(blocked.save(1,createState()),false);
  assert.equal(blocked.load(1),null);
  assert.deepEqual(blocked.list(),[]);
});

test('rejects nonfinite and inconsistent physics/mission fields without clobbering an old save', () => {
  const storage=fake();
  const store=createSaveStore(storage);
  assert.ok(store.save(1,createState()));
  const saved=storage.data.get(key(1));
  const edits = [
    s => {s.hull = NaN;}, s => {s.velocity[1] = Infinity;},
    s => {s.phase='escape';}, s => {s.status='won';},
    s => {s.right=[1,0,1];}, s => {s.up=[0,-1,0];},
    s => {s.rescue.position=[1,2,3];}, s => {s.position=[0,0,1];},
    s => {s.events[0].time=42;}, s => {s._accumulator=5;},
    s => {action(s,'drop-probe'); s.beacons[0].signal=0.2;},
  ];
  for(const edit of edits){
    const s=createState();
    edit(s);
    assert.equal(store.save(1,s),false);
    assert.equal(storage.data.get(key(1)),saved);
  }
  const malformed=JSON.parse(saved);
  malformed.state.velocity[1]=null;
  storage.data.set(key(1),JSON.stringify(malformed));
  assert.equal(store.load(1),null);
});

test('restores docking, completed/failed state, and a lost probe', () => {
  const store=createSaveStore(fake());
  const active=createState();
  active.position=[0,4,46];
  action(active,'dock');
  assert.ok(store.save(1,active));
  assert.deepEqual(store.load(1),JSON.parse(JSON.stringify(active)));
  active.position=[0,4,104];
  active.velocity=[0,0,10];
  step(active,{},0.03);
  assert.equal(active.status,'won');
  assert.ok(store.save(1,active));
  assert.deepEqual(store.load(1),JSON.parse(JSON.stringify(active)));
  const lost=createState('newtonian');
  lost.position=[0,0,14];
  action(lost,'drop-probe');
  for(let i=0;i<12 && lost.status==='active';i++)step(lost,{},0.06);
  assert.equal(lost.status,'failed');
  assert.equal(lost.beacons[0].status,'lost');
  assert.ok(store.save(2,lost));
  assert.deepEqual(store.load(2),JSON.parse(JSON.stringify(lost)));
});
