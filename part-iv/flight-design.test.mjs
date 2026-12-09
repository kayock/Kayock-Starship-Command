import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {FLEET_SLOTS,normalizeFlightShip,readFlightBlueprint,flightShipProfile} from './flight-design.mjs';
import {createExpeditionStore} from './expedition.mjs';
import {createSaveStore} from './saves.mjs';
import {createTrainingSaveStore} from './training-saves.mjs';
import {createState} from './sim.mjs';
import {createTraining} from './training.mjs';
globalThis.ShipCore=createRequire(import.meta.url)('../core.js');

test('original Designer JSON supports all 16 families, size and palette',()=>{
 assert.equal(new Set(Object.values(FLEET_SLOTS).map(p=>p.shape)).size,4);
 for(let i=0;i<16;i++){
  const d={...ShipCore.preset(i),size:125,color:'#d35fc0',name:'KSV Variable '+i};
  const s=readFlightBlueprint(JSON.stringify({format:'kayock-starship-v1',design:d}));
  assert.deepEqual(s.design,d);
  const p=flightShipProfile(s);
  assert.equal(p.name,d.name);assert.equal(p.color,d.color);assert.equal(p.length,ShipCore.stats(d).length);
  assert.ok(['saucer','delta','hauler','ring','needle'].includes(p.shape));assert.ok(p.scale>1);
 }
});
test('default optional fields but reject unknown fields, shape data, controls and oversized or broken blueprints',()=>{
 const f=(d,extras)=>JSON.stringify({format:'kayock-starship-v1',design:d,...extras});
 assert.equal(readFlightBlueprint('\uFEFF'+f({name:'Survey Ω',family:2})).design.armor,ShipCore.defaults.armor);
 for(const d of [{name:'A',family:16},{name:'A',family:-1},{name:'A',family:1,size:201},{name:'A',family:1,color:['#445566']},
  {name:'A',family:1,vertices:[1,2,3]},{name:'A',family:1,engine:'file:hello'},{name:'Trojan\u202E',family:1},{family:1}]){
   assert.throws(()=>readFlightBlueprint(f(d)),/supported/);
 }
 assert.throws(()=>readFlightBlueprint('['),/valid JSON/);
 assert.throws(()=>readFlightBlueprint(' '.repeat(32000)+'雪'.repeat(300)),/32 KB/);
 assert.throws(()=>readFlightBlueprint(f({name:'A',family:2},{source:'https://example.org'})),/supported/);
 assert.equal(normalizeFlightShip(undefined),'wayfarer');
 assert.equal(normalizeFlightShip('constructor'),null);
});
const storage=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};};
const ship=()=>readFlightBlueprint(JSON.stringify({format:'kayock-starship-v1',design:{...ShipCore.preset(8),name:'KSV Aurora'}}));
test('practice and expedition saves keep blueprints and do not rewrite earlier flights',()=>{
 const mem=storage(),saves=createSaveStore(mem),training=createTrainingSaveStore(mem),exp=createExpeditionStore(mem);
 const old=createState();assert(saves.save(1,old));assert.equal(saves.load(1).flightShip,undefined);
 const active={...createTraining(),flightShip:ship()};assert(training.save(1,active));assert.deepEqual(training.load(1).flightShip,ship());
 const progress=exp.assign(2,ship());assert.equal(progress.ship.name,'KSV Aurora');assert.equal(progress.ship.hull,100);
 const p=exp.open(2);assert(p);assert.equal(exp.assign(2,'lantern'),null);
 assert.equal(exp.checkpoint(2,p.active.id,createTraining()),false);
 assert(exp.checkpoint(2,p.active.id,active));assert.deepEqual(exp.read(2).profile.active.flight.flightShip,ship());
 assert.equal(exp.read(1).kind,'empty');
});
