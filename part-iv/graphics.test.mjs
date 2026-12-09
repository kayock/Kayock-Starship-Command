import test from 'node:test';
import assert from 'node:assert/strict';
import {GRAPHICS,renderBudget,renderSize,frameStats,performanceAdvice} from './graphics.mjs';
test('all presets spend progressively more pixels while Low is constrained to 30 draws a second',()=>{
 const sizes=Object.keys(GRAPHICS).map(x=>renderSize(1016,583,renderBudget(x,{fps:60})));
 assert.equal(renderBudget('low',{fps:60}).fps,30);assert.equal(renderBudget('cinematic',{fps:24}).fps,24);
 assert(sizes.every((s,i)=>!i||s[0]>sizes[i-1][0]&&s[1]>sizes[i-1][1]));
});
test('scale and rendering limits are real constraints, visual switches do not change scene capacity',()=>{
 const p=renderBudget('high',{scale:.6,lensing:false,particles:false});
 assert.equal(p.stars,0);assert.equal(p.lensing,false);assert.equal(p.bodies,13);
 assert.deepEqual(renderSize(1024,512,p),[546,273]);
 assert(renderSize(1e4,1e4,p,[80,90])[0]<=80);
});
test('recommendation uses measured draw cadence and within-scene confidence without overpromising',()=>{
 assert.match(performanceAdvice('low',null,30,true),/Not enough/);
 assert.match(performanceAdvice('cinematic',frameStats(Array(120).fill(43)),60,true),/Try High/);
 assert.match(performanceAdvice('high',frameStats(Array(120).fill(17)),60,true),/keeping up/);
 assert.match(performanceAdvice('high',null,60,false),/Simplified renderer/);
 assert.equal(frameStats([0]),null);
});
