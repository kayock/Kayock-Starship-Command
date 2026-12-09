import {createTidal,stepTidal,actionTidal,tidalPicture,TIDAL_MARK,TIDAL_LOOKOUT,TIDAL_PERICENTER,TIDAL_WINDOW} from './tidal.mjs';
import {createPulsar,stepPulsar,actionPulsar,PULSAR_SITES} from './pulsar.mjs';
import {createPulsarView} from './pulsar-view.js';
import {BRIDGE_ROLES,bridgeStation} from './bridge-stations.mjs';
import {createFlightAudio,drawWarpVeil} from './warp-audio.mjs';
import {renderBudget,renderSize,frameStats,performanceAdvice} from './graphics.mjs';
import {PHOTO_DEFAULTS,photoSettings,photoCamera,orbitInput} from './photo.mjs';
import {createEngineering,stepEngineering,actionEngineering,nextEngineeringOrder,ENGINEERING_RELAY} from './engineering.mjs';
import {createTactics,stepTactics,actionTactics,practiceConfig,tacticalTarget} from './tactics.mjs';
import {drawTacticalEffects} from './tactics-view.js';
import {createExplore,stepExplore,actionExplore,createExploreStore,exploreTarget,exploreContacts,parseUniverse,normalizeExplore,MAX_SYSTEM_BYTES,EXPLORE_MODES,WARP_SECONDS} from './explore.mjs';
import {createExploreView} from './explore-view.js';
import {FLEET_SLOTS,DEFAULT_FLIGHT_SHIP,MAX_BLUEPRINT_BYTES,normalizeFlightShip,readFlightBlueprint,flightShipProfile} from './flight-design.mjs';
import {createExpeditionStore,expeditionNext,expeditionHull,EXPEDITION_ROUTE} from './expedition.mjs';
import {createState,step,action} from './sim.mjs';
import {createCosmos,createTidalView} from './cosmos.js';
import {createSilentView} from './silent-view.js';
import {createSilent,stepSilent,actionSilent,silentTarget,SILENT_BAY,SILENT_EXIT} from './silent.mjs';
import {createTitansView} from './titans-view.js';
import {createTitans,stepTitans,actionTitans,TITANS_RELAY,TITANS_LOOKOUT,TITANS_SAFE} from './titans.mjs';
import {createSurveyView} from './survey-view.js';
import {createSurvey,stepSurvey,actionSurvey,surveyTarget,surveySitePosition,SURVEY_SITES,SURVEY_HOME} from './survey.mjs';
import {createDefenseView} from './defense-view.js';
import {createDefense,stepDefense,actionDefense,defenseTarget,DEFENSE_STATION} from './defense.mjs';
import {createNebulaView} from './nebula-view.js';
import {createNebula,stepNebula,actionNebula,NEBULA_ENTRY,NEBULA_KNOT} from './nebula.mjs';
import {createTrinary} from './trinary.js';
import {createDyingStarView} from './dying-star-view.js';
import {createCrossingView} from './crossing-view.js';
import {createDyingStar,stepDyingStar,actionDyingStar} from './dying-star.mjs';
import {createLastCrossing,stepLastCrossing,actionLastCrossing} from './last-crossing.mjs';
import {createCampaignSaveStore} from './campaign-saves.mjs';
import {createBridgeView} from './bridge-view.mjs';
import {createTraining,stepTraining,actionTraining} from './training.mjs';
import {createShipView} from './ship-view.mjs';
import {createCrew} from './crew.mjs';
import {createSaveStore} from './saves.mjs';
import {createTrainingSaveStore} from './training-saves.mjs';
import {clips} from './crew-clips.mjs';
import {createGamepadController} from './gamepad.mjs';
import {mountGamepadUI} from './gamepad-ui.mjs';

