import * as THREE from './node_modules/three/build/three.module.js';
export function buildShip(d){const ship=new THREE.Group(),glows=[];const C=window.ShipCore;const metal=(color,roughness=.37)=>new THREE.MeshStandardMaterial({color,metalness:.72,roughness});const hull=()=>metal(d.color),dark=()=>metal(new THREE.Color(d.color).multiplyScalar(.43)),accent=()=>new THREE.MeshStandardMaterial({color:d.accent,emissive:d.accent,emissiveIntensity:2.2,metalness:.15,roughness:.3});
function add(geo,mat,x=0,y=0,z=0,rx=0,ry=0,rz=0,part='hull'){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.userData={base:m.position.clone(),part};ship.add(m);return m}
function box(x,y,z,a,b,c,mat=hull(),part='hull'){return add(new THREE.BoxGeometry(a,b,c),mat,x,y,z,0,0,0,part)}
function ball(x,y,z,a,b,c,mat=hull(),part='hull'){const m=add(new THREE.SphereGeometry(1,40,24),mat,x,y,z,0,0,0,part);m.scale.set(a,b,c);return m}
function cyl(x,y,z,r1,r2,len,mat=hull(),part='hull',n=32){return add(new THREE.CylinderGeometry(r1,r2,len,n),mat,x,y,z,0,0,-Math.PI/2,part)}
function ring(x,y,z,r,t,mat=hull(),part='hull',axis='x'){return add(new THREE.TorusGeometry(r,t,12,64),mat,x,y,z,axis==='y'?Math.PI/2:0,axis==='x'?Math.PI/2:0,0,part)}
function plate(coords,thick=.22,mat=hull(),part='wing'){const s=new THREE.Shape();coords.forEach(([x,z],i)=>i?s.lineTo(x,z):s.moveTo(x,z));s.closePath();const geo=new THREE.ExtrudeGeometry(s,{depth:thick,bevelEnabled:true,bevelThickness:.07,bevelSize:.07,bevelSegments:2,steps:1});return add(geo,mat,0,thick/2,0,Math.PI/2,0,0,part)}
function sym(coords,thick=.22,matFactory=hull){plate(coords,thick,matFactory());plate(coords.map(([x,z])=>[x,-z]),thick,matFactory())}
function engine(x,z,len=2.3,r=.29,y=0){cyl(x,y,z,r*.8,r,len,dark(),'engine');cyl(x+len*.2,y,z,r,r,len*.55,hull(),'engine');for(let i=0;i<3;i++)ring(x-len*.36+i*.22,y,z,r*1.04,.035,hull(),'engine');const m=cyl(x-len/2-.025,y,z,r*.78,r*.78,.055,accent(),'engine');glows.push(m.material);const exhaust=add(new THREE.ConeGeometry(r*.73,1.1,24),new THREE.MeshBasicMaterial({color:d.accent,transparent:true,opacity:.24,depthWrite:false}),x-len/2-.56,y,z,0,0,Math.PI/2,'engine');exhaust.userData.jet=true;for(let i=0;i<3;i++)box(x+i*.28,y+r*.94,z,.16,.035,.07,accent(),'engine')}
const f=C.families[d.family][4];switch(f){
case 'saucer':ball(.95,0,0,2.1,.32,1.62);ball(1.1,.28,0,1.25,.24,1.05,dark());ball(-1.2,-.33,0,1.8,.46,.64);sym([[-2.5,.35],[-1.15,1.9],[-.55,1.9],[-.4,.25]]);break;
case 'wedge':plate([[3.5,0],[-2.7,-2.2],[-3.2,-1.3],[-3.2,1.3],[-2.7,2.2]],.65,hull(),'hull');plate([[2.7,0],[-2.6,-1.3],[-2.8,1.3]],.25,dark(),'hull').position.y=.62;break;
case 'hauler':box(-.6,0,0,3.8,.95,1.45);ball(1.8,0,0,1.2,.48,.53);sym([[-2.4,.35],[-2.6,1.3],[-.5,1.3],[.3,.45]],.35);break;
case 'rocket':cyl(-.4,0,0,.42,.63,3.5);cyl(2.25,0,0,.02,.42,1.8);sym([[-2.6,.2],[-2.8,1.6],[-.9,.35]],.18);break;
case 'delta':plate([[3.2,0],[-2.8,-2.1],[-1.7,0],[-2.8,2.1]],.32,hull(),'hull');ball(.3,.18,0,2.2,.3,.38);break;
case 'organic':ball(0,0,0,3,.65,1.45);for(let i=0;i<7;i++){ball(-1.9+i*.5,.33,0,.36,.35,.9-i*.06,dark());ball(-1.9+i*.5,.65,0,.12,.08,.3,accent())}break;
case 'industrial':box(0,0,0,6,.4,.65);for(let i=0;i<4;i++)for(const z of [-.85,.85])box(-2+i*1.15,0,z,.9,.9,.75,dark());break;
case 'sail':ball(0,0,0,2.7,.27,.3);sym([[-2.5,.2],[-1.1,2.4],[3,.4]],.05,()=>metal(0x527e9a));break;
case 'ring':ring(-.5,0,0,1.65,.2);cyl(0,0,0,.37,.37,5.3);ball(2.1,0,0,.95,.4,.55);break;
case 'gothic':plate([[3,0],[1,-.8],[-2.6,-1],[-3,0],[-2.6,1],[1,.8]],.85,hull(),'hull');for(let i=0;i<5;i++)for(const z of [-.65,.65])add(new THREE.ConeGeometry(.21,.9,6),dark(),-2+i*.75,.9,z,0,0,0,'hull');break;
case 'liner':ball(0,0,0,3.2,.63,1.15);ball(.2,.38,0,2.65,.38,.83,dark());break;
case 'tug':box(-.4,0,0,3.5,.95,1.5);sym([[.4,.5],[1.6,1.5],[3,1.5],[3,1.1],[1.7,1],[1,.3]],.35);break;
case 'torch':cyl(0,0,0,.17,.17,6.2);ring(.65,0,0,1.1,.24);sym([[-2.2,.18],[-2.2,1.9],[-.7,1.9],[-.7,.18]],.07);break;
case 'corsair':plate([[3,-.4],[.4,-1],[-2.8,-1.5],[-1.4,.1],[-2.6,2],[1,.8]],.36,hull(),'hull');ball(0,.3,0,2,.34,.52,dark());break;
case 'crystal':{const m=add(new THREE.OctahedronGeometry(1),hull());m.scale.set(3.3,.9,1.8);ball(0,.35,0,.55,.5,.55,accent());break}
case 'sub':ball(0,0,0,3.25,.68,.68);box(-.25,.4,0,1.6,.65,.58,dark());break;
}
if(d.wing==='Swept fins')sym([[-2.5,.3],[-.5,.4],[-1.6,2.3],[-2.8,1.8]]);if(d.wing==='Broad delta')sym([[1.5,.25],[-2.5,2.4],[-2.8,.5]]);if(d.wing==='Twin outriggers')sym([[-2.4,.35],[-1,1.8],[.2,1.8],[.4,.35]]);if(d.wing==='Radiator panels')sym([[-2.2,.3],[-2.2,2.2],[.5,2.2],[.5,.3]],.1,()=>metal(0x47647a));if(d.wing==='Asymmetric blades')plate([[-2.7,0],[-1,2.4],[1.5,1],[2,0]]);
switch(d.engine){case 'Twin nacelles':engine(-1.7,-1.8,2.5);engine(-1.7,1.8,2.5);break;case 'Quad thrusters':for(const z of [-1.2,-.45,.45,1.2])engine(-2.8,z,1.2,.23);break;case 'Ion cluster':for(const z of [-.5,0,.5])engine(-3,z,.75,.19);break;case 'Torch drive':engine(-3.05,0,1.8,.52);break;case 'Ring drive':ring(-1.4,0,0,1.8,.13,accent(),'engine');break;case 'Solar sail':sym([[-2.1,.3],[-1.5,2.6],[2,.45]],.05,()=>metal(0x7999ba));break;case 'Organic pulse':for(let i=0;i<3;i++)ball(-2.2+i*.4,0,0,.22,.37,.42,accent(),'engine');break;default:engine(-2.6,0,1.4,.49)}
if(d.bridge==='Panoramic dome')ball(1.25,.55,0,.47,.37,.42,metal(0x4d93b1),'bridge');else if(d.bridge==='Distributed command'){for(const z of [-.45,.45])ball(1.3,.48,z,.3,.22,.21,dark(),'bridge')}else if(d.bridge==='Armored citadel')box(.8,.67,0,.85,.55,.65,dark(),'bridge');else ball(1.3,.52,0,d.bridge==='Raised command tower'?.52:.36,d.bridge==='Raised command tower'?.37:.17,.29,dark(),'bridge');for(let i=0;i<4;i++)box(1.42,.59,-.19+i*.12,.07,.08,.055,accent(),'bridge');
if(d.module==='Cargo pods'){for(let i=0;i<3;i++)for(const z of [-.58,.58])box(-1.5+i*.5,.32,z,.42,.45,.42,metal(0x9e7951),'module')}else if(d.module==='Habitat ring')ring(0,0,0,1.2,.18,hull(),'module');else if(d.module==='Salvage arms')sym([[.65,.35],[1.5,1.3],[3.2,1.3],[3.2,1],[1.8,1],[1,.2]],.2);else if(d.module==='Hangar bay')box(-.6,.45,0,1.4,.35,.75,dark(),'module');else {box(-.65,.45,0,.75,.27,.52,dark(),'module');for(let i=0;i<3;i++)box(-.89+i*.22,.6,0,.09,.035,.12,accent(),'module')}
const count=C.options.weapon.indexOf(d.weapon);for(let i=0;i<count;i++)for(const z of [-.4,.4]){ball(-.9+i*.32,.48,z,.11,.1,.11,dark(),'weapon');cyl(-.72+i*.32,.51,z,.035,.05,.3,hull(),'weapon')}
for(let i=0;i<13;i++)for(const z of [-.44,.44])box(-1.8+i*.25,.32,z,.09,.07,.045,accent());if(d.armor==='Heavy plating'||d.armor==='Adaptive lattice')for(let i=0;i<5;i++)box(-1.5+i*.55,.36,0,.43,.15,.9,dark());
ship.scale.setScalar(Math.sqrt(d.size/100));return {ship,glows}}
