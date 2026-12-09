// Original Kayock survey cruiser, expressed as a low-poly mesh in ship-local space.
// +X starboard, +Y dorsal, +Z forward. World scale affects the camera, not the hull shape.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const n=Math.hypot(...a)||1;return a.map(v=>v/n);};
const TAU=2*Math.PI;
const gear={alloy:[121,151,174], rim:[79,102,128], dark:[38,53,71], deck:[169,188,199], amber:[250,122,51], cyan:[47,205,245], white:[187,237,255]};
function cruiser(n){
  const mesh=[], detail=[], lamps=[];
  function face(v,m,emit=0){
    mesh.push({v,m,emit,normal:unit(cross(sub(v[1],v[0]),sub(v[2],v[0])))});
  }
  function ringY([y,x,z,c],N){return Array.from({length:N},(_,i)=>{const a=TAU*i/N;return [Math.cos(a)*x,y,c+Math.sin(a)*z];});}
  function ringZ([z,x,y,cx,cy],N){return Array.from({length:N},(_,i)=>{const a=TAU*i/N;return [cx+Math.cos(a)*x,cy+Math.sin(a)*y,z];});}
  function loft(rings,ring,N,materials,caps){
    const r=rings.map(v=>ring(v,N));
    for(let j=0;j<r.length-1;j++) for(let i=0;i<N;i++){
      const k=(i+1)%N,[a,b,c,d]=[r[j][i],r[j][k],r[j+1][k],r[j+1][i]];
      const m=materials[j];
      face([a,b,c],m);face([a,c,d],m);
    }
    for(const [k,m,e] of caps){
      const center=r[k].reduce((acc,p)=>acc.map((v,i)=>v+p[i]/N),[0,0,0]);
      for(let i=0;i<N;i++)face([center,r[k][i],r[k][(i+1)%N]],m,e);
    }
    return r;
  }
  const r=loft([[-.49,2.85,3.26,1.2],[-.22,3.55,3.90,1.2],[.02,3.68,4.04,1.22],[.26,3.18,3.57,1.22],[.49,1.93,2.46,1.18],[.58,.91,1.28,1.14]],ringY,n,['alloy','rim','deck','alloy','deck'],[[0,'dark'],[5,'alloy']]);
  loft([[.56,.72,1.06,1.15],[.78,.60,.88,1.1],[1.00,.40,.58,1.07]],ringY,Math.max(10,n>>1),['dark','alloy'],[[2,'deck']]);
  loft([[-5.2,.31,.29,0,-.68],[-4.65,.67,.53,0,-.66],[-2.80,.84,.63,0,-.65],[-.5,.75,.57,0,-.54],[1.25,.41,.37,0,-.38]],ringZ,12,['dark','alloy','rim','alloy'],[[0,'cyan',.35],[4,'alloy']]);
  for(let i=0;i<n;i++){
    const k=(i+1)%n, p=r[2][i],q=r[2][k];
    detail.push([p,q,'rim']);
    if(i%3!==1){
      const at=t=>p.map((x,j)=>x+(q[j]-x)*t).map((x,j)=>j===1?x+.085:x*1.012);
      detail.push([at(.30),at(.70),i%4===0?'amber':'white']);
    }
  }
  for(const side of [-1,1]){
    const s=(x,y,z)=>[side*x,y,z];
    // Swept tapered pylon, closed on all sides.
    const a=[s(.43,-.30,-.77),s(.63,-.70,-3.28),s(3.92,-.30,-3.99),s(3.77,.07,-2.70)];
    const b=a.map(p=>p.map((v,i)=>i===1?v+.20:v));
    face(a,'rim');face(b,'alloy');
    for(let j=0;j<4;j++)face([a[j],a[(j+1)%4],b[(j+1)%4],b[j]],'dark');
    const x=side*3.98;
    loft([[-6.06,.26,.23,x,-.03],[-5.72,.46,.38,x,-.03],[-5.3,.51,.41,x,-.03],[-1.67,.55,.46,x,.08],[-1.12,.49,.43,x,.08],[-.66,.27,.24,x,.06]],ringZ,12,['dark','rim','alloy','dark','amber'],[[0,'cyan',1],[5,'amber',.7]]);
    for (let i=0;i<3;i++) {
      detail.push([s(4.35+i*.038,.24,-5.42),s(4.40+i*.038,.29,-1.80),'cyan']);
      detail.push([s(3.61-i*.028,.22,-5.42),s(3.55-i*.028,.29,-1.80),'cyan']);
    }
    detail.push([s(.92,.58,-.29),s(2.08,.45,.23),'rim']);
    detail.push([s(.88,.58,2.43),s(1.72,.42,3.40),'rim']);
    lamps.push({position:[x,-.03,-6.08],engine:true});
    lamps.push({position:[side*3.3,.28,1.17],engine:false, side});
  }
  return {mesh,detail,lamps};
}
const DETAIL=cruiser(32), FAST=cruiser(18);
// Small independent contact meshes, matched to mission types. Their world-space
// vertices use the same camera as the cruiser so contacts grow as you approach.
function makeContact(kind){
 const mesh=[],detail=[],lamps=[];
 function face(v,m,emit=0){mesh.push({v,m,emit,normal:unit(cross(sub(v[1],v[0]),sub(v[2],v[0])))});}
 function shell(cx,cy,sections,n,mats){
  const rings=sections.map(([z,x,y])=>Array.from({length:n},(_,i)=>[cx+x*Math.cos(TAU*i/n),cy+y*Math.sin(TAU*i/n),z]));
  for(let j=0;j<rings.length-1;j++)for(let i=0;i<n;i++){
   const k=(i+1)%n;face([rings[j][i],rings[j][k],rings[j+1][k],rings[j+1][i]],mats[(j+i%2)%mats.length]);
  }
  face([...rings[0]].reverse(),kind==='derelict'?'dark':'cyan',kind==='derelict'?0:1);
  face(rings.at(-1),'deck');return rings;
 }
 if(kind==='station'){
  shell(0,0,[[-4,.72,.72],[-2,1.24,1.24],[2,1.24,1.24],[4,.68,.68]],12,['dark','alloy','rim']);
  for(let i=0;i<16;i++){
   const a=TAU*i/16,b=TAU*(i+1)/16,point=(r,z,t)=>[Math.cos(t)*r,Math.sin(t)*r,z];
   const base=[point(3.6,-.48,a),point(3.6,-.48,b),point(2.92,-.48,b),point(2.92,-.48,a)];
   face(base,'deck');face(base.map(([x,y,z])=>[x,y,z+.96]),'rim');
   face([point(3.6,-.48,a),point(3.6,.48,a),point(3.6,.48,b),point(3.6,-.48,b)],i%2?'rim':'alloy');
   face([point(2.92,-.48,a),point(2.92,.48,a),point(2.92,.48,b),point(2.92,-.48,b)],'dark');
   detail.push([point(3.64,.32,a+.08),point(3.64,.32,b-.08),i%2?'white':'amber']);
   if(i%4===0)face([point(.75,.12,a),point(3.3,.12,a),point(3.3,.12,a+.25),point(.75,.12,a+.26)],'alloy');
  }
 }else{
  const freight=kind==='freighter'||kind==='derelict';
  shell(0,0,[[-3.86,1.02,.59],[-2.85,1.39,.87],[.5,1.25,.73],[2.72,1,.53],[4,.30,.26]],8,['rim','alloy','deck','dark']);
  shell(0,.53,[[.46,.67,.29],[1.5,.83,.49],[2.65,.64,.33],[2.93,.44,.25]],8,['dark','rim','alloy']);
  for(const side of [-1,1]){
   const x=side*(freight?1.86:2.22);
   face([[side*.68,-.06,.6],[x,-.06,-1.8],[x,-.06,-3.36],[side*.68,-.06,-2.62]],'alloy');
   if(kind!=='derelict'||side===-1){
    shell(x,-.15,[[-4.03,.38,.26],[-3.3,.69,.46],[-1.82,.66,.43],[-.32,.37,.30]],8,freight?['rim','amber','alloy']:['rim','alloy','deck']);
    if(kind!=='derelict')lamps.push({position:[x,-.15,-4.06],engine:true});
   }else face([[side*1.25,0,-.42],[x*1.17,.68,-2.66],[x,.02,-3.36],[side*1.26,-.54,-2.08]],'dark');
   if(freight)for(let j=0;j<3;j++){
    const z=-2.8+j*1.01;
    shell(side*1.1,.37,[[z,.57,.48],[z+.13,.60,.51],[z+.81,.60,.51],[z+.91,.49,.4]],4,j===1?['amber','rim']:['dark','deck','rim']);
   }
   for(let j=0;j<4;j++){
    const z=.87+j*.37;
    detail.push([[side*.73,.86,z],[side*.73,.86,z+.18],kind==='derelict'?'amber':'white']);
   }
   lamps.push({position:[x+side*.2,.15,-1.9],engine:false,side});
  }
 }
 return {mesh,detail,lamps};
}
function raider(){
 const mesh=[],detail=[],lamps=[];
 const add=(v,m)=>mesh.push({v,m,emit:0,normal:unit(cross(sub(v[1],v[0]),sub(v[2],v[0])))});
 const nose=[0,.08,4], ridge=[0,.80,-.05], spine=[0,-.72,-.55], tail=[0,0,-3.7];
 for(const s of [-1,1]){
  const wing=[s*3.65,.03,-2.55], edge=[s*1.45,-.02,.26], aft=[s*1.45,-.09,-3.02];
  add([nose,edge,wing,ridge],'rim');add([ridge,wing,aft,tail],'dark');add([nose,spine,wing,edge],'dark');add([spine,tail,aft,wing],'rim');
  add([nose,[s*.31,.47,1.04],ridge],'amber');add([edge,wing,aft],'alloy');
  detail.push([[s*.19,.54,.78],[s*.78,.42,-.32],'amber']);
  lamps.push({position:[s*1.24,.02,-3.03],engine:true});
 }
 return {mesh,detail,lamps};
}
const CONTACTS=Object.fromEntries(['research','station','freighter','derelict'].map(k=>[k,makeContact(k)]));
CONTACTS.raider=raider();