const el=id=>document.getElementById(id);
const viewNames=['bridge','chase','external','tactical'];
const inputKeys=new Set(['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','KeyQ','KeyE','KeyR','KeyV','KeyZ','KeyX','Space']);
const held=new Set();
const p4Key='kayock.part-iv.settings.v1';
const vec=(x,y,z)=>[x,y,z], add=(a,b)=>a.map((v,i)=>v+b[i]), sub=(a,b)=>a.map((v,i)=>v-b[i]), scale=(a,f)=>a.map(v=>v*f);
const dp=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const mag=a=>Math.hypot(...a);
const norm=a=>scale(a,1/(mag(a)||1));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const limit=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const finiteVec=a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite);
const degrees=n=>n*Math.PI/180;
let state=createTraining(), started=false, paused=false, guide=false, previous=performance.now(), lastUpdate=0, lastSubtitle=0, lastStatus='', seen=new Set(), affectedCamera='chase', graphicsWarn='';
let station='helm', emergencyBrake=false, dirty=true, frameStamp=0, orderStamp='';
const missions={
 tidal:{create:createTidal,step:stepTidal,action:actionTidal,renderer:createTidalView,title:'Stellar Wake',headline:['Stellar','Wake'],kicker:'TIDAL DISRUPTION • T-14',sector:'UMBRA / L-14',brief:'Take a before image from the reference mark, retreat to the lookout, and record the debris. Scaled trajectory and colors; not a fluid or relativity calculation.',range:'Waypoint range',hazard:'Local radiation index',marker:'REFERENCE MARK',dock:'Take before image (F)',beacon:'Take before image (B)',ready:'tidal_ready'},
 pulsar:{create:createPulsar,step:stepPulsar,action:actionPulsar,renderer:createPulsarView,title:'Lighthouse Signal',headline:['Lighthouse','Signal'],kicker:'PULSAR SURVEY • P-12',sector:'VIOLET REACH / PSR-42',brief:'Fly two timing baselines, measure the sweeping pulse, and upload at the relay. The beam is colorized telemetry and the cadence and distances are scenario-scaled.',range:'Waypoint range',hazard:'Exposure index',marker:'TIMING BASELINE',dock:'Start receiver (F)',beacon:'Start receiver (B)',ready:'pulsar_ready'},
 engineering:{create:createEngineering,step:stepEngineering,action:actionEngineering,renderer:createNebulaView,title:'Cold Start · Damage Control',headline:['Cold','Start'],kicker:'ENGINEERING TRAINING',sector:'VIOLET REACH / RECOVERY RELAY',brief:'The reactor is offline and the ship is on emergency power. Contain the fault, restore systems, and get departure clearance at the relay.',range:'Relay range',hazard:'Reactor heat',marker:'RECOVERY RELAY',dock:'Relay handshake (F)',beacon:'Run diagnostics (B)',ready:'engineering_ready'},
 tactics:{create:createTactics,step:stepTactics,action:actionTactics,renderer:createDefenseView,title:'Tactical Simulator',headline:['Tactical','Simulator'],kicker:'VIRTUAL COMBAT RANGE',sector:'GRAYLINE PRACTICE RANGE',brief:'Configure the exercise. Aim to establish lock. Disable drones by targeting individual systems, or run a straight duel.',range:'Drone range',hazard:'Drones remaining',marker:'PRACTICE DRONE',dock:'Fire phasers (F)',beacon:'Next drone (T)',ready:'tactics_ready'},
 explore:{create:createExplore,step:stepExplore,action:actionExplore,renderer:createExploreView,title:'Free Exploration',headline:['Free','Exploration'],kicker:'SCIENCE SANDBOX',sector:'OPEN SECTOR',brief:'Choose a seeded sector or import a Universe Simulator snapshot. Fly at your own pace and log observations.',range:'Target clearance',hazard:'Bodies surveyed',marker:'SCIENCE TARGET',dock:'Survey target (F)',beacon:'Survey target (B)',ready:'explore_ready'},
 silent:{create:createSilent,step:stepSilent,action:actionSilent,renderer:createSilentView,title:'Silent Running',headline:['Silent','Running'],kicker:'EMERGENCY FLIGHT • 09',sector:'NACRE BELT / E-09',brief:'Your main drive is damaged. Slip past an automated patrol, repair at Nacre, and get clear on emergency power.',range:'Waypoint range',hazard:'Patrol lock',marker:'RELAY NACRE',dock:'Repair drive (F)',beacon:'Launch decoy (B)',ready:'silent_ready'},
 titans:{create:createTitans,step:stepTitans,action:actionTitans,renderer:createTitansView,title:'Titans of Gravity',headline:['Titans of','Gravity'],kicker:'BINARY MERGER • 08',sector:'TWOFOLD WELL / G-08',brief:'Deploy a timing relay, retreat beyond the exclusion boundary, then record the merger. Accelerated rehearsal; lensing and wave overlay are illustrative.',range:'Waypoint range',hazard:'Merger in',marker:'TIMING RELAY',dock:'Deploy relay (F)',beacon:'Deploy relay (B)',ready:'titans_ready'},
 survey:{create:createSurvey,step:stepSurvey,action:actionSurvey,renderer:createSurveyView,title:'Into the Unknown',headline:['Into the','Unknown'],kicker:'OPEN SURVEY • 07',sector:'OPALINE REACH / X-07',brief:'Chart three phenomena in any order. A fourth, uncatalogued signal is yours to investigate or leave behind.',range:'Survey target range',hazard:'Sector boundary',marker:'SURVEY GATE',dock:'Transmit at Survey Gate',beacon:'Start science scan (B)',ready:'survey_ready'},
 defense:{create:createDefense,step:stepDefense,action:actionDefense,renderer:createDefenseView,title:'Last Line of Defense',headline:['Last Line','of Defense'],kicker:'STATION DEFENSE • 06',sector:'KESTREL STATION / D-06',brief:'Two raider waves are inbound. Fight alongside your escort, protect Kestrel, and fall back for field repairs if a subsystem takes damage.',range:'Target range',hazard:'Station hull',marker:'KESTREL STATION',dock:'Field repair (J)',beacon:'Next target (T)',ready:'defense_ready'},
 nebula:{create:createNebula,step:stepNebula,action:actionNebula,renderer:createNebulaView,title:'Ghosts in the Nebula',headline:['Ghosts in','the Nebula'],kicker:'SEARCH AND RESCUE • 05',sector:'VEIL NEBULA / S-05',brief:'A distress call breaks through the fog. Follow the faint bearing, pulse the scanner, and get the survivors back out.',range:'Contact / buoy range',hazard:'Ion interference',marker:'DERELICT ARDENT',dock:'Dock with derelict',beacon:'Pulse scanner (B)',ready:'nebula_ready'},
 rescue:{create:createState,step,action,renderer:createCosmos,title:'Beyond the Brink',headline:['Beyond','the Brink'],kicker:'RESCUE OPERATION • 01',sector:'HORIZON SECTOR / K-04',brief:'A research ship is stranded outside the horizon. Close in, match its speed, take on its crew, and get out.',range:'Rescue range',hazard:'Horizon range',marker:'RV LANTERN',dock:'Dock / rescue',beacon:'Drop probe',ready:'ready'},
 trinary:{create:createTraining,step:stepTraining,action:actionTraining,renderer:createTrinary,title:'First Flight · Three Suns',headline:['First','Flight'],kicker:'CADET TRAINING • 02',sector:'THREE SUNS SECTOR / T-03',brief:'Three suns light your first docking run. Bring the ship up to speed, brake, and dock at Relay Three.',range:'Station range',hazard:'Course radius',marker:'RELAY THREE',dock:'Dock at Relay Three',beacon:'Deploy buoy',ready:'training_ready'},
 'dying-star':{create:createDyingStar,step:stepDyingStar,action:actionDyingStar,renderer:createDyingStarView,title:'The Dying Star',headline:['The','Dying Star'],kicker:'EVACUATION • 03',sector:'RED GIANT / E-19',brief:'A shock front is headed for a research outpost. Dock, decide how long you can wait for survivors, and fly clear.',range:'Outpost range',hazard:'Front to outpost',marker:'RESEARCH OUTPOST',dock:'Dock at outpost',beacon:'Deploy buoy',ready:'dying_ready'},
 'last-crossing':{create:createLastCrossing,step:stepLastCrossing,action:actionLastCrossing,renderer:createCrossingView,title:'The Last Crossing',headline:['The Last','Crossing'],kicker:'COMMAND EXERCISE • 04',sector:'DISPUTED TRANSIT CORRIDOR',brief:'A civilian freighter is in distress just beyond the line. Time is short and you have three imperfect choices: cross to rescue, negotiate, or withdraw.',range:'Freighter range',hazard:'Time remaining',marker:'DISTRESS FREIGHTER',dock:'Dock with freighter',beacon:'Deploy buoy',ready:'crossing_ready'}
};
const isTidal=()=>scene()==='tidal';
const isPulsar=()=>scene()==='pulsar';
const isEngineering=()=>scene()==='engineering';
const isTactics=()=>scene()==='tactics';
const isExplore=()=>scene()==='explore';
const isSilent=()=>scene()==='silent';
const isTitans=()=>scene()==='titans';
const isSurvey=()=>scene()==='survey';
const isDefense=()=>scene()==='defense';
const isNebula=()=>scene()==='nebula';
const scene=()=>state.scenario||'rescue',def=()=>missions[scene()],isTraining=()=>scene()==='trinary',isDying=()=>scene()==='dying-star',isCrossing=()=>scene()==='last-crossing';
function scenario(which,mode){return (missions[which]||missions.trinary).create(mode,which==='explore'?exploreConfig:which==='tactics'?tacticsConfig:undefined);}
let photoMode=null,photoDrag=null,photoPending=null,externalAngle=0,externalLast=0;
const reduceMotion=el('reduce-motion');
const reducedKey='kayock.part-iv.camera.reduce.v1';
try{const v=localStorage.getItem(reducedKey);reduceMotion.checked=v===null?matchMedia('(prefers-reduced-motion: reduce)').matches:v==='1';}catch{}
reduceMotion.onchange=()=>{try{localStorage.setItem(reducedKey,reduceMotion.checked?'1':'0');}catch{}dirty=true;};
let drawCount=0,drawDue=0,drawLast=0,metricAt=0,drawTimes=[],metricKey='',padSample=null,padCruise=false,padTarget=0,padNote='',padNoteUntil=0;
const marks=el('markers'),mc=marks.getContext('2d'),fallbackCanvas=el('space-fallback');
let render,activeRenderScene='',backupCtx,hardwareBackground=false;
function configureScene(){
 const key=scene(),d=def();
 if(activeRenderScene!==key){
  render?.dispose?.();render=null;activeRenderScene=key;
  try{render=d.renderer(el('cosmos'));}catch(e){console.warn(d.title+' shader fallback',e.message);}
  hardwareBackground=!!render;el('cosmos').hidden=!render;fallbackCanvas.hidden=!!render;
  if(!render){backupCtx??=fallbackCanvas.getContext('2d');graphicsWarn='WebGL2 unavailable • simplified viewscreen';}else graphicsWarn='';
 }
 el('viewport').dataset.scenario=key;el('splash').dataset.scene=key;
 el('sector-label').textContent=isExplore()?EXPLORE_MODES[state.explore.world.type].toUpperCase():d.sector;el('brief-kicker').textContent=d.kicker;
 el('brief-title').replaceChildren(document.createTextNode(d.headline[0]),document.createElement('br'),document.createTextNode(d.headline[1]));
 el('brief-copy').textContent=d.brief;el('mission-title').textContent=d.title;
 el('target-range-label').textContent=d.range;el('hazard-range-label').textContent=d.hazard;
 el('dock').textContent=d.dock;el('beacon').textContent=d.beacon;
 el('open-mission').hidden=true;syncExploreSettings();syncTacticsSettings();el('save-msg').textContent='';orderStamp='';dirty=true;
}
const bridge=createBridgeView(el('bridge-scene'));
let ship,contactView;
try { ship=createShipView(el('vessel'));contactView=createShipView(el('contact-vessel')); } catch(e){ console.warn('Hull view unavailable',e.message); }
let local; try{local=window.localStorage;}catch{}
const pad=createGamepadController({storage:local});
const controllerUI=mountGamepadUI(el('gamepad-settings'),pad);
let nextPadRefresh=0;
el('gamepad-settings').addEventListener('toggle',e=>{if(e.target.open&&started&&state.status==='active'&&!paused)togglePause();},true);
const shipPreferenceKey='kayock.part-iv.ship-preference.v1';
let importedShip=null,practiceShip=DEFAULT_FLIGHT_SHIP,activeShip=FLEET_SLOTS.wayfarer,importToken=0;
try{
 const raw=local?.getItem(shipPreferenceKey);
 if(raw&&raw.length<MAX_BLUEPRINT_BYTES){
  const p=JSON.parse(raw),imp=p.imported&&normalizeFlightShip(p.imported);
  importedShip=imp&&typeof imp==='object'?imp:null;
  practiceShip=p.pick==='imported'&&importedShip?importedShip:
   Object.hasOwn(FLEET_SLOTS,p.pick)?p.pick:DEFAULT_FLIGHT_SHIP;
 }
}catch{}
function rememberShip(){
 try{
  if(!local)return false;
  local.setItem(shipPreferenceKey,JSON.stringify({pick:typeof practiceShip==='string'?practiceShip:'imported',imported:importedShip}));
  return true;
 }catch{return false;}
}
function refreshShipyard(){
 const select=el('flight-ship');
 select.replaceChildren(...Object.entries(FLEET_SLOTS).map(([id,p])=>new Option(p.name,id)));
 if(importedShip)select.add(new Option(flightShipProfile(importedShip).name+' · imported','imported'));
 select.value=typeof practiceShip==='string'?practiceShip:'imported';
 const p=flightShipProfile(practiceShip);
 el('flight-ship-summary').textContent=p.name+' · '+p.length+' m'+(p.family?' · '+p.family+' · '+p.engine+' · '+p.armor:'');
}
function syncActiveShip(){
 activeShip=flightShipProfile(started||state.flightShip!==undefined?state.flightShip:practiceShip);
 el('active-flight-ship').textContent=(started?'Flying: ':'Next launch: ')+activeShip.name;
 dirty=true;
}
el('flight-ship').onchange=()=>{
 practiceShip=el('flight-ship').value==='imported'?importedShip:el('flight-ship').value;
 const saved=rememberShip();refreshShipyard();
 if(!started)syncActiveShip();
 el('flight-ship-msg').textContent=(started?'Next practice launch updated.':'Ship selected.')+(saved?'':' This browser did not save the preference.');
};
el('flight-blueprint').onchange=async()=>{
 const input=el('flight-blueprint'),file=input.files?.[0];input.value='';if(!file)return;
 const ticket=++importToken;
 try{
  if(file.size>MAX_BLUEPRINT_BYTES)throw Error('Blueprint is larger than 32 KB.');
  const design=readFlightBlueprint(await file.text());
  if(ticket!==importToken)return;
  importedShip=practiceShip=design;const saved=rememberShip();refreshShipyard();
  if(!started)syncActiveShip();
  el('flight-ship-msg').textContent='Imported '+flightShipProfile(design).name+' for the next practice launch.'+(saved?'':' This browser did not save the preference.');
 }catch(e){if(ticket===importToken)el('flight-ship-msg').textContent=e.message+' Previous ship kept.';}
};
const spare={getItem:()=>null,setItem:()=>{throw Error('Local saves unavailable');}};
const exploreSaves=createExploreStore(local??spare);
const exploreConfigKey='kayock.part-iv.explore.config.v1';
let exploreConfig={type:'rings',seed:1457},importedUniverse=null,pendingUniverse=0,explorePanelKey='';
try{
 const raw=local?.getItem(exploreConfigKey);
 if(raw&&raw.length<=96000){
  const c=normalizeExplore(JSON.parse(raw));if(c)exploreConfig=c;
  if(c?.type==='imported')importedUniverse=c;
 }
}catch{}
function syncExploreSettings(){
 const chosen=el('mission-select').value==='explore';
 const panel=el('explore-settings');
 if(panel.hidden&&chosen&&!campaignFlight)panel.open=true;
 panel.hidden=!chosen||!!campaignFlight;
 el('explore-panel').hidden=!isExplore()||!started;el('tactics-panel').hidden=!isTactics()||!started;el('damage-panel').hidden=!isEngineering()||!started;
 el('viewport').dataset.alert=started&&isEngineering()&&state.grid.red?'red':'';
 el('explore-type').querySelector('[value=imported]').disabled=!importedUniverse;
 el('explore-type').value=exploreConfig.type;
 el('explore-seed-row').hidden=exploreConfig.type==='imported';
 if(exploreConfig.type!=='imported')el('explore-seed').value=exploreConfig.seed;
}
function setExplorePending(config){
 exploreConfig=config;
 try{local?.setItem(exploreConfigKey,JSON.stringify(config));}catch{}
 syncExploreSettings();
 if(!started&&el('mission-select').value==='explore'){
  state=scenario('explore',el('mode').value);configureScene();refresh();
 }
}
el('explore-type').onchange=()=>{
 const type=el('explore-type').value;
 const next=type==='imported'?importedUniverse:normalizeExplore({type,seed:el('explore-seed').valueAsNumber});
 if(next)setExplorePending(next);
};
el('explore-seed').onchange=()=>{
 const cfg=normalizeExplore({type:el('explore-type').value,seed:el('explore-seed').valueAsNumber});
 if(cfg){setExplorePending(cfg);el('explore-import-msg').textContent='';}
 else {el('explore-import-msg').textContent='Enter a whole-number seed from 0 through 4,294,967,295.';syncExploreSettings();}
};
el('explore-import').onchange=async()=>{
 const input=el('explore-import'),file=input.files?.[0];input.value='';if(!file)return;
 const tag=++pendingUniverse;
 try{
  if(file.size>MAX_SYSTEM_BYTES)throw Error('System file exceeds 64 KiB.');
  const config=parseUniverse(await file.text());if(pendingUniverse!==tag)return;
  importedUniverse=config;setExplorePending(config);
  el('explore-import-msg').textContent=config.bodies.length+' bodies imported as a static snapshot. Launch this sector to fly it.';
 }catch(e){if(pendingUniverse===tag)el('explore-import-msg').textContent=e.message+' Previous sector kept.';}
};
el('explore-launch').onclick=onClick(()=>{if(!campaignFlight&&el('mission-select').value==='explore')newFlight();});
el('explore-target').onchange=()=>{
 if(isExplore()&&started){guide=false;const id=el('explore-target').value;inputAction((/^\d/.test(id)?'body-':'contact-')+id);}
};
const tacticsKey='kayock.part-iv.tactics.setup.v1';
let tacticsConfig={count:1,level:'cadet',escort:false};
try{const raw=local?.getItem(tacticsKey);if(raw&&raw.length<1000)tacticsConfig=practiceConfig(JSON.parse(raw))??tacticsConfig;}catch{}
function syncTacticsSettings(){
 const panel=el('tactics-settings'),chosen=el('mission-select').value==='tactics'&&!campaignFlight;
 if(panel.hidden&&chosen)panel.open=true;
 panel.hidden=!chosen;
 el('tactics-count').value=String(tacticsConfig.count);
 el('tactics-level').value=tacticsConfig.level;
 el('tactics-escort').checked=tacticsConfig.escort;
}
for(const id of ['tactics-count','tactics-level','tactics-escort'])el(id).onchange=()=>{
 const c=practiceConfig({count:Number(el('tactics-count').value),level:el('tactics-level').value,escort:el('tactics-escort').checked});
 if(c){tacticsConfig=c;try{local?.setItem(tacticsKey,JSON.stringify(c));}catch{}}
};
el('tactics-launch').onclick=onClick(()=>{if(!campaignFlight&&el('mission-select').value==='tactics')newFlight();});
el('sector-route').onchange=()=>{guide=false;inputAction('route-'+el('sector-route').value);};
el('sector-warp').onclick=onClick(()=>inputAction('warp'));
el('sector-repair').onclick=onClick(()=>inputAction('repair-supply'));
el('tactics-module').onchange=()=>inputAction('module-'+el('tactics-module').value);
const tacticsSaves=createCampaignSaveStore(local??spare,'tactics');
const saves=createSaveStore(local??spare), trainingSaves=createTrainingSaveStore(local??spare);
const dyingSaves=createCampaignSaveStore(local??spare,'dying-star'), crossingSaves=createCampaignSaveStore(local??spare,'last-crossing');
const nebulaSaves=createCampaignSaveStore(local??spare,'nebula');
const defenseSaves=createCampaignSaveStore(local??spare,'defense');
const surveySaves=createCampaignSaveStore(local??spare,'survey');
const tidalSaves=createCampaignSaveStore(local??spare,'tidal');
const pulsarSaves=createCampaignSaveStore(local??spare,'pulsar');
const titansSaves=createCampaignSaveStore(local??spare,'titans');
const silentSaves=createCampaignSaveStore(local??spare,'silent');
const engineeringSaves=createCampaignSaveStore(local??spare,'engineering');
const store=()=>isTidal()?tidalSaves:isPulsar()?pulsarSaves:isEngineering()?engineeringSaves:isTactics()?tacticsSaves:isExplore()?exploreSaves:isSilent()?silentSaves:isTitans()?titansSaves:isSurvey()?surveySaves:isDefense()?defenseSaves:isNebula()?nebulaSaves:isTraining()?trainingSaves:isDying()?dyingSaves:isCrossing()?crossingSaves:saves;
const expedition=createExpeditionStore(local??spare);
let campaignFlight=null,campaignProfile=null,campaignStamp='',campaignSavedAt=0,expeditionUIAt=0;
const campaignSlot=()=>Number(el('expedition-slot').value);
function refreshExpedition(){
 const slot=campaignSlot(),{kind,profile:p}=expedition.read(slot),on=campaignFlight?.slot===slot;
 const active=on&&started&&state.status==='active';
 const key=JSON.stringify([kind,p?.sequence,p?.next,p?.active?.id,p?.active?.flight?.time,p?.history.at(-1)?.id,
  p?.ship,p?.crew,slot,active,on]);
 if(key===campaignStamp)return;
 campaignStamp=key;
 const next=expeditionNext(p);
 el('expedition-info').textContent=!p?'This profile is unreadable. Pick another slot; the stored file was not overwritten.':
   kind==='empty'?'Independent campaign slot. Practice flights and saves stay separate.':
   p.next+' / '+EXPEDITION_ROUTE.length+' logged • '+p.ship.name+' • Hull '+p.ship.hull+'% • '+p.ship.spares+
   ' repair '+(p.ship.spares===1?'kit':'kits')+(next?' • Next: '+missions[next].title:' • Expedition complete');
 el('expedition-roster').replaceChildren(...(kind==='ready'&&p?p.crew.map(member=>{
  const node=document.createElement('li');node.textContent=member.role+': '+member.xp+' XP · morale '+member.morale+(member.injured?' · recovering':'');return node;
 }):[]));
 el('expedition-history').replaceChildren(...(p?.history??[]).slice(-5).reverse().map(entry=>{
  const node=document.createElement('li');node.textContent=missions[entry.mission].title+' · '+(entry.status==='won'?'cleared':'failed')+' · hull '+entry.hull+'%';return node;
 }));
 el('expedition-enter').textContent=kind==='empty'?'Begin expedition':active?'Sortie in progress':p?.active?'Resume sortie':next?'Launch next sortie':'Expedition complete';
 el('expedition-enter').disabled=active||!p||!next;
 el('expedition-ship').disabled=!p||!!p.active||!next;
 el('expedition-repair').disabled=!p||!!p.active||!p.ship.spares||p.ship.hull===100&&!p.crew.some(c=>c.injured);
 el('expedition-leave').hidden=!campaignFlight;
 el('expedition-slot').disabled=!!campaignFlight;
 el('mission-select').disabled=!!campaignFlight;
}
function campaignSave(){
 if(!campaignFlight||!started||state.status!=='active')return false;
 if(!expedition.checkpoint(campaignFlight.slot,campaignFlight.id,state))return false;
 campaignSavedAt=state.time;return true;
}
function enterExpedition(){
 const slot=campaignSlot(),p=expedition.open(slot);
 if(!p?.active){el('expedition-msg').textContent='No uncompleted sortie could be opened.';refreshExpedition();return;}
 campaignFlight={slot,id:p.active.id};campaignProfile=p;campaignSavedAt=0;
 el('mission-select').value=p.active.mission;
 if(p.active.flight){restoreFlight(p.active.flight);el('expedition-msg').textContent='Expedition flight restored, paused.';}
 else {
  newFlight();
  el('expedition-msg').textContent=p.ship.hull<60?'Emergency reserve hull issued at 60%.':'Expedition sortie started.';
 }
 refreshExpedition();
}
function leaveExpedition(){
 if(!campaignFlight)return;
 if(state.status==='active'&&!campaignSave()){
  el('expedition-msg').textContent='Could not checkpoint the sortie; practice switch was cancelled.';return;
 }
 campaignFlight=null;campaignProfile=null;
 state=scenario(el('mission-select').value,el('mode').value);started=false;paused=false;guide=false;dirty=true;
 crew.reset();el('log').replaceChildren();el('subtitle').textContent='';el('result').hidden=true;el('splash').hidden=false;
 configureScene();syncActiveShip();refresh();refreshExpedition();
 el('expedition-msg').textContent='Practice mode. Resume the expedition here when ready.';
}
const crew=createCrew({clips,audio:el('crew-audio'),onLine:line=>{
 const t=(line.speaker?line.speaker+' · ':'')+line.text;
 el('subtitle').textContent=t;lastSubtitle=performance.now();
 const row=document.createElement('li'); row.textContent=t;
 el('log').prepend(row); while(el('log').children.length>14)el('log').lastChild.remove();
}});
try{const opt=JSON.parse(localStorage.getItem(p4Key)||'{}');for(const k of ['quality','mode','camera','volume']){if(opt[k]!=null){const prev=el(k).value;el(k).value=opt[k];if(!el(k).value)el(k).value=prev;}}el('voice').checked=opt.voice===true;if(Object.hasOwn(missions,opt.activeScene)){el('mission-select').value=opt.activeScene;state=scenario(opt.activeScene,el('mode').value);}}catch{}
const requestedMission=new URLSearchParams(location.search).get('mission');
if(Object.hasOwn(missions,requestedMission)){el('mission-select').value=requestedMission;state=scenario(requestedMission,el('mode').value);}
crew.setVoice(el('voice').checked);crew.setVolume(Number(el('volume').value)/100);
function options(){
 const msg={};for(const k of ['quality','mode','camera','volume'])msg[k]=el(k).value;msg.voice=el('voice').checked;msg.activeScene=scene();
 try{localStorage.setItem(p4Key,JSON.stringify(msg))}catch{}
}
const effectsKey='kayock.part-iv.sfx.v1',fx=createFlightAudio(),fxControl=el('flight-sfx'),fxVolume=el('sfx-volume');
try{
 const f=JSON.parse(localStorage.getItem(effectsKey)||'{}');
 fxControl.checked=f.enabled===true;
 if(Number.isFinite(f.volume))fxVolume.value=String(limit(f.volume,0,100));
}catch{}
fx.setVolume(fxVolume.valueAsNumber/100);
function fxPrefs(){try{localStorage.setItem(effectsKey,JSON.stringify({enabled:fxControl.checked,volume:fxVolume.valueAsNumber}));}catch{}}
fxControl.onchange=()=>{fxPrefs();fx.enable(fxControl.checked).then(()=>{dirty=true;syncFxIndicator();});};
function syncFxIndicator(){
 const sfxStatus=el('sfx-status');
 sfxStatus.dataset.engine=fx.status;sfxStatus.dataset.level=fx.meter().toFixed(6);
 sfxStatus.textContent=fxControl.checked?(fx.status==='unavailable'?'Effects unavailable on this browser.':fx.status!=='running'?'Enable playback with Start, Resume, or the effects switch.':''):'';
}
fxVolume.oninput=()=>{fxPrefs();fx.setVolume(fxVolume.valueAsNumber/100);};
for(const id of ['start','explore-launch','pause','restart'])el(id).addEventListener('click',e=>{if(e.isTrusted&&fxControl.checked&&fx.status!=='running')fx.enable(true);});
const warpLayer=el('warp-veil'),warpCtx=warpLayer.getContext('2d');
function warpFX(){
 const transit=isExplore()?state.explore.transit:null;
 warpLayer.hidden=transit==null;
 photoView.dataset.warp=transit==null?'off':reduceMotion.checked?'steady':'moving';
 if(transit==null||!warpCtx)return;
 const [w,h]=size(warpCtx,currentBudget);drawWarpVeil(warpCtx,w,h,transit/WARP_SECONDS,reduceMotion.checked,currentBudget);
}
const displayKey='kayock.part-iv.display.v1';
let display={scale:1,fps:0,particles:true,lensing:true},currentBudget=renderBudget(el('quality').value,display);
function syncDisplay(){
 el('render-scale').value=String(Math.round(display.scale*100));el('resolution-value').textContent=el('render-scale').value+'%';
 el('render-fps').value=String(display.fps);el('render-particles').checked=display.particles;el('render-lensing').checked=display.lensing;
 currentBudget=renderBudget(el('quality').value,display);metricKey='';dirty=true;
 el('render-status').textContent='Effective limit '+currentBudget.fps+' FPS.';
}
try{
 const d=JSON.parse(localStorage.getItem(displayKey)||'{}');
 display={scale:Number.isFinite(d.scale)?limit(d.scale,.5,1.25):1,fps:[24,30,45,60].includes(d.fps)?d.fps:0,particles:d.particles!==false,lensing:d.lensing!==false};
}catch{}
syncDisplay();
for(const id of ['render-scale','render-fps','render-particles','render-lensing'])el(id).oninput=()=>{
 display={scale:el('render-scale').valueAsNumber/100,fps:Number(el('render-fps').value),particles:el('render-particles').checked,lensing:el('render-lensing').checked};
 try{localStorage.setItem(displayKey,JSON.stringify(display));}catch{}
 syncDisplay();
};
el('render-advice').onclick=()=>{const q=el('quality').value,b=currentBudget;
 el('render-status').textContent=performanceAdvice(q,paused?null:frameStats(drawTimes),b.fps,hardwareBackground);
};
function apply(name){const n=def().action(state,name);if(n!==undefined)state=n;return state;}
function onClick(fn){return e=>{fn(e);e.currentTarget.blur()};}
function newFlight(){crew.reset();el('log').replaceChildren();el('subtitle').textContent='';state=scenario(el('mission-select').value,el('mode').value);if(campaignFlight&&campaignProfile&&!isTraining())state.hull=expeditionHull(campaignProfile);configureScene();if(isExplore())el('explore-settings').open=false;if(isTactics())el('tactics-settings').open=false;el('power').value='balanced';emergencyBrake=false;el('result').hidden=true;el('splash').hidden=true;state.flightShip=campaignFlight?(campaignProfile?.ship.assignment??DEFAULT_FLIGHT_SHIP):practiceShip;started=true;syncActiveShip();paused=false;guide=false;padCruise=false;padTarget=0;padNote='';seen=new Set();lastStatus='';el('guide').textContent='Rescue assist';el('pause').textContent='Pause';crew.announce(def().ready);options();if(campaignFlight)campaignSave();refresh();}
function inputAction(name){if(isExplore()&&(name==='target'||(state.explore.focus==='cargo'&&['dock','beacon','drop-probe'].includes(name))))guide=false;if(!started||paused||state.status!=='active')return; if(isEngineering()){
  const before=state.phase;
  apply(name==='drop-probe'?'diagnostics':name);
  if(before==='isolate'&&state.phase==='bus')crew.announce('engineering_isolated');
  if(name==='source-main'&&state.grid.online)crew.announce('engineering_main');
  dirty=true;refresh();return;
 }
 if(isTactics()){
  apply(name==='dock'?'fire':name==='drop-probe'?'target':name);dirty=true;refresh();return;
 }
 const before=state.beacons?.length||0, old=state.phase;if(['rescue','negotiate','withdraw','launch','depart'].includes(name)||(isSurvey()&&(['return','target'].includes(name)||name.startsWith('site-'))))guide=false;apply(isDefense()?(name==='dock'?'repair':name==='drop-probe'?'target':name):scene()!=='rescue'&&name==='drop-probe'?'beacon':name);
 if((name==='beacon'||name==='drop-probe')&&(state.beacons?.length||0)>before)crew.announce(isTraining()?'training_buoy':scene()==='rescue'?'beacon':'mission_buoy');
 if(isNebula()&&old==='search'&&state.phase==='approach')crew.announce('nebula_lock');
 if(name==='dock'&&state.phase!==old){if(isNebula())crew.announce('nebula_return');else if(isSilent())crew.announce('silent_repair');else if(isDying())crew.announce('dying_board',{priority:2});else if(scene()==='rescue')crew.announce('rescued',{priority:2});guide=false;}
 if(name==='power-engines')crew.announce('engines');if(name==='power-shields')crew.announce('shields');
 refresh();
}
function toggleGuide(){if((isExplore()&&state.explore.transit!=null)||!started||paused||state.status!=='active'||state.phase==='boarding'||(isNebula()&&!state.nebula.acquired)||(isCrossing()&&!state.crossing?.choice))return;guide=!guide;el('guide').textContent=guide?'Cancel assist':isSilent()?'Waypoint assist':isTitans()?'Flight assist':isSurvey()?'Survey autopilot':state.phase==='escape'?'Escape assist':scene()==='rescue'?'Rescue assist':'Approach assist';}
function togglePause(){if(photoMode||!started||state.status!=='active')return;paused=!paused;padCruise=false;dirty=true;if(paused&&campaignFlight)campaignSave();el('pause').textContent=paused?'Resume':'Pause';refresh();}
function nextCamera(){if(photoMode)return;dirty=true;el('camera').value=viewNames[(viewNames.indexOf(el('camera').value)+1)%viewNames.length];options();}
el('start').onclick=onClick(newFlight);
el('open-mission').onclick=onClick(newFlight);
el('mission-select').onchange=()=>{
 if(!started){ state=scenario(el('mission-select').value,el('mode').value);configureScene();options();refresh();return; }
 syncExploreSettings();syncTacticsSettings();el('open-mission').hidden=(el('mission-select').value===scene()||['explore','tactics'].includes(el('mission-select').value));
};
el('view-now').onclick=onClick(nextCamera);
let bridgeOrderStamp="", bridgePrimary=null;
for(const button of document.querySelectorAll('[data-station]'))button.onclick=onClick(()=>{
 station=button.dataset.station; for(const b of document.querySelectorAll('[data-station]'))b.setAttribute('aria-pressed',String(b===button)); dirty=true;refresh();
});
function bridgeAction(name){
 if(name==='medical-treatment'){
  if(!campaignFlight||state.status==='active'||expedition.read(campaignFlight.slot).profile?.active)return;
  el('expedition-repair').click();refresh();return;
 }
 if(!started||paused||state.status!=='active')return;
 if(name==='brake'){emergencyBrake=!emergencyBrake;guide=false;}
 else if(name==='hail-traffic'){
  if(!isExplore()||!state.explore.traffic||state.explore.transit!=null)return;
  guide=false;inputAction('contact-freighter');inputAction('dock');
 }
 else if(name==='cycle-power'){
  const order=['balanced','engines','shields'];
  const next=order[(order.indexOf(state.power)+1)%order.length];el('power').value=next;inputAction('power-'+next);
 }
 else {if(name==='contact-relay')guide=false;inputAction(name);}
 dirty=true;refresh();
}
el('station-primary').onclick=onClick(()=>{if(bridgePrimary)bridgeAction(bridgePrimary);});
function refreshBridge(s,on,defenseTarget,tacticalTarget){
 const crewProfile=station==='medical'&&campaignFlight?expedition.read(campaignFlight.slot).profile:null;
 const {info,actions}=bridgeStation(station,{s,on,paused,emergencyBrake,defenseTarget,tacticalTarget,
   probe:el('probe').textContent,scienceLabel:el('beacon').textContent,scienceDisabled:el('beacon').disabled,
   campaign:crewProfile,assigned:!!campaignFlight});
 el('station-title').textContent=BRIDGE_ROLES[station];
 el('station-info').textContent=info;
 const primary=el('station-primary'),first=actions[0];
 bridgePrimary=first?.[0]??null;
 primary.hidden=!first;primary.disabled=!first||first[2];
 primary.dataset.bridgeAction=bridgePrimary??'';
 primary.textContent=first?.[1]??'';
 const extra=actions.slice(1),stamp=JSON.stringify(extra);
 if(stamp===bridgeOrderStamp)return;
 bridgeOrderStamp=stamp;
 el('station-extra').replaceChildren(...extra.map(([id,label,disabled])=>{
  const button=document.createElement('button');button.type='button';button.dataset.bridgeAction=id;
  button.textContent=label;button.disabled=disabled;button.onclick=onClick(()=>bridgeAction(id));return button;
 }));
}
el('retry').onclick=onClick(()=>campaignFlight?enterExpedition():newFlight());
el('restart').onclick=onClick(()=>{if(!campaignFlight)newFlight();});
try{
 const last=local?.getItem('kayock.part-iv.last-expedition');
 if(['1','2','3'].includes(last))el('expedition-slot').value=last;
}catch{}
el('expedition-slot').onchange=()=>{
 try{local?.setItem('kayock.part-iv.last-expedition',el('expedition-slot').value);}catch{}
 el('expedition-msg').textContent='';refreshExpedition();
};
el('expedition-enter').onclick=onClick(enterExpedition);
el('expedition-leave').onclick=onClick(leaveExpedition);
el('expedition-ship').onclick=onClick(()=>{
 const p=expedition.assign(campaignSlot(),practiceShip);
 el('expedition-msg').textContent=p?p.ship.name+' assigned. Hull and crew progress kept.':'Ship assignment is unavailable during an active sortie.';
 refreshExpedition();
});
el('expedition-repair').onclick=onClick(()=>{
 const p=expedition.repair(campaignSlot());
 el('expedition-msg').textContent=p?'Repair kit used. Hull '+p.ship.hull+'%; recovering crew cleared for duty.':'Repairs are unavailable during an active sortie.';
 refreshExpedition();
});
el('save').onclick=onClick(()=>{
 el('save-msg').textContent=campaignFlight?(campaignSave()?'Expedition checkpoint saved.':'No in-progress expedition flight to save.'):
  started&&store().save(Number(el('slot').value),state)?'Flight saved in this browser for this mission.':'Start a flight first, or check browser storage.';
});
el('load').onclick=onClick(()=>{
 if(campaignFlight){
  el('save-msg').textContent='Expedition resumes from its own panel. Leave for practice to load a practice save.';return;
 }
 const restored=store().load(Number(el('slot').value));
 if(!restored){el('save-msg').textContent='No valid flight in that slot.';return;}
 restoreFlight(restored);
 el('save-msg').textContent=state.status==='active'?'Flight restored and paused.':'Mission result restored.';
});
function restoreFlight(restored){
 if(restored.scenario==='explore'&&restored.explore.world.type==='imported')importedUniverse=restored.explore.world;
 crew.reset();el('log').replaceChildren();el('subtitle').textContent='';state=restored;seen=new Set();
 emergencyBrake=false;padCruise=false;campaignSavedAt=state.time;
 started=true;syncActiveShip();paused=true;guide=false;lastStatus='';dirty=true;configureScene();if(isExplore())el('explore-settings').open=false;if(isTactics())el('tactics-settings').open=false;el('splash').hidden=true;el('result').hidden=true;
 el('mode').value=state.mode;el('power').value=state.power;el('pause').textContent='Resume';refresh();
 options();
}
el('pause').onclick=onClick(togglePause);el('guide').onclick=onClick(toggleGuide);
el('dock').onclick=onClick(()=>inputAction('dock'));el('beacon').onclick=onClick(()=>inputAction('drop-probe'));
el('power').onchange=()=>inputAction('power-'+el('power').value);
el('mode').onchange=()=>{if(started)apply(el('mode').value);options();};
el('voice').onchange=()=>{crew.setVoice(el('voice').checked);options();};
el('volume').oninput=()=>{crew.setVolume(Number(el('volume').value)/100);options();};
el('camera').onchange=()=>{dirty=true;options();};el('quality').onchange=()=>{syncDisplay();options();};
document.addEventListener('keydown',e=>{
 if(photoMode){
  if(e.code==='Escape'||e.code==='KeyO'&&!e.target.matches?.('input,select')){e.preventDefault();exitPhoto();}
  return;
 }
 if(e.target.matches?.('input,select,textarea,button,summary')||e.ctrlKey||e.altKey||e.metaKey)return;
 if(inputKeys.has(e.code)){held.add(e.code);e.preventDefault();return;}
 if(e.repeat)return;
 if(e.code==='KeyO'){e.preventDefault();enterPhoto();return;}
 if(e.code==='KeyC')nextCamera();if(e.code==='KeyP')togglePause();
 if(isExplore()&&e.code==='KeyL')inputAction('warp');
 if(isEngineering()){
  const order={KeyB:'diagnostics',KeyF:'dock',KeyJ:'assist-crew'}[e.code];if(order)inputAction(order);
 }else if(isDefense()||isTactics()){
  const order={KeyB:'target',KeyF:'fire',KeyG:'torpedo',KeyT:'target',KeyH:'toggle-shields',KeyJ:isTactics()?'module-next':'repair'}[e.code];
  if(order)inputAction(order);
 }else{if(e.code==='KeyB')inputAction('drop-probe');if(e.code==='KeyH'&&isSilent())inputAction('quiet');if(e.code==='KeyT'&&(isSurvey()||isExplore()))inputAction('target');if(e.code==='KeyF')inputAction('dock');}
});
document.addEventListener('keyup',e=>held.delete(e.code));
window.addEventListener('blur',()=>{held.clear();padCruise=false;});
window.addEventListener('resize',()=>{dirty=true;});
window.addEventListener('pagehide',()=>{if(campaignFlight)campaignSave();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&campaignFlight)campaignSave();held.clear();previous=performance.now();metricKey='';dirty=true;});
for(const b of document.querySelectorAll('[data-hold]')){
 b.addEventListener('pointerdown',e=>{b.setPointerCapture(e.pointerId);held.add(b.dataset.hold);e.preventDefault();});
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,()=>held.delete(b.dataset.hold));
}
const axis=(p,n)=>Number(held.has(p))-Number(held.has(n));
function pilot(){
 const x={throttle:axis('KeyW','KeyS'),strafe:axis('KeyE','KeyQ'),lift:axis('KeyR','KeyV'),yaw:axis('KeyD','KeyA'),pitch:axis('ArrowUp','ArrowDown'),roll:axis('KeyX','KeyZ'),brake:held.has('Space')};
 const padValues=padSample?.values;
 if(padValues&&padSample.connected&&document.hasFocus()&&!el('gamepad-settings').querySelector('details[open]')&&!pad.isCapturing()){
  const mix=(k)=>limit(x[k]+(Number.isFinite(padValues[k])?padValues[k]:0),-1,1);
  for(const k of ['throttle','strafe','lift','yaw','pitch','roll'])x[k]=mix(k);
  x.brake||=!!padValues.brake;
  const edge=padSample.pressed??{};
  if(edge.throttleToggle&&!paused){padCruise=!padCruise;padNote=padCruise?'Digital impulse hold on':'Digital impulse hold off';padNoteUntil=performance.now()+1500;}
  if(x.brake||x.throttle<0||paused)padCruise=false;
  if(padCruise&&x.throttle===0)x.throttle=1;
  if(edge.camera)nextCamera();
  if(edge.pause)togglePause();
  if(edge.dock)inputAction('dock');
  if(edge.beacon||edge.dropProbe)inputAction('drop-probe');
  if(edge.launch&&isDying())inputAction('launch');
  if(edge.target){if(isDefense()||isTactics()||isSurvey()||isExplore())inputAction('target');else{padTarget++;padNote='Target highlighted';padNoteUntil=performance.now()+1800;}}
  if(edge.shield){if(isDefense()||isTactics())inputAction('toggle-shields');else if(isSilent())inputAction('quiet');else{const p=state.power==='shields'?'balanced':'shields';if(!paused){el('power').value=p;inputAction('power-'+p);}}}
  if(isDefense()||isTactics()){if(edge.fire)inputAction('fire');if(edge.torpedo)inputAction('torpedo');}
  if(edge.warp&&(isEngineering()||(isExplore()&&state.explore.traffic)))inputAction('warp');
  if((!isDefense()&&!isTactics()&&(edge.fire||edge.torpedo))||edge.warp&&!isEngineering()&&!(isExplore()&&state.explore.traffic)){padNote=isDefense()||isTactics()?'Warp is unavailable in this scenario.':'Weapons are available in Tactical Simulator, Last Line of Defense and Fleet Combat.';padNoteUntil=performance.now()+2400;}
 }else padCruise=false;
 if(guide&&Object.values(x).some(x=>x!==false&&x!==0)){guide=false;el('guide').textContent=state.phase==='escape'?'Escape assist':'Rescue assist';}
 if(emergencyBrake){if(mag(state.velocity)<.3)emergencyBrake=false;return {...x,throttle:0,lift:0,strafe:0,brake:true};}
 if(!guide)return x;
 if(isEngineering()){
  const delta=sub(ENGINEERING_RELAY,state.position),r=mag(delta),n=norm(delta),side=dp(n,state.right),up=dp(n,state.up);
  const desired=scale(sub(scale(n,limit((r-4.7)*.55,0,13)),state.velocity),.52);
  return {...x,yaw:Math.abs(side)<.013&&dp(n,state.forward)<0?.52:limit(side*2,-1,1),pitch:limit(up*2,-1,1),
   throttle:limit(dp(desired,state.forward),-1,1),strafe:limit(dp(desired,state.right),-1,1),lift:limit(dp(desired,state.up),-1,1)};
 }
 if(isTactics()){
  const t=tacticalTarget(state);if(!t)return x;
  const n=norm(sub(t.position,state.position)),side=dp(n,state.right),up=dp(n,state.up);
  return {...x,yaw:Math.abs(side)<.014&&dp(n,state.forward)<0?.56:limit(side*2,-1,1),pitch:limit(up*2,-1,1),brake:true};
 }
 if(isExplore()){
  if(state.explore.charge>0)return {...x,brake:true};
  const b=exploreTarget(state),delta=sub(b.position,state.position),r=mag(delta),n=norm(delta);
  const halt=b.radiusWorld+(state.explore.focus?(b.id==='relay'?3.1:2.5):15),side=dp(n,state.right),up=dp(n,state.up),facing=dp(n,state.forward);
  const goal=scale(n,limit((r-halt)*.52,-5,20)),desire=scale(sub(goal,state.velocity),.53);
  return {...x,yaw:Math.abs(side)<.018&&facing<0?.58:limit(side*1.88,-1,1),
   pitch:limit(up*1.88,-1,1),throttle:limit(dp(desire,state.forward),-1,1),
   strafe:limit(dp(desire,state.right),-1,1),lift:limit(dp(desire,state.up),-1,1)};
 }
 if(isDefense()){
  const t=defenseTarget(state);if(!t)return x;
  const v=norm(sub(t.position,state.position)),side=dp(v,state.right),up=dp(v,state.up);
  return {...x,yaw:Math.abs(side)<.016&&dp(v,state.forward)<0?.55:limit(side*2,-1,1),pitch:limit(up*2,-1,1),brake:true};
 }
 if(isSilent()){
  const delta=sub(silentTarget(state),state.position),distance=mag(delta),direction=norm(delta);
  const side=dp(direction,state.right),vertical=dp(direction,state.up);
  const targetSpeed=state.silent.repaired?Math.min(10,distance*.94):Math.min(7,distance*.59);
  const desire=scale(sub(scale(direction,targetSpeed),state.velocity),.70);
  return {...x,yaw:Math.abs(side)<.017&&dp(direction,state.forward)<0?.54:limit(side*2,-1,1),
   pitch:limit(vertical*2,-1,1),throttle:limit(dp(desire,state.forward),-1,1),
   strafe:limit(dp(desire,state.right),-1,1),lift:limit(dp(desire,state.up),-1,1)};
 }
 if(isTidal()||isPulsar()){
  const target=isTidal()?(state.tidal.armedAt===null?TIDAL_MARK:TIDAL_LOOKOUT):PULSAR_SITES[state.pulsar.site];
  const delta=sub(target,state.position),distance=mag(delta);
  const look=norm(scale(state.position,-1)),side=dp(look,state.right),vertical=dp(look,state.up);
  const desire=scale(sub(scale(norm(delta),Math.min(11,distance*.62)),state.velocity),.72);
  return {...x,yaw:Math.abs(side)<.02&&dp(look,state.forward)<0?.50:limit(side*2,-1,1),
   pitch:limit(vertical*2,-1,1),throttle:limit(dp(desire,state.forward),-1,1),
   strafe:limit(dp(desire,state.right),-1,1),lift:limit(dp(desire,state.up),-1,1)};
 }
 if(isTitans()){
  const target=state.titans.armedAt===null?TITANS_RELAY:TITANS_LOOKOUT;
  const delta=sub(target,state.position),distance=mag(delta),direction=norm(delta);
  const look=norm(scale(state.position,-1)),side=dp(look,state.right),vertical=dp(look,state.up);
  const desire=scale(sub(scale(direction,Math.min(15,distance*.85)),state.velocity),.6);
  return {...x,yaw:Math.abs(side)<.02&&dp(look,state.forward)<0?.52:limit(side*2,-1,1),
   pitch:limit(vertical*2,-1,1),throttle:limit(dp(desire,state.forward),-1,1),
   strafe:limit(dp(desire,state.right),-1,1),lift:limit(dp(desire,state.up),-1,1)};
 }
 if(isSurvey()){
  const goal=surveyTarget(state),d=sub(goal.position,state.position),dist=mag(d),n=norm(d);
  const side=dp(n,state.right),up=dp(n,state.up),f=dp(n,state.forward);
  const back=state.phase==='return',stop=back?3:13;
  const speed=Math.min(10,Math.max(0,dist-stop)*.55);
  const desire=scale(sub(scale(n,speed),state.velocity),.65);
  return {...x,yaw:Math.abs(side)<.015&&f<0?.48:limit(side*1.65,-1,1),
    pitch:limit(up*1.65,-1,1),throttle:limit(dp(desire,state.forward),-1,1),
    strafe:limit(dp(desire,state.right),-1,1),lift:limit(dp(desire,state.up),-1,1)};
 }
 const awayFrom=isDying()?sub(state.position,state.dyingStar.center):state.position;
 const escaping=state.phase==='escape'&&!isCrossing(), target=isNebula()&&state.phase==='return'?NEBULA_ENTRY:isCrossing()?state.crossing?.target?.position:state.rescue.position;
 if(!escaping&&!finiteVec(target))return x;
 const delta=escaping?scale(norm(awayFrom),Math.max(1,state.escapeRadius-mag(awayFrom)+8)):sub(target,state.position);
 const dist=mag(delta);
 let v=scale(norm(delta),escaping?16:Math.min(11,dist*0.57));
 if(isTraining()&&state.phase==='brake'&&dist<12)return {...x,brake:true};
 if(!escaping&&finiteVec(state.rescue.velocity))v=add(v,state.rescue.velocity);
 let desired=scale(sub(v,state.velocity),.5);
 let p=input=>limit(dp(desired,input),-1,1);
 return {...x,throttle:p(state.forward),lift:p(state.up),strafe:p(state.right)};
}
function paintPhotoControls(){
 if(!photoMode)return;
 const opts=photoMode.settings;
 el('photo-subject').value=opts.subject;
 for(const key of ['azimuth','elevation','distance','lens']){
  el('photo-'+key).value=String(Math.round(opts[key]));
  el('photo-'+key+'-value').textContent=Math.round(opts[key])+(key==='distance'?' units':'°');
 }
 dirty=true;
}
function enterPhoto(){
 if(photoMode||!started||state.status!=='active')return;
 photoMode={time:performance.now()/1000,wasPaused:paused,settings:{...PHOTO_DEFAULTS}};
 el('viewport').dataset.photo='true';document.body.dataset.photo='true';el('photo-panel').hidden=false;
 el('photo-status').textContent='';el('photo-save').disabled=false;
 if(!paused&&campaignFlight)campaignSave();
 paused=true;held.clear();padCruise=false;paintPhotoControls();
 el('photo-exit').focus({preventScroll:true});refresh();
}
function exitPhoto(){
 if(!photoMode)return;
 paused=photoMode.wasPaused;photoMode=null;photoDrag=null;photoPending=null;
 el('viewport').dataset.photo='false';delete document.body.dataset.photo;el('photo-panel').hidden=true;
 el('pause').textContent=paused?'Resume':'Pause';held.clear();padCruise=false;previous=performance.now();
 dirty=true;refresh();el('photo-enter').focus({preventScroll:true});
}
function photoPoint(){
 if(scene()==='rescue'||isPulsar()||isTidal())return [0,0,0];
 if(isEngineering())return ENGINEERING_RELAY;
 if(isTactics())return tacticalTarget(state)?.position;
 if(isExplore())return exploreTarget(state).position;
 if(isDefense())return defenseTarget(state)?.position??DEFENSE_STATION;
 if(isSurvey())return surveyTarget(state)?.position;
 if(isSilent())return silentTarget(state);
 if(isDying())return state.dyingStar.center;
 return state.rescue?.position;
}
function photoSet(changes){if(photoMode){photoMode.settings=photoSettings({...photoMode.settings,...changes});paintPhotoControls();}}
el('photo-enter').onclick=enterPhoto;
el('photo-exit').onclick=exitPhoto;
el('photo-reset').onclick=()=>photoSet(PHOTO_DEFAULTS);
el('photo-subject').onchange=()=>photoSet({subject:el('photo-subject').value});
for(const key of ['azimuth','elevation','distance','lens'])el('photo-'+key).oninput=e=>photoSet({[key]:e.target.valueAsNumber});
el('photo-save').onclick=()=>{
 if(!photoMode||photoPending)return;
 photoPending=photoMode;el('photo-save').disabled=true;el('photo-status').textContent='Preparing PNG…';dirty=true;
};
const photoView=el('viewport');
photoView.addEventListener('pointerdown',e=>{
 if(!photoMode||!e.isPrimary||e.button!==0)return;
 photoView.setPointerCapture(e.pointerId);photoDrag=[e.pointerId,e.clientX,e.clientY];e.preventDefault();
});
photoView.addEventListener('pointermove',e=>{
 if(!photoMode||photoDrag?.[0]!==e.pointerId)return;
 photoMode.settings=orbitInput(photoMode.settings,e.clientX-photoDrag[1],e.clientY-photoDrag[2]);
 photoDrag=[e.pointerId,e.clientX,e.clientY];paintPhotoControls();
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])photoView.addEventListener(event,e=>{if(photoDrag?.[0]===e.pointerId)photoDrag=null;});
photoView.addEventListener('wheel',e=>{
 if(!photoMode)return;
 e.preventDefault();photoSet({distance:photoMode.settings.distance*Math.exp(Math.max(-280,Math.min(280,e.deltaY))*.0013)});
},{passive:false});
function savePhotoFrame(){
 const mode=photoPending;photoPending=null;
 if(mode!==photoMode||!mode)return;
 const feedback=message=>{if(photoMode===mode){el('photo-status').textContent=message;el('photo-save').disabled=false;}};
 try{
  const bg=hardwareBackground?el('cosmos'):fallbackCanvas,shot=document.createElement('canvas');
  const rect=photoView.getBoundingClientRect(),scale=Math.min(1.5,devicePixelRatio||1,2200/rect.width,1500/rect.height);
  shot.width=Math.max(1,Math.round(rect.width*scale));shot.height=Math.max(1,Math.round(rect.height*scale));
  const ctx=shot.getContext('2d',{alpha:false});
  // Copy the WebGL buffer in this draw callback, before the browser clears it.
  ctx.drawImage(bg,0,0,shot.width,shot.height);
  if(!warpLayer.hidden)ctx.drawImage(warpLayer,0,0,shot.width,shot.height);
  for(const id of ['contact-vessel','vessel'])if(id!=='contact-vessel'||warpLayer.hidden)ctx.drawImage(el(id),0,0,shot.width,shot.height);
  shot.toBlob(blob=>{
   if(photoMode!==mode)return;
   if(!blob){feedback('Could not export a PNG on this browser.');return;}
   const url=URL.createObjectURL(blob),a=document.createElement('a');
   a.href=url;a.download='Kayock-Starship-'+scene()+'-'+new Date().toISOString().replace(/[:.]/g,'-')+'.png';
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   feedback('PNG ready in browser downloads · '+shot.width+' × '+shot.height+'.');
  },'image/png');
 }catch{feedback('Could not export a PNG on this browser.');}
}
function camera(){
 if(photoMode)return photoCamera(state,photoMode.settings,photoPoint());
 const v=el('camera').value, s=state, f=s.forward,u=s.up,r=s.right;
 let pos=s.position, target, up=u;
 if(v==='chase'){pos=add(add(pos,scale(f,-15)),scale(u,4.4));target=add(s.position,scale(f,28));}
 if(v==='external'){const a=externalAngle;pos=add(s.position,vec(Math.sin(a)*28,11,Math.cos(a)*28));target=scale(s.position,.68);up=vec(0,1,0);}
 if(v==='tactical'){pos=add(s.position,vec(12,36,22));target=scale(s.position,.67);up=vec(0,0,1);}
 if(!target)return {position:pos,right:r,up:u,forward:f,fovY:degrees(51)};
 const fw=norm(sub(target,pos)), rr=norm(cross(fw,up));return {position:pos,right:rr,up:norm(cross(rr,fw)),forward:fw,fovY:degrees(v==='chase'?55:57)};
}
function project(c, a,w,h){
 const d=sub(a,c.position), z=dp(d,c.forward);if(z<.15)return null;
 const px=h/(2*Math.tan(c.fovY/2)*z);return [w/2+dp(d,c.right)*px,h/2-dp(d,c.up)*px,px];
}
function size(ctx,budget=null){
 const c=ctx.canvas,w=Math.max(1,c.clientWidth||c.parentElement.clientWidth),h=Math.max(1,c.clientHeight||c.parentElement.clientHeight),p=Math.min(devicePixelRatio,1.5)||1;
 const [bw,bh]=budget?renderSize(w,h,budget):[Math.round(w*p),Math.round(h*p)];
 if(c.width!==bw||c.height!==bh){c.width=bw;c.height=bh;}
 ctx.setTransform(bw/w,0,0,bh/h,0,0);return [w,h];
}
const stars=Array.from({length:280},(_,i)=>{const z=Math.sin(i*14.141)*2e4,w=Math.sin(i*49.211)*8e3;return [z-Math.floor(z),w-Math.floor(w),i%7]});
function fallback(c,t,training=false){
 const ctx=backupCtx,[w,h]=size(ctx,currentBudget);ctx.fillStyle='#040710';ctx.fillRect(0,0,w,h);
 for(let i=0;i<[72,135,205,280][currentBudget.stars];i++){const [a,b,level]=stars[i];ctx.fillStyle=level===0?'#bccbeb':'#4e5a77';ctx.fillRect(a*w,b*h,level===0?2:1,1);}
 if(isExplore()){
  const bodies=state.explore.bodies.slice().sort((a,b)=>mag(sub(b.position,c.position))-mag(sub(a.position,c.position)));
  for(const b of bodies){
   const p=project(c,b.position,w,h);if(!p)continue;
   const [x,y,f]=p,r=limit(b.radiusWorld*f,1.4,Math.max(w,h)*2);
   if(b.kind==='ringed'||b.kind==='compact'){ctx.beginPath();ctx.ellipse(x,y,r*1.9,r*.57,-.27,0,2*Math.PI);ctx.strokeStyle=b.color;ctx.lineWidth=Math.max(1,r*.15);ctx.stroke();}
   ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=b.kind==='compact'?'#020106':b.color;ctx.fill();
  }return;
 }
 if(isNebula()||isEngineering()){
  const g=ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,'#15274a88');g.addColorStop(.6,'#84295655');g.addColorStop(1,'#070c21');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  const k=project(c,NEBULA_KNOT,w,h);if(k){const [x,y,p]=k,r=Math.max(2,p*15);const v=ctx.createRadialGradient(x,y,0,x,y,r);v.addColorStop(0,'#ffb069b0');v.addColorStop(1,'#fc675600');ctx.fillStyle=v;ctx.fillRect(x-r,y-r,2*r,2*r);}return;
 }
 if(isPulsar()){
  const p=project(c,[0,0,0],w,h);if(!p)return;
  const [x,y,f]=p,r=Math.max(2,f*2.1);
  if(!reduceMotion.checked){
   for(const sign of [-1,1]){
    const b=project(c,scale(state.pulsar.axis,sign*74),w,h);
    if(!b)continue;
    const fade=ctx.createLinearGradient(x,y,b[0],b[1]);fade.addColorStop(0,sign===1?'#a4edffbd':'#bf65ff7c');fade.addColorStop(1,'#93c9ff00');
    ctx.fillStyle=fade;const dx=b[0]-x,dy=b[1]-y,len=Math.hypot(dx,dy)||1;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(b[0]+dy*r/len,b[1]-dx*r/len);ctx.lineTo(b[0]-dy*r/len,b[1]+dx*r/len);ctx.fill();
   }
  }
  const g=ctx.createRadialGradient(x,y,0,x,y,r*4);
  g.addColorStop(0,'#f4fbff');g.addColorStop(.27,'#8ae1ff');g.addColorStop(1,'#648eff00');
  ctx.fillStyle=g;ctx.fillRect(x-4*r,y-4*r,8*r,8*r);return;
 }
 if(isTidal()){
  const p=tidalPicture(state.tidal.elapsed),star=project(c,p.star,w,h),hole=project(c,[0,0,0],w,h);
  if(hole){const [x,y,f]=hole,r=12*f,g=ctx.createRadialGradient(x,y,r*.85,x,y,r*2.05);
   g.addColorStop(0,'#ffb77b');g.addColorStop(.42,'#e872337c');g.addColorStop(1,'#ff7d3100');
   ctx.fillStyle=g;ctx.fillRect(x-2.05*r,y-2.05*r,4.1*r,4.1*r);
   ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fillStyle='#020207';ctx.fill();
  }
  if(p.after>0&&!reduceMotion.checked){
   for(const [points,color,line] of [[p.ribbon,'#cfa5f6b0',2.5],[[p.fork,p.free],'#83c7ffc0',1.5]]){
    ctx.beginPath();let connected=false;
    for(const n of points){const v=project(c,n,w,h);if(!v){connected=false;continue;}
     if(connected)ctx.lineTo(v[0],v[1]);else ctx.moveTo(v[0],v[1]);connected=true;}
    ctx.strokeStyle=color;ctx.lineWidth=line;ctx.stroke();
   }
  }
  if(star&&p.after<3){
   const [x,y,f]=star,r=Math.max(2,f*3.15);
   ctx.save();ctx.globalAlpha=limit(1-p.after/3,0,1);
   ctx.beginPath();ctx.ellipse(x,y,r*p.stretch,r/Math.sqrt(p.stretch),-.23,0,7);ctx.fillStyle='#ffdeae';ctx.fill();ctx.restore();
  }
  return;
 }
 if(training){
  for(const [where,color,radius] of [[[ -37,13,-130],'#ffac5f',32],[[21,20,-160],'#9bddff',19],[[47,-5,-170],'#ff6958',11]]){
   const p=project(c,where,w,h);if(!p)continue;const [x,y]=p;
   const g=ctx.createRadialGradient(x,y,2,x,y,radius*3);g.addColorStop(0,color);g.addColorStop(.32,color+'89');g.addColorStop(1,color+'00');ctx.fillStyle=g;ctx.fillRect(x-radius*3,y-radius*3,radius*6,radius*6);
   ctx.beginPath();ctx.arc(x,y,radius,0,7);ctx.fillStyle=color;ctx.fill();
  }return;
 }
 const p=project(c,[0,0,0],w,h);if(!p)return;
 const [x,y,s]=p,rr=Math.max(2,12*s);
 ctx.save();ctx.translate(x,y);ctx.rotate(-.23);
 const glow=ctx.createRadialGradient(0,0,rr*.68,0,0,rr*2.3);glow.addColorStop(0,'#000');glow.addColorStop(.28,'#ffad5e9e');glow.addColorStop(1,'#ec5b2100');ctx.scale(1,.38);ctx.fillStyle=glow;ctx.fillRect(-rr*2.3,-rr*2.3,rr*4.6,rr*4.6);ctx.restore();
 ctx.beginPath();ctx.arc(x,y,rr,0,Math.PI*2);ctx.fillStyle='#010104';ctx.fill();ctx.strokeStyle='#ffcb91';ctx.lineWidth=1.2;ctx.stroke();
}
const contactAngles={rescue:.85,trinary:.48,'dying-star':.27,'last-crossing':.94,nebula:1.02};
const contactKinds={engineering:'station',rescue:'research',trinary:'station','dying-star':'station','last-crossing':'freighter',nebula:'derelict'};
function drawContact(c,quality,time){
 const s=state, key=scene(), canvas=el('contact-vessel');
 if(isTactics()){
  const d=s.tactics;
  const items=d.enemies.filter(e=>e.active).map(e=>[e.position,'raider',e.heading,e.hp]);
  if(d.escortHP>0)items.push([d.escortPosition,'research',[0,0,-1],d.escortHP]);
  items.sort((a,b)=>mag(sub(b[0],c.position))-mag(sub(a[0],c.position)));
  if(!items.length)contactView?.draw({clear:true});
  let drawn=false;
  for(const [i,[position,modelKind,forward,hull]] of items.entries()){
   const right=norm(cross(forward,[0,1,0])),up=norm(cross(right,forward));
   const state={modelKind,modelScale:modelKind==='raider'?.77:.68,position,forward,right,up,hull};
   drawn=!!contactView?.draw({camera:c,state,quality,time,clear:i===0})||drawn;
  }
  canvas.dataset.visible=String(drawn);return;
 }
 if(isExplore()){
  const objs=exploreContacts(s).sort((a,b)=>mag(sub(b.position,c.position))-mag(sub(a.position,c.position)));
  let drawn=false;
  for(const [i,o] of objs.entries()){
   const modelKind=o.id==='relay'?'station':o.id==='cargo'?'derelict':'freighter';
   drawn=!!contactView?.draw({camera:c,state:{position:o.position,modelKind,modelScale:o.id==='relay'?.85:o.id==='cargo'?.28:.58,forward:[0,0,-1],right:[1,0,0],up:[0,1,0],hull:100},quality,time,clear:i===0})||drawn;
  }
  if(!objs.length)contactView?.draw({clear:true});
  canvas.dataset.visible=String(drawn);return;
 }
 if(isDefense()){
  const d=s.defense;
  const objs=[[DEFENSE_STATION,'station',1.4,d.station,[0,0,-1]], ...d.enemies.filter(e=>e.hp>0).map(e=>[e.position,'raider',.68,e.hp,e.heading])];
  if(d.escort>0)objs.push([d.escortPosition,'research',.67,d.escort,[0,0,-1]]);
  objs.sort((a,b)=>mag(sub(b[0],c.position))-mag(sub(a[0],c.position)));
  let any=false;
  for(let i=0;i<objs.length;i++){
   const [position,modelKind,modelScale,hull,forward]=objs[i],right=norm(cross(forward,[0,1,0])),up=norm(cross(right,forward));
   any=!!contactView?.draw({camera:c,state:{position,modelKind,modelScale,hull,forward,right,up},quality,time,clear:i===0})||any;
  }
  canvas.dataset.visible=String(any);return;
 }
 if(isSilent()){
  const q=s.silent,objects=[[SILENT_BAY,'station',.52,97],[q.patrol,'raider',.49,90]];
  if(q.decoyLeft>0)objects.push([q.distractPosition,'research',.18,95]);
  objects.sort((a,b)=>mag(sub(b[0],c.position))-mag(sub(a[0],c.position)));
  let visible=false,i=0;
  for(const [position,modelKind,modelScale,hull] of objects){
   if(mag(sub(position,c.position))<4)continue;
   visible=!!contactView?.draw({camera:c,state:{position,modelKind,modelScale,hull,forward:[0,0,-1],right:[1,0,0],up:[0,1,0]},quality,time,clear:i++===0})||visible;
  }
  if(i===0&&canvas.dataset.visible==='true')contactView?.dispose();
  canvas.dataset.visible=String(visible);return;
 }
 if(isSurvey()){
  const objects=[...(s.phase==='return'&&mag(sub(c.position,SURVEY_HOME))>5?[[SURVEY_HOME,'station',.46]]:[]),...(s.survey.found.includes(3)?[[surveySitePosition(3,s.time),'research',.30]]:[])];
  if(!objects.length){if(canvas.dataset.visible==='true')contactView?.dispose();canvas.dataset.visible='false';return;}
  objects.sort((a,b)=>mag(sub(b[0],c.position))-mag(sub(a[0],c.position)));
  let visible=false;
  for(const [i,[position,modelKind,modelScale]] of objects.entries()){
    visible=!!contactView?.draw({camera:c,state:{position,modelKind,modelScale,hull:98,forward:[0,0,-1],right:[1,0,0],up:[0,1,0]},quality,time,clear:i===0})||visible;
  }
  canvas.dataset.visible=String(visible);return;
 }
 const show=!isTidal()&&(!isPulsar()||s.pulsar.site===2)&&!isTitans()&&(!isNebula()||s.nebula.acquired)&&s.rescue?.position;
 if(!show){
  if(canvas.dataset.visible==='true')contactView?.dispose();
  if(canvas.dataset.visible!=='false')canvas.dataset.visible='false';
  return;
 }
 const a=contactAngles[key]??.5;
 const model={
  position:s.rescue.position, modelKind:contactKinds[key], modelScale:isCrossing()?.90:isNebula()?.62:scene()==='rescue'?.72:.82,
  forward:[Math.sin(a),0,-Math.cos(a)],right:[Math.cos(a),0,Math.sin(a)],up:[0,1,0],
  hull:isNebula()?28:isCrossing()?63:90,diskLightDirection:isNebula()?[-.55,.6,.44]:undefined,
  throttle:0,
 };
 const visible=String(!!contactView?.draw({camera:c,state:model,view:'external',quality,time}));
 if(canvas.dataset.visible!==visible)canvas.dataset.visible=visible;
}
function drawMarkers(c){
 const [w,h]=size(mc);mc.clearRect(0,0,w,h);
 if(!started)return;
 const obj=[];
 if(isEngineering()){
  const g=state.grid;
  obj.push({p:ENGINEERING_RELAY,label:g.canTransmit?'RELAY / DEPARTURE READY':'RECOVERY RELAY',color:g.canTransmit?'#85ffee':'#ffd6a2'});
 }else if(isTactics()){
  const d=state.tactics,x=tacticalTarget(state);
  for(const e of d.enemies.filter(n=>n.active))obj.push({p:e.position,label:'DRONE '+(e.id+1)+(e===x?(d.lock>.7?' / LOCK':' / TRACK'):'')+(e.retreat?' / LEAVING':''),color:e===x?'#ffd0a5':'#ff8797'});
  if(d.escortHP>0)obj.push({p:d.escortPosition,label:'WINGMAN',color:'#89ffbc'});
  drawTacticalEffects(mc,c,state,project,w,h,currentBudget.tier===0,currentBudget.stars);
 }else if(isExplore()){
  const q=state.explore,t=exploreTarget(state);
  obj.push({p:t.position,label:t.name.toUpperCase()+(q.mapped.includes(t.id)?' ✓':''),color:'#a5f6e7'});
  for(const o of exploreContacts(state))if(o!==t)obj.push({p:o.position,label:o.name.toUpperCase(),color:o.id==='cargo'?'#ffd5a4':'#95aacb'});
 }else if(isDefense()){
  const d=state.defense,t=defenseTarget(state);
  if(d.station>0)obj.push({p:DEFENSE_STATION,label:'KESTREL STATION',color:'#72e9fa'});
  if(d.escort>0)obj.push({p:d.escortPosition,label:'ESCORT KITE',color:'#91ecb6'});
  for(const e of d.enemies.filter(e=>e.hp>0))obj.push({p:e.position,label:e.name.toUpperCase()+(e===t?' / LOCK':''),color:e===t?'#ffb49d':'#f88591'});
  if(d.flash){
   const a=project(c,d.flash.from,w,h)??[w*.5,h*.68],b=project(c,d.flash.to,w,h);
   if(b){mc.save();mc.beginPath();mc.moveTo(a[0],a[1]);mc.lineTo(b[0],b[1]);mc.lineWidth=d.flash.kind==='torpedo'?4:2;mc.strokeStyle={phaser:'#61dfff',enemy:'#ff5f67',escort:'#89ffc5',torpedo:'#ffd369'}[d.flash.kind];mc.shadowColor=mc.strokeStyle;mc.shadowBlur=8;mc.stroke();mc.restore();}
  }
 }else if(isSilent()){
  const q=state.silent;
  obj.push({p:silentTarget(state),label:q.repaired?'EXTRACTION GATE':'RELAY NACRE',color:'#96f6da'});
  obj.push({p:q.patrol,label:q.detection>54?'PATROL / ACQUIRING':'PATROL',color:q.detection>54?'#ff9b7a':'#e9bda5'});
  if(q.decoyLeft)obj.push({p:q.distractPosition,label:'DECOY ECHO',color:'#ffce84',opacity:.76});
 }else if(isTidal()){
  const a=state.tidal;
  obj.push({p:a.armedAt===null?TIDAL_MARK:TIDAL_LOOKOUT,label:a.armedAt===null?'REFERENCE MARK':'TIDAL LOOKOUT',color:'#ffc5a9'});
 }else if(isPulsar()){
  const a=state.pulsar,labels=['BASELINE A','BASELINE B','TIMING RELAY'];
  obj.push({p:PULSAR_SITES[a.site],label:labels[a.site]+(a.recording?' / RECEIVER ACTIVE':''),color:'#b8f6ff'});
 }else if(isTitans()){
  const m=state.titans;
  if(m.armedAt===null)obj.push({p:TITANS_RELAY,label:'RELAY DEPLOYMENT',color:'#8ff1ff'});
  else if(!m.merged)obj.push({p:TITANS_RELAY,label:'TIMING RELAY ACTIVE',color:'#9cedf5'});
  if(m.merged&&m.after<=10){
   const gx=w*.69,gy=h*.21,gw=Math.max(78,w*.225);
   mc.save();mc.fillStyle='#101b30dc';mc.fillRect(gx-11,gy-23,gw+22,66);mc.strokeStyle='#85e6ff';mc.lineWidth=1.5;
   mc.beginPath();
   for(let i=0;i<=108;i++){
    const t=i/108,signal=t<.70?Math.sin(19*t+49*t*t*t*t)*(.06+.94*(t/.7)**2):Math.sin(78*(t-.70)+25.5)*Math.exp(-(t-.70)*12);
    const yy=gy+16-17*signal;
    if(i===0)mc.moveTo(gx,yy);else mc.lineTo(gx+gw*t,yy);
   }
   mc.stroke();mc.fillStyle='#bee6ff';mc.font='10px ui-monospace,monospace';mc.fillText('RECEIVER • ILLUSTRATIVE STRAIN',gx,gy-5);mc.restore();
  }
 }else if(isSurvey()){
  if(state.phase==='return')obj.push({p:SURVEY_HOME,label:'SURVEY GATE',color:'#7fffd1'});
  else for(const [i,target] of SURVEY_SITES.entries()){
   const picked=i===state.survey.selected;
   if(picked||i<3) obj.push({p:surveySitePosition(i,state.time),label:(picked?'TRACK: ':'')+target.name+(state.survey.found.includes(i)?' ✓':''),color:picked?'#90faf9':'#b2a4e0'});
  }
 }else if(isNebula()){
  obj.push({p:NEBULA_KNOT,label:'ION KNOT',color:'#ffc08e'});
  if(state.phase==='return')obj.push({p:NEBULA_ENTRY,label:'RETURN BUOY',color:'#8ff1ff'});
  else if(state.nebula.acquired)obj.push({p:state.rescue.position,label:def().marker,color:'#8ff1ff'});
 }else if(isCrossing()&&finiteVec(state.crossing?.target?.position))obj.push({p:state.crossing.target.position,label:state.crossing.target.label,color:'#8ff1ff'});
 else if(state.rescue&&!state.rescue.docked)obj.push({p:state.rescue.position,label:def().marker,color:'#8ff1ff'});
 if(isDying()&&state.phase==='escape')obj.push({p:add(state.dyingStar.center,scale(norm(sub(state.position,state.dyingStar.center)),state.escapeRadius+12)),label:'SAFE CORRIDOR',color:'#8ff1ff'});
 for(const [i,b] of (state.beacons||[]).entries()){const signal=b.signal??1;if(b.status==='lost')continue;obj.push({p:b.position,label:(b.type==='probe'?'PROBE ':'BEACON ')+(i+1),color:signal>.5?'#f5dacc':'#ff8c72',opacity:Math.max(.13,signal)});}
 for(const [i,o] of obj.entries()){
  const p=project(c,o.p,w,h);if(!p)continue;
  const x=limit(p[0],25,w-28),y=limit(p[1],35,h-30);
  mc.save();mc.globalAlpha=o.opacity??.9;mc.strokeStyle=o.color;mc.fillStyle=o.color;mc.lineWidth=padTarget>0&&i===(padTarget-1)%obj.length?2.7:1;mc.shadowColor='#02050b';mc.shadowBlur=4;
  if(o.opacity!==undefined){const ring=(performance.now()/(50+160*(1-o.opacity)))%18+7;mc.beginPath();mc.arc(x,y,ring,0,Math.PI*2);mc.stroke();}
  mc.beginPath();mc.moveTo(x-8,y);mc.lineTo(x,y-8);mc.lineTo(x+8,y);mc.lineTo(x,y+8);mc.closePath();mc.stroke();
  mc.font='11px ui-monospace,monospace';mc.fillText(o.label,x>w-115?x-95:x+12,y-8);mc.restore();
 }
}
const unit=n=>Number.isFinite(n)?n.toFixed(1):'—', secs=n=>Number.isFinite(n)?Math.max(0,n).toFixed(1)+' s':'—';
function orderButtons(choices){
 const box=el('mission-commands');box.hidden=!choices.length;
 const key=JSON.stringify(choices);if(key===orderStamp)return;orderStamp=key;
 el('orders').replaceChildren(...choices.map(([name,label,disabled])=>{
  const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.order=name;b.disabled=!!disabled;
  b.onclick=onClick(()=>inputAction(name));return b;
 }));
}
function crossingReport(d){
 if(!d)return 'Review the log before your next attempt.';
 return 'Civilians safe: '+d.civilianSurvivors+' / '+d.civiliansTotal + String.fromCharCode(10) + 'Ship crew safe: '+d.crewSafe+' / '+d.crewTotal + String.fromCharCode(10) + 'Diplomacy: '+d.diplomaticOutcome;
}
function dyingReport(d,s){
 if(typeof d==='string')return d;
 const x=s.dyingStar;
 if(!x)return 'Evacuation ended.';
 return 'Evacuated: '+(d?.evacuated??d?.crewRescued??d?.crewAboard??x.crewAboard)+' / '+x.totalCrew + String.fromCharCode(10) + (d?.summary??d?.reason??x.hint??'');
}

