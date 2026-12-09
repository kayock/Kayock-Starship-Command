import test from 'node:test';
import assert from 'node:assert/strict';
import {bridgeStation} from './bridge-stations.mjs';
import {createLastCrossing,actionLastCrossing} from './last-crossing.mjs';
import {createExplore} from './explore.mjs';
import {createTactics,actionTactics,tacticalTarget} from './tactics.mjs';
const view=(role,s,over={})=>bridgeStation(role,{s,on:true,paused:false,...over});
test('tactical display reflects real selected weapon component and no fictional ship capabilities',()=>{
 const s=createTactics('assisted');
 assert.match(view('tactical',s,{tacticalTarget:tacticalTarget(s)}).info,/Aim hull/);
 actionTactics(s,'module-next');
 assert.match(view('tactical',s,{tacticalTarget:tacticalTarget(s)}).info,/Aim drive/);
 assert.equal(view('tactical',s,{paused:true}).actions.every(a=>a[2]),true);
 assert.deepEqual(view('tactical',{}).actions,[]);
});
test('crossing orders cannot be chosen twice through communications',()=>{
 const s=createLastCrossing('assisted');
 assert.deepEqual(view('communications',s).actions.map(a=>a[0]),['rescue','negotiate','withdraw']);
 actionLastCrossing(s,'negotiate');
 assert.match(view('communications',s).info,/committed: negotiate/);
 assert.deepEqual(view('communications',s).actions,[]);
});
test('operations cannot spend supplies in warp, without damage, or on a static imported snapshot',()=>{
 const s=createExplore('assisted');
 s.explore.supplies=1;
 assert.equal(view('operations',s).actions[1][2],true);
 s.hull=68;assert.equal(view('operations',s).actions[1][2],false);
 s.explore.transit=0;assert.equal(view('operations',s).actions.every(a=>a[2]),true);
 assert.deepEqual(view('operations',{explore:{},hull:68}).actions,[]);
});
test('medical exposes existing recovery action only with injury and supplies between sorties',()=>{
 const campaign={active:null,crew:[{role:'Helm',morale:66,injured:true}],ship:{spares:1}};
 const m=(on,extra={})=>view('medical',{}, {campaign,on,assigned:true,...extra});
 assert.match(m(true).info,/Helm 66%.*Recovering: Helm/);
 assert.equal(m(true).actions[0][2],true);
 assert.equal(m(false).actions[0][2],false);
 campaign.active={id:1};assert.equal(m(false).actions[0][2],true);
 campaign.active=null;campaign.ship.spares=0;assert.equal(m(false).actions[0][2],true);
 assert.deepEqual(m(false,{assigned:false}).actions,[]);
});
