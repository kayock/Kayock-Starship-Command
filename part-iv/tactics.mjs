import {advanceFlight,createState,FIXED_STEP,telemetry} from './sim.mjs';

export const PRACTICE_COUNTS=[1,3,5];
export const PRACTICE_LEVELS=['cadet','line','veteran'];
export const TACTICAL_MODULES=['hull','drive','emitters','arrays'];
const settings=Object.freeze({cadet:{damage:6,delay:3.3,shield:20,integrity:68},line:{damage:9,delay:2.55,shield:32,integrity:86},veteran:{damage:13,delay:1.92,shield:46,integrity:100}});
const starts=[[-5,4,49],[12,9,46],[-18,-1,54],[18,15,39],[-8,17,35]];
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(v,k)=>v.map(x=>x*k);
const mag=a=>Math.hypot(...a),unit=a=>mul(a,1/(mag(a)||1)),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cap=(n,a,b)=>Math.min(b,Math.max(a,n)),valid=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b;
const vector=v=>Array.isArray(v)&&v.length===3&&v.every(x=>valid(x,-1e6,1e6));
const include=(a,x)=>a.includes(x);
export function practiceConfig(config){
 if(!config||!include(PRACTICE_COUNTS,config.count)||!include(PRACTICE_LEVELS,config.level)||typeof config.escort!=='boolean')return null;
 return {count:config.count,level:config.level,escort:config.escort};
}
const report=(s,msg)=>{
 const d=s.tactics;d.hint=msg;
 s.events.push({time:s.time,text:msg});if(s.events.length>16)s.events.shift();
};
export function tacticalTarget(s){
 const d=s.tactics;return d.enemies.find(e=>e.id===d.target&&e.active)??d.enemies.find(e=>e.active)??null;
}
function track(s){
 telemetry(s);
 const d=s.tactics,t=tacticalTarget(s);
 if(t&&d.target!==t.id){d.target=t.id;d.lock=0;}
 d.range=t?mag(sub(t.position,s.position)):0;
 d.bearing=t?dot(unit(sub(t.position,s.position)),s.forward):0;
 s.rescue.canDock=false;s.rescue.inRange=false;s.rescue.relativeSpeed=s.speed;
 s.shields=(d.fore+d.aft)*.5;
}
export function createTactics(mode='assisted',config){
 const c=practiceConfig(config)??{count:1,level:'cadet',escort:false},s=createState(mode),preset=settings[c.level];
 Object.assign(s,{scenario:'tactics',phase:'spar',events:[],horizonRadius:0,escapeRadius:0,dockingRange:0,dockingSpeed:0});
 s.tactics={config:c,target:0,module:'hull',enemies:starts.slice(0,c.count).map((p,i)=>({id:i,position:[...p],heading:[0,0,1],
  hp:preset.integrity,shield:preset.shield,drive:100,emitters:100,arrays:100,shotAt:2+i*.52,active:true,fled:false,retreat:false})),
  range:0,bearing:0,lock:0,torpedoes:6,fireAt:0,torpedoAt:0,heat:0,overheated:false,fore:100,aft:100,engines:100,arrays:100,
  shieldsUp:true,escortHP:c.escort?100:0,escortPosition:[-14,6,73],escortAt:1.5,projectiles:[],effects:[],hint:'',reason:''};
 report(s,'Practice started. Aim at a drone to build a lock. Phasers F, torpedoes G, target T.');track(s);return s;
}
function effect(s,kind,from,to,life=.36){
 const d=s.tactics;d.effects.push({kind,from:[...from],to:[...to],born:s.time,until:s.time+life});
 if(d.effects.length>18)d.effects.shift();
}
function damageDrone(s,e,amount,module,from){
 if(!e.active)return;
 const bank=e.shield,absorbed=Math.min(bank,amount);
 e.shield-=absorbed;
 if(absorbed>0)effect(s,'shield',from,e.position,.42);
 const impact=amount-absorbed;
 if(impact<=.01)return;
 effect(s,'impact',from,e.position,.53);
 const old=e[module];
 if(module!=='hull'){
  e[module]=Math.max(0,e[module]-impact*2.5);
  e.hp=Math.max(0,e.hp-impact*.45);
 }else e.hp=Math.max(0,e.hp-impact);
 if(module!=='hull'&&old>0&&e[module]===0)report(s,'Drone '+(e.id+1)+' '+module+' offline.');
 if(!e.retreat&&((e.drive<=20&&e.hp<=52)||(e.hp<=24&&e.drive>20))){
  e.retreat=true;report(s,'Drone '+(e.id+1)+' is breaking contact.');
 }
 if(e.hp===0||e.retreat&&e.drive<=14){
  const gone=e.hp===0;e.active=false;e.fled=!gone;
  effect(s,gone?'burst':'impact',from,e.position,gone?1.23:.70);
  report(s,'Drone '+(e.id+1)+(gone?' destroyed.':' disabled and surrendered.'));
 }
}
function hitPlayer(s,from,amount){
 const d=s.tactics,fore=dot(unit(sub(from,s.position)),s.forward)>=0,k=fore?'fore':'aft';
 const absorbed=d.shieldsUp?Math.min(d[k],amount):0;d[k]-=absorbed;
 if(absorbed>0)effect(s,'shield',from,s.position,.45);
 if(amount>absorbed){
  const spill=amount-absorbed;s.hull=Math.max(0,s.hull-spill);
  const module=fore?'arrays':'engines';d[module]=Math.max(18,d[module]-spill*1.42);
  effect(s,'impact',from,s.position,.52);
 }
}
function endPractice(s,win,msg){
 s.status=win?'won':'failed';s.phase=win?'complete':'failed';s.tactics.reason=msg;report(s,msg);
}
export function actionTactics(s,name){
 if(s.status!=='active')return s;
 const d=s.tactics;
 if(name==='assisted'||name==='newtonian')s.mode=name;
 else if(include(['power-balanced','power-shields','power-engines'],name))s.power=name.slice(6);
 else if(name==='target'){
  const list=d.enemies.filter(x=>x.active),i=list.findIndex(x=>x.id===d.target);
  if(list.length)d.target=list[(i+1)%list.length].id;d.lock=0;
 }else if(name==='toggle-shields'){d.shieldsUp=!d.shieldsUp;report(s,d.shieldsUp?'Directional shields raised.':'Directional shields lowered.');}
 else if(name==='module-next')d.module=TACTICAL_MODULES[(TACTICAL_MODULES.indexOf(d.module)+1)%TACTICAL_MODULES.length];
 else if(name?.startsWith('module-')&&include(TACTICAL_MODULES,name.slice(7)))d.module=name.slice(7);
 else if(name==='fire'||name==='torpedo'){
  const missile=name==='torpedo',clock=missile?'torpedoAt':'fireAt',e=tacticalTarget(s);
  if(s.time<d[clock])return s;
  if(d.overheated){report(s,'Tactical heat lockout. Cool below 50%.');return s;}
  if(!e||d.lock<(missile?.64:.36)||d.bearing<.74||d.range>(missile?69:58)){
   report(s,'No firing solution. Hold a lock with the drone ahead and in range.');return s;
  }
  if(missile&&!d.torpedoes){report(s,'Torpedo rack empty.');return s;}
  d[clock]=s.time+(missile?1.85:.55);d.heat=Math.min(100,d.heat+(missile?29:26));d.overheated=d.heat>=94;
  const efficacy=(s.power==='shields'?.8:1)*(.55+.45*d.arrays/100);
  if(missile){
   d.torpedoes--;
   if(d.projectiles.length<8)d.projectiles.push({target:e.id,module:d.module,position:[...s.position],previous:[...s.position],ttl:1.9,amount:63*efficacy});
   report(s,'Torpedo away. It needs time to close the range.');
  }else{
   effect(s,'beam',s.position,e.position,.30);damageDrone(s,e,27*efficacy,d.module,s.position);
  }
 }
 track(s);return s;
}
export function stepTactics(s,input={},dt=FIXED_STEP){
 if(s.status!=='active'||!Number.isFinite(dt)||dt<=0)return s;
 s._accumulator+=Math.min(dt,.25);
 const d=s.tactics,p=settings[d.config.level];
 while(s._accumulator+1e-10>=FIXED_STEP&&s.status==='active'){
  const h=FIXED_STEP;s._accumulator=Math.max(0,s._accumulator-h);s.time+=h;
  const scaled={...input};
  for(const k of ['throttle','strafe','lift'])scaled[k]=(Number.isFinite(input[k])?input[k]:0)*(.30+.7*d.engines/100);
  const {power}=advanceFlight(s,scaled,h,0);
  const speed=mag(s.velocity);if(speed>50)s.velocity=mul(s.velocity,50/speed);
  d.heat=Math.max(0,d.heat-h*(s.power==='shields'?19:15));
  if(d.overheated&&d.heat<50){d.overheated=false;report(s,'Tactical cooling complete.');}
  const regen=(d.shieldsUp?1:.48)*power.recharge;
  d.fore=Math.min(100,d.fore+regen*h*1.05);d.aft=Math.min(100,d.aft+regen*h*.80);
  d.escortPosition=[s.position[0]-14+Math.sin(s.time*.30)*4,s.position[1]+3,s.position[2]-15];
  for(const e of d.enemies){
   if(!e.active)continue;
   const delta=sub(s.position,e.position),distance=mag(delta),dir=unit(delta);
   const f=e.retreat?-1:distance>27?1:distance<16?-.58:.20;
   const wiggle=e.retreat?.18:1,phase=s.time*(.65+e.id*.12)+e.id;
   e.heading=unit(add(mul(dir,f),[Math.sin(phase)*.52*wiggle,Math.sin(phase*.74+.9)*.54*wiggle,Math.cos(phase)*.17*wiggle]));
   e.position=add(e.position,mul(e.heading,h*(e.retreat?12:6.1)*e.drive/100));
   e.shield=Math.min(p.shield,e.shield+h*.82*e.emitters/100);
   if(e.retreat&&distance>84){e.active=false;e.fled=true;report(s,'Drone '+(e.id+1)+' withdrew beyond the practice range.');continue;}
   if(e.retreat||distance>56||s.time<e.shotAt||e.arrays<8)continue;
   e.shotAt=s.time+p.delay;
   if(d.escortHP>0&&e.id%2===1){
    effect(s,'enemy',e.position,d.escortPosition);d.escortHP=Math.max(0,d.escortHP-p.damage*e.arrays/100);
   }else{
    effect(s,'enemy',e.position,s.position);hitPlayer(s,e.position,p.damage*e.arrays/100);
   }
  }
  for(const a of d.projectiles){
   a.ttl-=h;
   const e=d.enemies[a.target];if(!e?.active){a.ttl=0;continue;}
   const path=sub(e.position,a.position),r=mag(path),travel=56*h;
   a.previous=a.position;
   if(r<=travel+1.7){damageDrone(s,e,a.amount,a.module,a.position);a.ttl=0;}
   else a.position=add(a.position,mul(unit(path),travel));
  }
  d.projectiles=d.projectiles.filter(q=>q.ttl>0);
  const t=tacticalTarget(s);
  if(t&&d.escortHP>0&&s.time>=d.escortAt&&mag(sub(t.position,d.escortPosition))<60){
   d.escortAt=s.time+3.4;effect(s,'escort',d.escortPosition,t.position);damageDrone(s,t,13,'hull',d.escortPosition);
  }
  d.effects=d.effects.filter(f=>f.until>s.time);
  track(s);
  d.lock=cap(d.lock+h*(t&&d.bearing>.83&&d.range<72?(1.35*d.arrays/100):-2.7),0,1);
  if(s.hull<=0)endPractice(s,false,'Your ship was disabled. Adjust the exercise or fly it again.');
  else if(!t)endPractice(s,true,'All drones disabled or withdrawn. Tactical run complete.');
  else if(mag(sub(s.position,[0,4,85]))>360)endPractice(s,false,'You left the practice area. All drones recovered.');
 }
 return s;
}
export function validTacticsSave(s){
 const d=s.tactics,c=practiceConfig(d?.config);
 if(!d||!c||!Array.isArray(d.enemies)||d.enemies.length!==c.count||!include(TACTICAL_MODULES,d.module)||!Number.isInteger(d.target)||!valid(d.target,0,c.count-1))return false;
 if(!['heat','fore','aft','engines','arrays','escortHP'].every(k=>valid(d[k],0,100))||
  !valid(d.lock,0,1)||!valid(d.range,0,1e6)||!valid(d.bearing,-1.000001,1.000001)||
  !Number.isInteger(d.torpedoes)||!valid(d.torpedoes,0,6)||!['overheated','shieldsUp'].every(k=>typeof d[k]==='boolean')||
  !['fireAt','torpedoAt','escortAt'].every(k=>valid(d[k],0,1e8))||!vector(d.escortPosition)||
  !['hint','reason'].every(k=>typeof d[k]==='string'&&d[k].length<=400)||!d.hint)return false;
 if(!d.enemies.every((e,i)=>e.id===i&&vector(e.position)&&vector(e.heading)&&valid(e.shotAt,0,1e8)&&
  ['hp','shield','drive','emitters','arrays'].every(k=>valid(e[k],0,100))&&
  ['active','retreat','fled'].every(k=>typeof e[k]==='boolean')&&(!e.active||e.hp>0&&!e.fled)))return false;
 if(!Array.isArray(d.projectiles)||d.projectiles.length>8||!d.projectiles.every(a=>Number.isInteger(a.target)&&valid(a.target,0,c.count-1)&&
  valid(a.ttl,0,1.9)&&valid(a.amount,0,63)&&vector(a.position)&&vector(a.previous)&&include(TACTICAL_MODULES,a.module)))return false;
 if(!Array.isArray(d.effects)||d.effects.length>18||!d.effects.every(f=>include(['beam','shield','impact','burst','enemy','escort'],f.kind)&&
  valid(f.born,0,s.time)&&valid(f.until,f.born,s.time+1.25)&&vector(f.from)&&vector(f.to)))return false;
 if(s.status==='active')return s.phase==='spar'&&!d.reason&&s.hull>0&&d.enemies.some(e=>e.active);
 return !!d.reason&&(s.status==='won'?s.phase==='complete'&&!d.enemies.some(e=>e.active):s.phase==='failed');
}
