import {action,advanceFlight,createState,FIXED_STEP,telemetry} from './sim.mjs';

export const SILENT_BAY=Object.freeze([-25,6,53]);
export const SILENT_EXIT=Object.freeze([-33,8,1]);
export const SILENT_ORIGIN=Object.freeze([0,4,87]);
const CAP=100;
const sub=(a,b)=>a.map((x,i)=>x-b[i]), mag=v=>Math.hypot(...v);
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export function silentPatrol(t){return [3+9*Math.sin(t*.22),7+2.8*Math.cos(t*.26),74+7*Math.sin(t*.33)];}
export function silentTarget(s){return s.silent.repaired?SILENT_EXIT:SILENT_BAY;}
export function silentLoad(input){return clamp(Math.hypot(...['throttle','strafe','lift'].map(k=>Number.isFinite(input[k])?input[k]:0)),0,1);}
function log(s,hint){s.silent.hint=hint;s.events.push({time:s.time,text:hint});if(s.events.length>16)s.events.shift();}
function update(s){
 const q=s.silent;
 q.patrol=silentPatrol(s.time);q.patrolRange=mag(sub(q.patrol,s.position));
 q.bayRange=mag(sub(SILENT_BAY,s.position));q.exitRange=mag(sub(SILENT_EXIT,s.position));
 q.decoyLeft=Math.max(0,q.decoyUntil-s.time);
 s.rescue.position=[...silentTarget(s)];telemetry(s);
 q.canRepair=s.status==='active'&&!q.repaired&&!q.repairing&&q.bayRange<=7&&s.speed<=3&&q.charge>=10;
 s.rescue.canDock=q.canRepair;s.rescue.inRange=q.bayRange<=7;
}
export function createSilent(mode='assisted'){
 const s=createState(mode);
 Object.assign(s,{scenario:'silent',position:[...SILENT_ORIGIN],velocity:[0,0,0],events:[],phase:'approach',horizonRadius:0,
  escapeRadius:0,dockingRange:7,dockingSpeed:3,rescue:{position:[...SILENT_BAY],docked:false}});
 s.silent={quiet:true,charge:CAP,engines:34,detection:0,signature:0,repairing:0,repaired:false,decoys:1,decoyUntil:0,distractPosition:null,
  hint:'The main drive is damaged. Stay quiet and approach Relay Nacre. Stop within 7 units at speed 3 or less to repair. One decoy is available.',reason:''};
 update(s);return s;
}
function finish(s,won,reason){
 s.status=won?'won':'failed';s.phase=won?'complete':'failed';s.silent.reason=reason;s.silent.repairing=0;
 log(s,reason);update(s);
}
export function stepSilent(s,input={},dt=FIXED_STEP){
 if(s.status!=='active'||!Number.isFinite(dt)||dt<=0)return s;
 s._accumulator+=Math.min(dt,.25);
 while(s._accumulator+1e-10>=FIXED_STEP&&s.status==='active'){
  s._accumulator=Math.max(0,s._accumulator-FIXED_STEP);s.time+=FIXED_STEP;
  const q=s.silent,load=q.repairing?0:silentLoad(input);
  const drive=q.engines/100*(q.quiet?.78:1);
  const controls=q.repairing?{brake:true}:{...input};
  for(const k of ['throttle','strafe','lift'])controls[k]=clamp(Number.isFinite(controls[k])?controls[k]:0,-1,1)*drive;
  const {power}=advanceFlight(s,controls,FIXED_STEP,0);update(s);
  const noise=(q.quiet?.045:.37)+load*(q.quiet?.10:.50)+(s.power==='engines'?.16:0)+(q.repairing?.10:0);
  q.signature=clamp(noise,0,1);
  const proximity=clamp((36-q.patrolRange)/29,0,1);
  const interference=q.decoyLeft>0?.12:1;
  const change=(q.signature*proximity*40*interference)-(q.quiet?7:2.5);
  q.detection=clamp(q.detection+change*FIXED_STEP,0,100);
  const drain=.33+load*(q.quiet?.89:2.5)+(s.power==='engines'?.50:0);
  q.charge=Math.max(0,q.charge-drain*FIXED_STEP);
  s.shields=Math.min(100,s.shields+(q.quiet?0:power.recharge)*FIXED_STEP);
  if(q.detection>=100){finish(s,false,'The patrol held a full sensor lock. The ship did not make it to cover.');continue;}
  if(q.charge<=0){finish(s,false,'Emergency reserve depleted before the ship reached the exit.');continue;}
  if(mag(sub(s.position,SILENT_ORIGIN))>149){finish(s,false,'You drifted out of relay range. No ship could reach you.');continue;}
  if(q.repairing){
   q.repairing=Math.max(0,q.repairing-FIXED_STEP);
   if(q.repairing<1e-8){
    q.repairing=0;q.repaired=true;q.engines=82;s.phase='escape';
    log(s,'Drive restored to 82%. Slip past the patrol and fly through the extraction marker.');update(s);
   }
  }
  if(q.repaired&&q.exitRange<=6)finish(s,true,'Drive restored; ship and crew cleared the belt.'+(q.decoys?' Decoy retained.':' Decoy deployed.'));
 }
 if(s._accumulator<1e-10)s._accumulator=0;
 return s;
}
export function actionSilent(s,name){
 if(name==='restart'||name==='retry')return Object.assign(s,createSilent(s.mode));
 if(name==='assisted'||name==='newtonian'||name?.startsWith?.('power-'))return action(s,name);
 if(s.status!=='active')return s;
 const q=s.silent;
 if(name==='quiet'){
  if(q.repairing)return s;
  q.quiet=!q.quiet;log(s,q.quiet?'Quiet profile active. Lower thrust and no shield recharge.':'Full drive profile. More thrust, but a much brighter sensor signature.');
 }else if(['beacon','drop-probe','decoy'].includes(name)){
  if(q.repairing)return s;
  if(!q.decoys||q.charge<9){log(s,'No decoy available at this reserve.');return s;}
  q.decoys--;q.charge-=8;q.decoyUntil=s.time+8;q.distractPosition=[...s.position];
  q.detection=Math.max(0,q.detection-30);
  update(s);log(s,'Decoy away. The patrol is tracking its echo for eight seconds.');
 }else if(name==='dock'&&!q.repairing&&!q.repaired){
  if(!q.canRepair||q.charge<10){log(s,'Repairs require range 7, speed 3 or lower, and at least 10% reserve.');return s;}
  q.charge-=9;q.repairing=3;s.phase='repair';update(s);
  log(s,'Engine isolation in progress. Controls return when the repair completes.');
 }
 return s;
}
