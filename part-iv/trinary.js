import {renderBudget,renderSize} from './graphics.mjs';
// An original, offline skybox. Apparent locations/sizes are composed for flight,
// not an orbital integration, and the photospheres are artistic.
const vertex=`#version 300 es
void main(){
  vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
  gl_Position=vec4(p*2.-1.,0.,1.);
}`;
const fragment=`#version 300 es
precision highp float;
out vec4 pixel;
uniform vec3 uForward,uRight,uUp;
uniform vec2 uSize;
uniform float uFov,uTime;
uniform int uQuality,uStars;
const vec3 BLUE=vec3(.28,.63,1.18), AMBER=vec3(1.34,.48,.085), RED=vec3(1.11,.13,.085);
float hash(vec2 p){
  vec3 a=fract(vec3(p.xyx)*.1031);
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float noise(vec2 p){
  vec2 cell=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(cell),hash(cell+vec2(1,0)),f.x),mix(hash(cell+vec2(0,1)),hash(cell+1.),f.x),f.y);
}
float fbm(vec2 p){
  float n=noise(p)*.57;
  p=mat2(.83,.55,-.55,.83)*p*2.13+4.9;
  n+=noise(p)*.26;
  if(uQuality>0){p=mat2(.67,.74,-.74,.67)*p*2.04+5.4;n+=noise(p)*.12;}
  if(uQuality>=2)n+=noise(p*2.08+3.8)*.05;
  return n;
}
vec3 points(vec2 p,float density,float rare,float size){
  vec2 i=floor(p*density), f=fract(p*density);
  float rank=hash(i);
  if(rank<rare) return vec3(0.);
  vec2 place=vec2(.19)+.62*vec2(hash(i+4.5),hash(i+29.3));
  float d=length(f-place);
  float tint=hash(i+88.);
  float core=1.-smoothstep(0.,size*(.45+tint),d);
  return core*mix(vec3(.54,.73,1.18),vec3(1.19,.82,.46),tint)*(tint+.35);
}
vec3 background(vec3 ray){
  vec2 uv=vec2(atan(ray.x,-ray.z),asin(clamp(ray.y,-1.,1.)));
  vec2 f=uv*vec2(3.7,4.5);
  float lane=dot(ray,vec3(-.45,.786,.424))+.38;
  float mist=fbm(f+vec2(.9,1.7)*fbm(f*1.35));
  float knots=fbm(f*2.4+6.1);
  float plume=exp(-lane*lane*18.9225) * pow(mist,1.9);
  float streak=exp(-abs(lane+.115)*10.5)*pow(mist*knots,1.18);
  float dark=pow(clamp(1.2-fbm(f*3.0-1.6),0.,1.),1.6);
  vec3 c=vec3(.003,.006,.017);
  c+=plume*dark*mix(vec3(.055,.090,.23),vec3(.24,.080,.215),smoothstep(.25,.61,knots));
  c+=streak*vec3(.25,.084,.22)*.62;
  c+=points(uv,144.,.893,.14)+points(uv,55.,.974,.096)*1.72;
  if(uStars>0)c+=points(uv,275.,.96,.16)*.16;
  return c;
}
vec3 nearStar(vec3 ray,vec3 direction,float radius,vec3 tint,float seed,float power){
  float z=dot(ray,direction);
  vec3 sx=normalize(cross(direction,vec3(0.,1.,0.)));
  vec3 sy=normalize(cross(sx,direction));
  vec2 p=vec2(dot(ray,sx),dot(ray,sy))/radius;
  float d=length(p);
  if(z<=0.||d>4.0)return vec3(0.);
  float a=atan(p.y,p.x+1e-6);
  vec2 pole=vec2(cos(a),sin(a));
  float wash=exp(-d*d*1.24)*.21+exp(-d*1.59)*.28;
  float curls=fbm(pole*6.+seed+uTime*.035);
  float corona=(.21+.84*pow(curls,1.6))*exp(-max(d-1.,0.)*(7.5-4.8*curls));
  float sparks=pow(max(0.,sin(a*11.+curls*4.+seed+uTime*.12)),12.)*exp(-abs(d-1.10)*13.)*.25;
  if(uQuality>0){
    corona*=.72+.47*noise(pole*15.+d*2.2+seed);
    sparks+=pow(noise(pole*26.+d*3.5),6.)*exp(-abs(d-1.21)*11.)*.99;
  }
  vec3 c=tint*(wash+corona*.41+sparks);
  if(d<1.015){
    float h=sqrt(max(0.,1.-d*d));
    vec2 surface=p+vec2(h*.35,-h*.21);
    float flow=uTime*(.032+seed*.003);
    vec2 adv=vec2(flow,flow*.54);
    float sw=fbm(surface*3.4+seed+adv);
    float broad=fbm(surface*7.8+vec2(3.1,-4.)*sw+adv);
    float gran=noise(surface*46.+broad*1.8+adv);
    if(uQuality>=2)gran=mix(gran,noise(surface*91.+adv+6.2),.37);
    float ribbons=.5+.5*sin(surface.y*14.+sw*10.+surface.x*3.);
    float occlusion=smoothstep(.16,.69,sw*.52+gran*.31+broad*.22);
    float brightness=(.49+.66*gran+.36*ribbons)*(.38+.85*h)*(.74+.43*occlusion);
    vec3 core=mix(tint,vec3(1.36,1.24,1.02),.15+.25*pow(h,1.4));
    float surfaceAlpha=1.-smoothstep(.985,1.012,d);
    c=mix(c,core*brightness*power,surfaceAlpha);
    c+=tint*exp(-(abs(1.-d))*88.)*.27;
  }
  return c;
}
vec3 ringed(vec3 ray,vec3 behind){
  vec3 center=normalize(vec3(.34,-.19,-1.));
  if(dot(ray,center)<.96)return behind;
  vec3 east=normalize(cross(center,vec3(0.,1.,0.)));
  vec3 north=normalize(cross(east,center));
  vec2 p=vec2(dot(ray,east),dot(ray,north))/.073;
  float d=length(p);
  vec3 color=behind;
  float angle=.38;
  vec2 r=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p;
  float ringR=length(vec2(r.x,r.y/.38));
  float ringAlpha=smoothstep(1.22,1.30,ringR)*(1.-smoothstep(2.16,2.31,ringR));
  ringAlpha*=.37+.51*noise(vec2(ringR*37.,4.));
  ringAlpha*=1.-.75*exp(-abs(ringR-1.73)*93.);
  vec3 ring=mix(vec3(.23,.24,.42),vec3(.82,.69,.57),smoothstep(-1.9,1.5,-r.x));
  bool front=r.y<0.;
  if(!front)color=mix(color,ring*.93,ringAlpha*.67);
  if(d<1.026){
    float z=sqrt(max(0.,1.-d*d));
    vec3 normal=vec3(p.x,p.y,z);
    vec3 light=normalize(vec3(-.71,.48,.44));
    float day=smoothstep(-.06,.98,dot(normal,light));
    float lat=r.y+z*.15+noise(p*7.2)*.052;
    float cloud=.46+.25*sin(lat*30.)+.17*sin(lat*76.+noise(p*8.5)*1.7);
    float maps=fbm(vec2(r.x*.90,lat*3.8)*7.0);
    vec3 body=mix(vec3(.107,.175,.325),vec3(.55,.70,.89),clamp(cloud+maps*.26,0.,1.));
    if (ringR>1.32&&ringR<1.88&&r.y>.02)day*=.75;
    body*=.075+day*.85;
    body+=vec3(.20,.49,1.0)*pow(1.-z,3.5)*(.15+day*.64);
    color=mix(color,body,1.-smoothstep(.985,1.011,d));
    color+=vec3(.095,.25,.51)*exp(-abs(d-1.)*47.)*.34;
  }
  if(front)color=mix(color, ring, ringAlpha*.71);
  return color;
}
void main(){
  vec2 p=(gl_FragCoord.xy*2.-uSize)/uSize.y;
  vec3 ray=normalize(uForward+uFov*(p.x*uRight+p.y*uUp));
  vec3 color=background(ray);
  color+=nearStar(ray,normalize(vec3(-.248,.035,-1.)),.119,AMBER,1.,1.57);
  color+=nearStar(ray,normalize(vec3(.060,.178,-1.)),.083,BLUE,3.,1.79);
  color+=nearStar(ray,normalize(vec3(.284,.223,-1.)),.038,RED,5.,1.17);
  color=ringed(ray,color);
  color=pow(1.-exp(-max(color,0.)*1.24),vec3(.86));
  pixel=vec4(color,1.);
}`;

