import test from 'node:test';
import assert from 'node:assert/strict';
import {createShipView} from '../ship-view.mjs';
function fake(){
  const calls={clear:0,points:0,fill:0,gradient:0};
  const check=(...ns)=>{assert(ns.every(Number.isFinite));calls.points++;};
  const ctx={clearRect(){calls.clear++;},beginPath(){},moveTo:check,lineTo:check,closePath(){},
    stroke(){},fill(){calls.fill++;},fillRect:check,
    createRadialGradient(...ns){check(...ns);calls.gradient++;return {addColorStop(){}};}};
  const canvas={width:1,height:1,getBoundingClientRect:()=>({width:900,height:500}),getContext:()=>ctx};
  return {canvas,calls};
}
const state={position:[0,0,0],right:[1,0,0],up:[0,1,0],forward:[0,0,1],hull:100};
const camera={position:[0,3,-18],right:[1,0,0],up:[0,.986,.164],forward:[0,-.164,.986],fovY:1};
test('chase projects the solid hull, trim and rear engines; cockpit clears only',()=>{
  const {canvas,calls}=fake(),view=createShipView(canvas);
  view.draw({camera,state,view:'chase'});
  assert(canvas.width>=900&&canvas.height>=500);
  assert(calls.fill>300);
  assert(calls.points>calls.fill);
  assert.equal(calls.gradient,4);
  const old={...calls};
  view.draw({camera,state,view:'cockpit'});
  assert.deepEqual(calls,{...old,clear:old.clear+1});
  view.dispose();
});
test('front tactical view covers near plane and hides rear engine flares',()=>{
  const {canvas,calls}=fake(),view=createShipView(canvas);
  view.draw({camera:{...camera,position:[0,.5,2],forward:[0,0,-1],up:[0,1,0],right:[-1,0,0]},state,view:'tactical',quality:'low'});
  assert(calls.fill>0);
  assert(calls.gradient<=2);
});
test('each world contact draws solid geometry; changing kind is not only an icon change',()=>{
 const counts={};
 for(const kind of ['research','station','freighter','derelict']){
  const {canvas,calls}=fake(),view=createShipView(canvas);
  assert(view.draw({camera,state:{...state,modelKind:kind,modelScale:.9},view:'external',quality:'low'}));
  assert(calls.fill>12);
  counts[kind]=calls.fill;
 }
 assert.equal(new Set(Object.values(counts)).size,4);
});
