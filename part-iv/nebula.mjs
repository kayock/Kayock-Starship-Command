import {action,advanceFlight,createState,FIXED_STEP,telemetry} from './sim.mjs';

export const NEBULA_ENTRY=[0,4,85];
export const NEBULA_WRECK=[15,7,39];
export const NEBULA_KNOT=[-12,4,59];
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const mag=v=>Math.hypot(...v);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const bearing=(r,f)=>Math.atan2(r,f)*180/Math.PI;
function record(s,text){
 s.events.push({time:s.time,text});
 if(s.events.length>16)s.events.shift();
}
function phase(s,next,hint){
 s.phase=next;s.nebula.hint=hint;record(s,hint);
}
function update(s){
 telemetry(s);
 const n=s.nebula, d=sub(NEBULA_WRECK,s.position), f=dot(d,s.forward);
 const base=mag(sub(s.position,NEBULA_ENTRY));
 n.interference=clamp(1-mag(sub(s.position,NEBULA_KNOT))/15,0,1)*(.93+.07*Math.cos(s.time*1.75));
 n.azimuth=bearing(dot(d,s.right),f);
 n.elevation=bearing(dot(d,s.up),Math.hypot(f,dot(d,s.right)));
 n.bearingError=Math.acos(clamp(f/Math.max(mag(d),.01),-1,1))*180/Math.PI;
 n.signal=clamp(1-mag(d)/78-n.interference*.54,0,1);
 n.entryRange=base;
 n.scanCooldown=Math.max(0,n.lastScan+1.25-s.time);
 s.rescue.inRange=s.rescue.distance<=5;
 s.rescue.canDock=s.status==='active'&&s.phase==='approach'&&s.rescue.inRange&&s.speed<=3;
}
export function createNebula(mode='assisted'){
 const s=createState(mode);
 Object.assign(s,{scenario:'nebula',horizonRadius:0,escapeRadius:0,dockingRange:5,dockingSpeed:3});
 s.rescue={position:[...NEBULA_WRECK],docked:false};
 s.nebula={acquired:false,lastScan:-1.25,hint:'',reason:''};
 s.events=[];
 phase(s,'search','Aim using the weak bearing. Close in, then pulse the scanner (B) to lock the distress signal. Stay clear of the bright ion knot.');
 update(s);
 return s;
}
function finish(s,win,text){
 s.status=win?'won':'failed';s.nebula.reason=text;
 phase(s,win?'complete':'failed',text);update(s);
}
export function stepNebula(s,input={},dt=FIXED_STEP){
 if(s.status!=='active'||!Number.isFinite(dt)||dt<=0)return s;
 s._accumulator+=Math.min(dt,.25);
 while(s._accumulator+1e-10>=FIXED_STEP&&s.status==='active'){
  s._accumulator=Math.max(0,s._accumulator-FIXED_STEP);
  s.time+=FIXED_STEP;
  const {power}=advanceFlight(s,input||{},FIXED_STEP,0);
  update(s);
  const n=s.nebula, drain=Math.max(0,n.interference-.12)*28*FIXED_STEP;
  if(drain>0){
   const cost=drain/power.absorption;
   const blocked=Math.min(s.shields,cost);
   s.shields-=blocked;s.hull=Math.max(0,s.hull-(cost-blocked));
  }else s.shields=Math.min(100,s.shields+power.recharge*FIXED_STEP);
  if(s.hull<=0)finish(s,false,'The ion knot drained the shields and breached the hull.');
  else if(s.rescue.distance<1.8&&s.speed>7&&!s.rescue.docked)finish(s,false,'Collision with the derelict. Brake before the final approach.');
  else if(n.entryRange>146)finish(s,false,'Contact was lost outside the search grid.');
  else if(s.phase==='return'&&n.entryRange<=7&&s.speed<=4)finish(s,true,'The survivors reached the entry buoy. Rescue logged.');
 }
 if(s._accumulator<1e-10)s._accumulator=0;
 return s;
}
export function actionNebula(s,name){
 if(name==='restart'||name==='retry')return Object.assign(s,createNebula(s.mode));
 if(name==='assisted'||name==='newtonian')return action(s,name);
 if(s.status!=='active')return s;
 const n=s.nebula;
 if(name==='beacon'||name==='drop-probe'||name==='scan'){
  if(s.phase!=='search'||n.scanCooldown>0)return s;
  n.lastScan=s.time;update(s);
  if(s.rescue.distance<=40&&n.bearingError<=30&&n.interference<.48){
   n.acquired=true;phase(s,'approach','Distress signal locked. Approach the derelict and dock within 5 at speed 3 or below.');update(s);
  }else phase(s,'search',n.interference>=.48?'Pulse scattered. Get clear of the ion knot.':n.bearingError>30?'No lock. Bring the weak bearing ahead of the bow.':'Echo too weak. Close on the bearing and try again.');
 }else if(name==='dock'){
  if(!s.rescue.canDock||s.rescue.docked)return s;
  s.rescue.docked=true;
  phase(s,'return','Survivors aboard. Return to the entry buoy, within 7 at speed 4 or below.');update(s);
 }else if(name?.startsWith?.('power-'))return action(s,name);
 return s;
}
