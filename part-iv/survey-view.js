import {orbitalView} from './defense-view.js';

// The science targets are waypoints, not bodies' centers. Use camera-relative
// world positions so the foreground moons and ring silhouettes move with flight.
const fragment=`#version 300 es
precision highp float;
out vec4 pixel;
uniform vec3 uForward,uRight,uUp,uPosition;
uniform vec2 uSize;
uniform float uFov,uTime;
uniform int uQuality;
float hash(vec3 p){p=fract(p*.3183099+.13)*17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float hit(vec3 ray,vec3 center,float size){
 vec3 d=center-uPosition;float b=dot(d,ray),h=b*b-dot(d,d)+size*size;
 return b>0.&&h>=0.?max(.001,b-sqrt(h)):1e6;
}
float stripes(float x){return .62+.24*sin(x*13.)+.1*sin(x*49.);}
void main(){
 vec2 p=(2.*gl_FragCoord.xy-uSize)/uSize.y;
 vec3 ray=normalize(uForward+uFov*(p.x*uRight+p.y*uUp));
 vec2 tc=vec2(atan(ray.x,-ray.z),asin(ray.y))*181.;
 vec2 cell=floor(tc);
 vec2 offset=vec2(hash(vec3(cell,5.)),hash(vec3(cell,2.)));
 float rank=hash(vec3(cell,8.));
 vec3 color=vec3(.009,.013,.035)+vec3(.13,.067,.19)*exp(-pow(dot(ray,normalize(vec3(.55,.74,.25)))*5.5,2.))*(.54+.46*sin(dot(ray,vec3(13.,7.,34.))*2.));
 color+=mix(vec3(.64,.77,1.),vec3(1.,.72,.5),rank)*step(.953,rank)*(1.-smoothstep(.02,.19,length(fract(tc)-offset)));
 vec3 planet=vec3(-46.,-14.,-45.),moon=vec3(41.,-14.,-27.);
 float a=hit(ray,planet,27.),b=hit(ray,moon,12.5);
 vec3 sun=normalize(vec3(-.6,.77,.6));
 if(min(a,b)<1e5){
   bool main=a<b;vec3 n=normalize(uPosition+min(a,b)*ray-(main?planet:moon));
   float bands=stripes(n.y*4.+.2*sin(n.x*13.+uTime*.025));
   float ice=pow(abs(sin(n.x*31.+sin(n.y*16.)*2.)),12.);
   if(uQuality>0)ice*=.65+.35*sin(n.z*69.);
   vec3 tint=main?mix(vec3(.48,.24,.29),vec3(1.,.72,.4),bands):mix(vec3(.10,.24,.39),vec3(.60,.92,1.),ice);
   color=tint*(.09+.91*max(0.,dot(n,sun)));
   color+=(main?vec3(.18,.078,.035):vec3(.037,.11,.16))*pow(1.-max(0.,dot(n,-ray)),4.);
 }
 vec3 normal=normalize(vec3(.19,1.,.46));
 float den=dot(ray,normal);
 if(abs(den)>.001){
   float d=dot(planet-uPosition,normal)/den;
   float r=length(uPosition+d*ray-planet);
   if(d>0.&&d<min(a,b)&&r>32.&&r<52.){
    float gaps=1.-smoothstep(.6,1.,abs(sin(r*.42)));
    color=mix(color,vec3(.86,.66,.49)*(.33+.47*stripes(r)),.81*gaps);
   }
 }
 vec3 probe=normalize(vec3(10.,24.,15.)-uPosition);
 float flare=max(0.,dot(ray,probe));
 color+=vec3(.20,.45,1.)*pow(flare,540.)*(.20+.8*pow(.5+.5*cos(uTime*5.),3.));
 color+=vec3(.68,.85,1.)*pow(flare,16000.);
 pixel=vec4(pow(1.-exp(-max(color,0.)*1.45),vec3(.85)),1.);
}`;
export function createSurveyView(canvas){return orbitalView(canvas,fragment);}