function compile(gl,kind,source){
  const s=gl.createShader(kind);
  gl.shaderSource(s,source);gl.compileShader(s);
  if(gl.getShaderParameter(s,gl.COMPILE_STATUS))return s;
  const message=gl.getShaderInfoLog(s);
  gl.deleteShader(s);
  throw new Error('Part IV trinary: '+message);
}
export function createTrinary(canvas){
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
        throw new Error('Part IV trinary: '+message);
      }
    }finally{gl.deleteShader(vs);if(fs)gl.deleteShader(fs);}
    vao=gl.createVertexArray();
    u={};for(const n of ['Size','Forward','Right','Up','Fov','Time','Quality','Stars'])u[n]=gl.getUniformLocation(program,'u'+n);
  }
  setup();
  const lost=e=>e.preventDefault(), restored=()=>{if(!disposed)setup();};
  canvas.addEventListener('webglcontextlost',lost);
  canvas.addEventListener('webglcontextrestored',restored);
  return {
    draw({camera,quality='balanced',display={},time=0}){
      if(disposed||gl.isContextLost())return false;
      // Match Cosmos quality aliases and avoid excessive per-frame pixel cost.
      const budget=renderBudget(quality,display),q=budget.tier;
      const cw=canvas.clientWidth||canvas.width||640,ch=canvas.clientHeight||canvas.height||360;
      const [w,h]=renderSize(cw,ch,budget,maxSize);
      if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
      gl.viewport(0,0,w,h);gl.useProgram(program);gl.bindVertexArray(vao);
      gl.uniform2f(u.Size,w,h);
      gl.uniform3fv(u.Forward,camera.forward);gl.uniform3fv(u.Right,camera.right);gl.uniform3fv(u.Up,camera.up);
      gl.uniform1f(u.Fov,Math.tan(Math.max(.12,Math.min(2.7,camera.fovY??1.02))*.5));
      gl.uniform1f(u.Time,Number.isFinite(time)?time:0);gl.uniform1i(u.Quality,q);gl.uniform1i(u.Stars,budget.stars);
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
