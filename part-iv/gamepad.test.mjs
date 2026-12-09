import test from 'node:test';
import assert from 'node:assert/strict';
import {createGamepadController} from './gamepad.mjs';

function rig(mapping='',id='Saitek P220',profile){
 const p={id,mapping,index:0,connected:true,axes:[0,0,0,0],buttons:Array(12).fill(0)};
 const bucket=new Map(), storage={getItem:k=>bucket.get(k),setItem:(k,v)=>bucket.set(k,v)};
 const getPads=()=>[p];
 const c=createGamepadController({storage,getPads,profile});
 c.poll();
 return {p,c,storage,getPads};
}
test('a raw legacy identity does not inherit Xbox semantics',()=>{
 const {p,c}=rig();
 p.axes[0]=1;p.buttons[0]=1;
 const out=c.poll();
 assert.equal(out.connected,true); assert.equal(out.mapping,'');
 assert.equal(out.id,'Saitek P220');
 assert.equal(out.values.yaw,0);
 assert.equal(out.values.fire,false);
 assert.deepEqual(c.getBindings(),{});
});
test('the standard mappings preserve continuous triggers and button edges per game',()=>{
 const a=rig('standard','Standard USB');
 a.p.axes[0]=.5;a.p.buttons[7]=.64;a.p.buttons[0]=1;
 let x=a.c.poll();
 assert.ok(x.values.yaw>.4 && x.values.yaw<.42);
 assert.equal(x.values.throttle,.64); assert.equal(x.pressed.dock,true);
 assert.equal(a.c.poll().pressed.dock,false);
 const b=rig('standard','Standard USB','legacy-flight');
 b.p.buttons[0]=1;b.p.buttons[2]=1;b.p.buttons[11]=1;
 x=b.c.poll();assert.equal(x.pressed.fire,true);assert.equal(x.pressed.torpedo,true);
 assert.equal(x.pressed.target,true);assert.equal(x.values.dock,false);
});
test('calibrated raw axes can capture independent signs and persist per device',async()=>{
 const {p,c,storage,getPads}=rig();
 p.axes[0]=.12;
 c.poll();assert.equal(c.calibrate(),true);
 const left=c.capture('yawLeft');
 p.axes[0]=-1;
 assert.equal(c.poll().values.yaw,0);
 assert.deepEqual(await left,{type:'axis',index:0,direction:-1});
 assert.equal(c.poll().values.yaw,0); // capture release gate
 p.axes[0]=.12;c.poll();
 const right=c.capture('yawRight');
 p.axes[0]=1;c.poll();
 assert.deepEqual(await right,{type:'axis',index:0,direction:1});
 p.axes[0]=.12;c.poll();
 const reloaded=createGamepadController({getPads,storage,profile:'legacy-flight'});
 reloaded.poll();
 assert.deepEqual(reloaded.getCalibration().axes,[.12,0,0,0]);
 p.axes[0]=-1;assert.equal(reloaded.poll().values.yaw,-1);
 p.axes[0]=1;assert.equal(reloaded.poll().values.yaw,1);
 p.id='Another raw gamepad';assert.equal(reloaded.poll().values.yaw,0);
});
test('axis switch calibrated at -1 drives a snapped positive throttle; release clears it',async()=>{
 const {p,c}=rig();
 p.axes[2]=-1;c.poll();assert.equal(c.calibrate(),true);
 const capture=c.capture('throttleUp');
 p.axes[2]=1;c.poll();assert.deepEqual(await capture,{type:'axis',index:2,direction:1});
 assert.equal(c.poll().values.throttle,0);
 p.axes[2]=-1;c.poll();p.axes[2]=1;
 assert.equal(c.poll().values.throttle,1);
 p.axes[2]=-1;assert.equal(c.poll().values.throttle,0);
});
test('inverted button switch and a separate digital throttle-down binding operate',async()=>{
 const {p,c}=rig();
 p.buttons[3]=1;c.poll();c.calibrate();
 const cap=c.capture('throttleUp');
 p.buttons[3]=0;c.poll();
 assert.deepEqual(await cap,{type:'button',index:3,direction:-1});
 p.buttons[3]=1;c.poll();
 assert.equal(c.bind('throttleDown',{type:'button',index:8}),true);
 p.buttons[8]=1;assert.equal(c.poll().values.throttle,-1);
 p.buttons[8]=0;p.buttons[3]=0;assert.equal(c.poll().values.throttle,1);
});
test('held input must release after reconnect and no old values leak',()=>{
 const {p,c}=rig();
 c.bind('fire',{type:'button',index:0});
 c.bind('throttleUp',{type:'button',index:3});
 p.buttons[0]=1;p.buttons[3]=1;
 assert.equal(c.poll().pressed.fire,true);
 p.connected=false;
 let x=c.poll(); assert.equal(x.connected,false);assert.equal(x.values.fire,false);assert.equal(x.values.throttle,0);
 p.connected=true;
 x=c.poll();assert.equal(x.connected,true);assert.equal(x.values.fire,false);assert.equal(x.values.throttle,0);
 p.buttons[0]=0;p.buttons[3]=0;c.poll();
 p.buttons[0]=1;p.buttons[3]=1;
 assert.equal(c.poll().pressed.fire,true);
 assert.equal(c.peek().values.throttle,1);
});
test('capture ignores held buttons until release, then suppresses capture-time controls',async()=>{
 const {p,c}=rig('standard');
 p.buttons[0]=1;c.poll();
 const cap=c.capture('launch');
 assert.equal(c.isCapturing(),true);
 p.axes[0]=.2;
 assert.equal(c.poll().values.yaw,0);
 p.buttons[0]=0;c.poll();
 p.buttons[0]=1;
 assert.equal(c.poll().pressed.launch,false);
 assert.deepEqual(await cap,{type:'button',index:0});assert.equal(c.isCapturing(),false);
 assert.equal(c.poll().pressed.launch,false);
 p.buttons[0]=0;c.poll();p.buttons[0]=1;
 assert.equal(c.poll().pressed.launch,true);
});
test('clear overrides standard fallback, resets calibrations, and cancellation settles',async()=>{
 const {c,p}=rig('standard');
 assert.equal(c.clear('dock'),true);
 p.buttons[0]=1;
 assert.equal(c.poll().values.dock,false);
 assert.equal(c.reset(),true);
 p.buttons[0]=0;c.poll();p.buttons[0]=1;
 assert.equal(c.poll().pressed.dock,true);
 const first=c.capture('warp');c.cancel();assert.equal(await first,null);
 assert.equal(await c.capture('warp',1),null);
 const ending=c.capture('warp');p.connected=false;c.poll();
 assert.equal(await ending,null);
});
test('exposure of bindings cannot mutate the internal profile',()=>{
 const {c}=rig('standard');
 c.getBindings().dock.index=9;
 assert.equal(c.getBindings().dock.index,0);
 assert.equal(c.bind('dock',{type:'axis',index:-1,direction:1}),false);
});

