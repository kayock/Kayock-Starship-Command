import {action,advanceFlight,createState,FIXED_STEP,telemetry} from './sim.mjs';

export const SURVEY_HOME=Object.freeze([0,4,85]);
const site=(name,position,range,period,notes)=>Object.freeze({name,position:Object.freeze(position),range,period,notes});
export const SURVEY_SITES=Object.freeze([
 site('Opaline rings',[-15,5,36],27,1.6,'Ring grains brighten toward the star. Gaps mark places resonances can clear.'),
 site('Cryovolcanic plumes',[24,-1,44],24,2.2,'Water-rich ice and vapor rise from fractures on the moon.'),
 site('Pulsar timing relay',[10,24,15],26,3,'The relay records a stable train of pulses from a distant rotating neutron star.'),
 site('Uncatalogued signal',[-27,-7,59],16,2.4,'Signal identified: a drifting survey drone repeating its own launch coordinates. No distress call.'),
]);
const delta=(a,b)=>a.map((x,i)=>x-b[i]), dot=(a,b)=>a.reduce((t,v,i)=>t+v*b[i],0);
const mag=a=>Math.hypot(...a), clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const deg=n=>n*180/Math.PI;
export function surveySitePosition(i,time){
 const p=SURVEY_SITES[i].position;
 if(i!==3)return p;
 const angle=time*.21;
 return [p[0]+3.5*Math.sin(angle),p[1]+1.45*Math.sin(angle*.62),p[2]+2.6*(1-Math.cos(angle))];
}
export function surveyTarget(s){
 if(s.phase==='return')return {name:'Survey Gate',position:SURVEY_HOME};
 const i=s.survey.selected;
 return i!==3?SURVEY_SITES[i]:{...SURVEY_SITES[i],position:surveySitePosition(i,s.time)};
}
function log(s,hint){
 s.survey.hint=hint;s.events.push({time:s.time,text:hint});if(s.events.length>16)s.events.shift();
}
function update(s){
 const q=s.survey,t=surveyTarget(s),d=delta(t.position,s.position),f=dot(d,s.forward),r=dot(d,s.right);
 s.rescue.position=[...t.position];telemetry(s);
 q.range=mag(d);q.azimuth=deg(Math.atan2(r,f));q.elevation=deg(Math.atan2(dot(d,s.up),Math.hypot(r,f)));
 q.error=q.range<.01?0:deg(Math.acos(clamp(f/q.range,-1,1)));
 q.homeRange=mag(delta(SURVEY_HOME,s.position));
 q.canDock=s.status==='active'&&s.phase==='return'&&q.homeRange<=7&&s.speed<=3;
 s.rescue.canDock=q.canDock;s.rescue.inRange=q.homeRange<=7;
}
export function createSurvey(mode='assisted'){
 const s=createState(mode);
 Object.assign(s,{scenario:'survey',horizonRadius:0,escapeRadius:0,dockingRange:7,dockingSpeed:3,
  position:[...SURVEY_HOME],velocity:[0,0,0],phase:'survey',events:[],rescue:{position:[...SURVEY_HOME],docked:false}});
 s.survey={selected:0,found:[],hold:0,hint:'Choose any survey site. Fly into range, aim, brake below speed 5, and start a scan. The fourth signal is optional.',reason:''};
 update(s);return s;
}
function rejection(s){
 const q=s.survey,t=surveyTarget(s);
 if(q.range>t.range)return 'Too far: get within '+t.range+' units of '+t.name+'.';
 if(q.error>24)return 'Off bearing: put '+t.name+' within 24° of the bow.';
 if(s.speed>5)return 'Too fast: brake to speed 5 or below to hold the scan.';
 return '';
}
function finish(s,won,reason){
 s.status=won?'won':'failed';s.phase=won?'complete':'failed';s.survey.hold=0;s.survey.reason=reason;
 log(s,reason);
}
export function stepSurvey(s,input={},dt=FIXED_STEP){
 if(s.status!=='active'||!Number.isFinite(dt)||dt<=0)return s;
 s._accumulator+=Math.min(dt,.25);
 while(s._accumulator+1e-10>=FIXED_STEP&&s.status==='active'){
  s._accumulator=Math.max(0,s._accumulator-FIXED_STEP);s.time+=FIXED_STEP;
  const {power}=advanceFlight(s,input,FIXED_STEP,0);update(s);
  s.shields=Math.min(100,s.shields+power.recharge*FIXED_STEP);
  const q=s.survey;
  if(q.homeRange>175){finish(s,false,'You left the mapped survey sector. The gate lost your telemetry.');continue;}
  if(!q.hold)continue;
  const error=rejection(s);
  if(error){q.hold=0;log(s,'Scan interrupted. '+error);continue;}
  q.hold+=FIXED_STEP;
  const t=surveyTarget(s);
  if(q.hold>=t.period){
   q.hold=0;q.found.push(q.selected);
   log(s,t.name+' logged. '+t.notes+(q.found.filter(i=>i<3).length===3?' You can transmit at the Survey Gate.':''));
  }
 }
 if(s._accumulator<1e-10)s._accumulator=0;
 return s;
}
export function actionSurvey(s,name){
 if(name==='restart'||name==='retry')return Object.assign(s,createSurvey(s.mode));
 if(name==='assisted'||name==='newtonian'||name?.startsWith?.('power-'))return action(s,name);
 if(s.status!=='active')return s;
 const q=s.survey;
 if(name==='return'){
  if(![0,1,2].every(i=>q.found.includes(i)))return s;
  q.hold=0;s.phase='return';update(s);log(s,'Return to Survey Gate. Stop within 7 units at speed 3 or below to transmit.');
 }else if(name==='target'||/^site-[0-3]$/.test(name)){
  s.phase='survey';q.selected=name==='target'?(q.selected+1)%4:Number(name.at(-1));q.hold=0;
  update(s);log(s,q.found.includes(q.selected)?SURVEY_SITES[q.selected].notes:'Plot a course to '+surveyTarget(s).name+'.');
 }else if(name==='beacon'||name==='drop-probe'||name==='scan'){
  if(s.phase==='return'||q.found.includes(q.selected)||q.hold)return s;
  const error=rejection(s);
  if(error)log(s,error);else{q.hold=FIXED_STEP;log(s,'Scanning '+surveyTarget(s).name+'. Hold bearing and speed.');}
 }else if(name==='dock'&&q.canDock){
  s.rescue.docked=true;q.canDock=false;s.rescue.canDock=false;
  finish(s,true,'Three surveys uploaded. '+(q.found.includes(3)?'The drone signal was identified and logged.':'The optional signal remains uninvestigated.'));
 }
 return s;
}