// Original playable carrier/ring/needle silhouettes, with a default-safe hull.
function flightHull(kind){
 if(kind==='delta')return raider();
 if(kind==='hauler')return makeContact('freighter');
 const mesh=[],detail=[],lamps=[];
 const face=(v,m,emit=0)=>mesh.push({v,m,emit,normal:unit(cross(sub(v[1],v[0]),sub(v[2],v[0])))});
 const loft=(rows,n=12)=>{
  const rings=rows.map(([z,x,y,c=0])=>Array.from({length:n},(_,i)=>[c+x*Math.cos(i*TAU/n),y*Math.sin(i*TAU/n),z]));
  for(let j=0;j<rings.length-1;j++)for(let i=0;i<n;i++){
   const k=(i+1)%n;face([rings[j][i],rings[j][k],rings[j+1][k],rings[j+1][i]],['rim','alloy','deck'][(j+(i%3===1?1:0))%3]);
  }
  face([...rings[0]].reverse(),'cyan',1);face(rings.at(-1),'deck');lamps.push({position:[rows[0][3]??0,0,rows[0][0]-.02],engine:true});
 };
 if(kind==='needle'){
  loft([[-5.3,.7,.65],[-4.4,1.08,.84],[-1.25,1.13,.79],[3.8,.74,.59],[5.8,.07,.07]]);
  for(const sign of [-1,1]){
   const a=[[0,.32,1.4],[sign*2.36,.07,-4.67],[sign*1.33,-.16,-4.92],[0,-.24,-1.63]];
   face(a,'rim');face(a.map(([x,y,z])=>[x,y+.12,z]),'deck');detail.push([a[1],a[2],'cyan']);
  }
 }else{
  loft([[-4.7,.56,.46],[-3.65,.94,.71],[1.6,.91,.66],[4.24,.29,.27],[4.75,.13,.12]]);
  const r=(a,r,z)=>[Math.cos(a)*r,Math.sin(a)*r,z];
  for(let i=0;i<28;i++){
   const a=TAU*i/28,b=TAU*(i+1)/28;
   face([r(a,2.87,-1.38),r(b,2.87,-1.38),r(b,3.35,-1.00),r(a,3.35,-1.00)],i%4===0?'cyan':'rim');
   face([r(a,3.35,-1.00),r(b,3.35,-1.00),r(b,3.35,-.43),r(a,3.35,-.43)],'alloy');
   face([r(a,3.35,-.43),r(b,3.35,-.43),r(b,2.87,-.06),r(a,2.87,-.06)],'deck');
   face([r(a,2.87,-.06),r(b,2.87,-.06),r(b,2.87,-1.38),r(a,2.87,-1.38)],'dark');
   if(i%7===0){const c=a+.13;face([r(a,.62,-2.1),r(a,3.05,-.98),r(c,3.05,-.66),r(c,.62,-.97)],'alloy');}
   detail.push([r(a,3.36,-.65),r(b,3.36,-.65),'cyan']);
  }
 }
 return {mesh,detail,lamps};
}
const FLIGHT_MESHES={delta:flightHull('delta'),hauler:flightHull('hauler'),needle:flightHull('needle'),ring:flightHull('ring')};
const DESIGN_PALETTES=new WeakMap();
function paintFor(design){
 if(!design)return gear;
 if(DESIGN_PALETTES.has(design))return DESIGN_PALETTES.get(design);
 const rgb=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16));
 const coat=rgb(design.color),trim=rgb(design.accent),mix=(v,k,a=0)=>v.map(t=>Math.round(clamp(t*k+a,0,255)));
 const pal={...gear,alloy:coat,rim:mix(coat,.68),dark:mix(coat,.33,8),deck:mix(coat,.82,33),cyan:trim,amber:trim,white:mix(trim,.55,100)};
 DESIGN_PALETTES.set(design,pal);return pal;
}
export function createShipView(canvas){
  const ctx=canvas.getContext('2d',{alpha:true});
  if (!ctx) return {draw(){},dispose(){}};
  function draw({camera,state,design,view='chase',quality='high',time=0,clear=true}={}){
    const box=canvas.getBoundingClientRect();
    const dpr=clamp(globalThis.devicePixelRatio||1,1,2);
    const w=Math.max(1,Math.round(box.width*dpr)),h=Math.max(1,Math.round(box.height*dpr));
    if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
    if(clear)ctx.clearRect(0,0,w,h);
    if(view==='cockpit'||!camera?.position||!state?.position)return false;
    const {position,forward=[0,0,1],up=[0,1,0],right=[1,0,0]}=state;
    const cp=camera.position,cf=camera.forward??[0,0,1],cu=camera.up??[0,1,0],cr=camera.right??[1,0,0];
    const size=Number.isFinite(state.modelScale)&&state.modelScale>0?state.modelScale:design?.scale??1;
    const palette=paintFor(design);
    const toWorld=p=>position.map((x,i)=>x+size*(right[i]*p[0]+up[i]*p[1]+forward[i]*p[2]));
    const transformed=new Map();
    const toView=p=>{
      if (transformed.has(p))return transformed.get(p);
      const d=sub(toWorld(p),cp),v=[dot(d,cr),dot(d,cu),dot(d,cf)];
      transformed.set(p,v);return v;
    };
    const near=.15, lens=h*.5/Math.tan(clamp(camera.fovY??1.02,.15,2.6)*.5);
    const px=([x,y,z])=>[w*.5+lens*x/z,h*.5-lens*y/z];
    function clip(poly){
      const out=[];
      for(let i=0;i<poly.length;i++){
        const a=poly[i],b=poly[(i+1)%poly.length],v=a[2]>=near,t=b[2]>=near;
        if(v)out.push(a);
        if(v!==t){const k=(near-a[2])/(b[2]-a[2]);out.push([a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,near]);}
      }
      return out;
    }
    const mesh=Object.hasOwn(CONTACTS,state.modelKind)?CONTACTS[state.modelKind]:(Object.hasOwn(FLIGHT_MESHES,design?.shape)?FLIGHT_MESHES[design.shape]:(quality==='low'||quality==='medium')?FAST:DETAIL);
    const diskRange=Math.hypot(...position),toward=unit(position.map(x=>-x));
    const lights=unit(state.diskLightDirection??(diskRange>1?[-.46+toward[0],.57+toward[1],.21+toward[2]]:[-.68,.42,.56]));
    const diskExposure=clamp(47/Math.max(diskRange,12),.25,1.35);
    const diskL=[dot(lights,right),dot(lights,up),dot(lights,forward)];
    const damage=Number.isFinite(state.hull)?clamp(1-(state.hull>1?state.hull/100:state.hull),0,1):0;
    const speed=Number.isFinite(state.throttle)?clamp(state.throttle,0,1):clamp(Math.hypot(...(state.velocity??[0,0,0]))/16,.30,1);
    const queue=[];
    for(const f of mesh.mesh){
      const v=f.v.map(toView),c=clip(v);
      if(c.length<3)continue;
      const depth=v.reduce((a,p)=>a+p[2],0)/v.length;
      const normal=f.normal;
      const heat=clamp(Math.abs(dot(normal,diskL))*.74+Math.max(0,normal[1])*.10,0,1);
      const fill=f.emit?palette[f.m]:palette[f.m].map((base,i)=>Math.round(clamp(base*(.58+.29*Math.abs(normal[1])+heat*.26) + heat*diskExposure*[86,35,1][i] - damage*[8,20,24][i],0,255)));
      queue.push({depth,points:c.map(px),fill});
    }
    // Depth-sort trim with the mesh so underside lighting does not shine through the hull.
    for(const [a,b,m] of mesh.detail){
      const v=[toView(a),toView(b)];
      if(v.some(p=>p[2]<near))continue;
      queue.push({depth:(v[0][2]+v[1][2])*.5-.035,points:v.map(px),line:m});
    }
    queue.sort((a,b)=>b.depth-a.depth);
    for(const item of queue){
      ctx.beginPath();item.points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
      if (item.line){
        ctx.strokeStyle='rgb('+palette[item.line].join(',')+')';ctx.lineWidth=(item.line==='rim'?0.7:1.3)*dpr;
      } else {
        ctx.closePath();ctx.fillStyle='rgb('+item.fill.join(',')+')';ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.55;
        ctx.fill();
      }
      ctx.stroke();
    }
    const painted=queue.some(i=>i.points.some(([x,y])=>x>=0&&x<=w&&y>=0&&y<=h));
    const rearVisible=dot(sub(cp,position),forward)<0;
    for(const light of mesh.lamps){
      if(light.engine&&!rearVisible)continue;
      const vp=toView(light.position);
      if(vp[2]<near)continue;
      const [x,y]=px(vp), pulse=.75+.25*Math.sin(time*(light.engine?11:3)+(light.side??0));
      const radius=clamp(lens*size/vp[2]*(light.engine?(.45+.56*speed):.22),2,74*dpr);
      const rgb=light.engine?(design?palette.cyan.join(','):'46,200,255'):light.side>0?'90,244,168':'255,99,74';
      const g=ctx.createRadialGradient(x,y,0,x,y,radius);g.addColorStop(0,'rgba('+rgb+','+pulse+')');g.addColorStop(1,'rgba('+rgb+',0)');
      ctx.fillStyle=g;ctx.fillRect(x-radius,y-radius,2*radius,2*radius);
    }
    return painted;
  }
  return {draw,dispose(){ctx.clearRect(0,0,canvas.width,canvas.height);}};
}
