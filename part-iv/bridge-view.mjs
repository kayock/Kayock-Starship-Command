// Projected interior. Panels are camera-local set dressing, not cockpit controls.
const stations=['helm','science','engineering'];
const palette={helm:'#6bf0ec',science:'#a9abff',engineering:'#ffbb79'};
const limit=(x,a,b)=>Math.min(b,Math.max(a,x));
const fmt=(value,d=1)=>Number.isFinite(value)?value.toFixed(d):'—';
function consoleMesh(cx,w,height,z0,z1,y0,y1) {
  const A=[cx-w*.5,y0,z0],B=[cx+w*.5,y0,z0],D=[cx-w*.7,y1,z1],C=[cx+w*.7,y1,z1];
  return {surface:[A,B,C,D],lip:[D,C,[C[0],C[1]-height,C[2]],[D[0],D[1]-height,D[2]]]};
}
const geometry=[
  consoleMesh(-.57,.54,.15,2.65,1.5,-.65,-.59),
  consoleMesh(.57,.54,.15,2.65,1.5,-.65,-.59),
  consoleMesh(0,.66,.17,2.28,1.4,-.87,-.75)
];
export function createBridgeView(canvas){
  const ctx=canvas.getContext('2d',{alpha:true});
  if(!ctx)return {draw(){},dispose(){}};
  let w=0,h=0,colors;
  const tone=(x1,y1,x2,y2,stops)=>{
    const g=ctx.createLinearGradient(x1,y1,x2,y2);
    for(const [at,color] of stops)g.addColorStop(at,color);
    return g;
  };
  function draw({state={},view='bridge',quality='cinematic',time=0,station='helm'}={}){
    const rect=canvas.getBoundingClientRect(),dpr=limit(globalThis.devicePixelRatio||1,1,2);
    const width=Math.max(1,Math.round(rect.width*dpr)),height=Math.max(1,Math.round(rect.height*dpr));
    if(width!==w||height!==h){
      canvas.width=w=width;canvas.height=h=height;
      colors={
        roof:tone(0,0,0,h*.16,[[0,'#040811'],[.62,'#172633'],[1,'#071119']]),
        deck:tone(0,h*.64,0,h,[[0,'#11202b'],[.30,'#152630'],[.68,'#091420'],[1,'#03070d']]),
        screen:tone(0,h*.67,0,h,[[0,'#08131e'],[.33,'#101f2b'],[1,'#040b14']]),
        steel:tone(0,h*.75,0,h,[[0,'#41545f'],[.4,'#253543'],[1,'#0b121c']])
      };
    }
    ctx.clearRect(0,0,w,h);
    if(view!=='bridge'||w<2||h<2)return;
    const ns=(x,y)=>[x*w,y*h];
    const poly=(points,fill,stroke,lineWidth=1)=>{
      ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
      ctx.fillStyle=fill;ctx.fill();
      if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lineWidth*dpr;ctx.stroke();}
    };
    const outline=(points,stroke,lineWidth=1)=>{
      ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
      ctx.strokeStyle=stroke;ctx.lineWidth=lineWidth*dpr;ctx.stroke();
    };
    const silhouette=(points,fill)=>poly(points.map(p=>ns(...p)),fill);
    silhouette([[0,0],[1,0],[1,.13],[.94,.09],[.79,.038],[.21,.038],[.06,.09],[0,.13]],colors.roof);
    silhouette([[0,.10],[.031,.078],[.049,.22],[.039,.65],[.092,.82],[0,.91]],colors.roof);
    silhouette([[1,.10],[.969,.078],[.951,.22],[.961,.65],[.908,.82],[1,.91]],colors.roof);
    outline([[0,.12],[.06,.09],[.21,.039],[.79,.039],[.94,.09],[1,.12]].map(p=>ns(...p)),'#41808c77',1.3);
    silhouette([[0,.87],[.118,.79],[.345,.86],[.655,.86],[.882,.79],[1,.87],[1,1],[0,1]],colors.deck);
    outline([[0,.90],[.117,.827],[.36,.881],[.64,.881],[.883,.827],[1,.90]].map(p=>ns(...p)),'#39606b88',1.2);
    // Project the backs and angled station surfaces ahead of the observer.
    const proj=([x,y,z])=>[(.5+x/z*.73)*w,(.52-y/z*.82)*h];
    const speed=Number.isFinite(state.speed)?state.speed:Math.hypot(...(state.velocity??[]));
    const nebula=state.nebula;
    const combat=state.defense??state.tactics, free=state.explore, grid=state.grid;
    const survey=state.survey, titans=state.titans,silent=state.silent;
    const tidal=state.tidal,pulsar=state.pulsar;
    const range=tidal?state.rescue.distance:pulsar?pulsar.range:grid?grid.range:free?free.range:survey?survey.range:combat?combat.range:nebula?(state.phase==='return'?nebula.entryRange:nebula.acquired?state.rescue?.distance:null):state.rescue?.distance;
    const hasSignal=Number.isFinite(range), scanText=tidal?(tidal.recording?'AFTERMATH LOCK':tidal.armedAt===null?'REFERENCE MARK':'TIDAL LOOKOUT'):pulsar?(pulsar.site===2?'UPLOAD TARGET':pulsar.recording?'PULSES '+pulsar.pulses.length+' / 3':'PULSAR BASELINE'):grid?(grid.canTransmit?'LINK READY':'RELAY TRACK'):free?(free.mapped.includes(free.bodies[free.target]?.id)?'SURVEY LOGGED':'SCIENCE TARGET'):state.tactics?(state.tactics.lock>.7?'TACTICAL LOCK':'TRACKING DRONE'):silent?(silent.detection>=65?'PATROL LOCK':'PATROL WATCH'):titans?(titans.startedCapture?'RECORDING':titans.merged?'RINGDOWN':'BINARY TRACK'):survey?(survey.hold?'SCAN HOLD':state.phase==='return'?'SURVEY GATE':'SCIENCE SURVEY'):combat?(Number.isFinite(combat.range)?'TACTICAL LOCK':'SCANNING'):nebula?(state.phase==='return'?'RETURN BUOY':nebula.acquired?'DISTRESS LOCK':'WEAK BEARING'):state.science?.scanLabel??(state.scenario==='trinary'?(state.rescue?.docked?'DOCKED':'RELAY TRACK'):(state.rescue?.docked?'CREW ABOARD':hasSignal?'POD TRACK':'SCANNING'));
    const values=[
      {head:'HELM',label:'VELOCITY',value:fmt(speed),small:'UNITS / SEC',bar:limit(speed/16,0,1)},
      {head:'SCIENCE',label:String(scanText).toUpperCase().slice(0,16),value:fmt(range),small:tidal?'RADIATION '+Math.round(tidal.radiation*100):pulsar?'EXPOSURE '+Math.round(pulsar.exposure):grid?'RECOVERY RELAY':free?'BODY CLEARANCE':silent?'WAYPOINT RANGE':titans?'WAYPOINT RANGE':survey?'SURVEY RANGE':combat?'TARGET RANGE':nebula?'CONTACT RANGE':state.scenario==='trinary'?'STATION RANGE':'RESCUE RANGE',bar:hasSignal?1-limit(range/95,0,1):0},
      {head:'ENGINEERING',label:grid?'POWER SOURCE':'POWER',value:String(grid?.source??state.power??'balanced').toUpperCase().slice(0,13),small:grid?'OXYGEN '+Math.floor(grid.oxygen)+'%':state.tactics?'FWD '+Math.floor(state.tactics.fore)+' / AFT '+Math.floor(state.tactics.aft):silent?'RESERVE '+Math.floor(silent.charge)+'%':'SHIELDS '+fmt(state.shields,0)+'%',bar:Number.isFinite(state.shields)?limit(state.shields/100,0,1):0}
    ];
    const group={tactical:'helm',communications:'science',operations:'engineering',medical:'engineering'}[station]??station;
    if(station==='tactical')values[0]={head:'TACTICAL',label:combat?'TARGET RANGE':'NO CONTACT',value:combat?fmt(combat.range):'—',small:combat?'TORPEDOES '+combat.torpedoes:'STANDBY',bar:state.tactics?.lock??0};
    if(station==='communications')values[1]={head:'COMMS',label:grid?'ARRAY INTEGRITY':state.crossing?'DISTRESS CHANNEL':free?.traffic?'CIVILIAN CHANNEL':'STANDBY',value:grid?fmt(grid.comms,0)+'%':state.crossing?fmt(state.crossing.remaining)+' s':free?.focus==='freighter'?'ACKNOWLEDGED':'—',small:'LOCAL COMMUNICATIONS',bar:grid?grid.comms/100:0};
    if(station==='operations')values[2]={head:'OPERATIONS',label:free?.traffic?'REPAIR RESERVES':'HULL INTEGRITY',value:free?.traffic?free.supplies+' / 3':fmt(state.hull,0)+'%',small:free?.cargoHold?'SUPPLY POD ABOARD':'SHIP RESOURCES',bar:free?.traffic?free.supplies/3:(state.hull??0)/100};
    if(station==='medical')values[2]={head:'MEDICAL',label:'CREW ROSTER',value:'EXPEDITION',small:'SEE CONSOLE',bar:0};
    const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
    for(let i=0;i<3;i++){
      const type=stations[i], active=group===type, color=grid?.red&&type==='engineering'?'#ff8085':palette[type], {surface,lip}=geometry[i],v=values[i];
      const [A,B,C,D]=surface.map(proj);
      const p=(x,y)=>blend(blend(A,B,x),blend(D,C,x),y);
      poly(lip.map(proj),colors.steel,'#2b495a');
      poly([A,B,C,D],colors.steel,active?color:'#48727e',active?1.5:1);
      poly([p(.07,.105),p(.93,.105),p(.93,.91),p(.07,.91)],colors.screen,active?color+'aa':'#315465',1);
      outline([p(.11,.26),p(.89,.26)],color+'55');
      outline([p(.12,.78),p(.88,.78)],'#355365');
      if(v.bar>0)outline([p(.12,.78),p(.12+.76*v.bar,.78)],color,2);
      if(quality!=='low'){
        for(let k=0;k<9;k++) outline([p(.14+k*.088,.84),p(.14+k*.088,.875)],color+'55');
        const beat=active&&(grid?.red||Math.floor(time*2)%2===0);
        if(beat)poly([p(.84,.16),p(.88,.16),p(.88,.21),p(.84,.21)],color);
      }
      // Decoration only: the accessible HUD and native control text stay in DOM.
      const panelWidth=Math.abs(B[0]-A[0]);
      const text=(value,x,y,sz,hex)=>{
        if(panelWidth<42*dpr)return;
        ctx.font='600 '+Math.round(limit(sz*Math.sqrt(w/(675*dpr)),6,18)*dpr)+'px ui-monospace, monospace';
        ctx.fillStyle=hex; const point=p(x,y);ctx.fillText(value,point[0],point[1],panelWidth*.90);
      };
      text(v.head,.12,.23,9,color);
      text(v.label,.12,.40,8,'#a0b9c7');
      text(v.value,.12,.60,16,'#f0fcff');
      if(panelWidth>105*dpr)text(v.small,.12,.73,8,'#a0b9c7');
    }
  }
  return {draw,dispose(){ctx.clearRect(0,0,canvas.width,canvas.height);}};
}
