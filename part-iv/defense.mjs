import {action,advanceFlight,createState,FIXED_STEP,telemetry} from './sim.mjs';

export const DEFENSE_STATION = [0,4,101];
export const DEFENSE_ESCORT = [14,8,72];
const WAVES=[
 [[-5,4,55],[10,8,47]],
 [[-15,7,42],[12,4,44],[2,11,32]]
];
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const mag=v=>Math.hypot(...v);
const unit=v=>v.map(x=>x/(mag(v)||1));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function record(s,text){
 s.events.push({time:s.time,text});
 if(s.events.length>16)s.events.shift();
 s.defense.hint=text;
}
function spawn(s,wave){
 const d=s.defense;
 d.wave=wave;d.respawn=0;
 d.enemies=WAVES[wave-1].map((p,i)=>({id:i,name:'Raider '+(i+1),position:[...p],hp:100,shotAt:s.time+2+i*.8,heading:[0,0,1]}));
 d.selected=0;s.phase='defend';record(s,'Wave '+wave+' of '+WAVES.length+'. Protect Kestrel Station.');
}
export function defenseTarget(s){const d=s.defense;return d.enemies.find(e=>e.id===d.selected&&e.hp>0)??d.enemies.find(e=>e.hp>0)??null;}
function update(s){
 telemetry(s);
 const d=s.defense,e=defenseTarget(s);
 d.stationRange=s.rescue.distance;
 d.range=e?mag(sub(e.position,s.position)):null;
 d.relativeSpeed=e?mag(sub(s.velocity,e.heading.map(x=>x*(mag(sub(DEFENSE_STATION,e.position))>19?3.25:0)))):null;
 d.onBearing=!!e&&dot(unit(sub(e.position,s.position)),s.forward)>.76;
 d.canRepair=s.status==='active'&&d.repairKit>0&&d.stationRange<=20&&s.speed<=4&&!d.repairing;
 s.rescue.inRange=false;s.rescue.canDock=false;
}
export function createDefense(mode='assisted'){
 const s=createState(mode);
 Object.assign(s,{scenario:'defense',horizonRadius:0,escapeRadius:0,dockingRange:0,dockingSpeed:0});
 s.rescue={position:[...DEFENSE_STATION],docked:false};
 s.events=[];
 s.defense={station:100,escort:100,escortPosition:[...DEFENSE_ESCORT],engines:100,weapons:100,shields:100,torpedoes:4,repairKit:2,repairing:0,
   wave:1,enemies:[],selected:0,respawn:0,fireAt:0,torpedoAt:0,escortAt:1,defeated:0,range:null,onBearing:false,
   stationRange:0,canRepair:false,flash:null,hint:'',reason:'',shieldUp:true};
 spawn(s,1);update(s);return s;
}
function end(s,won,why){
 s.status=won?'won':'failed';s.phase=won?'complete':'failed';s.defense.reason=why;record(s,why);update(s);
}
function flash(s,from,to,kind){s.defense.flash={from:[...from],to:[...to],kind,until:s.time+.23};}
function hitEnemy(s,e,amount){
 if(e.hp<=0)return;
 e.hp=Math.max(0,e.hp-amount);
 if(!e.hp){s.defense.defeated++;record(s,e.name+' disabled.');}
}
function hitPlayer(s,amount,engine){
 const d=s.defense;
 const available=d.shieldUp?Math.min(s.shields,amount*(d.shields/100)):0;
 s.shields-=available;
 const penetration=amount-available;
 s.hull=Math.max(0,s.hull-penetration);
 if(penetration>0){
  const system=engine?'engines':d.weapons>d.shields?'weapons':'shields';
  const old=d[system];d[system]=Math.max(15,d[system]-penetration*(engine?2.6:1.35));
  if(old>65&&d[system]<=65)record(s,system[0].toUpperCase()+system.slice(1)+' damaged. Fall back to Kestrel for field repairs.');
 }
}
export function stepDefense(s,input={},dt=FIXED_STEP){
 if(s.status!=='active'||!Number.isFinite(dt)||dt<=0)return s;
 s._accumulator+=Math.min(dt,.25);
 while(s._accumulator+1e-10>=FIXED_STEP&&s.status==='active'){
  s._accumulator=Math.max(0,s._accumulator-FIXED_STEP);
  s.time+=FIXED_STEP;const d=s.defense;
  const thrust=d.repairing?0:.26+.74*d.engines/100;
  const scaled={...input,brake:d.repairing>0||input?.brake};
  for(const k of ['throttle','strafe','lift'])scaled[k]=(Number.isFinite(input?.[k])?input[k]:0)*thrust;
  const {power}=advanceFlight(s,scaled,FIXED_STEP,0);
  s.shields=Math.min(100,s.shields+power.recharge*.60*FIXED_STEP);
  if(d.repairing>0){
   d.repairing=Math.max(0,d.repairing-FIXED_STEP);
   if(d.repairing<1e-8){d.repairing=0;for(const k of ['engines','weapons','shields'])d[k]=Math.min(100,d[k]+55);s.hull=Math.min(100,s.hull+24);record(s,'Field repairs complete. Helm and tactical restored.');}
  }
  if(d.flash&&d.flash.until<s.time)d.flash=null;
  d.escortPosition=[DEFENSE_ESCORT[0]+4*Math.sin(s.time*.26),DEFENSE_ESCORT[1]+1.1*Math.sin(s.time*.43),DEFENSE_ESCORT[2]+5*(1-Math.cos(s.time*.26))];
  for(const e of d.enemies){
   if(e.hp<=0)continue;
   const delta=sub(DEFENSE_STATION,e.position), stationRange=mag(delta), playerRange=mag(sub(s.position,e.position));
   e.heading=unit(delta);
   if(stationRange>19)e.position=e.position.map((x,i)=>x+e.heading[i]*3.25*FIXED_STEP);
   if(e.shotAt>s.time)continue;
   e.shotAt=s.time+2.9+.21*e.id;
   if(playerRange<31&&e.id%2===0){
    flash(s,e.position,s.position,'enemy');hitPlayer(s,(s.power==='shields'?8:12)*(d.shieldUp?1:1.25),true);
   }else if(stationRange<=43){
    if(d.escort>0&&e.id%2===1){
     flash(s,e.position,d.escortPosition,'enemy');d.escort=Math.max(0,d.escort-9);
    } else {
     flash(s,e.position,DEFENSE_STATION,'enemy');d.station=Math.max(0,d.station-8);
    }
   }
  }
  const hostile=defenseTarget(s);
  if(hostile&&d.escort>0&&s.time>=d.escortAt&&mag(sub(hostile.position,d.escortPosition))<53){
   d.escortAt=s.time+2.8;flash(s,d.escortPosition,hostile.position,'escort');hitEnemy(s,hostile,12);
  }
  if(s.hull<=0)end(s,false,'Your ship was lost. Kestrel Station’s defense failed.');
  else if(d.station<=0)end(s,false,'Kestrel Station was lost before the raiders could be stopped.');
  else if(!hostile&&d.wave===WAVES.length)end(s,true,'Both waves repelled. Kestrel Station is secure.');
  else if(!hostile){
   if(s.phase==='defend'){s.phase='regroup';d.respawn=s.time+6;record(s,'First wave clear. Six seconds to regroup before the second wave.');}
   if(s.time>=d.respawn)spawn(s,d.wave+1);
  }
  update(s);
 }
 if(s._accumulator<1e-10)s._accumulator=0;
 return s;
}
export function actionDefense(s,name){
 if(name==='restart'||name==='retry')return Object.assign(s,createDefense(s.mode));
 if(name==='assisted'||name==='newtonian')return action(s,name);
 if(s.status!=='active')return s;
 const d=s.defense;
 if(name==='target'){
  const live=d.enemies.filter(e=>e.hp>0);if(live.length)d.selected=live[(live.findIndex(e=>e.id===d.selected)+1)%live.length].id;
 }else if(name==='toggle-shields'){d.shieldUp=!d.shieldUp;record(s,d.shieldUp?'Shields raised.':'Shields lowered.');}
 else if(name==='repair'){
  if(!d.canRepair)record(s,'Repairs require a kit, station range 20 or less, and speed 4 or below.');
  else if(s.hull===100&&['engines','weapons','shields'].every(k=>d[k]===100))record(s,'No detectable damage. Repair kit retained.');
  else {d.repairKit--;d.repairing=3;record(s,'Field repairs underway. Flight and weapons are offline for three seconds.');}
 }else if(name==='fire'||name==='torpedo'){
  const torp=name==='torpedo', weapon=torp?'torpedoAt':'fireAt', e=defenseTarget(s);
  if(s.time<d[weapon]||d.repairing>0)return s;
  if(!e||!d.onBearing||d.range>(torp?66:50)){record(s,'No firing solution. Bring the selected raider ahead and into range.');return s;}
  if(torp&&!d.torpedoes){record(s,'Torpedo rack empty.');return s;}
  if(torp)d.torpedoes--;
  d[weapon]=s.time+(torp?2:1.05);
  flash(s,s.position,e.position,torp?'torpedo':'phaser');
  hitEnemy(s,e,(torp?64:32)*(.48+.52*d.weapons/100));
 }else if(name?.startsWith?.('power-'))return action(s,name);
 update(s);return s;
}
