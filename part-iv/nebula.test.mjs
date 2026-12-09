import test from 'node:test';
import assert from 'node:assert/strict';
import {actionNebula,createNebula,stepNebula,NEBULA_ENTRY,NEBULA_WRECK,NEBULA_KNOT} from './nebula.mjs';
const at=(s,p)=>{s.position=[...p];stepNebula(s);return s;};
test('a directional close-range pulse, docking, then return are all required',()=>{
 const s=createNebula();
 actionNebula(s,'dock'); assert.equal(s.phase,'search');
 actionNebula(s,'scan');assert.match(s.nebula.hint,/weak/);
 at(s,[15,7,56]);stepNebula(s,{},.25);actionNebula(s,'scan');assert.equal(s.phase,'search','cooldown');
 for(let i=0;i<6;i++)stepNebula(s,{},.25);
 actionNebula(s,'scan');assert.equal(s.phase,'approach');
 at(s,[15,7,43]);actionNebula(s,'dock');assert.equal(s.phase,'return');
 assert.equal(s.status,'active');at(s,NEBULA_ENTRY);assert.equal(s.status,'won');
});
test('scanning behind cannot acquire the wreck',()=>{
 const s=at(createNebula(),[15,7,25]);actionNebula(s,'scan');assert.equal(s.phase,'search');assert.match(s.nebula.hint,/bow/);
});
test('ion knot damages ships, shields allocation extends time before damage',()=>{
 const a=at(createNebula(),NEBULA_KNOT), b=at(createNebula(),NEBULA_KNOT);
 actionNebula(b,'power-shields');
 for(let i=0;i<45;i++){stepNebula(a,{},.25);stepNebula(b,{},.25);}
 assert.equal(a.status,'failed');assert(b.hull>a.hull);
 actionNebula(a,'retry');assert.equal(a.phase,'search');assert.equal(a.hull,100);
});
test('high-speed contact and moving out of grid both fail',()=>{
 const s=createNebula();s.position=[...NEBULA_WRECK];s.velocity=[0,0,-16];stepNebula(s);assert.equal(s.status,'failed');assert.match(s.nebula.reason,/Collision/);
 const t=at(createNebula(),[166,4,85]);assert.equal(t.status,'failed');assert.match(t.nebula.reason,/outside/);
});
test('nebula slots round-trip and do not overlap the older campaign missions', async()=>{
 const {createCampaignSaveStore}=await import('./campaign-saves.mjs');
 const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
 const nebula=createCampaignSaveStore(storage,'nebula'), other=createCampaignSaveStore(storage,'last-crossing');
 const s=createNebula();
 assert(nebula.save(1,s));assert.deepEqual(nebula.load(1),s);
 assert.equal(other.load(1),null);assert(!other.save(1,s));
 s.phase='return';assert(!nebula.save(1,s));
});
