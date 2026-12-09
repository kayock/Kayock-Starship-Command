import {advanceFlight,createState,FIXED_STEP,telemetry} from './sim.mjs';

export const ENGINEERING_RELAY=[5,4,21];
export const REPAIR_DURATIONS={bus:4,drive:5,comms:3};
const sources=['aux','main','emergency'];
const modes=['assisted','newtonian'];
const tasks=['bus','drive','comms'];
const sub=(a,b)=>a.map((n,i)=>n-b[i]),mag=a=>Math.hypot(...a);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),num=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b;
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(n=>num(n,-1e6,1e6));
const health=['bus','drive','comms','sensors','life','thrusters','warp','shield','weapons','computer'];
const setpoint={bus:95,drive:86,comms:88};
const modeLabel={aux:'Auxiliary',emergency:'Emergency',main:'Main'};
function note(s,hint){
 const g=s.grid;g.hint=hint;s.events.push({time:s.time,text:hint});if(s.events.length>16)s.events.shift();
}
function sequence(s){
 const g=s.grid;
 return !g.isolated?'isolate':g.bus<70?'bus':!g.online?'main':g.drive<72?'drive':g.comms<65?'comms':'relay';
}
function measure(s){
 telemetry(s);
 const g=s.grid;g.range=mag(sub(s.position,ENGINEERING_RELAY));
 g.canTransmit=s.status==='active'&&g.online&&g.source==='main'&&g.isolated&&g.bus>=70&&g.drive>=72&&g.comms>=65&&g.warp>=70&&g.computer>=40&&g.range<=10&&s.speed<=4;
 g.red=g.oxygen<35||!g.online||g.reactorHeat>70||s.hull<45;
 if(s.status==='active')s.phase=sequence(s);
 s.rescue.canDock=g.canTransmit;s.rescue.inRange=g.range<=10;
}
export function engineeringDemand(s,inputs={}){
 const g=s.grid;
 const move=Math.min(1,Math.hypot(Number(inputs.throttle)||0,Number(inputs.strafe)||0,Number(inputs.lift)||0));
 const hasPower=g.source==='main'?g.online:g.source==='aux'?g.aux>0:g.emergency>0;
 const output=hasPower?(g.source==='main'?36+g.bus*.24:g.source==='aux'?26:14):0;
 const demands={
  oxygen:9, repairs:g.job?12:0, helm:4+move*10,
  shield:s.power==='shields'?13:4, services:4,
 };
 let reserve=output;
 const given={};
 const order=s.power==='engines'?['oxygen','helm','repairs','services','shield']:
  s.power==='shields'?['oxygen','shield','repairs','services','helm']:['oxygen','repairs','helm','services','shield'];
 for(const key of order){given[key]=Math.min(demands[key],reserve);reserve-=given[key];}
 return {output,demands,given,surplus:reserve,move};
}
export function createEngineering(mode='assisted'){
 const s=createState(mode);
 Object.assign(s,{scenario:'engineering',position:[0,4,82],horizonRadius:0,escapeRadius:0,dockingRange:10,dockingSpeed:4,hull:78,shields:31,events:[]});
 s.rescue={position:[...ENGINEERING_RELAY],docked:false};
 s.grid={source:'emergency',online:false,isolated:false,aux:72,emergency:74,oxygen:91,reactorHeat:24,
  bus:41,drive:34,comms:26,sensors:67,life:100,thrusters:71,warp:42,shield:58,weapons:49,computer:78,
  job:null,output:0,draw:0,thrust:0,range:0,canTransmit:false,red:true,hint:'',reason:'',reportedLow:false};
 note(s,'Engineering drill: isolate the arcing conduit, then switch to auxiliary power.');measure(s);return s;
}
function setSource(s,source){
 const g=s.grid;
 if(source===g.source)return;
 if(source==='main'){
  if(!g.isolated||g.bus<70){note(s,'Main reactor interlock: isolate the fault and repair the bus first.');return;}
  if(!g.online&&g.aux<8&&g.emergency<14){note(s,'Not enough reserve to excite the main reactor. Restore auxiliary power.');return;}
  if(!g.online){
   if(g.aux>=8)g.aux-=8;else g.emergency-=14;
   g.online=true;
  }
 }else if(g[source]<=0){note(s,modeLabel[source]+' reserve is empty.');return;}
 g.source=source;note(s,modeLabel[source]+' power connected.');
}
function assignTeam(s,which){
 const g=s.grid;
 if(!tasks.includes(which))return;
 if(g.job){note(s,'Repair team is already assigned. Cancel before changing their task.');return;}
 if(!g.isolated){note(s,'Repair team will not enter an energized fault. Isolate the conduit.');return;}
 if(which!=='bus'&&(!g.online||g.source!=='main')){note(s,'Propulsion and communications repair need a stable main reactor.');return;}
 if(g[which]>=setpoint[which]){note(s,which==='bus'?'Power bus is already repaired.':'That system is already repaired.');return;}
 const test={...s,grid:{...g,job:{which,left:REPAIR_DURATIONS[which]}}};
 if(engineeringDemand(test).given.repairs<8){note(s,'Insufficient repair power. Use auxiliary or main power and rebalance loads.');return;}
 g.job={which,left:REPAIR_DURATIONS[which]};note(s,'Repair team assigned to '+which+'. Keep their power available.');
}
function end(s,ok,reason){
 s.status=ok?'won':'failed';s.phase=ok?'complete':'failed';s.grid.reason=reason;s.grid.job=null;
 s.rescue.docked=ok;note(s,reason);measure(s);
}
export function nextEngineeringOrder(s){
 const next=sequence(s);
 return next==='isolate'?'isolate':next==='main'?'source-main':next==='relay'?'warp':
  next==='bus'&&s.grid.source==='emergency'?'source-aux':'crew-'+next;
}
export function actionEngineering(s,order){
 if(s.status!=='active')return s;
 const g=s.grid;
 if(modes.includes(order))s.mode=order;
 else if(['power-balanced','power-engines','power-shields'].includes(order))s.power=order.slice(6);
 else if(order==='isolate'&&!g.isolated){g.isolated=true;note(s,'Fault isolated. Auxiliary power will hold repairs and life support.');}
 else if(order?.startsWith('source-')&&sources.includes(order.slice(7)))setSource(s,order.slice(7));
 else if(order?.startsWith('crew-')&&tasks.includes(order.slice(5)))assignTeam(s,order.slice(5));
 else if(order==='cancel'&&g.job){g.job=null;note(s,'Repair team stood down. The ship is still recoverable.');}
 else if(order==='dock'||order==='warp'){
  if(!g.canTransmit)note(s,'Departure interlock: restore main power, drive and communications, then reach relay range 10 at speed 4 or less.');
  else end(s,true,'Relay handshake accepted. Warp system released. Ship and crew recovered.');
 }else if(order==='assist-crew')return actionEngineering(s,nextEngineeringOrder(s));
 else if(order==='diagnostics')note(s,g.isolated?'Fault isolated. Next: '+sequence(s)+'.':'Arcing conduit detected. Isolate it before deploying a repair team.');
 measure(s);return s;
}
export function stepEngineering(s,input={},dt=FIXED_STEP){
 if(s.status!=='active'||!num(dt,0,.25))return s;
 s._accumulator+=dt;
 const g=s.grid,h=FIXED_STEP;
 while(s._accumulator+1e-10>=h&&s.status==='active'){
  s._accumulator=Math.max(0,s._accumulator-h);s.time+=h;
  const q=engineeringDemand(s,input),{given}=q;
  g.output=q.output;g.draw=q.output-q.surplus;
  const fault=g.isolated?0:g.source==='aux'?1.1:3.1;
  if(g.source==='main'&&g.online){
   g.aux=Math.min(100,g.aux+h*(1+q.surplus*.10));g.emergency=Math.min(100,g.emergency+h*.56);
  }else if(g.source==='aux')g.aux=Math.max(0,g.aux-h*(.22+g.draw*.046+fault));
  else if(g.source==='emergency')g.emergency=Math.max(0,g.emergency-h*(.27+g.draw*.064+fault));
  if(g.source!=='main'&&g[g.source]===0){
   const fallback=g.source==='aux'?'emergency':'aux';
   if(g[fallback]>0){g.source=fallback;note(s,'Source exhausted. Automatic transfer to '+modeLabel[fallback].toLowerCase()+'.');}
  }
  g.reactorHeat=clamp(g.reactorHeat+h*(g.isolated?-4.8:2.9),0,100);
  if(!g.isolated&&g.reactorHeat>72){
   g.bus=Math.max(17,g.bus-h*2.4);g.computer=Math.max(42,g.computer-h*.56);
  }
  if(g.reactorHeat>91){s.hull=Math.max(0,s.hull-h*5);g.sensors=Math.max(22,g.sensors-h*1.3);}
  const life=given.oxygen>=7;
  g.oxygen=clamp(g.oxygen+h*(life?Math.max(1.2,2.5*g.life/100):given.oxygen>0?-1.4:-3.1),0,100);
  if(g.oxygen<30&&!g.reportedLow){g.reportedLow=true;note(s,'Life support reserve below 30%. Restore power before oxygen is depleted.');}
  if(g.oxygen>38)g.reportedLow=false;
  if(g.job&&given.repairs>=8){
   g.job.left=Math.max(0,g.job.left-h*(given.repairs/12));
   if(g.job.left<=1e-8){
    const k=g.job.which;g.job=null;g[k]=setpoint[k];
    if(k==='drive'){g.thrusters=95;g.warp=82;}
    if(k==='bus')g.computer=Math.max(g.computer,86);
    if(k==='comms')g.sensors=89;
    note(s,k==='bus'?'Main bus repaired. Bring the main reactor online.':k==='drive'?'Impulse and warp recovered. Repair communications next.':'Communications restored. Fly to the relay for clearance.');
   }
  }
  g.thrust=clamp((given.helm/Math.max(4,q.demands.helm))*g.drive/100*(g.source==='main'?1:g.source==='aux'?.73:.43),0,1);
  const scaled={...input};
  for(const k of ['throttle','strafe','lift'])scaled[k]=(Number.isFinite(input[k])?input[k]:0)*g.thrust;
  for(const k of ['yaw','pitch','roll'])scaled[k]=(Number.isFinite(input[k])?input[k]:0)*(.50+.50*g.thrusters/100);
  advanceFlight(s,scaled,h,0);
  s.heat=g.reactorHeat;
  s.shields=clamp(s.shields+h*(given.shield*g.shield/170-(g.isolated?0:1.2)),0,100);
  if(g.oxygen<=0||s.hull<=0)end(s,false,s.hull<=0?'Unisolated arcing overheated the hull. Isolate the fault first on retry.':'Life support exhausted. Restart the drill and restore electrical supply earlier.');
  else if(mag(sub(s.position,[0,4,82]))>250)end(s,false,'Ship left the recovery corridor. Restart and use the relay bearing.');
  measure(s);
 }
 return s;
}
export function validEngineeringSave(s){
 const g=s.grid;
 if(!g||!sources.includes(g.source)||!['online','isolated','canTransmit','red','reportedLow'].every(k=>typeof g[k]==='boolean')||
   ![...health,'aux','emergency','oxygen','reactorHeat'].every(k=>num(g[k],0,100))||
   !num(g.output,0,60)||!num(g.draw,0,60)||g.draw>g.output+.001||!num(g.thrust,0,1)||!num(g.range,0,1e6)||
   !['hint','reason'].every(k=>typeof g[k]==='string'&&g[k].length<=400)||!g.hint||
   !vec(s.rescue?.position)||!ENGINEERING_RELAY.every((v,i)=>s.rescue.position[i]===v)||s.beacons.length||
   Math.abs(g.range-mag(sub(s.position,ENGINEERING_RELAY)))>.001||g.source==='main'&&!g.online)return false;
 if(g.job!==null&&(!g.job||!tasks.includes(g.job.which)||!num(g.job.left,0,REPAIR_DURATIONS[g.job.which])||!g.isolated))return false;
 if(s.status==='active')return s.phase===sequence(s)&&!g.reason&&s.rescue.docked===false&&s.hull>0;
 return !!g.reason&&g.job===null&&(s.status==='won'?s.phase==='complete'&&s.rescue.docked===true:s.phase==='failed'&&!s.rescue.docked);
}
