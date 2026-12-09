import test from 'node:test';
import assert from 'node:assert/strict';
import {createCampaignSaveStore} from './campaign-saves.mjs';
import {createPulsar,stepPulsar,actionPulsar,pulsarAxis,pulsarField,PULSAR_PERIOD,PULSAR_SITES} from './pulsar.mjs';
const move=(s,site)=>{
 s.position=[...PULSAR_SITES[site]];const r=Math.hypot(...s.position);
 s.forward=s.position.map(v=>-v/r);const h=Math.hypot(s.forward[0],s.forward[2]);
 s.right=[-s.forward[2]/h,0,s.forward[0]/h];
 const [x,y,z]=s.forward,[i,j,k]=s.right;s.up=[j*z-k*y,k*x-i*z,i*y-j*x];
 s.velocity=[0,0,0];return s;
};
const run=(s,t)=>{for(let i=0;i<t*60;i++)stepPulsar(s,{brake:true},1/60);return s;};
test('rotating opposed poles repeat; only inner radiation drains shields',()=>{
 const a=pulsarAxis(0);
 assert.deepEqual(a,pulsarAxis(PULSAR_PERIOD));
 assert(pulsarField(a.map(x=>x*24),0).flux>.5);
 assert(pulsarField(a.map(x=>x*-24),0).intensity<.63);
 assert.equal(pulsarField(a.map(x=>x*43),0).flux,0);
 const s=createPulsar();s.position=[20,2,0];run(s,.5);
 assert(s.shields<100);assert(s.pulsar.exposure>0);assert(s.stress>40);
});
test('receiver only captures from the marked baselines and resets on loss of lock',()=>{
 const s=createPulsar();
 actionPulsar(s,'beacon');assert.equal(s.pulsar.recording,false);
 move(s,0);actionPulsar(s,'beacon');assert(s.pulsar.recording);
 s.position=[20,2,55];stepPulsar(s,{brake:true});assert(!s.pulsar.recording);
 assert.match(s.pulsar.hint,/lost lock/);assert.deepEqual(s.pulsar.pulses,[]);
});
test('pulses derive the same period at two baselines, and only docking completes',()=>{
 const s=createPulsar();
 for(const i of [0,1]){move(s,i);actionPulsar(s,'beacon');assert(s.pulsar.recording);run(s,9.8);assert.equal(s.pulsar.site,i+1);}
 assert(s.pulsar.samples.every(x=>Math.abs(x-PULSAR_PERIOD)<.12));
 actionPulsar(s,'dock');assert.equal(s.status,'active');
 move(s,2);actionPulsar(s,'dock');assert.equal(s.status,'won');assert.match(s.pulsar.reason,/3.20 s/);
});
test('recording checkpoints are resumable; forged field and pulse sequence are rejected',()=>{
 const s=move(createPulsar(),0);actionPulsar(s,'beacon');run(s,2);
 const rows=new Map(),store=createCampaignSaveStore({getItem:k=>rows.get(k),setItem:(k,v)=>rows.set(k,v)},'pulsar');
 assert(s.pulsar.recording);assert(store.save(2,s));assert(!store.load(1));
 const old=store.load(2);assert(old?.pulsar.recording);assert.deepEqual(old.pulsar.pulses,s.pulsar.pulses);
 const bad=structuredClone(old);bad.pulsar.intensity=.91;assert.equal(store.save(2,bad),false);
 const seq=structuredClone(old);seq.pulsar.pulses=[.3,.31];assert.equal(store.save(2,seq),false);
 run(old,10);assert.equal(old.pulsar.site,1);
});
test('core and sector boundary terminate flight, retry clears the trace',()=>{
 for(const pos of [[0,0,13.5],[0,0,155.5]]){
  const s=createPulsar('newtonian');s.position=pos;stepPulsar(s);
  assert.equal(s.status,'failed');actionPulsar(s,'retry');assert.equal(s.status,'active');
  assert.equal(s.mode,'newtonian');assert.deepEqual(s.pulsar.samples,[]);assert.equal(s.pulsar.exposure,0);
 }
});
