import test from 'node:test';
import assert from 'node:assert/strict';
import {actionDefense,createDefense,defenseTarget,stepDefense,DEFENSE_STATION} from './defense.mjs';
const seconds=(s,t,input={})=>{for(let i=0;i<t*4;i++)stepDefense(s,input,.25);};
test('the selected raider must be within the forward cone and weapon range',()=>{
 const s=createDefense(); const a=defenseTarget(s);
 actionDefense(s,'torpedo');assert.equal(a.hp,36);assert.equal(s.defense.torpedoes,3);
 actionDefense(s,'torpedo');assert.equal(s.defense.torpedoes,3,'cooldown');
 actionDefense(s,'target');assert.notEqual(defenseTarget(s),a);
 s.forward=[0,0,1];stepDefense(s);actionDefense(s,'fire');assert.match(s.defense.hint,/No firing solution/);
});
test('ignoring the fight can lose the station or ship, and retry is fresh',()=>{
 const s=createDefense();seconds(s,180);
 assert.equal(s.status,'failed');assert.match(s.defense.reason,/lost/);
 actionDefense(s,'retry');assert.equal(s.status,'active');assert.equal(s.defense.station,100);
});
test('incoming fire really reduces engine performance; safe repair restores part of it',()=>{
 const s=createDefense('newtonian');s.shields=0;s.defense.shieldUp=false;seconds(s,2.25);
 assert(s.hull<100);assert(s.defense.engines<100);
 const intact=createDefense('newtonian');
 seconds(s,.5,{throttle:1});seconds(intact,.5,{throttle:1});assert(s.speed<intact.speed);
 s.position=[...DEFENSE_STATION];s.velocity=[0,0,0];stepDefense(s);
 const old=s.defense.engines;actionDefense(s,'repair');assert.equal(s.defense.repairKit,1);
 assert(s.defense.repairing>0);seconds(s,3.25);assert(s.defense.engines>old);
});
test('repelling both waves completes the mission, not just the first',()=>{
 const s=createDefense();
 for(let i=0;i<260&&s.status==='active';i++){
  actionDefense(s,'fire');if(defenseTarget(s)?.hp>40)actionDefense(s,'torpedo');
  stepDefense(s,{},.25);
 }
 assert.equal(s.status,'won');assert.equal(s.defense.wave,2);assert.equal(s.defense.defeated,5);
 assert(s.defense.station>0);assert.equal(s.defense.enemies.every(e=>!e.hp),true);
});
test('defense saves round-trip and reject malformed or crossed scenarios',async()=>{
 const {createCampaignSaveStore}=await import('./campaign-saves.mjs');
 const m=new Map(),storage={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)};
 const d=createCampaignSaveStore(storage,'defense'), n=createCampaignSaveStore(storage,'nebula');
 const s=createDefense();
 stepDefense(s);assert(d.save(1,s));assert.deepEqual(d.load(1),JSON.parse(JSON.stringify(s)));assert.equal(n.load(1),null);
 s.defense.enemies[0].hp=177;assert(!d.save(1,s));
});
