import {renderBudget,renderSize} from './graphics.mjs';
// Flight visualization, not a radiative-hydrodynamic simulation.
const VERT=`#version 300 es
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}
`;
const FRAG=`#version 300 es
precision highp float;
out vec4 frag;
uniform vec2 uSize;
uniform vec3 uEye,uRight,uUp,uForward,uCenter;
uniform float uTan,uTime,uAge,uRadius;
uniform int uQuality;
float hash(vec2 p){
 vec3 a=fract(p.xyx*.1031); a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);
}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float neb(vec2 p){
 float v=noise(p)*.58+noise(p*2.17+1.8)*.27;
 if(uQuality>0) v+=noise(p*4.44-5.2)*.105;
 if(uQuality>=2) v+=noise(p*9.23+8.4)*.045;
 return v;
}
vec3 starField(vec3 ray){
 vec2 uv=vec2(atan(ray.x,-ray.z),asin(clamp(ray.y,-1.,1.)));
 float arm=dot(ray,vec3(.533,.750,.391))+.60;
 float haze=exp(-arm*arm*27.)*pow(neb(uv*5.8+neb(uv*12.1)*2.2),2.6);
 vec3 c=vec3(.0025,.006,.013)+haze*vec3(.065,.19,.24);
 vec2 q=uv*166.,i=floor(q);
 float h=hash(i);
 if(h>.908){
  float d=length(fract(q)-vec2(.12)-.76*vec2(hash(i+2.),hash(i+8.)));
  c+=mix(vec3(.24,.56,1.),vec3(1.,.81,.65),hash(i+32.))*(1.-smoothstep(.008,.18,d))*h*h*h;
 }
 return c;
}
vec3 remnant(vec2 p,float age,float beam){
 if(beam<=0.)return vec3(0.);
 float d=length(p), a=atan(p.y,p.x+1e-6);
 float onset=step(0.,age);
 vec2 ring=vec2(cos(a),sin(a));
 float pulse=.5+.5*sin(uTime*2.05);
 float flare=onset*exp(-max(age,0.)*.37);
 float scale=mix(1.,.55,onset*(1.-exp(-max(age,0.)*.44)));
 float r=d/scale;
 if(r>8.)return vec3(0.);
 float photosphere=noise(p*15.+uTime*.38);
 float twist=neb(ring*6.+vec2(r*.8,uTime*.15));
 float knots=noise(ring*17.+r*3.+uTime*.085);
 float flareLoops=sin(a*11.+twist*7.-uTime*.36)*.5+.5;
 float arcs=pow(max(0.,flareLoops),8.)*exp(-abs(r-1.2-(twist-.45)*1.18)*4.)*(.13+.82*knots);
 vec3 color=vec3(.95,.05,.012)*(exp(-r*.93)*.55+arcs*.82);
 color+=exp(-abs(r-1.1)*(3.5+4.5*knots))*vec3(1.1,.25,.045)*(.28+.7*twist);
 color+=pow(twist,2.)*exp(-r*r*.38)*vec3(.96,.10,.028)*.45;
 float y=sqrt(max(0.,1.-r*r));
 float mottled=.42+.52*photosphere+.34*neb(p*9.+photosphere*3.)+.16*sin(p.y*24.+twist*4.);
 vec3 hot=mix(vec3(1.61,.22,.045),vec3(2.15,1.65,.72),clamp(y*.8,0.,1.));
 hot*=mottled*(.54+.69*y);
 color=mix(color,hot,1.-smoothstep(.985,1.017,r));
 color+=vec3(1.,.46,.25)*exp(-d*d/(.4+flare*6.))*flare*.95;
 color+=vec3(.86,.21,.07)*exp(-d*.46)*flare*.22;
 return color*(.92+pulse*.085);
}
vec3 shell(vec3 eye,vec3 ray,vec3 center,float radius,float age){
 if(radius<.25||age<0.)return vec3(0.);
 vec3 rel=eye-center;
 float height=length(rel);
 float beam=-dot(rel,ray), b2=max(0.,dot(rel,rel)-beam*beam);
 float b=sqrt(b2);
 float thickness=max(1.0,radius*.045);
 if(b>radius+thickness*2.0 || beam<0.&&height>radius+thickness)return vec3(0.);
 float hit=sqrt(max(0.,radius*radius-b2));
 float cf=beam-hit, cb=beam+hit;
 if(cb<0.)return vec3(0.);
 vec3 radial=normalize(rel+ray*(cf>0.?cf:cb)+vec3(.00001));
 vec2 n=vec2(atan(radial.x,radial.z),asin(clamp(radial.y,-1.,1.)));
 float adv=log(1.+radius)*.51;
 float ripples=neb(n*10.+vec2(adv,-adv*.83));
 float fibers=noise(n*72.+ripples*4.+vec2(uTime*.018,0.));
 float cells=neb(n*24.+vec2(ripples*4.,-3.4));
 float tangency=exp(-abs(b-radius)/max(thickness,.001));
 float limb=tangency*(.52+.8*pow(cells,.79));
 float strata=pow(.5+.5*sin((b-radius)/thickness*4.+ripples*12.),4.);
 float reach=smoothstep(0.,max(radius*.08,1.),radius+thickness-b);
 float translucence=height<radius ? (.09+.22*exp(-cb/max(15.,radius*.32))) : .091;
 float surface=reach*(translucence*(.24+cells)*(1.+fibers*.7)+limb*(.52+.48*fibers)*(1.+strata*.38));
 float behind=exp(-abs(b-radius*.87)/max(thickness*2.5,.001));
 vec3 ice=mix(vec3(.057,.76,.98),vec3(.28,.36,1.45),clamp(ripples+fibers*.27,0.,1.));
 vec3 warm=vec3(1.25,.18,.11);
 vec3 color=surface*mix(ice,warm,smoothstep(.34,.77,ripples)*.76);
 color+=warm*behind*reach*.074*(cells+.32);
 return color*(.81+.47*exp(-age*.095));
}
void main(){
 vec2 p=(gl_FragCoord.xy*2.-uSize)/uSize.y;
 vec3 ray=normalize(uForward+uTan*(p.x*uRight+p.y*uUp));
 vec3 rel=uCenter-uEye;
 float beam=dot(rel,ray);
 vec3 axis=normalize(rel+vec3(.00001));
 vec3 ref=abs(axis.y)>.95?vec3(1,0,0):vec3(0,1,0);
 vec3 east=normalize(cross(axis,ref)),north=normalize(cross(east,axis));
 vec2 core=vec2(dot(ray,east),dot(ray,north))*max(length(rel),1.)/12.7;
 vec3 color=starField(ray);
 color+=remnant(core,uAge,beam);
 color+=shell(uEye,ray,uCenter,uRadius,uAge);
 float dist=length(rel);
 float passage=uAge<0.?0.:exp(-abs(dist-uRadius)/max(2.,uRadius*.035));
 color+=vec3(.10,.32,.47)*passage*.36;
 color=pow(1.-exp(-max(color,0.)*1.26),vec3(.84));
 frag=vec4(color,1.);
}
`;

