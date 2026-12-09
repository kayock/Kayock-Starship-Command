export const BRIDGE_ROLES={helm:'Helm',science:'Science',engineering:'Engineering',tactical:'Tactical',communications:'Communications',operations:'Operations',medical:'Medical'};
const pct=n=>Number.isFinite(n)?Math.round(n)+'%':'—';
const unit=n=>Number.isFinite(n)?n.toFixed(1):'—';
export function bridgeStation(role,{s,on,paused,emergencyBrake,probe,scienceLabel,scienceDisabled,defenseTarget,tacticalTarget,campaign,assigned}){
 const live=on&&!paused;
 const keys=(...actions)=>actions.map(([id,label,off])=>[id,label,!live||!!off]);
 if(role==='helm')return {info:'Speed '+unit(s.speed)+' units/sec. '+(emergencyBrake?'Braking now.':'Automatic retro-thrust is available.'),actions:keys(['brake',emergencyBrake?'Cancel braking':'Emergency stop'])};
 if(role==='science')return {info:probe,actions:keys(['drop-probe',scienceLabel,scienceDisabled])};
 if(role==='engineering')return {info:'Power: '+s.power+'. Shields '+pct(s.shields)+'.',actions:keys(s.grid?['assist-crew','Next damage-control action (J)']:['cycle-power','Cycle power allocation'])};
 if(role==='tactical'){
  const t=s.tactics,d=s.defense;
  if(t)return {info:(tacticalTarget?'Drone '+(tacticalTarget.id+1):'No active contact')+' · Range '+unit(t.range)+' · Lock '+pct(t.lock*100)+' · Aim '+t.module+' · Torpedoes '+t.torpedoes,actions:keys(['target','Next target',!tacticalTarget],['module-next','Next aim point',!tacticalTarget],['toggle-shields',t.shieldsUp?'Lower shields':'Raise shields'])};
  if(d)return {info:(defenseTarget?.name??'No active contact')+' · Range '+unit(d.range)+' · '+(d.onBearing?' Firing bearing':'No firing bearing')+' · Kestrel hull '+pct(d.station),actions:keys(['target','Next target',!defenseTarget],['toggle-shields',d.shieldUp?'Lower shields':'Raise shields'])};
  return {info:'No tactical exercise or defense contact in this flight.',actions:[]};
 }
 const x=s.explore,g=s.grid,k=s.crossing;
 if(role==='communications'){
  if(k)return {info:k.choice?'Order committed: '+k.choice+'. '+k.hint:'Distress channel open. Orders are final for this sortie.',actions:k.choice?[]:keys(['rescue','Cross and rescue'],['negotiate','Request safe passage'],['withdraw','Withdraw to the marker'])};
  if(g)return {info:'Communications array '+pct(g.comms)+' · '+(g.canTransmit?'Departure link ready.':'Restore the array and approach the relay.'),actions:keys(['dock','Request departure clearance',!g.canTransmit])};
  if(x?.traffic){const t=x.traffic.find(o=>o.id==='freighter');
   return {info:(x.transit!=null?'Local channel unavailable during warp.':x.focus==='freighter'?x.hint:'Civilian traffic: '+t.name+'. Hailing selects the explicit contact and requests no transfer.'),actions:keys(['hail-traffic','Hail '+t.name,x.transit!=null])};
  }
  return {info:'No open communications channel in this flight.',actions:[]};
 }
 if(role==='operations'){
  if(!x?.traffic)return {info:'Hull '+pct(s.hull)+' · '+(x?'Imported snapshot: survey only, no traffic or supply services.':'No local supply network in this sortie.'),actions:[]};
  const warp=x.transit!=null;
  return {info:(x.cargoHold?'Supply pod aboard':'No cargo aboard')+' · Repair reserves '+x.supplies+' / 3 · Relay '+unit(x.gateRange)+' units · '+(warp?'In warp':x.route?'Route: '+x.route:'No route plotted'),
   actions:keys(x.cargoHold&&x.focus==='relay'?['dock','Deliver supply pod',warp]:['contact-relay','Track local relay',warp||x.focus==='relay'],['repair-supply','Use one repair reserve',warp||!x.supplies||s.hull>=100])};
 }
 if(role==='medical'){
  if(!campaign)return {info:'Practice flight. Persistent crew records are available in an Expedition.',actions:[]};
  const hurt=campaign.crew.filter(c=>c.injured).map(c=>c.role);
  const roster=campaign.crew.map(c=>c.role+' '+pct(c.morale)).join(' / ');
  const canTreat=!campaign.active&&!on&&hurt.length>0&&campaign.ship.spares>0;
  return {info:'Morale: '+roster+'. '+(hurt.length?'Recovering: '+hurt.join(', ')+'.':'No recorded injuries.')+' Repair kits: '+campaign.ship.spares+'. Treatment is only available between sorties.',
   actions:assigned?[['medical-treatment','Treat crew with one repair kit',!canTreat]]:[]};
 }
 return {info:'',actions:[]};
}
