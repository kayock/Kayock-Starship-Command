import {normalizeFlightShip,flightShipProfile} from './flight-design.mjs';
import {createSaveStore} from './saves.mjs';
import {createTrainingSaveStore} from './training-saves.mjs';
import {createCampaignSaveStore} from './campaign-saves.mjs';

export const EXPEDITION_NAMESPACE='kayock.part-iv.expedition.v1';
export const EXPEDITION_ROUTE=Object.freeze(['trinary','rescue','dying-star','nebula','defense','survey','titans','silent','last-crossing']);
const VERSION=1, slots=[1,2,3], roles=['Helm','Science','Engineering'];
const finite=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b;
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const crewFresh=()=>roles.map(role=>({role,xp:0,morale:70,injured:false}));
const initial=slot=>({version:VERSION,slot,sequence:0,next:0,active:null,history:[],ship:{name:'KSV Wayfarer',hull:100,spares:2},crew:crewFresh()});
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
export function expeditionNext(p){return EXPEDITION_ROUTE[p?.next??0]??null;}
export function expeditionHull(p){
 // An emergency drydock issues a temporary reserve hull if the previous ship was lost.
 return Math.max(60,p.ship.hull);
}
function flightSnapshot(scene,state){
 if(!object(state)||(state.scenario??'rescue')!==scene)return null;
 let value;
 const ephemeral={getItem:()=>value,setItem:(_,s)=>{value=s;}};
 const store=scene==='rescue'?createSaveStore(ephemeral):scene==='trinary'?createTrainingSaveStore(ephemeral):createCampaignSaveStore(ephemeral,scene);
 return store.save(1,state)?store.load(1):null;
}
function normalize(p,slot){
 if(!object(p)||p.version!==VERSION||p.slot!==slot||!int(p.sequence,0,999999)||
    !int(p.next,0,EXPEDITION_ROUTE.length)||!object(p.ship)||!normalizeFlightShip(p.ship.assignment)||p.ship.name!==flightShipProfile(p.ship.assignment).name||
    !finite(p.ship.hull,0,100)||!int(p.ship.spares,0,6)||!Array.isArray(p.crew)||p.crew.length!==roles.length||
    !p.crew.every((v,i)=>object(v)&&v.role===roles[i]&&int(v.xp,0,999999)&&int(v.morale,0,100)&&typeof v.injured==='boolean')||
    !Array.isArray(p.history)||p.history.length>20)return null;
 let last=0;
 for(const row of p.history){
  if(!object(row)||!int(row.id,last+1,p.sequence)||!EXPEDITION_ROUTE.includes(row.mission)||
     !['won','failed'].includes(row.status)||!finite(row.hull,0,100)||!finite(row.time,0,1e10))return null;
  last=row.id;
 }
 if(p.active!==null){
  if(!object(p.active)||p.active.id!==p.sequence||p.active.id<=last||
     p.active.mission!==expeditionNext(p)||typeof p.active.mission!=='string')return null;
  if(p.active.flight!==null){
   const f=flightSnapshot(p.active.mission,p.active.flight);
   if(!f||f.status!=='active'||JSON.stringify(normalizeFlightShip(f.flightShip))!==JSON.stringify(normalizeFlightShip(p.ship.assignment)))return null;
   p.active.flight=f;
  }
 }
 return p;
}
export function createExpeditionStore(storage){
 const key=slot=>EXPEDITION_NAMESPACE+'.'+slot;
 function read(slot){
  if(!slots.includes(slot))return {kind:'invalid',profile:null};
  try{
   const raw=storage?.getItem(key(slot));
   if(raw==null)return {kind:'empty',profile:initial(slot)};
   if(typeof raw!=='string'||raw.length>60000)return {kind:'invalid',profile:null};
   const p=normalize(JSON.parse(raw),slot);
   return p?{kind:'ready',profile:p}:{kind:'invalid',profile:null};
  }catch{return {kind:'invalid',profile:null};}
 }
 function write(p){
  try{
   const s=JSON.stringify(p);
   if(!storage||s.length>60000)return false;
   const checked=normalize(JSON.parse(s),p.slot);
   if(!checked)return false;
   storage.setItem(key(p.slot),JSON.stringify(checked));return true;
  }catch{return false;}
 }
 return {
  read,
  assign(slot,value){
   const p=read(slot).profile,assignment=normalizeFlightShip(value);
   if(!p||!assignment||p.active||!expeditionNext(p))return null;
   p.ship.assignment=assignment;p.ship.name=flightShipProfile(assignment).name;
   return write(p)?p:null;
  },
  open(slot){
   const {profile:p}=read(slot);
   if(!p||!expeditionNext(p)||p.active)return p?.active?p:null;
   if(p.sequence>=999999)return null;
   p.active={id:++p.sequence,mission:expeditionNext(p),flight:null};
   return write(p)?p:null;
  },
  checkpoint(slot,id,state){
   const p=read(slot).profile;
   if(!int(id,1,999999)||p?.active?.id!==id)return false;
   const f=flightSnapshot(p.active.mission,state);
   if(!f||f.status!=='active'||(p.active.flight&&p.active.flight.time>f.time+.01))return false;
   p.active.flight=f;return write(p);
  },
  finish(slot,id,state){
   const p=read(slot).profile;
   if(!int(id,1,999999)||p?.active?.id!==id)return null;
   const f=flightSnapshot(p.active.mission,state);
   if(!f||JSON.stringify(normalizeFlightShip(f.flightShip))!==JSON.stringify(normalizeFlightShip(p.ship.assignment))||!['won','failed'].includes(f.status)||(p.active.flight&&p.active.flight.time>f.time+.01))return null;
   const success=f.status==='won';
   const mission=p.active.mission, damage=Math.round(f.hull);
   const entry={id,mission,status:f.status,hull:damage,time:f.time};
   p.history=[...p.history,entry].slice(-20);p.active=null;
   p.ship.hull=damage;
   if(success){p.next++;p.ship.spares=Math.min(6,p.ship.spares+1);}
   p.crew=p.crew.map((c,i)=>({...c,xp:Math.min(999999,c.xp+(success?3:1)),
    morale:clamp(c.morale+(success?5:-7),0,100),injured:c.injured||((damage<55)&&(id%roles.length===i))}));
   return write(p)?p:null;
  },
  repair(slot){
   const p=read(slot).profile;
   if(!p||p.active||!p.ship.spares||p.ship.hull===100&&!p.crew.some(c=>c.injured))return null;
   p.ship.spares--;p.ship.hull=Math.min(100,expeditionHull(p)+28);
   p.crew=p.crew.map(c=>({...c,injured:false}));
   return write(p)?p:null;
  },
 };
}
