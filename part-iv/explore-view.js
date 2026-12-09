import {orbitalView} from './defense-view.js';
import {exploreKindCode} from './explore.mjs';
const exploreFragment=`#version 300 es
precision highp float;
out vec4 pixel;
uniform vec2 uSize;
uniform vec3 uForward,uRight,uUp,uPosition;
uniform float uFov,uTime;
uniform int uQuality,uCount;
uniform vec4 uBodies[16],uPaint[16];
float hsh(vec3 p){p=fract(p*.31831+vec3(.13,.43,.81))*17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float stone(vec3 p){
 vec3 a=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(hsh(a),hsh(a+vec3(1,0,0)),f.x),mix(hsh(a+vec3(0,1,0)),hsh(a+vec3(1,1,0)),f.x),f.y),
  mix(mix(hsh(a+vec3(0,0,1)),hsh(a+vec3(1,0,1)),f.x),mix(hsh(a+vec3(0,1,1)),hsh(a+vec3(1,1,1)),f.x),f.y),f.z);
}
float bands(vec3 n){return .42+.24*sin(n.y*39.+sin(n.x*16.))+.19*sin(n.y*72.+n.z*12.);}
vec2 sphere(vec3 a,vec3 r,float size){
 float b=dot(a,r),h=b*b-dot(a,a)+size*size;
 if(b<=0.||h<0.)return vec2(1e12,-1.);
 return vec2(max(.001,b-sqrt(h)),sqrt(h)/size);
}
void main(){
 vec2 p=(gl_FragCoord.xy*2.-uSize)/uSize.y;
 vec3 ray=normalize(uForward+uFov*(p.x*uRight+p.y*uUp));
 vec2 uv=vec2(atan(ray.x,-ray.z),asin(ray.y))*190.;
 float rank=hsh(vec3(floor(uv),3.));
 vec2 st=vec2(hsh(vec3(floor(uv),7.)),hsh(vec3(floor(uv),1.)));
 float belt=exp(-pow(dot(ray,normalize(vec3(-.27,.89,.33)))*4.5,2.));
 vec3 color=vec3(.007,.010,.025)+belt*(.58+.42*sin(dot(ray,vec3(6.,19.,11.))))*vec3(.085,.044,.12);
 color+=mix(vec3(.51,.71,1.),vec3(1.,.81,.65),rank)*step(.955,rank)*(1.-smoothstep(.023,.195,length(fract(uv)-st)));
 float depth=1e12;
 vec3 shade=color;
 vec3 glow=vec3(0.);
 for(int i=0;i<16;i++){
  if(i>=uCount)break;
  vec4 body=uBodies[i],custom=uPaint[i];
  vec3 center=body.xyz-uPosition,tint=custom.rgb;
  float size=body.w,d=length(center),a=dot(normalize(center+vec3(1e-6)),ray),angle=sqrt(max(0.,1.-a*a))*d/max(size,.01);
  int kind=int(custom.a+.1);
  bool hole=kind==3,luminous=kind==1||kind==4;
  vec2 hit=sphere(center,ray,size);
  if(hit.x<depth){
   depth=hit.x;
   vec3 n=normalize(ray*hit.x-center);
   float lit=clamp(dot(n,normalize(vec3(-.55,.82,.38))),0.,1.);
   float markings=bands(n);
   if(uQuality>0)markings=markings*.84+.16*sin(n.x*50.+n.z*23.)*sin(n.y*97.);
   if(hole)shade=vec3(.00045);
   else if(luminous){
    float pulse=kind==4?.77+.28*cos(uTime*5.2):1.;
    shade=tint*(1.65+markings*.65)*(.54+hit.y*.62)*pulse;
   }else{
    if(kind==0)markings=.21+.65*stone(n*6.2)+.15*stone(n*19.);
    shade=tint*(.40+markings*.78)*(lit*.83+.17)+tint*.21*pow(max(0.,1.-hit.y),2.);
   }
  }
  if(a>0.&&(luminous||hole)){
   if(hole)glow+=tint*.36*exp(-abs(angle-1.05)*15.);
   else glow+=tint*exp(-max(0.,angle-.91)*4.5)*.52;
   if(kind==4){
    vec3 axis=normalize(vec3(.34,.92,.16));vec3 n=normalize(cross(axis,center)+vec3(1e-5));
    float beam=abs(dot(n,ray))*d/max(size,.01);
    glow+=tint*exp(-beam*23.)*exp(-angle*.47)*(.11+.36*pow(max(0.,cos(uTime*3.7)),6.));
   }
  }
  if(kind==2||hole){
   vec3 normal=normalize(vec3(.21,.88,.43));float den=dot(ray,normal);
   if(abs(den)>.002){
    float z=dot(center,normal)/den;
    float r=length(ray*z-center)/size;
    if(z>0.&&z<depth&&r>(hole?1.08:1.46)&&r<(hole?2.72:2.08)){
     float trail=.48+.22*sin(r*42.+(hole?uTime*.5:0.))+.25*sin(r*18.);
     float fade=hole?(1.-smoothstep(2.13,2.76,r))*smoothstep(1.06,1.28,r):(1.-smoothstep(1.93,2.10,r));
     depth=z;
     vec3 diskPaint=hole?mix(tint*.83,vec3(1.,.91,.67),(1.-smoothstep(1.15,2.2,r)))*(.9+.40*clamp(dot(normalize(ray*z-center),vec3(1.,0.,0.)),-1.,1.)):tint;
     shade=mix(color,diskPaint*(.57+.84*trail),fade*(hole?.95:.71));
    }
   }
  }
 }
 pixel=vec4(pow(1.-exp(-max(shade+glow,0.)*1.48),vec3(.87)),1.);
}`;
const d3=(a,b)=>a.map((x,i)=>x-b[i]);
const dp3=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);
export function createExploreView(canvas){
 const geometry=new Float32Array(64),paint=new Float32Array(64),pal=new WeakMap();
 return orbitalView(canvas,exploreFragment,{uniforms:['Count','Bodies[0]','Paint[0]'],bind(gl,u,state,camera,q,budget){
  const src=state.explore?.bodies??[],capacity=budget.bodies;
  const visible=src.map(o=>{
   const d=d3(o.position,camera.position),n=Math.hypot(...d),f=dp3(d,camera.forward)/Math.max(.001,n);
   return {o,score:(o.radiusWorld/Math.max(n,1))+.08*Math.max(0,f),f};
  }).filter(x=>x.f>-.15).sort((a,b)=>b.score-a.score).slice(0,capacity);
  visible.forEach(({o},i)=>{
   geometry.set([...o.position,o.radiusWorld],i*4);
   if(!pal.has(o))pal.set(o,[1,3,5].map(n=>parseInt(o.color.slice(n,n+2),16)/255));
   paint.set([...pal.get(o),exploreKindCode(o.kind)],i*4);
  });
  gl.uniform1i(u.Count,visible.length);gl.uniform4fv(u['Bodies[0]'],geometry);gl.uniform4fv(u['Paint[0]'],paint);
 }});
}
