import test from 'node:test';
import assert from 'node:assert/strict';
import {createCampaignSaveStore} from './campaign-saves.mjs';
import {tidalPath,tidalPicture,tidalEnvironment,createTidal,actionTidal,stepTidal,TIDAL_MARK,TIDAL_LOOKOUT,TIDAL_PERICENTER} from './tidal.mjs';
function move(s,p){
 s.position=[...p];const r=Math.hypot(...s.position);
 s.forward=s.position.map(v=>-v/r);const h=Math.hypot(s.forward[0],s.forward[2]);
 s.right=[-s.forward[2]/h,0,s.forward[0]/h];
 const [x,y,z]=s.forward,[i,j,k]=s.right;s.up=[j*z-k*y,k*x-i*z,i*y-j*x];s.velocity=[0,0,0];
 return s;
}
function run(s,t){for(let i=0;i<t*60;i++)stepTidal(s,{brake:true},1/60);return s;}
test('parabolic near pass visibly stretches the star, then feeds divergent debris paths',()=>{
 const a=tidalPath(0),b=tidalPath(TIDAL_PERICENTER);
 assert(a.distance>b.distance*2);assert(b.stretch>a.stretch*3);
 const picture=tidalPicture(24);
 assert(picture.brightness>.5&&picture.ribbon.length===8);
 assert(tidalEnvironment(picture.free,24).radiation>tidalEnvironment(TIDAL_LOOKOUT,24).radiation);
 assert(Math.hypot(...picture.free)>Math.hypot(...picture.ribbon.at(-1)));
});
test('reference and after-image enforce different range and timing',()=>{
 const s=createTidal();actionTidal(s,'dock');assert.equal(s.tidal.armedAt,null);
 move(s,TIDAL_MARK);actionTidal(s,'dock');assert.equal(s.tidal.armedAt,0);
 move(s,TIDAL_LOOKOUT);actionTidal(s,'dock');assert.equal(s.tidal.recording,false);
 run(s,16);actionTidal(s,'dock');assert.equal(s.tidal.recording,true);
 run(s,3);assert.equal(s.status,'won');assert.match(s.tidal.reason,/returning debris/);
});
test('unsafe approach damages shields and allows a fresh retry',()=>{
 const s=createTidal('newtonian');move(s,[0,0,21]);run(s,1);
 assert(s.shields<100&&s.stress>35);
 move(s,[0,0,10]);stepTidal(s);assert.equal(s.status,'failed');
 actionTidal(s,'retry');assert.equal(s.status,'active');assert.equal(s.mode,'newtonian');assert.equal(s.tidal.armedAt,null);
});
test('missed record times out and losing bearing clears the sample',()=>{
 const s=move(createTidal(),TIDAL_MARK);actionTidal(s,'dock');move(s,TIDAL_LOOKOUT);
 run(s,16);actionTidal(s,'dock');run(s,.5);assert(s.tidal.capture>0);
 s.forward=s.forward.map(n=>-n);s.right=s.right.map(n=>-n);stepTidal(s);
 assert.equal(s.tidal.capture,0);assert(!s.tidal.recording);
 run(s,40);assert.equal(s.status,'failed');assert.match(s.tidal.reason,/window closed/);
});
test('timing survives an isolated checkpoint; bogus elapsed geometry is rejected',()=>{
 const s=move(createTidal(),TIDAL_MARK);actionTidal(s,'dock');move(s,TIDAL_LOOKOUT);run(s,6);
 const map=new Map(),save=createCampaignSaveStore({getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)},'tidal');
 assert(save.save(1,s));assert(!save.load(2));const restored=save.load(1);
 assert.equal(restored.tidal.elapsed,s.tidal.elapsed);assert.deepEqual(restored.position,s.position);
 restored.tidal.radiation=.85;assert(!save.save(1,restored));
});