function compile(gl,type,src){
 const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);
 if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){
  const err=gl.getShaderInfoLog(sh);gl.deleteShader(sh);throw new Error('Dying star: '+err);
 }
 return sh;
}
const DEFAULT_CENTER=[0,4,-55];
function finite(x,fallback=0){return Number.isFinite(x)?x:fallback;}
function xyz(v){return Array.isArray(v)||ArrayBuffer.isView(v)?v:v&&[v.x,v.y,v.z].every(Number.isFinite)?[v.x,v.y,v.z]:DEFAULT_CENTER;}
function frontState(state){
 const wave=state?.waves?.find?.(w=>w.kind==='shock'||w.id==='shock-front')??state?.waves?.[0]??state?.wave??state?.shock;
 const eruption=state?.dyingStar??state?.eruption??state?.evac??state;
 const radius=Math.max(0,finite(wave?.radius,finite(eruption?.radius)));
 const active=wave?.active??eruption?.active??radius>0;
 return {center:xyz(wave?.center??eruption?.center),radius,age:active?Math.max(0,finite(wave?.age,finite(eruption?.age,(radius-6)/Math.max(.01,finite(eruption?.frontSpeed,17))))):-1};
}
export function createDyingStarView(canvas){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'low-power'});
 if(!gl)return null;
 let program,vao,u,disposed=false;
 const max=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
 function setup(){
  const vs=compile(gl,gl.VERTEX_SHADER,VERT);
  let fs;
  try{
   fs=compile(gl,gl.FRAGMENT_SHADER,FRAG);program=gl.createProgram();
   gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
    const err=gl.getProgramInfoLog(program);gl.deleteProgram(program);program=null;throw new Error('Dying star: '+err);
   }
  }finally{gl.deleteShader(vs);if(fs)gl.deleteShader(fs);}
  vao=gl.createVertexArray();u={};
  for(const n of ['Size','Eye','Right','Up','Forward','Center','Tan','Time','Radius','Age','Quality'])u[n]=gl.getUniformLocation(program,'u'+n);
 }
 setup();
 const lost=e=>e.preventDefault(), restored=()=>{if(!disposed)setup();};
 canvas.addEventListener('webglcontextlost',lost);
 canvas.addEventListener('webglcontextrestored',restored);
 return {
  draw({camera,quality='balanced',display={},time=0,state}){
   if(disposed||gl.isContextLost())return false;
   const budget=renderBudget(quality,display),q=budget.tier;
   const cw=canvas.clientWidth||canvas.width||640,ch=canvas.clientHeight||canvas.height||360;
   const [w,h]=renderSize(cw,ch,budget,max);
   if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
   gl.viewport(0,0,w,h);gl.useProgram(program);gl.bindVertexArray(vao);
   const front=frontState(state);
   gl.uniform2f(u.Size,w,h);gl.uniform3fv(u.Eye,camera.position);gl.uniform3fv(u.Right,camera.right);
   gl.uniform3fv(u.Up,camera.up);gl.uniform3fv(u.Forward,camera.forward);gl.uniform3fv(u.Center,front.center);
   gl.uniform1f(u.Tan,Math.tan(Math.max(.12,Math.min(2.7,camera.fovY??1.02))*.5));
   gl.uniform1f(u.Time,finite(time));gl.uniform1f(u.Age,front.age);gl.uniform1f(u.Radius,front.radius);gl.uniform1i(u.Quality,q);
   gl.drawArrays(gl.TRIANGLES,0,3);return true;
  },
  dispose(){
   if(disposed)return;disposed=true;
   canvas.removeEventListener('webglcontextlost',lost);canvas.removeEventListener('webglcontextrestored',restored);
   gl.deleteVertexArray(vao);gl.deleteProgram(program);
  }
 };
}
