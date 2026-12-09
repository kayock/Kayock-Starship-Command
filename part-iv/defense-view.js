import {renderBudget,renderSize} from './graphics.mjs';
// Original orbital theater; painterly planet and bounded fallback quality.
const vertex=`#version 300 es
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}`;
const defenseFragment=`#version 300 es
precision highp float;
out vec4 pixel;
uniform vec3 uForward,uRight,uUp,uPosition;
uniform vec2 uSize;
uniform float uFov,uTime;
uniform int uQuality;
float hash(vec3 p){p=fract(p*.3183099+.13)*17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 p){
 vec3 i=floor(p),t=fract(p);t=t*t*(3.-2.*t);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),t.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),t.x),t.y),
 mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),t.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),t.x),t.y),t.z);
}
void main(){
 vec2 p=(gl_FragCoord.xy*2.-uSize)/uSize.y;
 vec3 ray=normalize(uForward+uFov*(p.x*uRight+p.y*uUp));
 vec2 uv=vec2(atan(ray.x,-ray.z),asin(ray.y))*181.;
 float rank=hash(vec3(floor(uv),3.));
 vec2 star=vec2(hash(vec3(floor(uv),7.)),hash(vec3(floor(uv),1.)));
 vec3 c=vec3(.006,.012,.026)+vec3(.78,.87,1.)*step(.975,rank)*(1.-smoothstep(.015,.19,length(fract(uv)-star)));
 float lane=exp(-pow(dot(ray,normalize(vec3(.55,.83,.62)))*5.5,2.))*noise(ray*18.);
 c+=vec3(.08,.075,.17)*lane;
 vec3 dir=normalize(vec3(135.,-72.,-220.)-uPosition);
 vec3 right=normalize(cross(dir,vec3(0.,1.,0.)));
 vec3 up=normalize(cross(right,dir));
 vec2 q=vec2(dot(ray,right),dot(ray,up))/.285;
 float rr=length(q), nearSide=dot(ray,dir);
 if(nearSide>0. && rr<1.16){
   c+=vec3(.22,.46,.86)*exp(-max(0.,rr-1.)*32.)*.35;
   if(rr<1.){
    vec3 n=vec3(q,sqrt(max(0.,1.-rr*rr)));
    vec3 cloud=n*vec3(4.,13.,4.)+vec3(uTime*.023,1.5,0.);
    float t=.72*noise(cloud)+.28*noise(cloud*2.8);
    if(uQuality>0)t=t*.85+noise(cloud*6.8)*.15;
    vec3 tint=mix(vec3(.055,.21,.43),vec3(.51,.73,.88),smoothstep(.28,.71,t));
    c=tint*(.17+.83*max(0.,dot(n,normalize(vec3(-.76,.51,.35))))) + vec3(.03,.13,.28)*pow(rr,10.);
   }
 }
 pixel=vec4(pow(1.-exp(-max(c,0.)*1.55),vec3(.83)),1.);
}
`;
function compile(gl,kind,source){
  const s=gl.createShader(kind);
  gl.shaderSource(s,source);gl.compileShader(s);
  if(gl.getShaderParameter(s,gl.COMPILE_STATUS))return s;
  const message=gl.getShaderInfoLog(s);
  gl.deleteShader(s);
  throw new Error('Part IV defense: '+message);
}
export function createDefenseView(canvas){return orbitalView(canvas,defenseFragment);}
export function orbitalView(canvas,fragment,extra={}){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'low-power'});
  if(!gl)return null;
  let program,vao,u,disposed=false;
  const maxSize=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
  function setup(){
    const vs=compile(gl,gl.VERTEX_SHADER,vertex);
    let fs;
    try{
      fs=compile(gl,gl.FRAGMENT_SHADER,fragment);
      program=gl.createProgram();
      gl.attachShader(program,vs);gl.attachShader(program,fs);
      gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
        const message=gl.getProgramInfoLog(program);gl.deleteProgram(program);program=null;
        throw new Error('Part IV defense: '+message);
      }
    }finally{gl.deleteShader(vs);if(fs)gl.deleteShader(fs);}
    vao=gl.createVertexArray();
    u={};for(const n of ['Size','Forward','Right','Up','Fov','Time','Quality','Position',...(extra.uniforms||[])])u[n]=gl.getUniformLocation(program,'u'+n);
  }
  setup();
  const lost=e=>e.preventDefault(), restored=()=>{if(!disposed)setup();};
  canvas.addEventListener('webglcontextlost',lost);
  canvas.addEventListener('webglcontextrestored',restored);
  return {
    draw({camera,quality='balanced',display={},time=0,state}){
      if(disposed||gl.isContextLost())return false;
      // Match Cosmos quality aliases and avoid excessive per-frame pixel cost.
      const budget=renderBudget(quality,display),q=budget.tier;
      const cw=canvas.clientWidth||canvas.width||640,ch=canvas.clientHeight||canvas.height||360;
      const [w,h]=renderSize(cw,ch,budget,maxSize);
      if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
      gl.viewport(0,0,w,h);gl.useProgram(program);gl.bindVertexArray(vao);
      gl.uniform2f(u.Size,w,h);gl.uniform3fv(u.Position,camera.position);
      gl.uniform3fv(u.Forward,camera.forward);gl.uniform3fv(u.Right,camera.right);gl.uniform3fv(u.Up,camera.up);
      gl.uniform1f(u.Fov,Math.tan(Math.max(.12,Math.min(2.7,camera.fovY??1.02))*.5));
      gl.uniform1f(u.Time,Number.isFinite(time)?time:0);gl.uniform1i(u.Quality,q);
      extra.bind?.(gl,u,state,camera,q,budget,display);
      gl.drawArrays(gl.TRIANGLES,0,3);
      return true;
    },
    dispose(){
      if(disposed)return;
      disposed=true;
      canvas.removeEventListener('webglcontextlost',lost);
      canvas.removeEventListener('webglcontextrestored',restored);
      gl.deleteVertexArray(vao);gl.deleteProgram(program);
    }
  };
}
