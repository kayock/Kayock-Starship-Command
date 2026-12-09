import test from 'node:test';
import assert from 'node:assert/strict';
import {createEngineering,stepEngineering,actionEngineering,nextEngineeringOrder,engineeringDemand,ENGINEERING_RELAY} from './engineering.mjs';
import {createCampaignSaveStore} from './campaign-saves.mjs';
import {createSilent} from './silent.mjs';
const tick=(s,d,input={})=>{for(let i=0;i<Math.round(d*120);i++)stepEngineering(s,input);};
const apply=(s,...orders)=>orders.forEach(x=>actionEngineering(s,x));
test('engineering interlocks reject unsafe repair and early warp',()=>{
 const s=createEngineering(),g=s.grid;
 apply(s,'source-main','crew-bus','dock');assert(!g.online&&!g.job);assert.match(g.hint,/Departure interlock/);
 apply(s,'assist-crew');assert(g.isolated);assert.equal(nextEngineeringOrder(s),'source-aux');
 apply(s,'assist-crew');assert.equal(g.source,'aux');assert.equal(nextEngineeringOrder(s),'crew-bus');
});
test('power priorities stall a repair without deleting it',()=>{
 const s=createEngineering();apply(s,'isolate','source-aux','crew-bus');const g=s.grid;
 assert(g.job);apply(s,'power-shields');
 assert.equal(engineeringDemand(s).given.repairs,4);
 tick(s,1.4);assert.equal(g.job.left,4);
 apply(s,'power-balanced');tick(s,1);assert(g.job.left<3.01&&g.job.left>2.9);
 apply(s,'cancel');assert.equal(g.job,null);assert.equal(g.bus,41);
});
test('auxiliary falls over to emergency; a live main bus charges both backups',()=>{
 const s=createEngineering(),g=s.grid;
 apply(s,'isolate','source-aux');g.aux=.01;tick(s,.2);assert.equal(g.source,'emergency');assert(g.emergency<74);
 g.aux=50;g.emergency=55;apply(s,'source-aux','crew-bus');tick(s,4.02);assert.equal(g.bus,95);
 apply(s,'source-main');const aux=g.aux,backup=g.emergency;tick(s,2);
 assert(g.aux>aux&&g.emergency>backup&&g.output>50);
});
test('drive repair restores acceleration; warp only takes at proper relative range and speed',()=>{
 const low=createEngineering();apply(low,'isolate','source-aux');
 const high=createEngineering();apply(high,'isolate','source-aux','crew-bus');tick(high,4.02);
 apply(high,'source-main','crew-drive');tick(high,5.02);
 assert.equal(high.grid.warp,82);assert.equal(high.grid.thrusters,95);
 tick(low,.8,{throttle:1});tick(high,.8,{throttle:1});assert(high.speed>low.speed*2);
 apply(high,'crew-comms');tick(high,3.02);assert.equal(high.grid.comms,88);
 apply(high,'warp');assert.equal(high.status,'active');
 high.position=[...ENGINEERING_RELAY];high.velocity=[0,0,0];tick(high,.02);apply(high,'warp');
 assert.equal(high.status,'won');assert(high.rescue.docked);
});
test('the arc causes a readable failure if left energized; retry creates fresh reserves',()=>{
 const s=createEngineering();tick(s,49);
 assert.equal(s.status,'failed');assert.match(s.grid.reason,/overheated|Life support/);assert.equal(createEngineering().grid.aux,72);
});
test('the saved repair resumes with its power priority and earlier Silent Running slot untouched',()=>{
 const s=createEngineering(),m=new Map(),storage={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)};
 const a=createCampaignSaveStore(storage,'engineering'),b=createCampaignSaveStore(storage,'silent');
 assert(b.save(1,createSilent()));const old=m.get('kayock.part-iv.campaign.silent.v1.slot.1');
 apply(s,'isolate','source-aux','crew-bus');tick(s,1.2);assert(a.save(1,s));
 assert.equal(a.load(1).grid.job.left,s.grid.job.left);
 const corrupted=a.load(1);corrupted.grid.job.left=999;assert(!a.save(1,corrupted));
 assert.equal(m.get('kayock.part-iv.campaign.silent.v1.slot.1'),old);
});