test('measured Windows P220 axis 6 boots safe, then runs from +1 idle to −1 full thrust',()=>{
 const {p,c,storage,getPads}=rig('', 'P220 (Vendor: 06a3 Product: 0107)');
 p.axes=[0,0,0,0,0,0,-1]; p.buttons=Array(8).fill(0);
 assert.equal(c.poll().values.throttle,0,'do not accelerate on first connection at full');
 assert.deepEqual(c.getBindings(),{throttleUp:{type:'axis',index:6,direction:-1}});
 assert.equal(c.poll().p220Captured,true);
 p.axes[6]=1;assert.equal(c.poll().values.throttle,0);
 p.axes[6]=-1;assert.equal(c.poll().values.throttle,1);
 p.axes[6]=1;c.poll();p.buttons[0]=1;assert.equal(c.poll().pressed.fire,false,'no guessed button mapping');
 c.clear('throttleUp');p.axes[6]=-1;assert.equal(c.poll().values.throttle,0);
 const reload=createGamepadController({storage,getPads,profile:'legacy-flight'});
 assert.equal(reload.poll().values.throttle,0,'a deliberate clear survives reload and applies to both games');
 assert.equal(reload.reset(),true);
 assert.equal(reload.poll().values.throttle,0,'reset while held is also gated');
 p.axes[6]=1;reload.poll();p.axes[6]=-1;assert.equal(reload.poll().values.throttle,1);
});
