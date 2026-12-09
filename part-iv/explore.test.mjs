import test from 'node:test';
import assert from 'node:assert/strict';
import {parseUniverse,normalizeExplore,sectorBodies,createExplore,stepExplore,actionExplore,exploreTarget,exploreContacts,WARP_SECONDS,createExploreStore} from './explore.mjs';
const earth={id:'earth',name:'Earth',mass:5.972e24,radius:6371000,x:0,y:0,vx:0,vy:0,color:'#77aadd'};
const moon={id:'moon',name:'Moon',mass:7.34e22,radius:1737400,x:384400000,y:0,vx:0,vy:1022,color:'#cebdaa'};
const input=(...b)=>JSON.stringify(b);
test('reads bare upstream bodies array; preserves source SI and projects navigable separation',()=>{
 const c=parseUniverse(input(earth,moon));
 assert.deepEqual(c.bodies,[earth,moon]);
 const w=sectorBodies(c);
 assert.notDeepEqual(w[0].position,w[1].position);
 assert.equal(w[0].mass,earth.mass);assert.equal(w[1].vy,1022);
 assert.ok(Math.hypot(...w[1].position)<320);
});
test('rejects corrupt, duplicate, extra-large and out of range system exports',()=>{
 for(const raw of ['{}','[]','{',input(earth,earth),input({...earth,vy:Infinity}),input({...earth,x:-1e19}),
  input({...earth,name:'a\u202Eb'}),input(...Array.from({length:65},(_,i)=>({...earth,id:String(i)})))])
  assert.throws(()=>parseUniverse(raw),/JSON|bodies/);
 assert.throws(()=>parseUniverse('雪'.repeat(23000)),/64 KiB/);
 assert.equal(normalizeExplore({type:'trinary',seed:-1}),null);
 assert.equal(parseUniverse(input({...earth,color:'url(https://example.org)'})).bodies[0].color,'#839ac8');
});
test('generation is reproducible and all mode targets have tangible flyable bodies',()=>{
 for(const type of ['rings','trinary','compact']){
  const a=sectorBodies({type,seed:37});
  assert.deepEqual(a,sectorBodies({type,seed:37}));assert.notDeepEqual(a,sectorBodies({type,seed:38}));
  assert.ok(a.length>=3);assert.ok(a.every(b=>b.radiusWorld>0&&b.mass>0));
 }
 const state=createExplore('assisted',{type:'compact',seed:37});
 const before=state.position[2];
 for(let i=0;i<60;i++)stepExplore(state,{throttle:1},1/60);
 assert(state.position[2]<before&&state.speed>1);
 const obj=state.explore.bodies[0];state.position=[...obj.position];stepExplore(state,{},.04);
 assert.equal(state.status,'failed');assert.match(state.explore.hint,/horizon/);
});
test('survey requires geometry and low speed, is unique, and survives a separate save',()=>{
 const config=parseUniverse(input(earth,moon));
 const s=createExplore('newtonian',config);
 actionExplore(s,'beacon');assert.equal(s.explore.mapped.length,0);
 actionExplore(s,'target');const b=exploreTarget(s);assert.equal(b.name,'Moon');
 s.position=[b.position[0],b.position[1],b.position[2]+b.radiusWorld+10];
 s.velocity=[0,0,20];stepExplore(s,{},1/60);actionExplore(s,'beacon');assert.equal(s.explore.mapped.length,0);
 s.velocity=[0,0,0];stepExplore(s,{},1/60);actionExplore(s,'beacon');actionExplore(s,'beacon');
 assert.deepEqual(s.explore.mapped,['moon']);
 s.flightShip='lantern';
 const map=new Map(),store=createExploreStore({getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)});
 assert(store.save(2,s));assert.equal(store.load(1),null);
 const r=store.load(2);assert.equal(r.flightShip,'lantern');assert.deepEqual(r.explore.mapped,['moon']);
 assert.deepEqual(r.explore.bodies,s.explore.bodies);assert.deepEqual(r.position,s.position);
 assert.deepEqual([...map.keys()],['kayock.part-iv.explore.v1.2']);
});

