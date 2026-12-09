import {advanceFlight,createState} from './sim.mjs';
import {normalizeFlightShip} from './flight-design.mjs';

export const MAX_SYSTEM_BYTES=65536;
export const EXPLORE_MODES={trinary:'Three Suns',rings:'Ringed Frontier',compact:'Dark Current',imported:'Imported Universe'};
const pow=Math.pow,mag=v=>Math.hypot(...v),add=(a,b)=>a.map((n,i)=>n+b[i]),sub=(a,b)=>a.map((n,i)=>n-b[i]),mul=(a,x)=>a.map(n=>n*x);
const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0),unit=v=>mul(v,1/(mag(v)||1));
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),num=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b;
const label=(n,max)=>typeof n==='string'&&n.length<=max&&!!n.trim()&&!/[\p{Cc}\p{Cf}]/u.test(n);
const kgSun=1.98847e30;
const kinds=['world','star','ringed','compact','pulsar'];
const baseline=()=>({type:'rings',seed:1457});
const isObj=o=>!!o&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype;
const vec=(a,max=1e5)=>Array.isArray(a)&&a.length===3&&a.every(n=>num(n,-max,max));
function normalizeUniverse(bodies){
 if(!Array.isArray(bodies)||!bodies.length||bodies.length>64)return null;
 const ids=new Set(),result=[];
 for(const row of bodies){
  if(!isObj(row))return null;
  const {id,name,mass,radius,x,y,vx,vy,color}=row;
  if(!label(id,120)||ids.has(id)||!label(name,96)||!num(mass,Number.MIN_VALUE,1e35)||!num(radius,Number.MIN_VALUE,1e12)||
   !num(x,-1e18,1e18)||!num(y,-1e18,1e18)||!num(vx,-1e6,1e6)||!num(vy,-1e6,1e6)||typeof color!=='string'||color.length>96)return null;
  ids.add(id);result.push({id,name:name.trim(),mass,radius,x,y,vx,vy,color:/^#[0-9a-f]{6}$/i.test(color)?color:'#839ac8'});
 }
 return result;
}
export function parseUniverse(text){
 if(typeof text!=='string'||text.length>MAX_SYSTEM_BYTES||new TextEncoder().encode(text).length>MAX_SYSTEM_BYTES)throw Error('System file exceeds 64 KiB.');
 let raw;try{raw=JSON.parse(text.replace(/^\uFEFF/,''));}catch{throw Error('That file is not valid JSON.');}
 const bodies=normalizeUniverse(raw);
 if(!bodies)throw Error('Choose a Universe Simulator Save JSON file with 1–64 valid bodies and unique IDs.');
 return {type:'imported',bodies};
}
export function normalizeExplore(config){
 if(!isObj(config)||!Object.hasOwn(EXPLORE_MODES,config.type))return null;
 if(config.type==='imported'){const bodies=normalizeUniverse(config.bodies);return bodies?{type:'imported',bodies}:null;}
 return Number.isSafeInteger(config.seed)&&num(config.seed,0,4294967295)?{type:config.type,seed:config.seed}:null;
}
function random(seed){
 let a=seed>>>0;return ()=>{a=(Math.imul(a,1664525)+1013904223)>>>0;return a/4294967296;};
}
function fromUniverse(rows){
 const origin=rows.reduce((a,b)=>b.mass>a.mass?b:a);
 const distances=rows.map(x=>Math.hypot(x.x-origin.x,x.y-origin.y));
 const span=Math.max(1,...distances);
 return rows.map((b,i)=>{
  const r=distances[i],world=r?18+125*pow(r/span,.47):0;
  const position=r?[(b.x-origin.x)/r*world,0,-92-(b.y-origin.y)/r*world]:[0,0,-92];
  // This is a visual classification, never a determination of composition.
  const kind=b.mass>kgSun*.075&&b.radius>5e7?'star':'world';
  const radius=clamp(1.75+Math.log10(Math.max(1,b.radius)/1e5+1)*3.1,1.75,kind==='star'?18:14);
  const overlapping=rows.some((other,j)=>j<i&&other.x===b.x&&other.y===b.y);
  return {...b,position,radiusWorld:radius,kind,overlapping};
 });
}
export function sectorBodies(config){
 if(config.type==='imported')return fromUniverse(config.bodies);
 const row={
  trinary:[
   ['Helion','star',[-43,9,-100],17,'#ffa957',2.17e30,790e6],
   ['Glint','star',[24,23,-157],13,'#9acbff',1.78e30,750e6],
   ['Ember','star',[57,-3,-166],8,'#f66e58',.41e30,280e6],
   ['Kepler Reef','ringed',[28,-15,-58],12,'#8ea7d1',7.8e26,59e6],
   ['Gray Finch','world',[-20,-20,-51],5,'#9cb9cb',2.4e23,2.1e6]],
  rings:[
   ['Nacre','ringed',[-11,-5,-69],17,'#e0b680',5.68e26,58.2e6],
   ['Lode','world',[33,-14,-59],8,'#7bb7d8',3.6e24,5.3e6],
   ['Chalk','world',[-45,-21,-121],7,'#b8b2bc',8.3e23,3.8e6],
   ['Candle','star',[48,31,-174],20,'#ffad6e',1.16e30,510e6]],
  compact:[
   ['Umbra','compact',[-19,3,-96],13,'#ffb377',7.1*kgSun,2.1e4],
   ['Metronome','pulsar',[38,17,-117],8,'#9edaff',1.41*kgSun,12800],
   ['Shard','world',[21,-23,-71],8,'#9ca9cb',3.6e24,5.3e6]],
 }[config.type];
 const rng=random(config.seed);
 return row.map(([name,kind,p,radiusWorld,color,mass,radius],i)=>({
  id:'local-'+i,name,kind,position:p.map((x,j)=>x+(rng()-.5)*(j===2?13:10)),radiusWorld,color,mass,radius,vx:null,vy:null,
 }));
}
export const WARP_SECONDS=4.8;
export const LOCAL_SECTORS=['rings','trinary','compact'];
const chart={
 rings:{relay:['Nacre Relay',[11,9,29]],freighter:['Tern',[26,14,12]],cargo:['Drifting supply pod',[-14,12,53]]},
 trinary:{relay:['Relay Three',[-10,13,29]],freighter:['Wren',[-24,20,8]],cargo:['Drifting supply pod',[16,18,54]]},
 compact:{relay:['Umbra Relay',[10,19,32]],freighter:['Nightjar',[22,24,15]],cargo:['Drifting supply pod',[-14,23,53]]}
};
function localTraffic(type){
 return Object.entries(chart[type]).map(([id,[name,p]])=>({id,name,base:[...p],position:[...p],radiusWorld:id==='relay'?2.8:id==='cargo'?.8:1.8,kind:id}));
}
function setEpoch(q){
 if(q.world.type==='imported')return;
 q.epoch=q.bodies.map((b,i)=>[...b.position,3.5+i*1.2,1/(15+4*i),((q.world.seed>>>i)&255)/40]);
 q.traffic=localTraffic(q.world.type);
}
function animateSector(q){
 const t=q.clock;
 for(let i=0;i<q.bodies.length;i++){
  const b=q.bodies[i], [x,y,z,a,f,p]=q.epoch[i],theta=p+t*f;
  b.position[0]=x+a*(Math.cos(theta)-Math.cos(p));
  b.position[1]=y+a*.22*(Math.sin(theta)-Math.sin(p));
  b.position[2]=z+a*.76*(Math.sin(theta)-Math.sin(p));
 }
 for(const o of q.traffic){
  if(o.id==='relay')continue;
  const a=o.id==='freighter'?10:2.5,f=o.id==='freighter'?.054:.12;
  o.position[0]=o.base[0]+a*Math.sin(t*f);
  o.position[1]=o.base[1]+a*.19*Math.sin(t*f*2);
  o.position[2]=o.base[2]+a*.65*(1-Math.cos(t*f));
 }
}
export function exploreContacts(s){
 const q=s.explore;
 return q.traffic?.filter(o=>o.id!=='cargo'||!q.jobs[q.world.type])??[];
}
function openSector(s,type){
 const q=s.explore;
 q.world={type,seed:q.world.seed};q.bodies=sectorBodies(q.world);
 q.target=0;q.focus='';q.route='';q.charge=0;q.transit=null;q.clock=0;q.mapped=[...(q.logs[type]||[])];q.cooldown=4;
 setEpoch(q);
 s.position=[0,Math.min(38,mag(q.bodies[0].position)*.18),78];s.velocity=[0,0,0];s.speed=0;
 s.forward=[0,0,-1];s.right=[1,0,0];s.up=[0,1,0];
 noteExplore(s,'Arrived in '+EXPLORE_MODES[type]+'. Drive cooling; flight controls available.');
}
const exploreSaveKey=n=>'kayock.part-iv.explore.v1.'+n;
const validSlot=n=>[1,2,3].includes(n);
export function createExplore(mode='assisted',config){
 const s=createState(mode), world=normalizeExplore(config)||baseline(), bodies=sectorBodies(world);
 s.scenario='explore';s.phase='survey';s.position=[0,Math.min(38,mag(bodies[0].position)*.18),78];s.events=[];
 s.explore={world,bodies,target:0,mapped:[],hint:'Explore at your own pace. Pick a destination, then use B to survey it.'};
 if(world.type!=='imported'){Object.assign(s.explore,{clock:0,focus:'',route:'',charge:0,transit:null,cooldown:0,supplies:0,cargoHold:false,jobs:{},logs:{}});setEpoch(s.explore);}
 updateExplore(s);
 return s;
}
export function exploreTarget(s){return exploreContacts(s).find(o=>o.id===s.explore.focus)??s.explore.bodies[s.explore.target];}
function updateExplore(s){
 const t=exploreTarget(s),delta=sub(t.position,s.position),r=mag(delta);
 const q=s.explore;
 q.range=Math.max(0,r-t.radiusWorld);q.bearing=dot(unit(delta),s.forward);
 s.rescue.position=t.position;s.rescue.distance=q.range;s.rescue.relativeSpeed=mag(s.velocity);s.rescue.canDock=false;
 if(q.traffic){
  const gate=q.traffic[0],dv=sub(gate.position,s.position);
  q.gateRange=mag(dv);q.gateBearing=dot(unit(dv),s.forward);
  q.warpReady=q.transit===null&&!!q.route&&q.cooldown<.001&&q.gateRange>=2&&q.gateRange<=13&&q.gateBearing>=.82&&s.rescue.relativeSpeed<=4;
 }
}
function noteExplore(s,text){
 s.explore.hint=text;s.events.push({time:s.time,text});if(s.events.length>16)s.events.shift();
}
function abortTransit(s){
 const q=s.explore;q.transit=null;q.charge=0;q.cooldown=4;
 noteExplore(s,'Emergency warp disengagement. Back in '+EXPLORE_MODES[q.world.type]+' at the departure point.');
}
export function actionExplore(s,action){
 if(s.status!=='active')return s;
 const q=s.explore,t=exploreTarget(s);
 if(q.transit!=null){if(action==='warp')abortTransit(s);updateExplore(s);return s;}
 if(action==='target'){q.focus='';q.target=(q.target+1)%q.bodies.length;}
 else if(/^body-\d{1,2}$/.test(action)){
  const n=Number(action.slice(5));if(n<q.bodies.length){q.target=n;q.focus='';}
 }else if(q.traffic&&action.startsWith('contact-')){
  const id=action.slice(8);if(exploreContacts(s).some(o=>o.id===id))q.focus=id;
 }else if(q.traffic&&action.startsWith('route-')){
  const next=action.slice(6);
  if(next!==q.world.type&&LOCAL_SECTORS.includes(next)){
   q.route=next;q.focus='relay';q.charge=0;noteExplore(s,'Route plotted to '+EXPLORE_MODES[next]+'. Face the relay within 2–13 units and slow below 4.');
  }else if(!next){q.route='';q.charge=0;}
 }else if(q.traffic&&action==='warp'){
  updateExplore(s);
  if(q.charge>0){q.charge=0;noteExplore(s,'Warp charge cancelled.');}
  else if(!q.warpReady)noteExplore(s,'Plot a route, face the relay at 2–13 units, and slow below 4 after cooldown.');
  else {q.charge=2.5;noteExplore(s,'Warp charging. Hold bearing and speed until departure.');}
 }else if(action==='beacon'||action==='dock'){
  if(t.id==='cargo'&&q.focus==='cargo'){
   if(q.range>5||s.rescue.relativeSpeed>4||q.bearing<.74)noteExplore(s,'Recovery needs clearance below 5, nose on the pod and speed below 4.');
   else if(q.cargoHold)noteExplore(s,'Deliver the pod already aboard before taking another.');
   else{q.jobs[q.world.type]=true;q.cargoHold=true;q.focus='relay';noteExplore(s,'Supply pod aboard. Bring it to the relay.');}
  }else if(q.focus==='relay'){
   if(q.gateRange>8||q.gateBearing<.72||s.rescue.relativeSpeed>4)noteExplore(s,'Relay service needs range below 8, nose on the relay and speed below 4.');
   else if(q.cargoHold){q.cargoHold=false;q.supplies=Math.min(3,q.supplies+1);noteExplore(s,'Pod delivered. Relay credited one repair reserve.');}
   else noteExplore(s,'Relay online. Plot a route or recover the supply pod.');
  }else if(q.focus==='freighter')noteExplore(s,t.name+' acknowledges. Traffic has right of way; no transfer required.');
  else if(q.mapped.includes(t.id))noteExplore(s,t.name+' is already in your survey log.');
  else if(q.range>25||q.range<2||q.bearing<.82||s.speed>8)noteExplore(s,'Survey needs clearance 2–25, nose on target and speed below 8.');
  else {q.mapped.push(t.id);if(q.logs)q.logs[q.world.type]=[...q.mapped];noteExplore(s,'Survey recorded: '+t.name+'. You can keep exploring.');}
 }else if(q.traffic&&action==='repair-supply'){
  if(!q.supplies||s.hull>=100)noteExplore(s,'A repair requires reserve supplies and hull damage.');
  else{q.supplies--;s.hull=Math.min(100,s.hull+24);noteExplore(s,'Repair reserve spent: hull restored by up to 24 points.');}
 }else if(action==='assisted'||action==='newtonian')s.mode=action;
 else if(['power-engines','power-shields','power-balanced'].includes(action))s.power=action.slice(6);
 updateExplore(s);return s;
}
export function stepExplore(s,input,dt){
 if(s.status!=='active'||!num(dt,0,.25))return s;
 s._accumulator+=dt;
 // 60 Hz bounded flight steps; no N-body solver is run on the imported snapshot.
 while(s._accumulator>=1/60){
  const tick=1/60;s._accumulator-=tick;
  s.time+=tick;
  const q=s.explore;
  if(q.transit!=null){
   if(input?.brake){abortTransit(s);break;}
   q.transit+=tick;
   if(q.transit+1e-6>=WARP_SECONDS){openSector(s,q.route);break;}
   continue;
  }
  if(q.traffic){
   q.clock=Math.min(1e7,q.clock+tick);q.cooldown=Math.max(0,q.cooldown-tick);animateSector(q);
  }
  const v=mag(s.velocity);if(v>46)s.velocity=mul(s.velocity,46/v);
  advanceFlight(s,input,tick,0);
  for(const b of s.explore.bodies){
   const dx=s.position[0]-b.position[0],dy=s.position[1]-b.position[1],dz=s.position[2]-b.position[2],r=Math.hypot(dx,dy,dz);
   if(r>b.radiusWorld+1)continue;
   if(b.kind==='compact'){
    s.hull=0;s.status='failed';s.phase='failed';
    noteExplore(s,'Crossed the illustrative horizon of '+b.name+'.');return s;
   }
   const n=r>1e-6?[dx/r,dy/r,dz/r]:[0,1,0];
   s.position=add(b.position,mul(n,b.radiusWorld+1.1));
   const normalV=dot(n,s.velocity);
   if(normalV<0){
    s.velocity=sub(s.velocity,mul(n,normalV*1.45));
    const damage=Math.min(18,Math.abs(normalV)*.55);s.shields=Math.max(0,s.shields-damage);
    s.hull=Math.max(0,s.hull-damage*.2);
   }
   s.explore.hint='Too close to '+b.name+'. Contact avoidance pushed the ship clear.';
  }
  if(q.charge>0){
   updateExplore(s);
   if(!q.warpReady){q.charge=0;noteExplore(s,'Warp aborted: lost relay bearing, range or safe speed.');}
   else {q.charge-=tick;if(q.charge<=1e-6){
    q.charge=0;q.transit=0;s.velocity=[0,0,0];s.speed=0;
    noteExplore(s,'In warp to '+EXPLORE_MODES[q.route]+'. Press L or brake to disengage.');
    break;
   }}
  }
 }
 updateExplore(s);return s;
}

function checkedExplore(s){
 if(!isObj(s)||s.scenario!=='explore'||!['assisted','newtonian'].includes(s.mode)||!['balanced','engines','shields'].includes(s.power))return null;
 if(!['active','failed'].includes(s.status)||s.phase!==(s.status==='active'?'survey':'failed')||!num(s.time,0,1e7)||!num(s._accumulator,0,.25))return null;
 if(!vec(s.position)||!vec(s.velocity,60)||!['right','up','forward'].every(k=>vec(s[k],1.001)&&Math.abs(mag(s[k])-1)<1e-4)||
  ['right','up','forward'].some((k,i)=>Math.abs(dot(s[k],s[['up','forward','right'][i]]))>1e-4))return null;
 if(!['hull','shields','heat','stress'].every(k=>num(s[k],0,100))||!normalizeFlightShip(s.flightShip))return null;
 const q=s.explore,world=normalizeExplore(q?.world);if(!world)return null;
 const n=createExplore(s.mode,world),available=new Set(n.explore.bodies.map(b=>b.id));
 if(!Number.isInteger(q.target)||!num(q.target,0,n.explore.bodies.length-1)||!Array.isArray(q.mapped)||q.mapped.length>available.size||
  !q.mapped.every(id=>available.delete(id)))return null;
 for(const k of ['position','velocity','right','up','forward','power','status','phase','time','_accumulator','hull','shields','heat','stress','flightShip'])
  if(s[k]!==undefined)n[k]=s[k];
 n.explore.target=q.target;n.explore.mapped=[...q.mapped];n.explore.hint='Exploration checkpoint restored.';
 const d=n.explore;
 if(d.traffic&&q.clock!==undefined){
  if(!num(q.clock,0,1e7)||!num(q.cooldown,0,4)||!num(q.charge,0,2.5)||!Number.isInteger(q.supplies)||!num(q.supplies,0,3)||
   typeof q.cargoHold!=='boolean'||!isObj(q.jobs)||!isObj(q.logs)||!['','relay','freighter','cargo'].includes(q.focus)||
   (q.route!==''&&(!LOCAL_SECTORS.includes(q.route)||q.route===world.type))||(q.charge>0&&!q.route)||
   (q.transit!=null&&(!num(q.transit,0,WARP_SECONDS)||q.transit>=WARP_SECONDS||!q.route||q.charge!==0||q.cooldown!==0||
    mag(s.velocity)>.001||s.status!=='active')))return null;
  if(Object.entries(q.jobs).some(([k,v])=>!LOCAL_SECTORS.includes(k)||v!==true)||(q.cargoHold&&!Object.keys(q.jobs).length))return null;
  for(const [type,ids] of Object.entries(q.logs)){
   if(!LOCAL_SECTORS.includes(type)||!Array.isArray(ids)||ids.length>5)return null;
   const valid=new Set(sectorBodies({type,seed:world.seed}).map(b=>b.id));
   if(!ids.every(id=>valid.delete(id)))return null;
  }
  if(q.focus==='cargo'&&q.jobs[world.type])return null;
  for(const k of ['clock','cooldown','charge','supplies','cargoHold','focus','route'])d[k]=q[k];
  d.transit=q.transit??null;d.jobs={...q.jobs};d.logs={...q.logs,[world.type]:[...d.mapped]};animateSector(d);
 }else if(d.traffic)d.logs[world.type]=[...d.mapped];
 if(d.transit!==null&&d.transit!==undefined)d.hint='In warp to '+EXPLORE_MODES[d.route]+'. Press L or brake to disengage.';
 n.speed=mag(n.velocity);updateExplore(n);return n;
}
export function createExploreStore(storage){
 return {
  save(slot,s){
   if(!validSlot(slot))return false;
   try{
    const n=checkedExplore(s);if(!n||!storage)return false;
    delete n.explore.bodies;delete n.explore.traffic;delete n.explore.epoch;storage.setItem(exploreSaveKey(slot),JSON.stringify(n));return true;
   }catch{return false;}
  },
  load(slot){
   if(!validSlot(slot))return null;
   try{const raw=storage?.getItem(exploreSaveKey(slot));return typeof raw==='string'&&raw.length<=96000?checkedExplore(JSON.parse(raw)):null;}catch{return null;}
  }
 };
}
export function exploreKindCode(kind){return kinds.indexOf(kind);}
