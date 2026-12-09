import test from 'node:test';
import assert from 'node:assert/strict';
import {flightSoundProfile,createFlightAudio,drawWarpVeil} from './warp-audio.mjs';
test('original engine and warp profiles remain bounded and drive higher pitch in transit',()=>{
 assert.equal(flightSoundProfile({active:false,warp:.5}).engine,0);
 const slow=flightSoundProfile({active:true,speed:0}),fast=flightSoundProfile({active:true,speed:200});
 const warp=flightSoundProfile({active:true,warp:.5}),arrived=flightSoundProfile({active:true,arrival:1});
 assert(fast.engine>slow.engine&&fast.engineHz>slow.engineHz);
 assert(warp.driveHz>slow.driveHz&&warp.drive>arrived.drive&&arrived.drive>0);
 assert.equal(createFlightAudio(null).status,'unavailable');
});
test('reduce motion produces the exact same drawing at all transit progress values',()=>{
 const events=(p,reduced)=>{
  const journal=[], f={addColorStop:(...args)=>journal.push(args)};
  const c=new Proxy({createRadialGradient:()=>f},{get:(target,n)=>target[n]??((...args)=>journal.push([n,...args]))});
  drawWarpVeil(c,500,300,p,reduced,{stars:1});return journal;
 };
 assert.deepEqual(events(.2,true),events(.7,true));
 assert.notDeepEqual(events(.2,false),events(.7,false));
});
