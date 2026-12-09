import {action,advanceFlight,createState,FIXED_STEP,telemetry} from './sim.mjs';

export const TITANS_RELAY=Object.freeze([0,4,54]);
export const TITANS_LOOKOUT=Object.freeze([0,4,106]);
export const TITANS_COUNTDOWN=23;
export const TITANS_SAFE=82;
const CAPTURE_WINDOW=14;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const sum=(a,b)=>a.map((v,i)=>v+b[i]), mul=(a,f)=>a.map(v=>v*f), sub=(a,b)=>sum(a,mul(b,-1));
const mag=v=>Math.hypot(...v), dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const norm=v=>mul(v,1/(mag(v)||1));
export function titansOrbit(elapsed=0){
 const t=clamp(elapsed/TITANS_COUNTDOWN,0,1);
 const theta=.30+elapsed*.32+t*t*t*11;
 const sep=17*Math.pow(1-t,.72);
 const offset=[sep*Math.cos(theta),.31*sep*Math.sin(theta),sep*Math.sin(theta)];
 return {first:offset,second:mul(offset,-1.32),merged:t>=1,progress:t};
}
function event(s,hint){
 s.titans.hint=hint;s.events.push({time:s.time,text:hint});
 if(s.events.length>16)s.events.shift();
}
function update(s){
 const m=s.titans, elapsed=m.armedAt===null?0:s.time-m.armedAt;
 Object.assign(m,titansOrbit(elapsed));
 m.remaining=Math.max(0,TITANS_COUNTDOWN-elapsed);
 m.after=Math.max(0,elapsed-TITANS_COUNTDOWN);
 s.rescue.position=[...(m.armedAt===null?TITANS_RELAY:TITANS_LOOKOUT)];telemetry(s);
 m.radius=mag(s.position);
 m.angle=m.radius<.01?180:Math.acos(clamp(dot(s.forward,norm(mul(s.position,-1))),-1,1))*180/Math.PI;
 m.canDeploy=s.status==='active'&&m.armedAt===null&&s.rescue.distance<=8&&s.speed<=4;
 m.canObserve=s.status==='active'&&m.armedAt!==null&&m.merged&&m.radius>=TITANS_SAFE&&m.angle<=26&&s.speed<=5;
 s.rescue.canDock=m.canDeploy;s.rescue.inRange=s.rescue.distance<=8;
}
export function createTitans(mode='assisted'){
 const s=createState(mode);
 Object.assign(s,{scenario:'titans',position:[0,4,88],events:[],horizonRadius:0,
  escapeRadius:0,dockingRange:8,dockingSpeed:4,phase:'deploy',rescue:{position:[...TITANS_RELAY],docked:false}});
 s.titans={armedAt:null,startedCapture:false,capture:0,hint:'Approach the instrument mark within 8 units at speed 4 or below. Deploy the timing relay to start the accelerated merger rehearsal.',reason:''};
 update(s);return s;
}
function finish(s,win,reason){
 s.status=win?'won':'failed';s.phase=win?'complete':'failed';s.titans.startedCapture=false;s.titans.reason=reason;
 event(s,reason);update(s);
}
export function stepTitans(s,input={},dt=FIXED_STEP){
 if(s.status!=='active'||!Number.isFinite(dt)||dt<=0)return s;
 s._accumulator+=Math.min(dt,.25);
 while(s._accumulator+1e-10>=FIXED_STEP&&s.status==='active'){
  s._accumulator=Math.max(0,s._accumulator-FIXED_STEP);s.time+=FIXED_STEP;
  const m=s.titans, wasMerged=m.merged;
  const {power}=advanceFlight(s,input,FIXED_STEP,0);
  let d=Infinity;
  const centers=m.merged?[[0,0,0]]:[m.first,m.second];
  for(const p of centers){
   const toward=sub(p,s.position),range=mag(toward);
   d=Math.min(d,range);s.velocity=sum(s.velocity,mul(norm(toward),(m.merged?235:115)*FIXED_STEP/Math.max(8,range)**2));
  }
  update(s);
  const risk=clamp((44-d)/33,0,1);
  s.stress=100*risk;s.heat=clamp(s.heat+(risk*13-3)*FIXED_STEP,0,100);
  if(risk>.06){
   const cost=risk*32*FIXED_STEP/power.absorption,blocked=Math.min(s.shields,cost);
   s.shields-=blocked;s.hull=Math.max(0,s.hull-(cost-blocked));
  }else s.shields=Math.min(100,s.shields+power.recharge*FIXED_STEP);
  if(d<=(m.merged?10:5)||s.hull<=0){finish(s,false,'The ship was lost in the binary gravity well. Stay clear of both inner zones.');continue;}
  if(m.radius>172){finish(s,false,'Receiver range exceeded. You left the rehearsal sector.');continue;}
  if(!wasMerged&&m.merged){
   if(m.radius<TITANS_SAFE){finish(s,false,'The ship was inside the rehearsal exclusion boundary at merger. Deploy and retreat immediately.');continue;}
   s.phase='observe';
   event(s,'Merger detected. Face the remnant, hold speed below 5, and engage the receiver before ringdown fades.');
  }
  if(m.merged&&m.radius<TITANS_SAFE){finish(s,false,'You crossed the exclusion boundary during ringdown.');continue;}
  if(m.startedCapture){
   if(!m.canObserve){m.startedCapture=false;m.capture=0;event(s,'Receiver lost lock. Realign and steady the ship before the signal fades.');}
   else if((m.capture+=FIXED_STEP)>=2.4){m.capture=2.4;finish(s,true,'Merger and ringdown recorded. The binary has become one remnant. This was an accelerated rehearsal, not a numerical relativity prediction.');continue;}
  }
  if(m.merged&&m.after>CAPTURE_WINDOW)finish(s,false,'The ringdown recording window closed before the receiver locked.');
 }
 if(s._accumulator<1e-10)s._accumulator=0;
 return s;
}
export function actionTitans(s,name){
 if(name==='restart'||name==='retry')return Object.assign(s,createTitans(s.mode));
 if(name==='assisted'||name==='newtonian'||name?.startsWith?.('power-'))return action(s,name);
 if(s.status!=='active')return s;
 const m=s.titans;
 if(['beacon','drop-probe','dock'].includes(name)&&m.armedAt===null){
  if(!m.canDeploy)event(s,'Relay deployment needs range 8 or less and speed 4 or less.');
  else {
   m.armedAt=s.time;s.phase='retreat';update(s);
   event(s,'Relay deployed. Retreat beyond radius 82, then look back. The lookout marker is at radius 106.');
  }
 }else if(['beacon','drop-probe','observe','dock'].includes(name)&&m.armedAt!==null){
  if(!m.merged)event(s,'Receiver standing by. Get beyond radius 82 before the merger.');
  else if(!m.canObserve)event(s,'Cannot record: stay outside radius 82, align within 26°, and keep speed at 5 or below.');
  else if(!m.startedCapture){m.startedCapture=true;m.capture=0;event(s,'Receiver locked. Hold bearing and speed through ringdown.');}
 }
 return s;
}