const time=(s,d)=>{for(let i=0;i<Math.round(d*60);i++)stepExplore(s,{},1/60);};
const memory=()=>{const map=new Map();return {map,store:createExploreStore({getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)})};};
const face=(s,t,d)=>{s.position=[t.position[0],t.position[1],t.position[2]+d];s.velocity=[0,0,0];s.speed=0;s.forward=[0,0,-1];stepExplore(s,{},0);};
test('seeded bodies and traffic move reproducibly; imported positions and services remain static',()=>{
 const a=createExplore(),b=createExplore(),c=createExplore('assisted',parseUniverse(input(earth,moon)));
 const start=structuredClone(a.explore.bodies),traffic=structuredClone(exploreContacts(a)),imported=structuredClone(c.explore.bodies);
 time(a,15);time(b,15);time(c,15);
 assert.notDeepEqual(a.explore.bodies,start);assert.deepEqual(a.explore.bodies,b.explore.bodies);
 assert.notDeepEqual(exploreContacts(a)[1].position,traffic[1].position);
 assert.deepEqual(c.explore.bodies,imported);assert.deepEqual(exploreContacts(c),[]);
});
test('recovers a pod once, restores custody, delivers, and consumes credited reserve on repair',()=>{
 const s=createExplore();actionExplore(s,'contact-cargo');actionExplore(s,'dock');
 assert.equal(s.explore.cargoHold,false);const pod=exploreTarget(s);
 face(s,pod,3);actionExplore(s,'dock');assert.equal(s.explore.cargoHold,true);
 assert(!exploreContacts(s).some(c=>c.id==='cargo'));const {store}=memory();assert(store.save(1,s));
 const r=store.load(1);assert(r.explore.cargoHold);face(r,exploreTarget(r),6);actionExplore(r,'dock');
 assert.equal(r.explore.supplies,1);assert.equal(r.explore.cargoHold,false);
 actionExplore(r,'dock');assert.equal(r.explore.supplies,1);
 r.hull=69;actionExplore(r,'repair-supply');assert.equal(r.explore.supplies,0);assert.equal(r.hull,93);
});
test('warp rejects remote request, aborts on lost approach, restores charge and surveys across return trip',()=>{
 const s=createExplore('assisted',{type:'rings',seed:42});
 const original=exploreTarget(s);
 face(s,original,original.radiusWorld+12);actionExplore(s,'beacon');
 actionExplore(s,'route-trinary');actionExplore(s,'warp');assert.equal(s.explore.charge,0);
 face(s,exploreTarget(s),7);actionExplore(s,'warp');assert.equal(s.explore.charge,2.5);
 s.position[0]+=40;time(s,.1);assert.match(s.explore.hint,/aborted/);assert.equal(s.explore.charge,0);
 face(s,exploreTarget(s),7);actionExplore(s,'warp');time(s,1);
 const {store}=memory();assert(store.save(2,s));const r=store.load(2);assert(r.explore.charge>0&&r.explore.charge<2);
 r.hull=83;time(r,2+WARP_SECONDS);assert.equal(r.explore.world.type,'trinary');assert.equal(r.hull,83);
 assert(r.explore.cooldown>0);actionExplore(r,'route-rings');face(r,exploreTarget(r),7);
 actionExplore(r,'warp');assert.equal(r.explore.charge,0);time(r,4);actionExplore(r,'warp');time(r,3+WARP_SECONDS);
 assert.equal(r.explore.world.type,'rings');assert.deepEqual(r.explore.mapped,[original.id]);
});
test('legacy generated save retains its position and surveyed bodies with new features defaulted',()=>{
 const s=createExplore(),{map,store}=memory();s.explore.mapped=['local-0'];assert(store.save(3,s));
 const key=[...map.keys()][0],raw=JSON.parse(map.get(key));
 for(const k of ['clock','cooldown','charge','supplies','cargoHold','focus','route','jobs','logs'])delete raw.explore[k];
 map.set(key,JSON.stringify(raw));const r=store.load(3);assert(r);assert.equal(r.explore.supplies,0);
 assert.deepEqual(r.explore.logs.rings,['local-0']);assert.deepEqual(r.position,s.position);
 raw.explore.clock=4;map.set(key,JSON.stringify(raw));assert.equal(store.load(3),null);
});

test('warp transit survives a checkpoint, blocks survey and thrust, and can abort safely to its point of departure',()=>{
 const s=createExplore('assisted',{type:'rings',seed:42});
 actionExplore(s,'route-trinary');face(s,exploreTarget(s),7);actionExplore(s,'warp');
 time(s,3);assert(s.explore.transit>0);assert.equal(s.explore.world.type,'rings');
 const start=[...s.position],progress=s.explore.transit;
 actionExplore(s,'body-1');actionExplore(s,'dock');
 stepExplore(s,{throttle:1,strafe:1},.1);
 assert.deepEqual(s.position,start);assert.equal(s.explore.target,0);assert(s.explore.transit>progress);
 const {store,map}=memory();assert(store.save(1,s));
 const r=store.load(1);assert.equal(r.explore.transit,s.explore.transit);
 stepExplore(r,{brake:true},.1);
 assert.equal(r.explore.transit,null);assert.deepEqual(r.position,start);assert.equal(r.explore.world.type,'rings');assert.equal(r.explore.cooldown,4);
 assert.match(r.explore.hint,/Emergency warp disengagement/);
 const r2=store.load(1);time(r2,WARP_SECONDS);
 assert.equal(r2.explore.world.type,'trinary');assert.equal(r2.explore.transit,null);
 const key=[...map.keys()][0],bad=JSON.parse(map.get(key));bad.explore.transit=999;map.set(key,JSON.stringify(bad));assert.equal(store.load(1),null);
});
