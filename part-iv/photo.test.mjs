import test from 'node:test';
import assert from 'node:assert/strict';
import {photoCamera,PHOTO_DEFAULTS,photoSettings,orbitInput} from './photo.mjs';
const state={position:[1,2,3],forward:[0,0,-1],right:[1,0,0],up:[0,1,0]};
const dot=(a,b)=>a.reduce((n,k,i)=>n+k*b[i],0);
test('camera orbits the real ship in its local frame, independently of state or motion',()=>{
 const original=structuredClone(state);
 const a=photoCamera(state,{...PHOTO_DEFAULTS,azimuth:0,elevation:0,distance:30});
 assert.deepEqual(a.position,[1,2,33]);assert.deepEqual(a.forward,[0,0,-1]);
 const b=photoCamera(state,{...PHOTO_DEFAULTS,azimuth:90,elevation:0,distance:11});
 assert(Math.abs(b.position[0]-12)<1e-12);assert(Math.abs(b.position[2]-3)<1e-12);
 assert.deepEqual(state,original);
});
test('lens, distance and pitch are bounded with normalized azimuth and nonfinite fallback',()=>{
 assert.deepEqual(photoSettings({azimuth:540,elevation:200,distance:0,lens:Infinity}),{azimuth:-180,elevation:72,distance:8,lens:52,subject:'ship'});
 assert.equal(orbitInput(PHOTO_DEFAULTS,0,1e4).elevation,72);
});
test('scene framing and coincident or vertical targets retain an orthonormal basis',()=>{
 for(const target of [[12,500,26],[1,45,33],[1,2,33],[NaN,3,2]]){
  const c=photoCamera(state,{...PHOTO_DEFAULTS,azimuth:0,elevation:0,distance:30,subject:'scene'},target);
  for(const k of ['right','up','forward'])assert(Math.abs(Math.hypot(...c[k])-1)<1e-10);
  assert(Math.abs(dot(c.forward,c.right))<1e-10);assert(Math.abs(dot(c.up,c.right))<1e-10);
 }
});
