import assert from 'node:assert/strict';
import test from 'node:test';
import {createSilent,stepSilent,actionSilent,SILENT_BAY,SILENT_EXIT} from './silent.mjs';
import {createCampaignSaveStore} from './campaign-saves.mjs';
const run=(s,n=1,input={})=>{for(let i=0;i<n;i++)stepSilent(s,input,.25);};
test('quiet profile limits thrust and signature and protects the emergency reserve',()=>{
 const a=createSilent(),b=createSilent();actionSilent(b,'quiet');
 run(a,6,{throttle:1});run(b,6,{throttle:1});
 assert(a.speed<b.speed);assert(a.silent.signature<b.silent.signature);assert(a.silent.charge>b.silent.charge);
 assert(a.silent.detection<b.silent.detection);
});
test('reusable repair station requires approach and lockout before engines return',()=>{
 const s=createSilent();
 actionSilent(s,'dock');assert.equal(s.silent.repairing,0);
 s.position=[...SILENT_BAY];run(s,1);actionSilent(s,'dock');
 assert.equal(s.phase,'repair');assert.equal(s.silent.engines,34);assert(s.silent.charge<92);
 const nearby=[...s.position];run(s,8,{throttle:1,yaw:1});assert.deepEqual(s.position,nearby);
 run(s,5);assert.equal(s.silent.engines,82);assert.equal(s.phase,'escape');
 s.position=[...SILENT_EXIT];run(s);assert.equal(s.status,'won');assert.match(s.silent.reason,/retained/);
});
test('decoy costs reserve, breaks lock and actually times out; loud operation can fail',()=>{
 const s=createSilent();actionSilent(s,'quiet');run(s,13);
 assert(s.silent.detection>15);
 const before=s.silent.charge,lock=s.silent.detection;
 actionSilent(s,'beacon');assert.equal(s.silent.charge,before-8);assert.equal(s.silent.decoys,0);
 assert(s.silent.detection<lock);run(s,36);assert.equal(s.silent.decoyLeft,0);
 run(s,100);assert.equal(s.status,'failed');assert.match(s.silent.reason,/patrol/);
 actionSilent(s,'retry');assert.equal(s.silent.decoys,1);
});
test('low reserve can fail; mid-repair state saves without polluting other missions',()=>{
 const s=createSilent(),data=new Map(),mem={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 s.position=[...SILENT_BAY];run(s,1);actionSilent(s,'dock');run(s,4);
 const store=createCampaignSaveStore(mem,'silent');
 assert(store.save(1,s));assert.equal(createCampaignSaveStore(mem,'titans').load(1),null);
 const loaded=store.load(1);assert.equal(loaded.phase,'repair');run(loaded,12);assert(loaded.silent.repaired);
 loaded.silent.charge=.01;run(loaded);assert.match(loaded.silent.reason,/depleted/);
 s.silent.engines=999;assert(!store.save(1,s));
});
