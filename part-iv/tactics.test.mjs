import test from 'node:test';
import assert from 'node:assert/strict';
import {createTactics,stepTactics,actionTactics,practiceConfig,tacticalTarget} from './tactics.mjs';
import {createCampaignSaveStore} from './campaign-saves.mjs';
import {createDefense} from './defense.mjs';
const tick=(s,t)=>{for(let i=0;i<Math.round(t*120);i++)stepTactics(s,{},1/120);};
test('configurable drone count and optional escort are independent from the defense scenario',()=>{
 const a=createTactics(),b=createTactics('newtonian',{count:5,level:'veteran',escort:true});
 assert.equal(a.tactics.enemies.length,1);assert.equal(a.tactics.escortHP,0);
 assert.equal(b.tactics.enemies.length,5);assert.equal(b.tactics.escortHP,100);assert.equal(b.mode,'newtonian');
 assert.equal(createDefense().defense.enemies.length,2);
 assert.equal(practiceConfig({count:2,level:'cadet',escort:false}),null);
 actionTactics(b,'target');assert.equal(tacticalTarget(b).id,1);
});
test('locks are earned and a drive attack really disables enemy movement',()=>{
 const s=createTactics(),d=s.tactics,e=d.enemies[0];
 actionTactics(s,'module-drive');actionTactics(s,'fire');
 assert.equal(e.drive,100);assert.equal(d.effects.length,0);assert.match(d.hint,/No firing solution/);
 tick(s,.8);assert(d.lock>.8);
 actionTactics(s,'fire');assert(e.drive<100&&e.shield<20);
 tick(s,.60);actionTactics(s,'fire');assert(e.drive<26);
 const a=e.position.slice();tick(s,.24);
 assert(Math.hypot(...e.position.map((x,i)=>x-a[i]))<.40);
});
test('torpedoes travel through world space before applying damage',()=>{
 const s=createTactics(),d=s.tactics,e=d.enemies[0];
 tick(s,.8);actionTactics(s,'torpedo');
 assert.equal(d.torpedoes,5);assert.equal(e.hp,68);assert.equal(d.projectiles.length,1);
 tick(s,.18);assert(e.hp===68&&d.projectiles[0].position[2]<85);
 tick(s,1.1);assert.equal(d.projectiles.length,0);assert(e.hp<68);
});
test('heat lockout clears after cooling and directional banks absorb in separate directions',()=>{
 const s=createTactics(),d=s.tactics;
 // A fixture with disabled practice arrays measures temperature without ending the exercise.
 d.enemies[0].arrays=0;d.heat=80;tick(s,.76);actionTactics(s,'fire');
 tick(s,.58);actionTactics(s,'fire');assert(d.overheated);
 tick(s,3.5);assert(!d.overheated);
 const front=createTactics();tick(front,2.02);
 assert(front.tactics.fore<100);assert.equal(front.tactics.aft,100);
 const rear=createTactics();rear.forward=[0,0,1];rear.right=[-1,0,0];tick(rear,2.02);
 assert(rear.tactics.aft<100);assert.equal(rear.tactics.fore,100);
});
test('combat snapshots preserve in-flight torpedoes and do not touch defense slots',()=>{
 const s=createTactics(),m=new Map(),storage={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)};
 const drill=createCampaignSaveStore(storage,'tactics'),defense=createCampaignSaveStore(storage,'defense');
 assert(defense.save(1,createDefense()));
 const snapshot=m.get('kayock.part-iv.campaign.defense.v1.slot.1');
 s.flightShip='lantern';tick(s,.8);actionTactics(s,'torpedo');assert(drill.save(1,s));
 const r=drill.load(1);assert.equal(r.flightShip,'lantern');assert.deepEqual(r.tactics.projectiles,s.tactics.projectiles);
 r.tactics.projectiles[0].target=400;assert(!drill.save(1,r));
 assert.equal(m.get('kayock.part-iv.campaign.defense.v1.slot.1'),snapshot);
});
