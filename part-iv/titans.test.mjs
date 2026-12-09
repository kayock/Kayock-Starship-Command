import assert from 'node:assert/strict';
import test from 'node:test';
import {createTitans,stepTitans,actionTitans,titansOrbit,TITANS_RELAY,TITANS_LOOKOUT,TITANS_COUNTDOWN} from './titans.mjs';
import {createCampaignSaveStore} from './campaign-saves.mjs';
const step=(s,n=1)=>{for(let i=0;i<n;i++)stepTitans(s,{brake:true},.25);};
const range=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
function deploy(s){
 s.position=[...TITANS_RELAY];step(s);
 actionTitans(s,'beacon');assert.equal(s.phase,'retreat');
}
test('binary positions approach each other then become one remnant',()=>{
 const a=titansOrbit(0),b=titansOrbit(20),end=titansOrbit(TITANS_COUNTDOWN);
 assert(range(a.first,a.second)>range(b.first,b.second));
 assert(end.merged);assert.equal(range(end.first,end.second),0);
});
test('relay requires real approach; failing to retreat ends the rehearsal',()=>{
 const s=createTitans();
 actionTitans(s,'beacon');assert.equal(s.titans.armedAt,null);
 deploy(s);step(s,100);
 assert.equal(s.status,'failed');assert.match(s.titans.reason,/exclusion boundary/);
 actionTitans(s,'retry');assert.equal(s.phase,'deploy');assert.equal(s.titans.armedAt,null);
});
test('observe requires correct bearing and a sustained lock',()=>{
 const s=createTitans();
 deploy(s);s.position=[...TITANS_LOOKOUT];step(s,96);
 assert(s.titans.merged);assert.equal(s.status,'active');
 s.forward=[0,0,1];s.right=[-1,0,0];step(s);
 actionTitans(s,'beacon');assert.equal(s.titans.startedCapture,false);
 s.forward=[0,0,-1];s.right=[1,0,0];step(s);
 actionTitans(s,'beacon');assert.equal(s.titans.startedCapture,true);
 s.forward=[0,0,1];s.right=[-1,0,0];step(s);
 assert.equal(s.titans.startedCapture,false);assert.equal(s.titans.capture,0);
 s.forward=[0,0,-1];s.right=[1,0,0];step(s);
 actionTitans(s,'beacon');step(s,11);
 assert.equal(s.status,'won');assert.equal(s.titans.capture,2.4);
});
test('transient rehearsal saves round-trip and countdown does not resume on another mission',()=>{
 const s=createTitans(),data=new Map(),mem={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 deploy(s);s.position=[...TITANS_LOOKOUT];step(s,5);
 const store=createCampaignSaveStore(mem,'titans');
 assert(store.save(2,s));assert.equal(createCampaignSaveStore(mem,'survey').load(2),null);
 const loaded=store.load(2);assert.deepEqual(loaded,JSON.parse(JSON.stringify(s)));
 step(loaded,180);
 assert.equal(loaded.status,'failed');assert.match(loaded.titans.reason,/window closed/);
 assert(store.save(3,loaded));
 s.titans.progress=.97;assert.equal(store.save(2,s),false);
});
