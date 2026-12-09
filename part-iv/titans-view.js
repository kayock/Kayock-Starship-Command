import {orbitalView} from './defense-view.js';

const fragment=`#version 300 es
precision highp float;
out vec4 pixel;
uniform vec3 uForward,uRight,uUp,uPosition,uHoleA,uHoleB;
uniform vec2 uSize;
uniform float uFov,uTime,uAfter,uProgress;
uniform int uQuality;
float hash(vec3 p){p=fract(p*.3183099+.13)*17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
vec3 bent(vec3 ray,vec3 toward,float size){
 float facing=dot(ray,toward);
 vec3 side=toward-ray*facing;
 float d=dot(side,side);
 float w=pow(clamp(facing,0.,1.),14.);
 return normalize(ray-side*min(.8,(size*size*.9)/(d+.00065))*w);
}
vec3 starField(vec3 dir){
 vec2 angle=vec2(atan(dir.x,-dir.z),asin(dir.y));
 vec2 uv=angle*236.,i=floor(uv),f=fract(uv);
 float h=hash(vec3(i,4.));
 vec2 offset=vec2(hash(vec3(i,8.)),hash(vec3(i,2.)));
 float twinkle=(1.-smoothstep(.017,.19,length(f-offset)))*step(.964,h);
 float fil=dot(dir,normalize(vec3(.3,.78,.54)));
 float band=exp(-pow(fil*7.,2.))*(.53+.47*cos(34.*dot(dir,vec3(.6,-.1,.8))));
 vec3 tint=mix(vec3(.69,.52,.97),vec3(.35,.62,1.),.5+.5*sin(angle.x*4.));
 return vec3(.009,.012,.03)+tint*.21*band+mix(vec3(.48,.73,1.),vec3(1.,.80,.49),h)*twinkle;
}
vec4 hole(vec3 ray,vec3 dir,float uRad,vec3 normal,vec3 tint,float spin){
 float z=dot(ray,dir);
 if(z<=0.)return vec4(0.);
 vec3 right=normalize(cross(dir,normal)),up=normalize(cross(right,dir));
 vec2 pt=vec2(dot(ray,right),dot(ray,up))/(z*uRad);
 float r=length(pt),disk=length(vec2(pt.x,pt.y*(2.42+.38*spin)));
 float angle=atan(pt.y,pt.x);
 float motion=sin(19.*disk+8.*angle-spin*uTime*5.);
 float threads=.68+.25*motion;
 if(uQuality>0)threads+=.10*sin(97.*disk+14.*angle-spin*uTime*7.);
 float edge=1.-smoothstep(3.9,5.4,disk);
 float sheet=exp(-max(0.,disk-1.03)*.93)*(smoothstep(.92,1.27,disk))*edge;
 float ring=exp(-abs(r-1.11)*14.);
 float arc=exp(-abs(r-1.48)*6.)*(.3+.70*pow(max(0.,sin(angle-.5)),2.));
 float wing=.28+.72*pow(.5+.5*sin(angle+spin),1.4);
 vec3 emission=tint*(sheet*wing*threads*2.9+arc*.37)+vec3(1.,.86,.66)*ring*.67;
 float shadow=1.-smoothstep(.93,1.03,r);
 return vec4(emission*(1.-shadow),shadow);
}
void main(){
 vec2 pixelNorm=(2.*gl_FragCoord.xy-uSize)/uSize.y;
 vec3 ray=normalize(uForward+uFov*(pixelNorm.x*uRight+pixelNorm.y*uUp));
 vec3 d1=uHoleA-uPosition,d2=uHoleB-uPosition;
 vec3 h1=normalize(d1),h2=normalize(d2);
 bool merged=uProgress>=1.;
 float r1=(merged?7.7:4.35)/max(9.,length(d1)),r2=3.35/max(8.,length(d2));
 vec3 bend=bent(ray,h1,r1);
 if(!merged)bend=bent(bend,h2,r2);
 vec3 color=starField(bend);
 vec4 a=hole(ray,h1,r1,normalize(vec3(.17,.95,-.30)),vec3(1.,.47,.14),1.);
 vec4 b=merged?vec4(0.):hole(ray,h2,r2,normalize(vec3(-.32,.79,.50)),vec3(.53,.59,1.),-1.);
 if(length(d1)>length(d2)){color=color*(1.-a.a)+a.rgb;color=color*(1.-b.a)+b.rgb;}
 else{color=color*(1.-b.a)+b.rgb;color=color*(1.-a.a)+a.rgb;}
 // Receiver overlay, not visible light emitted by the event horizon.
 if(merged && dot(ray,h1)>0.){
  float angle=acos(clamp(dot(ray,h1),-1.,1.));
  float center=min(1.18,.09+uAfter*.23);
  float pulse=exp(-abs(angle-center)*50.)*exp(-uAfter*.67);
  float second=exp(-abs(angle-max(.03,center-.105))*38.)*exp(-uAfter*.9);
  color+=vec3(.38,.88,1.)*(pulse*.76+second*.31);
  color+=vec3(1.,.67,.32)*exp(-angle*8.)*exp(-uAfter*3.)*.76;
 }
 pixel=vec4(pow(1.-exp(-max(color,0.)*1.35),vec3(.82)),1.);
}`;
export function createTitansView(canvas){
 return orbitalView(canvas,fragment,{uniforms:['HoleA','HoleB','After','Progress'],bind(gl,u,s){
   const m=s.titans;gl.uniform3fv(u.HoleA,m.first);gl.uniform3fv(u.HoleB,m.second);
   gl.uniform1f(u.After,m.after);gl.uniform1f(u.Progress,m.progress);
 }});
}
