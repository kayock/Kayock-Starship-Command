import {action,advanceFlight,createState,FIXED_STEP,telemetry} from './sim.mjs';

export const PULSAR_PERIOD=3.2;
export const PULSAR_CORE=14;
export const PULSAR_SITES=Object.freeze([[0,2,45],[-37,1,28],[-53,3,71]].map(v=>Object.freeze(v)));
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const scale=(v,n)=>v.map(x=>x*n);
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
const length=v=>Math.hypot(...v);
const norm=v=>scale(v,1/(length(v)||1));
export function pulsarAxis(t){
 const angle=.43+Math.PI*2*(t%PULSAR_PERIOD)/PULSAR_PERIOD;
 return [Math.cos(angle)*.995,.0998749218,Math.sin(angle)*.995];
}
export function pulsarField(position,t){
 const radius=length(position),axis=pulsarAxis(t),aim=dot(norm(position),axis);
 // The opposite pole is deliberately weaker and below the science receiver's threshold.
 const intensity=Math.pow(Math.abs(aim),92)*(aim>=0?1:.52);
 const risk=clamp((37-radius)/21,0,1);
 return {radius,axis,intensity,flux:risk*(.13+.87*intensity)};
}
function measure(s){
 const q=s.pulsar;
 Object.assign(q,pulsarField(s.position,s.time));
 s.rescue.position=[...PULSAR_SITES[q.site]];telemetry(s);
 q.range=s.rescue.distance;
 q.bearing=dot(norm(scale(s.position,-1)),s.forward);
 q.canSample=s.status==='active'&&q.site<2&&q.range<=5&&q.bearing>=.89&&s.speed<=3.5;
 q.canUpload=s.status==='active'&&q.site===2&&q.range<=6&&s.speed<=4;
 s.rescue.inRange=q.range<=(q.site===2?6:5);s.rescue.canDock=q.canUpload;
}
function event(s,text){
 const q=s.pulsar;q.hint=text;s.events.push({time:s.time,text});
 if(s.events.length>16)s.events.shift();
}
const resetCapture=q=>{q.recording=false;q.lastHigh=false;q.pulses=[];};
export function createPulsar(mode='assisted'){
 const s=createState(mode);
 Object.assign(s,{scenario:'pulsar',position:[0,2,72],phase:'survey',events:[],horizonRadius:0,escapeRadius:0,
  dockingRange:6,dockingSpeed:4,rescue:{position:[...PULSAR_SITES[0]],docked:false}});
 s.pulsar={site:0,recording:false,lastHigh:false,pulses:[],samples:[],exposure:0,reason:'',
  hint:'Fly to Baseline A. Within 5 units at speed 3.5 or less, face the pulsar and start the receiver. Stay outside radius 37 for low radiation.'};
 measure(s);return s;
}
function finish(s,won,text){
 s.status=won?'won':'failed';s.phase=won?'complete':'failed';
 resetCapture(s.pulsar);s.pulsar.reason=text;s.rescue.docked=won;
 event(s,text);measure(s);
}
export function stepPulsar(s,input={},dt=FIXED_STEP){
 if(s.status!=='active'||!Number.isFinite(dt)||dt<=0)return s;
 s._accumulator+=Math.min(dt,.25);
 while(s._accumulator+1e-10>=FIXED_STEP&&s.status==='active'){
  s._accumulator=Math.max(0,s._accumulator-FIXED_STEP);s.time+=FIXED_STEP;
  const q=s.pulsar,{power}=advanceFlight(s,input,FIXED_STEP,0);
  const r=length(s.position);
  s.velocity=add(s.velocity,scale(norm(s.position),-168*FIXED_STEP/Math.max(PULSAR_CORE,r)**2));
  measure(s);
  q.exposure=clamp(q.exposure+q.flux*FIXED_STEP*22,0,100);
  s.stress=100*clamp((33-r)/19,0,1);
  s.heat=clamp(s.heat+(q.flux*31-2.8)*FIXED_STEP,0,100);
  const drain=q.flux*52*FIXED_STEP/power.absorption;
  const blocked=Math.min(s.shields,drain);s.shields-=blocked;
  if(q.flux<.02)s.shields=Math.min(100,s.shields+power.recharge*FIXED_STEP);
  s.hull=Math.max(0,s.hull-(drain-blocked)*1.3-(s.heat>=95?16*FIXED_STEP:0));
  if(r<=PULSAR_CORE){finish(s,false,'The ship crossed the pulsar exclusion radius. Approach the baselines without flying through the gravity well.');continue;}
  if(s.hull<=0){finish(s,false,'Radiation and heat overwhelmed the hull. Stay on the marked baselines outside the inner zone.');continue;}
  if(r>=155){finish(s,false,'The telemetry relay lost the ship beyond the survey sector.');continue;}
  if(!q.recording)continue;
  if(!q.canSample){resetCapture(q);event(s,'Receiver lost lock. Restore position, bearing and speed, then start the sample again.');continue;}
  const high=q.intensity>=.63;
  if(high&&!q.lastHigh&&(!q.pulses.length||s.time-q.pulses.at(-1)>=2.55)){
   q.pulses.push(s.time);
   if(q.pulses.length===3){
    q.samples.push((q.pulses[2]-q.pulses[0])/2);
    q.site++;s.phase=q.site===2?'return':'survey';resetCapture(q);measure(s);
    event(s,q.site===1?'Baseline A logged. Fly to Baseline B and measure the same lighthouse sweep from a different angle.':'Both baselines logged. Bring the two period measurements to the Timing Relay.');
    continue;
   }
  }
  q.lastHigh=high;
 }
 if(s._accumulator<1e-10)s._accumulator=0;
 return s;
}
export function actionPulsar(s,name){
 if(name==='retry'||name==='restart')return Object.assign(s,createPulsar(s.mode));
 if(name==='assisted'||name==='newtonian'||name?.startsWith?.('power-'))return action(s,name);
 if(s.status!=='active'||!['beacon','drop-probe','dock'].includes(name))return s;
 const q=s.pulsar;measure(s);
 if(q.site===2){
  if(q.canUpload)finish(s,true,'Both pulsar baselines uploaded. Mean receiver period: '+((q.samples[0]+q.samples[1])/2).toFixed(2)+' s in this scaled drill.');
  else event(s,'Upload at Timing Relay within 6 units, speed 4 or below.');
 }else if(!q.canSample)event(s,'Receiver requires range 5 or less, speed 3.5 or less, and the pulsar on the nose.');
 else if(!q.recording){
  q.recording=true;q.lastHigh=q.intensity>=.63;q.pulses=[];
  event(s,'Receiver locked. Hold position and bearing for three sweeps of the stronger pole.');
 }
 return s;
}
export function validPulsarSave(s){
 const q=s.pulsar,r=s.rescue;
 const finite=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
 const eq=(a,b)=>typeof a==='number'&&Math.abs(a-b)<1e-5;
 if(!q||!r||!Number.isInteger(q.site)||q.site<0||q.site>2||s.horizonRadius!==0||s.escapeRadius!==0||
    s.dockingRange!==6||s.dockingSpeed!==4||s.beacons.length||!r.position.every((n,i)=>eq(n,PULSAR_SITES[q.site][i]))||
    !['recording','lastHigh','canSample','canUpload'].every(k=>typeof q[k]==='boolean')||
    !Array.isArray(q.samples)||q.samples.length!==q.site||!q.samples.every(x=>finite(x,2.55,30))||
    !Array.isArray(q.pulses)||q.pulses.length>2||!q.pulses.every((t,i)=>finite(t,0,s.time)&&(i===0||t-q.pulses[i-1]>=2.55))||
    !finite(q.exposure,0,100)||typeof q.hint!=='string'||!q.hint||q.hint.length>500||typeof q.reason!=='string'||q.reason.length>500)return false;
 const f=pulsarField(s.position,s.time),range=length(add(s.position,scale(r.position,-1))),beam=dot(norm(scale(s.position,-1)),s.forward);
 if(!['radius','intensity','flux'].every(k=>eq(q[k],f[k]))||!Array.isArray(q.axis)||q.axis.length!==3||!q.axis.every((n,i)=>eq(n,f.axis[i]))||
    !eq(q.range,range)||!eq(q.bearing,beam)||q.canSample!==(s.status==='active'&&q.site<2&&range<=5&&beam>=.89&&s.speed<=3.5)||
    q.canUpload!==(s.status==='active'&&q.site===2&&range<=6&&s.speed<=4)||r.canDock!==q.canUpload||
    (!q.recording&&(q.pulses.length||q.lastHigh))||(q.recording&&(!q.canSample||q.lastHigh!==(q.intensity>=.63))))return false;
 if(s.status==='active')return !q.reason&&r.docked===false&&s.phase===(q.site===2?'return':'survey');
 return !!q.reason&&(s.status==='won'?q.site===2&&range<=6&&r.docked===true&&s.phase==='complete':r.docked===false&&s.phase==='failed');
}
