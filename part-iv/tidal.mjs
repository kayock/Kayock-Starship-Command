import {action,advanceFlight,createState,FIXED_STEP,telemetry} from './sim.mjs';

export const TIDAL_MARK=Object.freeze([0,7,63]);
export const TIDAL_LOOKOUT=Object.freeze([-27,14,76]);
export const TIDAL_PERICENTER=14;
export const TIDAL_WINDOW=38;
const INNER=12,SAFE=55,SAMPLE=2.7;
const cap=(v,a,b)=>Math.max(a,Math.min(b,v));
const add=(a,b)=>a.map((v,i)=>v+b[i]),scale=(v,f)=>v.map(x=>x*f),sub=(a,b)=>add(a,scale(b,-1));
const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0),mag=v=>Math.hypot(...v),norm=v=>scale(v,1/(mag(v)||1));
const mix=(a,b,f)=>add(scale(a,1-f),scale(b,f));
export function tidalPath(t){
 // A keyed parabolic flyby; the clock, disruption threshold, and mass return are illustrative.
 const v=cap((t-TIDAL_PERICENTER)*.085,-1.20,1.5);
 const star=[23*(1-v*v),.25+3*v,46*v];
 const distance=mag(star);
 return {star,distance,stretch:1+3.4*cap((42-distance)/19,0,1)**1.65};
}
export function tidalPicture(elapsed){
 const t=cap(elapsed,0,TIDAL_WINDOW),p=tidalPath(t),after=Math.max(0,t-TIDAL_PERICENTER),take=cap(after/13,0,1);
 const ribbon=Array.from({length:8},(_,i)=>{
  const f=i/7;
  const rad=22+15*f,ang=.10+after*.20+f*2.8;
  const orbit=[rad*Math.cos(ang),5*Math.sin(ang),rad*Math.sin(ang)];
  return mix(tidalPath(t-f*4.8).star,orbit,take*(1-.33*f));
 });
 // The outbound and returning streams share a start but follow different envelopes.
 const fork=ribbon[0],free=[3-after*2.8,1.7+after*.56,21+after*3.4];
 return {...p,ribbon,fork,free,after,brightness:cap(after/6,0,1)*Math.exp(-Math.max(0,after-9)*.06)};
}
const segment=(p,a,b)=>{
 const d=sub(b,a),amount=cap(dot(sub(p,a),d)/(dot(d,d)||1),0,1);
 return mag(sub(p,add(a,scale(d,amount))));
};
export function tidalEnvironment(position,elapsed){
 const p=tidalPicture(elapsed),radius=mag(position);
 const stream=p.after>0?segment(position,p.fork,p.free):100;
 const streamRisk=p.after>0?cap((9-stream)/8,0,1)*cap(p.after/4,0,1):0;
 const radiation=cap((56-radius)/43,0,1)*(.10+.68*p.brightness)+.49*streamRisk;
 return {radius,stream,radiation:cap(radiation,0,1)};
}
function refresh(s){
 const q=s.tidal,elapsed=q.armedAt===null?0:s.time-q.armedAt;
 q.elapsed=elapsed;
 // Only compute transit geometry once per simulation tick.
 const env=tidalEnvironment(s.position,elapsed);Object.assign(q,env);
 s.rescue.position=[...(q.armedAt===null?TIDAL_MARK:TIDAL_LOOKOUT)];telemetry(s);
 q.bearing=dot(s.forward,norm(scale(s.position,-1)));
 q.canArm=s.status==='active'&&q.armedAt===null&&s.rescue.distance<=7&&s.speed<=4;
 q.canRecord=s.status==='active'&&q.armedAt!==null&&elapsed>=TIDAL_PERICENTER+1.5&&q.radius>=SAFE&&q.radiation<.14&&
  s.rescue.distance<=14&&q.bearing>=.86&&s.speed<=5;
 s.rescue.canDock=q.canArm||q.canRecord;
}
function note(s,line){
 s.tidal.hint=line;s.events.push({time:s.time,text:line});
 if(s.events.length>16)s.events.shift();
}
export function createTidal(mode='assisted'){
 const s=createState(mode);
 Object.assign(s,{scenario:'tidal',horizonRadius:INNER,escapeRadius:0,dockingRange:7,dockingSpeed:4,position:[0,7,99],
   events:[],phase:'baseline',rescue:{position:[...TIDAL_MARK],docked:false}});
 s.tidal={armedAt:null,recording:false,capture:0,reason:'',hint:'Fly to the reference mark, within 7 units and speed 4 or below. Take the before image and start the accelerated flyby.'};
 refresh(s);return s;
}
function finish(s,win,reason){
 s.status=win?'won':'failed';s.phase=win?'complete':'failed';
 s.rescue.docked=win;s.tidal.recording=false;s.tidal.reason=reason;
 note(s,reason);refresh(s);
}
export function stepTidal(s,input={},dt=FIXED_STEP){
 if(s.status!=='active'||!Number.isFinite(dt)||dt<=0)return s;
 s._accumulator+=Math.min(dt,.25);
 while(s._accumulator+1e-10>=FIXED_STEP&&s.status==='active'){
  s._accumulator=Math.max(0,s._accumulator-FIXED_STEP);s.time+=FIXED_STEP;
  const q=s.tidal,was=q.elapsed,{power}=advanceFlight(s,input,FIXED_STEP,0);
  const r=mag(s.position);
  s.velocity=add(s.velocity,scale(norm(s.position),-256*FIXED_STEP/Math.max(INNER,r)**2));
  refresh(s);
  const tidal=cap((45-r)/33,0,1);
  s.stress=100*tidal;s.heat=cap(s.heat+(q.radiation*21-2.6)*FIXED_STEP,0,100);
  const cost=(q.radiation*48+tidal*26)*FIXED_STEP/power.absorption,blocked=Math.min(s.shields,cost);
  s.shields-=blocked;
  if(cost<.03)s.shields=Math.min(100,s.shields+power.recharge*FIXED_STEP);
  s.hull=Math.max(0,s.hull-(cost-blocked)-(s.heat>=95?12*FIXED_STEP:0));
  if(r<=INNER||s.hull<=0){finish(s,false,'The ship was lost to the disruption zone. Keep clear of the black hole and the brightest debris.');continue;}
  if(r>166){finish(s,false,'The survey ship went beyond the charted sector.');continue;}
  if(q.armedAt===null)continue;
  if(was<TIDAL_PERICENTER&&q.elapsed>=TIDAL_PERICENTER){s.phase='observe';note(s,'The star is breaking up. From the lookout, face the black hole and record as debris starts returning.');}
  if(q.elapsed>TIDAL_WINDOW){finish(s,false,'The projected fallback window closed before the aftermath was recorded.');continue;}
  if(q.recording){
   if(!q.canRecord){q.recording=false;q.capture=0;note(s,'After-image lost. Return within 14 of the lookout, face the hole, and slow to 5 or less.');}
   else if((q.capture+=FIXED_STEP)>=SAMPLE){q.capture=SAMPLE;finish(s,true,'Before and after data recorded. One part of the illustrative stream escaped while returning debris fed the disk.');}
  }
 }
 if(s._accumulator<1e-10)s._accumulator=0;
 return s;
}
export function actionTidal(s,name){
 if(name==='retry'||name==='restart')return Object.assign(s,createTidal(s.mode));
 if(name==='assisted'||name==='newtonian'||name?.startsWith?.('power-'))return action(s,name);
 if(s.status!=='active'||!['dock','beacon','drop-probe'].includes(name))return s;
 const q=s.tidal;refresh(s);
 if(q.armedAt===null){
  if(!q.canArm)note(s,'Reference image needs range 7 or less and speed 4 or less.');
  else{q.armedAt=s.time;s.phase='transit';refresh(s);note(s,'Before image recorded. Move out to the lookout and keep the hole in view. Pericenter in 14 seconds.');}
 }else if(!q.canRecord)note(s,q.elapsed<TIDAL_PERICENTER+1.5?'Wait for the stream to form. Reach the lookout and keep facing the hole.':'Align at the lookout and slow down. Receiver needs safe radiation and a steady bearing.');
 else if(!q.recording){q.recording=true;q.capture=0;note(s,'After-image recording. Hold position and keep the hole on the nose.');}
 return s;
}
export function validTidalSave(s){
 const q=s.tidal,r=s.rescue,close=(a,b)=>typeof a==='number'&&Math.abs(a-b)<1e-5;
 if(!q||!r||s.horizonRadius!==INNER||s.escapeRadius!==0||s.dockingRange!==7||s.dockingSpeed!==4||s.beacons.length||
    !(q.armedAt===null||Number.isFinite(q.armedAt)&&q.armedAt>=0&&q.armedAt<=s.time)||
    !['canArm','canRecord','recording'].every(k=>typeof q[k]==='boolean')||
    !Number.isFinite(q.capture)||q.capture<0||q.capture>SAMPLE||
    typeof q.reason!=='string'||q.reason.length>500||typeof q.hint!=='string'||!q.hint||q.hint.length>500)return false;
 const elapsed=q.armedAt===null?0:s.time-q.armedAt,env=tidalEnvironment(s.position,elapsed);
 const mark=q.armedAt===null?TIDAL_MARK:TIDAL_LOOKOUT,range=mag(sub(s.position,mark)),bearing=dot(s.forward,norm(scale(s.position,-1)));
 const arm=s.status==='active'&&q.armedAt===null&&range<=7&&s.speed<=4;
 const rec=s.status==='active'&&q.armedAt!==null&&elapsed>=TIDAL_PERICENTER+1.5&&env.radius>=SAFE&&env.radiation<.14&&range<=14&&bearing>=.86&&s.speed<=5;
 if(!r.position.every((n,i)=>close(n,mark[i]))||!close(q.elapsed,elapsed)||!close(q.bearing,bearing)||
    !Object.keys(env).every(k=>close(q[k],env[k]))||q.canArm!==arm||q.canRecord!==rec||r.canDock!==(arm||rec)||
    q.recording&&!rec)return false;
 if(s.status==='active')return !q.reason&&!r.docked&&q.capture<SAMPLE&&(q.recording||q.capture===0)&&elapsed<=TIDAL_WINDOW&&
   s.phase===(q.armedAt===null?'baseline':elapsed<TIDAL_PERICENTER?'transit':'observe');
 return !!q.reason&&!q.recording&&(s.status==='won'?q.capture===SAMPLE&&elapsed>=TIDAL_PERICENTER+1.5&&r.docked&&s.phase==='complete':!r.docked&&s.phase==='failed');
}
