import test from 'node:test';
import assert from 'node:assert/strict';
import {createExpeditionStore,expeditionNext,expeditionHull,EXPEDITION_NAMESPACE} from './expedition.mjs';
import {createTraining,stepTraining,actionTraining} from './training.mjs';
import {createState,step} from './sim.mjs';
import {createTrainingSaveStore} from './training-saves.mjs';
const direct={throttle:1,strafe:18/41,lift:3/41};
function until(s,input,fn){for(let i=0;i<1800&&!fn(s)&&s.status==='active';i++)stepTraining(s,input,1/60);assert(fn(s));}
function win(s){
 until(s,direct,x=>x.rescue.distance<24);
 until(s,{brake:true},x=>x.phase==='dock');
 until(s,direct,x=>x.rescue.distance<5.5);
 until(s,{brake:true},x=>x.speed<3);
 assert(s.rescue.canDock);actionTraining(s,'dock');assert.equal(s.status,'won');
 return s;
}
function memory(){
 const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),map};
}
test('first sortie flies real training before advancing, persists repair and crew, and records only once',()=>{
 const storage=memory(),a=createExpeditionStore(storage);
 assert.equal(a.read(1).kind,'empty');
 const p=a.open(1),s=createTraining();
 assert(p.active);assert.equal(p.active.mission,'trinary');
 assert(a.checkpoint(1,p.active.id,s));
 const restored=createExpeditionStore(storage).read(1).profile.active.flight;
 assert.equal(restored.hull,100);assert.equal(a.repair(1),null);
 win(restored);
 assert(a.finish(1,p.active.id,restored));
 assert.equal(a.finish(1,p.active.id,restored),null);
 assert.equal(a.checkpoint(1,p.active.id,s),false);
 const logged=a.read(1).profile;
 assert.equal(expeditionNext(logged),'rescue');assert.equal(logged.crew[0].xp,3);
 assert(!logged.crew.some(c=>c.injured));
 const rescue=a.open(1),b=createState();b.hull=45;
 assert(a.checkpoint(1,rescue.active.id,b));assert.equal(a.read(1).profile.active.flight.hull,45);
 for(let i=0;i<2200&&b.status==='active';i++)step(b,{throttle:1},1/60);
 assert.equal(b.status,'failed');
 const damaged=a.finish(1,rescue.active.id,b);assert(damaged.crew.some(c=>c.injured));assert.equal(damaged.ship.hull,0);
 assert.equal(expeditionHull(damaged),60);
 const repaired=a.repair(1);assert.equal(repaired.ship.spares,2);assert.equal(repaired.ship.hull,88);assert(!repaired.crew.some(c=>c.injured));
 assert.equal(a.read(2).kind,'empty');
});
test('failures do not unlock progression; stale checkpoints and foreign scenes are rejected',()=>{
 const m=memory(),a=createExpeditionStore(m),p=a.open(3),s=createTraining(),old=createTraining();
 stepTraining(s,{},.1);
 assert(a.checkpoint(3,p.active.id,s));assert(!a.checkpoint(3,p.active.id,old));
 assert(!a.checkpoint(3,p.active.id,{...s,scenario:'rescue'}));
 until(s,{throttle:-1},x=>x.status==='failed');
 const logged=a.finish(3,p.active.id,s);
 assert.equal(expeditionNext(logged),'trinary');assert.equal(logged.crew[2].morale,63);
 const next=a.open(3);assert(next.active.id>p.active.id);
 assert.equal(a.finish(3,p.active.id,s),null);
});
test('preserves practice slot data, rejects corrupt expedition data without overwriting it',()=>{
 const m=memory(),practice=createTrainingSaveStore(m),s=createTraining();
 assert(practice.save(1,s));
 const a=createExpeditionStore(m);const p=a.open(1);assert(a.checkpoint(1,p.active.id,s));
 assert.deepEqual(practice.load(1),JSON.parse(JSON.stringify(s)));
 m.setItem(EXPEDITION_NAMESPACE+'.2','{"version":999}');
 assert.equal(a.read(2).kind,'invalid');assert.equal(a.open(2),null);
 assert.equal(m.getItem(EXPEDITION_NAMESPACE+'.2'),'{"version":999}');
});
