const bound=(n,l,h)=>Math.max(l,Math.min(h,Number.isFinite(n)?n:l));
export function flightSoundProfile(s={}){
 if(!s.active)return {engine:0,drive:0,engineHz:45,driveHz:90};
 const speed=bound(s.speed,0,46)/46;
 const charge=bound(s.charge,0,1),warp=s.warp===null||s.warp===undefined?null:bound(s.warp,0,1);
 const arrival=bound(s.arrival,0,1);
 if(warp!==null)return {engine:.06,drive:.17,engineHz:54+32*Math.sin(warp*Math.PI),driveHz:120+106*Math.sin(warp*Math.PI)};
 return {engine:.065+speed*.11,drive:.10*charge+.11*arrival,engineHz:42+47*speed,driveHz:83+31*charge+84*arrival};
}
export function createFlightAudio(Context=globalThis.AudioContext??globalThis.webkitAudioContext){
 let ctx,engine,drive,main,a,buf,enabled=false,volume=.28;
 const gain=(g,v)=>{g.gain.setTargetAtTime(v,ctx.currentTime,.035);};
 const ramp=(osc,v)=>osc.frequency.setTargetAtTime(v,ctx.currentTime,.065);
 function update(sample){
  if(!ctx||ctx.state!=='running')return;
  const p=flightSoundProfile(sample);
  gain(main,enabled?volume*.27:0);gain(engine.g,p.engine);gain(drive.g,p.drive);
  ramp(engine.osc,p.engineHz);ramp(drive.osc,p.driveHz);
 }
 return {
  get status(){return !Context?'unavailable':!enabled?'off':ctx?.state==='running'?'running':'waiting';},
  async enable(on){
   enabled=!!on;
   if(!on){if(ctx?.state==='running')gain(main,0);return;}
   if(!Context)return;
   try{
    if(!ctx){
     ctx=new Context(); main=ctx.createGain();main.gain.value=0;
     a=ctx.createAnalyser();a.fftSize=256;buf=new Float32Array(a.fftSize);
     main.connect(a);a.connect(ctx.destination);
     const mod=(type,hz)=>{
      const osc=ctx.createOscillator(),g=ctx.createGain();g.gain.value=0;osc.type=type;osc.frequency.value=hz;
      osc.connect(g);g.connect(main);osc.start();return {osc,g};
     };
     engine=mod('triangle',42);drive=mod('sine',100);
    }
    if(ctx.state!=='running')await ctx.resume();
   }catch{/* Browser audio policy or unavailable device: silent, no retry without a gesture. */}
  },
  setVolume(value){volume=bound(value,0,1);},
  update,
  meter(){
   if(!a||ctx.state!=='running')return 0;
   a.getFloatTimeDomainData(buf);
   let sum=0;for(const v of buf)sum+=v*v;
   return Math.sqrt(sum/buf.length);
  }
 };
}
const specks=Array.from({length:132},(_,i)=>({
 angle:i*2.39996323,r:.06+((i*53)%113)/128,drift:.47+((i*31)%41)/69,phase:((i*47)%127)/127,
}));
export function drawWarpVeil(ctx,w,h,progress,reduceMotion,budget){
 const p=bound(progress,0,1),cx=w*.5,cy=h*.50,rad=Math.hypot(w,h)*.59;
 ctx.clearRect(0,0,w,h);
 // Steady indigo corridor for reduced motion, no flashes or full-screen white flashes.
 const e=reduceMotion?.57:Math.sin(Math.PI*(.13+p*.72));
 const fog=ctx.createRadialGradient(cx,cy,0,cx,cy,rad);
 fog.addColorStop(0,'rgba(20,25,56,.93)');fog.addColorStop(.43,'rgba(26,27,71,.89)');fog.addColorStop(1,'rgba(5,8,23,.94)');
 ctx.fillStyle=fog;ctx.fillRect(0,0,w,h);
 const count=[19,42,78,132][budget.stars];
 ctx.lineCap='round';
 for(let i=0;i<count;i++){
  const o=specks[i],a=o.angle,theta=reduceMotion?o.r:(p*o.drift+o.phase)%1;
  const start=rad*(.06+.9*theta*theta),end=start+rad*(.025+theta*.18)*e;
  const alpha=.11+.48*theta;
  ctx.strokeStyle=i%4===0?'rgba(195,151,255,'+alpha+')':'rgba(108,212,255,'+alpha+')';
  ctx.lineWidth=.7+1.8*theta;
  ctx.beginPath();ctx.moveTo(cx+Math.cos(a)*start,cy+Math.sin(a)*start);
  ctx.lineTo(cx+Math.cos(a)*end,cy+Math.sin(a)*end);ctx.stroke();
 }
}
