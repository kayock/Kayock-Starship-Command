// Raw browser gamepads are deliberately unbound until the pilot maps them.
const PAIRS={
  yaw:['yawRight','yawLeft'],pitch:['pitchUp','pitchDown'],
  roll:['rollRight','rollLeft'],throttle:['throttleUp','throttleDown'],
  strafe:['strafeRight','strafeLeft'],lift:['liftUp','liftDown'],
};
const DIGITAL=['brake','dock','beacon','launch','restart','dropProbe','fire','torpedo',
  'target','shield','camera','warp','pause','throttleToggle'];
export const GAMEPAD_ACTIONS=Object.freeze([...Object.values(PAIRS).flat(),...DIGITAL]);
const valid=new Set(GAMEPAD_ACTIONS);
const axis=(index,direction)=>({type:'axis',index,direction});
const button=index=>({type:'button',index});
const SHARED={
  yawRight:axis(0,1),yawLeft:axis(0,-1),pitchUp:axis(1,-1),pitchDown:axis(1,1),
  strafeRight:axis(2,1),strafeLeft:axis(2,-1),liftUp:axis(3,-1),liftDown:axis(3,1),
  throttleUp:button(7),throttleDown:button(6),rollRight:button(5),rollLeft:button(4),
  brake:button(1),camera:button(3),pause:button(9),
};
const LEGACY={fire:button(0),torpedo:button(2),shield:button(10),target:button(11)};
const PART_IV={dock:button(0),dropProbe:button(2)};
const PREFIX='kayock.flight.gamepad.v1.';
// Windows browser capture on the actual P220 06a3:0107: seven raw axes,
// eight buttons. Axis 6 idle +1, driven end −1; no other axes were inferred.
const p220=(d)=>d?.mapping===''&&d.axes.length===7&&d.buttons.length===8&&/\bP220\b/i.test(d.id)&&/\bVendor:\s*06a3\b/i.test(d.id)&&/\bProduct:\s*0107\b/i.test(d.id);
const P220={throttleUp:axis(6,-1)};
const DEADZONE=.15, AXIS_CAPTURE=.6, AXIS_RELEASE=.19;
const bounded=(value,limit=1)=>Number.isFinite(value)?Math.min(limit,Math.max(-limit,value)):0;
const unit=value=>Math.max(0,bounded(value));
const clones=objects=>Object.fromEntries(Object.entries(objects).map(([k,v])=>[k,v?{...v}:null]));
function validBinding(v) {
  if(!v || !Number.isInteger(v.index)||v.index<0||v.index>=256)return null;
  if(v.type==='axis'&&(v.direction===1||v.direction===-1))return axis(v.index,v.direction);
  if(v.type==='button'&&(v.direction===undefined||v.direction===1||v.direction===-1)) {
    return v.direction===-1?{...button(v.index),direction:-1}:button(v.index);
  }
  return null;
}
function snapshot(pad) {
  const axes=Array.from(pad.axes||[],v=>bounded(v));
  const buttons=Array.from(pad.buttons||[],v=>{
    if(typeof v==='number')return unit(v);
    return v?.pressed && !(v.value>0)?1:unit(v?.value);
  });
  return {connected:true,id:String(pad.id||'Unknown gamepad'),mapping:pad.mapping==='standard'?'standard':'',
    index:Number.isInteger(pad.index)?pad.index:0,axes,buttons};
}
const empty=()=>({connected:false,id:null,mapping:'',index:null,axes:[],buttons:[],
  values:{...Object.fromEntries(Object.keys(PAIRS).map(k=>[k,0])),
    ...Object.fromEntries(Object.values(PAIRS).flat().map(k=>[k,0])),
    ...Object.fromEntries(DIGITAL.map(k=>[k,false]))},
  pressed:Object.fromEntries(GAMEPAD_ACTIONS.map(k=>[k,false])),
});
const deviceKey=s=>JSON.stringify([s.id,s.mapping,s.axes.length,s.buttons.length]);
const identity=s=>JSON.stringify([deviceKey(s),s.index]);
function neutralAxisDisplacement(value,center,direction) {
  return unit(direction*(value-center)/Math.max(.01,1-direction*center));
}
export function createGamepadController({storage,getPads,profile='part-iv'}={}) {
  if(storage===undefined) { try { storage=globalThis.localStorage; } catch {} }
  if(!getPads)getPads=()=>globalThis.navigator?.getGamepads?.()||[];
  let device=null, current=empty(), data=null, request=null;
  let lastSignals={}, inhibited=new Set();
  const memory=new Map();
  function load(key) {
    if(memory.has(key))return memory.get(key);
    let saved;
    try{saved=JSON.parse(storage?.getItem(PREFIX+key)||'null');}catch{}
    const item={bindings:{},axes:[],buttons:[]};
    if(saved&&typeof saved==='object') {
      for(const [k,v] of Object.entries(saved.bindings||{})) {
        if(valid.has(k)&&(v===null||validBinding(v)))item.bindings[k]=validBinding(v);
      }
      if(Array.isArray(saved.axes))item.axes=saved.axes.slice(0,256).map(v=>v===null?null:bounded(v));
      if(Array.isArray(saved.buttons))item.buttons=saved.buttons.slice(0,256).map(v=>v===null?null:unit(v));
    }
    memory.set(key,item);
    return item;
  }
  function save() {
    if(!device||!data)return;
    try{ storage?.setItem(PREFIX+deviceKey(device),JSON.stringify(data)); }catch{}
  }
  function definitions() {
    if(device?.mapping==='standard')return {...SHARED,...(profile==='legacy-flight'?LEGACY:PART_IV),...data.bindings};
    return p220(device)?{...P220,...data.bindings}:data?.bindings||{};
  }
  function defaultCenter(raw,i,otherwise=0){return p220(raw)&&i===6?1:otherwise;}
  function measure(raw,b) {
    if(!b)return 0;
    if(b.type==='button'){
      const v=raw.buttons[b.index];
      if(v===undefined)return 0;
      return b.direction===-1?1-v:v;
    }
    const v=raw.axes[b.index];
    if(v===undefined)return 0;
    const d=neutralAxisDisplacement(v,data.axes[b.index]??defaultCenter(raw,b.index),b.direction);
    return Math.max(0,(d-DEADZONE)/(1-DEADZONE));
  }
  function settle(value=null) {
    if(!request)return;
    const {resolve,timer}=request;
    request=null;
    clearTimeout(timer);
    resolve(value);
  }
  function suppressHeld(raw) {
    for(const [k,b] of Object.entries(definitions()))if(measure(raw,b)>0.08)inhibited.add(k);
  }
  function checkCapture(raw) {
    const c=request;
    // Existing calibration, or a baseline captured while the user has the raw controller at rest.
    for(let i=0;i<raw.buttons.length;i++){
      const center=c.buttons[i]??0;
      const v=raw.buttons[i];
      if(Math.abs(v-center)<.25)c.readyButtons[i]=true;
      if(c.readyButtons[i]&&Math.abs(v-center)>.6){
        const b=v<center?{...button(i),direction:-1}:button(i);
        bind(c.action,b); settle(b);return;
      }
    }
    for(let i=0;i<raw.axes.length;i++){
      const center=c.axes[i]??0;
      const disp=raw.axes[i]-center;
      const direction=disp<0?-1:1;
      const normalized=neutralAxisDisplacement(raw.axes[i],center,direction);
      if(normalized<AXIS_RELEASE)c.readyAxes[i]=true;
      if(c.readyAxes[i]&&normalized>AXIS_CAPTURE&&Math.abs(disp)>.14){
        data.axes[i]=center;
        const b=axis(i,direction);
        bind(c.action,b); settle(b);return;
      }
    }
  }
  function poll() {
    let pads=[];
    try { pads=Array.from(getPads()||[]).filter(p=>p?.connected); } catch {}
    const raw=pads.map(snapshot);
    const next=(device&&raw.find(x=>identity(x)===identity(device)))||raw[0];
    if(!next) {
      device=null;data=null;lastSignals={};inhibited.clear();settle();
      return current=empty();
    }
    if(!device||identity(device)!==identity(next)){
      settle();
      device=next;data=load(deviceKey(next));lastSignals={};inhibited.clear();
      suppressHeld(next);
    } else device=next;
    const out={...empty(),...next,p220Captured:p220(next)};
    if(request) {
      checkCapture(next);
      suppressHeld(next);
      lastSignals={};
      return current=out;
    }
    const bindings=definitions();
    for(const key of GAMEPAD_ACTIONS){
      const b=bindings[key];
      let amount=measure(next,b);
      if(inhibited.has(key)){
        if(amount<=.08)inhibited.delete(key);
        amount=0;
      }
      const active=amount>.5;
      out.values[key]=DIGITAL.includes(key)?active:amount;
      out.pressed[key]=active&&!lastSignals[key];
      lastSignals[key]=active;
    }
    for(const [k,[plus,minus]] of Object.entries(PAIRS))out.values[k]=out.values[plus]-out.values[minus];
    return current=out;
  }
  function bind(name,binding) {
    if(!device||!valid.has(name))return false;
    const b=validBinding(binding);
    if(binding!==null && !b)return false;
    data.bindings[name]=b;
    lastSignals[name]=false;
    if(measure(device,b)>.08)inhibited.add(name);
    else inhibited.delete(name);
    save();
    return true;
  }
  function capture(name,timeout=10000) {
    settle();
    if(!device||!valid.has(name))return Promise.resolve(null);
    const baseAxes=device.axes.map((v,i)=>data.axes[i]??defaultCenter(device,i,device.mapping==='standard'?0:v));
    const baseButtons=device.buttons.map((_,i)=>data.buttons[i]??0);
    return new Promise(resolve=>{
      const timer=setTimeout(()=>settle(),Number.isFinite(timeout)?Math.max(0,timeout):10000);
      request={action:name,resolve,timer,axes:baseAxes,buttons:baseButtons,
        readyAxes:device.axes.map((v,i)=>neutralAxisDisplacement(v,baseAxes[i],v<baseAxes[i]?-1:1)<AXIS_RELEASE),
        readyButtons:device.buttons.map((v,i)=>Math.abs(v-baseButtons[i])<.25)};
    });
  }
  function calibrate() {
    if(!device)return false;
    settle();
    data.axes=device.axes.map((v,i)=>p220(device)&&i===6&&data.bindings.throttleUp===undefined?1:v);
    // Analog triggers and partially held buttons should be set to rest before calibration.
    data.buttons=device.buttons.map(v=>v>.5?1:0);
    lastSignals={};inhibited.clear();
    suppressHeld(device);
    save();
    return true;
  }
  function reset() {
    settle();
    if(!device)return false;
    data.bindings={};data.axes=[];data.buttons=[];
    lastSignals={};inhibited.clear();
    suppressHeld(device);
    save();
    return true;
  }
  return {poll,peek:()=>current,capture,cancel:()=>settle(),isCapturing:()=>!!request,bind,
    clear:name=>bind(name,null),reset,calibrate,getBindings:()=>clones(definitions()),
    getCalibration:()=>({axes:[...data?.axes||[]],buttons:[...data?.buttons||[]]}),
  };
}