function refresh(){
 el('photo-enter').disabled=!started||state.status!=='active';
 const s=state,td=s.tidal,ps=s.pulsar,d=s.dyingStar,k=s.crossing,n=s.nebula,f=s.defense,q=s.survey,m=s.titans,h=s.silent,t=f?defenseTarget(s):null;
 const t2=isTactics()?tacticalTarget(s):null;
 const distance=(isEngineering()?s.grid.range:null)??(isTactics()?s.tactics.range:null)??(isCrossing()?k?.target?.distance:null)??s.rescue?.distance??(s.rescue?mag(sub(s.position,s.rescue.position)):NaN);
 el('range').textContent=unit(isDefense()?f.range:isNebula()?(s.phase==='return'?n.entryRange:n.acquired?distance:NaN):distance);el('relative').textContent=unit(f?f.relativeSpeed:isNebula()&&!n.acquired?NaN:s.rescue?.relativeSpeed);
 el('radius').textContent=isTidal()?Math.round(td.radiation*100)+' / 100':isPulsar()?Math.round(ps.exposure)+' / 100':isEngineering()?Math.round(s.grid.reactorHeat)+'%':isTactics()?s.tactics.enemies.filter(e=>e.active).length+' / '+s.tactics.config.count:isExplore()?(s.explore.mapped.length+' / '+s.explore.bodies.length):isSilent()?Math.floor(h.detection)+'%':isTitans()?(m.armedAt===null?'Standby':m.merged?'Ringdown':secs(m.remaining)):isSurvey()?unit(Math.max(0,175-q.homeRange)):isDefense()?Math.ceil(f.station)+'%':isNebula()?Math.round(n.interference*100)+'%':isDying()?secs(d?.secondsToOutpost):isCrossing()?secs(k?.remaining):unit(mag(s.position)-(isTraining()?0:s.horizonRadius||12));el('speed').textContent=unit(s.speed??mag(s.velocity));
 const latest=s.beacons?.at(-1), rack=3-(s.beacons?.length||0);
 el('probe').textContent=isTidal()?(td.armedAt===null?'Reference image pending':td.elapsed<TIDAL_PERICENTER?'Pericenter in '+secs(TIDAL_PERICENTER-td.elapsed):'Fallback window '+secs(TIDAL_WINDOW-td.elapsed))+' · Bearing '+Math.round(Math.acos(limit(td.bearing,-1,1))*180/Math.PI)+'° · Radius '+unit(td.radius)+(td.recording?' · Record '+secs(td.capture)+' / 2.7 s':''):isPulsar()?(['Baseline A','Baseline B','Timing Relay'][ps.site]+' · '+ps.samples.length+' / 2 logged · '+(ps.site===2?'Mean '+((ps.samples[0]+ps.samples[1])/2).toFixed(2)+' s':ps.recording?'Pulses '+ps.pulses.length+' / 3':'Pulsar bearing '+Math.round(Math.acos(limit(ps.bearing,-1,1))*180/Math.PI)+'°')+' · Radius '+unit(ps.radius)+' · Flux '+Math.round(100*ps.flux)+'%'):isSilent()?('Reserve '+Math.floor(h.charge)+'% · Drive '+h.engines+'% · '+(h.quiet?'Quiet':'Full drive')+' · Patrol '+unit(h.patrolRange)+' · Signature '+Math.round(100*h.signature)+'%'+(h.repairing?' · Repair '+secs(h.repairing):h.decoyLeft?' · Decoy '+secs(h.decoyLeft):' · Decoys '+h.decoys)):isTitans()?('Radius '+unit(m.radius)+' · safe ≥ '+TITANS_SAFE+' · '+(m.merged?'Remnant bearing '+Math.round(m.angle)+'°'+(m.startedCapture?' · Recording '+secs(m.capture)+' / 2.4 s':''):m.armedAt===null?'Timing relay stowed':'Tracking two horizons')):isSurvey()?(q.found.filter(i=>i<3).length+' / 3 logged · '+(s.phase==='return'?'Survey Gate':(SURVEY_SITES[q.selected].name+' · '+Math.round(q.azimuth)+'° az / '+Math.round(q.elevation)+'° el'))+(q.hold?' · Scan '+secs(q.hold)+' / '+secs(SURVEY_SITES[q.selected].period):'')):isDefense()?('Wave '+f.wave+' / 2 · '+(t?t.name+' '+Math.ceil(t.hp)+'% · ':'')+'Escort '+Math.ceil(f.escort)+'% · Shields '+(f.shieldUp?'up':'down')+' · Engines '+Math.ceil(f.engines)+'% · Weapons '+Math.ceil(f.weapons)+'% · Shield array '+Math.ceil(f.shields)+'% · Torpedoes '+f.torpedoes+' · Kits '+f.repairKit+(f.repairing?' · repairing…':'')):isNebula()?(s.phase==='return'?'Return buoy · '+unit(n.entryRange):n.acquired?'Distress signal locked':('Weak bearing: '+Math.round(Math.abs(n.azimuth))+'° '+(n.azimuth<0?'left':'right')+' · '+Math.round(Math.abs(n.elevation))+'° '+(n.elevation<0?'down':'up')+' · '+Math.round(100*n.signal)+'% signal'+(n.scanCooldown>0?' · pulse recharging':''))):isDying()?('Aboard '+(d?.crewAboard??0)+' / '+(d?.totalCrew??0)+' · shock radius '+unit(d?.radius)):isCrossing()?(k?.choice?'Order: '+k.choice+(k.holdRequired?' · Transfer '+secs(k.hold)+' / '+secs(k.holdRequired):''):'Three choices. No perfect ending.'):isTraining()?(latest?'Training buoy transmitting':'Training buoy rack ready')+' · '+rack+' aboard':latest?.type==='probe'?(latest.status==='lost'?'Probe signal lost at the horizon':('Probe signal '+Math.round(latest.signal*100)+'% · frequency '+Math.round(latest.frequencyRatio*100)+'% of launch'))+' · '+rack+' aboard':'Probe rack ready • '+rack+' aboard';
 for(const name of ['hull','shields','heat','stress']){const v=limit(Number(s[name])||0,0,100);el(name).value=v; el(name+'-value').textContent=Math.round(v);}
 if(isEngineering()){
  const g=s.grid;
  el('objective').textContent=s.status==='active'&&g.canTransmit?'Relay handshake ready. Press F or request departure.':g.hint;
  el('damage-bus').textContent=g.source.toUpperCase()+' BUS · '+g.draw.toFixed(0)+' / '+g.output.toFixed(0)+' POWER';
  for(const n of ['aux','emergency','oxygen']){el(n+'-meter').value=g[n];el(n+'-readout').textContent=Math.floor(g[n])+'%';}
  el('damage-systems').textContent='Bus '+Math.floor(g.bus)+'% · Impulse '+g.drive+'% · Comms '+g.comms+'% · Warp '+g.warp+'% · Computer '+Math.floor(g.computer)+'%';
  el('damage-job').textContent=g.job?'Repair team: '+g.job.which+' · '+secs(g.job.left)+' of powered work left':g.isolated?'Conduit isolated.':'Arcing conduit connected.';
  el('probe').textContent=(g.isolated?'FAULT ISOLATED':'CONDUIT ARCING')+' · '+(g.online?'Main reactor ready':'Main offline')+' · '+(g.canTransmit?'Relay handshake ready':'Stabilize and approach relay');
 }else if(isTactics()){
  const d=s.tactics;
  el('objective').textContent=d.hint;
  el('probe').textContent='Heat '+Math.floor(d.heat)+'% · '+(d.overheated?'COOLING LOCKOUT · ':'')+'Torpedoes '+d.torpedoes+' · Engines '+Math.round(d.engines)+'% · Arrays '+Math.round(d.arrays)+'% · Shields '+(d.shieldsUp?'up':'down')+(d.config.escort?' · Wingman '+Math.round(d.escortHP)+'%':'');
  el('tactics-module').value=d.module;
  el('tactics-lock').textContent=t2?'Drone '+(t2.id+1)+' · lock '+Math.round(d.lock*100)+'%'+(t2.retreat?' · retreating':''):'No active contacts';
  el('tactics-drone').textContent=t2?'Hull '+Math.ceil(t2.hp)+'% · Shield '+Math.ceil(t2.shield)+' · Drive '+Math.ceil(t2.drive)+'% · Emitters '+Math.ceil(t2.emitters)+'% · Arrays '+Math.ceil(t2.arrays)+'%':'';
  el('tactics-fore').value=d.fore;el('tactics-aft').value=d.aft;
 }else if(isExplore()){
  const x=s.explore,b=exploreTarget(s),kindNames={world:'World',star:'Star',ringed:'Ringed world',compact:'Illustrative black hole',pulsar:'Pulsar'};
  el('objective').textContent=x.hint;
  el('probe').textContent=(x.world.type==='imported'?'Imported snapshot':'Seed '+x.world.seed)+' · '+b.name+' · '+(x.bearing>.82?'on bearing':'turn toward target');
  const contacts=exploreContacts(s),localSector=!!x.traffic;
  el('sector-label').textContent=EXPLORE_MODES[x.world.type].toUpperCase();
  el('sector-services').hidden=!localSector;
  const key=JSON.stringify([x.world.type,x.world.seed,x.bodies.map(z=>[z.id,z.name]),x.mapped,contacts.map(o=>o.id)]);
  if(key!==explorePanelKey){
   explorePanelKey=key;
   el('explore-target').replaceChildren(...x.bodies.map((z,i)=>new Option((x.mapped.includes(z.id)?'✓ ':'')+z.name,String(i))),...contacts.map(o=>new Option(o.name+(o.id==='freighter'?' · traffic':''),o.id)));
   el('explore-log').replaceChildren(...x.mapped.map(id=>{const li=document.createElement('li');li.textContent=x.bodies.find(z=>z.id===id).name;return li;}));
  }
  el('explore-target').value=x.focus||String(x.target);
  el('explore-data').textContent=x.focus?(b.id==='relay'?'Relay services and inter-sector warp.':b.id==='cargo'?'Recover the pod at low speed, then deliver it to the relay.':'Civilian traffic · no action required.'):
   kindNames[b.kind]+' · '+b.mass.toExponential(3)+' kg · radius '+b.radius.toExponential(3)+' m'+
    (x.world.type==='imported'?' · source position ('+b.x.toExponential(2)+', '+b.y.toExponential(2)+') m · velocity ('+b.vx.toExponential(2)+', '+b.vy.toExponential(2)+') m/s · static; not to scale.'+(b.overlapping?' Shares the same source position as another body.':''):' · visual scale exaggerated; scripted orbital drift.');
  if(localSector){
   const route=el('sector-route');route.value=x.route;
   for(const option of route.options)option.disabled=option.value===x.world.type;
   el('sector-relay').textContent=x.transit!=null?'Warp to '+EXPLORE_MODES[x.route]+' · '+Math.round(100*x.transit/WARP_SECONDS)+'% · '+(WARP_SECONDS-x.transit).toFixed(1)+' s':
    'Relay '+x.gateRange.toFixed(1)+' units · '+(x.charge>0?'Charging '+x.charge.toFixed(1)+' s':x.cooldown>.01?'Cooldown '+x.cooldown.toFixed(1)+' s':x.warpReady?'Ready to charge':x.route?'Face relay within 2–13 at speed ≤4':'Select destination');
   el('sector-ship').textContent='Repair reserves '+x.supplies+' / 3 · '+(x.cargoHold?'Supply pod aboard':x.jobs[x.world.type]?'Local pod recovered':'Local pod available')+' · Total surveys '+Object.values(x.logs).reduce((n,v)=>n+v.length,0);
   el('sector-warp').textContent=x.transit!=null?'Disengage warp (L)':x.charge>0?'Cancel warp (L)':'Charge warp (L)';
   el('sector-warp').disabled=!started||paused||s.status!=='active';
   route.disabled=el('sector-repair').disabled=el('explore-target').disabled=!started||paused||s.status!=='active'||x.transit!=null;
   el('sector-repair').disabled||=!x.supplies||s.hull>=100;
  }
  if(x.focus){el('dock').textContent=x.focus==='cargo'?'Recover supply pod (F)':x.focus==='relay'?'Request relay service (F)':'Hail contact (F)';}
  else el('dock').textContent=def().dock;

 }else if(isSilent())el('objective').textContent=h.hint;
 else if(isTidal())el('objective').textContent=td.hint;
 else if(isPulsar())el('objective').textContent=ps.hint;
 else if(isTitans())el('objective').textContent=m.hint;
 else if(isSurvey())el('objective').textContent=q.hint;
 else if(isDefense())el('objective').textContent=f.hint;
 else if(isNebula())el('objective').textContent=n.hint;
 else if(isDying()||isCrossing())el('objective').textContent=(d?.hint??k?.hint)||def().brief;
 else if(isTraining())el('objective').textContent=s.training?.hint||'Bring the ship up to speed, brake, and dock at Relay Three.';
 else if(s.phase==='escape')el('objective').textContent='Crew aboard. Get beyond the escape radius; divert power to engines if you need thrust.';
 else if(s.phase==='complete'||s.status==='won')el('objective').textContent='Research crew secured. Extraction complete.';
 else if(s.status==='failed')el('objective').textContent='Flight terminated. Restart to attempt the rescue again.';
 else el('objective').textContent='Approach RV Lantern, match its velocity, and dock. Rescue assist is available.';
 el('explore-panel').hidden=!isExplore()||!started;el('tactics-panel').hidden=!isTactics()||!started;el('damage-panel').hidden=!isEngineering()||!started;
 el('viewport').dataset.alert=started&&isEngineering()&&state.grid.red?'red':'';
 const on=started&&s.status==='active';for(const id of ['guide','dock','beacon','pause'])el(id).disabled=!on;
 if(isExplore()){
  const inWarp=s.explore.transit!=null;
  el('explore-target').disabled=!on||paused||inWarp;
  el('guide').disabled=!on||inWarp;
  el('dock').disabled=el('beacon').disabled=!on||paused||inWarp;
 }
 if(isSilent()){
  el('dock').disabled=!on||paused||!h.canRepair;
  el('beacon').disabled=!on||paused||!h.decoys||h.charge<9||!!h.repairing;
  el('guide').disabled=!on||!!h.repairing;
 }
 if(isTidal()){
  const label=td.armedAt===null?'Take before image':td.recording?'After-image recording':'Record aftermath';
  el('dock').textContent=label+' (F)';el('beacon').textContent=label+' (B)';
  el('dock').disabled=el('beacon').disabled=!on||paused||td.recording||!(td.canArm||td.canRecord);
 }
 if(isPulsar()){
  const label=ps.site===2?'Upload timing data':ps.recording?'Receiver active':'Start receiver';
  el('dock').textContent=label+' (F)';el('beacon').textContent=label+' (B)';
  el('dock').disabled=el('beacon').disabled=!on||paused||ps.recording||!(ps.canSample||ps.canUpload);
 }
 if(isTitans()){
  const label=m.armedAt===null?'Deploy relay':m.merged?'Record ringdown':'Receiver standing by';
  el('dock').textContent=label+(m.armedAt===null?' (F)':'');el('beacon').textContent=label+' (B)';
  el('beacon').disabled=!on||paused||(m.armedAt!==null&&(!m.canObserve||m.startedCapture));
  el('dock').disabled=!on||paused||!(m.armedAt===null?m.canDeploy:m.canObserve&&!m.startedCapture);
 }
 if(isSurvey()){
  el('dock').disabled=!on||paused||!q.canDock;
  el('beacon').disabled=!on||paused||s.phase==='return'||!!q.hold||q.found.includes(q.selected);
 }
 if(isEngineering()){el('guide').disabled=!on;el('dock').disabled=!on||paused;el('beacon').disabled=!on||paused;}
 if(isTactics()){
  el('guide').disabled=!on||!t2;el('dock').disabled=!on||paused;el('beacon').disabled=!on||paused;el('tactics-module').disabled=!on||paused;
 }
 if(isDefense()){el('guide').disabled=!on||!defenseTarget(s);el('dock').disabled=!on||paused||!f.canRepair;el('beacon').disabled=!on||!defenseTarget(s);}
 if(isNebula()){el('guide').disabled=!on||!n.acquired;el('dock').disabled=!on||!s.rescue.canDock;el('beacon').disabled=!on||s.phase!=='search'||n.scanCooldown>0;}
 if(isDying()&&s.phase==='boarding'){el('dock').disabled=true;el('guide').disabled=true;}
 if(isCrossing()&&!k?.choice){el('guide').disabled=true;el('dock').disabled=true;}
 else if(isCrossing())el('dock').disabled=!on||k?.choice!=='rescue';
 const orders=[];
 if(isEngineering()&&on){
  const g=s.grid,k=nextEngineeringOrder(s),tasks=[['isolate','Isolate conduit',g.isolated],['source-aux','Switch to auxiliary',g.source==='aux'||g.aux<=0],
   ['source-main','Restart / select main',g.source==='main'],['source-emergency','Switch to emergency',g.source==='emergency'||g.emergency<=0],
   ['crew-bus','Repair power bus',g.bus>=95||!!g.job],['crew-drive','Repair impulse & warp',g.drive>=86||!!g.job],
   ['crew-comms','Repair communications',g.comms>=88||!!g.job],['cancel','Cancel repair job',!g.job]];
  for(const [id,label,off] of tasks)orders.push([id,(id===k?'→ ':'')+label,paused||off]);
 }
 el('order-heading').textContent=isEngineering()?'DAMAGE CONTROL':isSilent()?'EMERGENCY SYSTEMS':isSurvey()?'SURVEY TARGETS':'CAPTAIN’S ORDERS';
 if(isSilent()&&on)orders.push(['quiet',h.quiet?'Use full drive (H)':'Engage quiet profile (H)',paused||!!h.repairing]);
 if(isSurvey()&&on){
  for(const [i,site] of SURVEY_SITES.entries())orders.push(['site-'+i,(q.found.includes(i)?'✓ ':'')+site.name+(i===3?' (optional)':''),paused||(s.phase==='survey'&&q.selected===i)]);
  if(q.found.filter(i=>i<3).length===3)orders.push(['return','Plot return to Survey Gate',paused||s.phase==='return']);
 }
 const surveyLog=el('survey-log');
 surveyLog.hidden=!isSurvey()||!started;
 if(q){
  const logKey=String(q.found);
  if(surveyLog.dataset.list!==logKey){
   surveyLog.dataset.list=logKey;
   el('survey-entries').replaceChildren(...q.found.map(i=>{
    const row=document.createElement('li');row.textContent=SURVEY_SITES[i].name+': '+SURVEY_SITES[i].notes;return row;
   }));
  }
 }
 if(isTactics()&&on)orders.push(['torpedo','Launch torpedo (G)',paused||!s.tactics.torpedoes],['toggle-shields',s.tactics.shieldsUp?'Lower shields (H)':'Raise shields (H)',paused],['module-next','Next aim point (J)',paused]);
 if(isDefense()&&on)orders.push(['fire','Fire phasers (F)',paused||f.repairing>0],['torpedo','Launch torpedo (G)',paused||f.repairing>0||!f.torpedoes],['toggle-shields',f.shieldUp?'Lower shields (H)':'Raise shields (H)',paused]);
 if(on&&isDying()&&s.phase==='boarding')orders.push(['launch','Launch now',paused||(d?.crewAboard??0)<(d?.minCrew??1)]);
 if(on&&isCrossing()&&!k?.choice)orders.push(['rescue','Cross and rescue',paused],['negotiate','Request safe passage',paused],['withdraw','Withdraw to the marker',paused]);
 orderButtons(orders);
 if(!guide)el('guide').textContent=isTidal()?(td.armedAt===null?'Reference approach assist':'Lookout approach assist'):isPulsar()?'Baseline approach assist':isEngineering()?'Relay approach assist':isTactics()?'Aim assist':isExplore()?'Approach selected target':isSilent()?(h.repaired?'Extraction assist':'Relay approach assist'):isTitans()?(m.armedAt===null?'Relay approach assist':'Lookout assist'):isSurvey()?'Survey autopilot':isDefense()?'Aim assist':s.phase==='return'?'Return assist':s.phase==='escape'?'Escape assist':scene()==='rescue'?'Rescue assist':'Approach assist';
 el('bridge-keys').hidden=!started||affectedCamera!=='bridge';
 el('station-controls').hidden=!started||affectedCamera!=='bridge';
 if(started&&affectedCamera==='bridge')refreshBridge(s,on,t,t2);
 el('warning').textContent=paused?'PAUSED':padNoteUntil>performance.now()&&padNote?padNote:started&&isTidal()&&td.radiation>=.14?'DISRUPTION HAZARD · INCREASE STAND-OFF':started&&isPulsar()&&ps.radius<37?'RADIATION ZONE · RETURN TO BASELINE':started&&isEngineering()&&s.grid.red?(s.grid.oxygen<35?'LIFE SUPPORT CRITICAL':'RED ALERT · BACKUP POWER'):started&&isSilent()&&(h.detection>=65||h.charge<18)?(h.detection>=65?'PATROL LOCK RISING':'LOW EMERGENCY RESERVE'):started&&isTitans()&&m.armedAt!==null&&m.radius<TITANS_SAFE?'RETREAT BEYOND RADIUS 82':started&&isDefense()&&f.engines<65?'ENGINES DAMAGED · FIELD REPAIR AT KESTREL':started&&isNebula()&&n.interference>.24?'ION INTERFERENCE · SHIELDS DRAINING':started&&isDying()&&d?.secondsToOutpost<4?'SHOCK FRONT CLOSE':started&&s.stress>54?'HIGH TIDAL STRESS':started&&s.heat>55?'HULL HEATING':graphicsWarn;
 if(started&&s.status!==lastStatus){
  if(s.status==='won'||s.status==='failed'){
   const win=s.status==='won';guide=false;
   let next=null;
   if(campaignFlight){
    const p=expedition.finish(campaignFlight.slot,campaignFlight.id,s);
    if(p){campaignProfile=p;next=expeditionNext(p);el('expedition-msg').textContent='Sortie logged. '+(next?'Next: '+missions[next].title+'.':'Expedition complete.');}
    else el('expedition-msg').textContent='No second result added. This sortie may already be resolved in another tab, or browser storage is unavailable.';
   }
   el('retry-label').textContent=campaignFlight?(next?(win?'Next sortie':'Retry sortie'):'Expedition complete'):'Fly again';
   el('retry').disabled=!!campaignFlight&&!next;
   if(campaignFlight){refreshExpedition();if(affectedCamera==='bridge')refreshBridge(s,false,t,t2);}
   const tag=isTidal()?'tidal_':isPulsar()?'pulsar_':isEngineering()?'engineering_':isTactics()?'tactics_':isExplore()?'explore_':isSilent()?'silent_':isTitans()?'titans_':isSurvey()?'survey_':isDefense()?'defense_':isNebula()?'nebula_':isDying()?'dying_':isCrossing()?'crossing_':isTraining()?'training_':'';
   crew.announce(tag+(win?'success':'failure'),{priority:3});
   el('result-kicker').textContent=isCrossing()?'COMMAND DEBRIEF':win?'MISSION COMPLETE':'MISSION FAILED';
   el('result-title').textContent=isTidal()?(win?'Disruption recorded.':'Disruption survey lost.'):isPulsar()?(win?'Pulsar survey complete.':'Survey contact lost.'):isEngineering()?(win?'Ship recovered.':'Recovery failed.'):isTactics()?(win?'Exercise complete.':'Exercise ended.'):isExplore()?'Ship lost in free flight.':isSilent()?(win?'Clear of the belt.':'Ship lost.'):isTitans()?(win?'Merger recorded.':'Rehearsal failed.'):isSurvey()?(win?'Survey uploaded.':'Telemetry lost.'):isDefense()?(win?'Kestrel stands.':'Defense failed.'):isNebula()?(win?'Survivors recovered.':'Contact lost.'):isCrossing()?'The cost of command.':isDying()?(win?'Evacuation logged.':'The front caught us.'):(win?(isTraining()?'Docking certified.':'Crew secured.'):(isTraining()?'Course failed.':'Ship lost.'));
   el('result-detail').textContent=isTidal()?td.reason:isPulsar()?ps.reason:isEngineering()?s.grid.reason:isTactics()?s.tactics.reason:isExplore()?s.explore.hint:isSilent()?h.reason+' Reserve remaining: '+Math.floor(h.charge)+'%.':isTitans()?m.hint:isSurvey()?q.reason:isDefense()?f.reason+' Station '+Math.ceil(f.station)+'% · Escort '+Math.ceil(f.escort)+'% · Raiders disabled '+f.defeated+' / 5.':isNebula()?n.reason:isCrossing()?crossingReport(k?.debrief):isDying()?dyingReport(d?.debrief,s):(win?(isTraining()?'You brought the ship safely into Relay Three under all three suns.':'RV Lantern’s crew is safe beyond the hazard zone.'):s.training?.hint||s.reason||s.failureReason||'The ship could not escape. You can fly the rescue again.');
   el('result').hidden=false;
  }

  lastStatus=s.status;
 }
 el('restart').disabled=!!campaignFlight;
 if((campaignFlight||el('expedition').open)&&performance.now()>=expeditionUIAt){
  expeditionUIAt=performance.now()+650;refreshExpedition();
 }
 const qx=isExplore()?s.explore:null;
 fx.update({active:started&&!paused&&s.status==='active',speed:s.speed,charge:(qx?.charge??0)/2.5,warp:qx?.transit==null?null:qx.transit/WARP_SECONDS,arrival:qx?.hint?.startsWith('Arrived in ')?Math.max(0,(qx.cooldown-2.5)/1.5):0});
 syncFxIndicator();
 if(started&&s.status==='active'){
  if(isTidal()&&td.elapsed>=TIDAL_PERICENTER)crew.announce('tidal_stream');
  if(isPulsar()&&ps.site===2)crew.announce('pulsar_return');
  if(isDefense()&&f.engines<65)crew.announce('defense_damage');
  if(isDefense()&&f.wave===2)crew.announce('defense_wave');
  if(isSilent()&&h.repaired)crew.announce('silent_escape');
  if(isTitans()&&m.merged)crew.announce('titans_merged');
  if(isTraining()&&s.phase==='brake')crew.announce('training_brake');
  if(isDying()&&d?.secondsToOutpost<5)crew.announce('dying_front');
  if(s.stress>43)crew.announce('tide');if(s.heat>55)crew.announce('heat');
  for(const event of (s.events||[]).slice(-8)){
   const key=event.time+':'+event.text;if(seen.has(key))continue;seen.add(key);
   if(/docking denied/i.test(event.text))crew.announce('dock');
  }
 }
}
function frame(now){
 const d=limit((now-previous)/1000,0,.1);previous=now;
 requestAnimationFrame(frame);
 if(document.hidden)return;
 padSample=pad.poll();
 if(now>nextPadRefresh){controllerUI?.update(padSample);nextPadRefresh=now+100;}
 if(started&&state.status==='active'&&!photoMode){
  const x=pilot();if(!paused){const sector=isExplore()?state.explore.world.type:null;const wasWarp=isExplore()&&state.explore.transit!=null;const next=def().step(state,x,d);if(next!==undefined)state=next;if(isExplore()&&(sector!==state.explore.world.type||wasWarp!==(state.explore.transit!=null))){guide=false;padCruise=false;dirty=true;}if(campaignFlight&&state.time-campaignSavedAt>=5){campaignSavedAt=state.time;campaignSave();}}
 }
 if((!paused||dirty)&&now-lastUpdate>120){refresh();lastUpdate=now;if(lastSubtitle&&now-lastSubtitle>6200){el('subtitle').textContent='';lastSubtitle=0;}}
 const view=photoMode?'photo':el('camera').value,quality=el('quality').value;
 if(view!==affectedCamera||!el('viewport').dataset.view){
  affectedCamera=view;el('camera-label').textContent=view.toUpperCase();el('viewport').dataset.view=view;dirty=true;refresh();
 }
 const viewKey=scene()+'|'+view+'|'+started+'|'+paused+'|'+quality+'|'+photoView.clientWidth+'x'+photoView.clientHeight;
 if(metricKey!==viewKey){metricKey=viewKey;drawTimes=[];drawDue=now;drawLast=0;metricAt=now;delete photoView.dataset.frameStats;}
 if(paused&&!dirty){el('fps').textContent='PAUSED';return;}
 const interval=1000/currentBudget.fps;
 if(!dirty&&now+.6<drawDue)return;
 if(dirty||now-drawDue>interval*2)drawDue=now+interval;
 else drawDue+=interval*Math.max(1,Math.floor((now-drawDue)/interval)+1);
 frameStamp=now;
 if(view==='external'&&!paused&&!reduceMotion.checked&&externalLast)externalAngle+=Math.min(100,now-externalLast)*.00007;
 externalLast=now;
 const c=camera(),time=photoMode?photoMode.time:now/1000;
 state.diskLightDirection=norm(isTraining()?vec(-1,.5,-.8):scale(state.position,-1));
 const shown=!!render?.draw({camera:c,quality,display:(isTidal()||isPulsar())?{...display,reducedMotion:reduceMotion.checked}:display,time,state,objects:[]});
 if(shown!==hardwareBackground){
  hardwareBackground=shown;el('cosmos').hidden=!shown;fallbackCanvas.hidden=shown;
  graphicsWarn=shown?'':'WebGL2 unavailable · simplified viewscreen';
 }
 if(!shown){backupCtx??=fallbackCanvas.getContext('2d');if(backupCtx)fallback(c,time,scene()!=='rescue');}

 warpFX();
 if(warpLayer.hidden)drawContact(c,quality,time);else {contactView?.draw({clear:true});el('contact-vessel').dataset.visible='false';}
 ship?.draw({camera:c,state,design:activeShip===FLEET_SLOTS.wayfarer?undefined:activeShip,view:view==='bridge'?'cockpit':view,quality,time});
 bridge.draw({camera:c,state,view,quality,time,station});
 if(!photoMode){if(warpLayer.hidden)drawMarkers(c);else {const [w,h]=size(mc);mc.clearRect(0,0,w,h);}}else if(photoPending)savePhotoFrame();
 drawCount++;photoView.dataset.drawCount=String(drawCount);photoView.dataset.drawLimit=String(currentBudget.fps);
 if(!paused){
  if(drawLast&&now-drawLast<1200){drawTimes.push(now-drawLast);if(drawTimes.length>180)drawTimes.shift();}
  drawLast=now;
  if(now-metricAt>=850){
   metricAt=now;const report=frameStats(drawTimes);
   if(report){el('fps').textContent=Math.round(report.fps)+' FPS';photoView.dataset.frameStats=JSON.stringify(report);}
  }
 }
 dirty=false;
}
el('expedition').addEventListener('toggle',()=>{if(el('expedition').open)refreshExpedition();});
refreshShipyard();configureScene();syncActiveShip();refresh();requestAnimationFrame(frame);
