/** Part IV consumes the Designer's original, data-only v1 format. */
export const FLEET_SLOTS=Object.freeze({
 wayfarer:{name:'KSV Wayfarer',shape:'saucer',color:'#859eb5',accent:'#5ce8ff',length:340},
 peregrine:{name:'KSV Peregrine',shape:'delta',color:'#657d86',accent:'#98ff9e',length:94},
 caldera:{name:'KSV Caldera',shape:'hauler',color:'#b28067',accent:'#ffee81',length:218},
 lantern:{name:'KSV Lantern',shape:'ring',color:'#817da7',accent:'#bc8cff',length:145},
});
for(const p of Object.values(FLEET_SLOTS))Object.freeze(p);
export const DEFAULT_FLIGHT_SHIP='wayfarer';
export const MAX_BLUEPRINT_BYTES=32768;
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
const shapeMap=Object.freeze({saucer:'saucer',liner:'saucer',wedge:'delta',delta:'delta',corsair:'delta',gothic:'delta',
 hauler:'hauler',industrial:'hauler',tug:'hauler',sub:'hauler',rocket:'needle',torch:'needle',organic:'needle',
 sail:'ring',ring:'ring',crystal:'ring'});
// Undefined means a pre-integration save: Wayfarer. Null or a malformed value is invalid.
export function normalizeFlightShip(value, core=globalThis.ShipCore){
 if(value===undefined)return DEFAULT_FLIGHT_SHIP;
 if(typeof value==='string')return Object.hasOwn(FLEET_SLOTS,value)?value:null;
 if(!record(value)||Object.keys(value).length!==2||value.format!=='kayock-starship-v1'||!record(value.design)||!core)return null;
 const fields=Object.keys(core.defaults);
 if(Object.keys(value.design).some(k=>!fields.includes(k)))return null;
 const d=value.design;
 if(!Object.hasOwn(d,'name')||!Object.hasOwn(d,'family')||typeof d.name!=='string'||/[\p{Cc}\p{Cf}]/u.test(d.name))return null;
 for(const k of ['color','accent'])if(Object.hasOwn(d,k)&&typeof d[k]!=='string')return null;
 try{return {format:'kayock-starship-v1',design:core.validate({...core.defaults,...d,name:d.name.trim()})};}catch{return null;}
}
export function readFlightBlueprint(text,core){
 if(typeof text!=='string'||text.length>MAX_BLUEPRINT_BYTES||new TextEncoder().encode(text).length>MAX_BLUEPRINT_BYTES)throw Error('Blueprint is larger than 32 KB.');
 let parsed;
 try{parsed=JSON.parse(text.replace(/^\uFEFF/,''));}catch{throw Error('That file is not valid JSON.');}
 const checked=typeof parsed==='string'?null:normalizeFlightShip(parsed,core);
 if(typeof checked!=='object'||!checked)throw Error('Not a supported Starship Designer v1 blueprint. Check the filename and export again.');
 return checked;
}
export function flightShipProfile(value,core=globalThis.ShipCore){
 const s=normalizeFlightShip(value,core);
 if(!s||typeof s==='string')return FLEET_SLOTS[s??DEFAULT_FLIGHT_SHIP];
 const d=s.design,family=core.families[d.family];
 return {name:d.name,family:family[0],shape:shapeMap[family[4]],color:d.color,accent:d.accent,length:core.stats(d).length,
  scale:Math.min(1.28,Math.max(.78,Math.sqrt(d.size/100))),engine:d.engine,wing:d.wing,armor:d.armor,module:d.module,weapon:d.weapon,bridge:d.bridge};
}
