// Lightweight original HUD effects for the fictional practice range.
export function drawTacticalEffects(ctx,camera,state,project,w,h,low,particles=low?1:3){
 const d=state.tactics;
 const at=v=>project(camera,v,w,h);
 const point=v=>at(v)??[w*.5,h*.68,1];
 const rgb={beam:'#7ee9ff',enemy:'#ff7f82',escort:'#8dffb8'};
 for(const f of d.effects){
  const a=point(f.from),b=point(f.to),u=Math.max(0,Math.min(1,(state.time-f.born)/(f.until-f.born)));
  ctx.save();ctx.globalAlpha=Math.max(0,1-u);
  if(Object.hasOwn(rgb,f.kind)){
   ctx.strokeStyle=rgb[f.kind];ctx.lineWidth=f.kind==='beam'?3.5:2;
   ctx.shadowColor=rgb[f.kind];ctx.shadowBlur=low?4:12;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();
  }else{
   const r=Math.min(75,Math.max(8,b[2]*(1.3+u*4))),shield=f.kind==='shield';
   const tint=shield?'#85c7ff':f.kind==='impact'?'#ffcc91':'#ff9e55';
   ctx.strokeStyle=tint;ctx.fillStyle=tint;ctx.lineWidth=shield?2:3;ctx.shadowColor=tint;ctx.shadowBlur=low?3:8;
   ctx.beginPath();ctx.ellipse(b[0],b[1],r*(.5+u),r*(.42+u*.5),-.25,0,2*Math.PI);ctx.stroke();
   if(!shield){
    for(let i=0;i<[0,6,9,12][particles];i++){
     const a=i*2.399963,r2=(3+i%4)*r*(.42+u*.71)/3,x=b[0]+Math.cos(a)*r2,y=b[1]+Math.sin(a)*r2;
     ctx.fillRect(x,y,Math.max(1,3-u*2),Math.max(1,3-u*2));
    }
   }
  }
  ctx.restore();
 }
 for(const p of d.projectiles){
  const b=at(p.position);if(!b)continue;
  const a=point(p.position.map((v,i)=>v+(p.previous[i]-v)*7));
  ctx.save();ctx.strokeStyle='#ffbc73';ctx.lineWidth=4;ctx.shadowColor='#ff9354';ctx.shadowBlur=low?4:13;
  ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();
  ctx.fillStyle='#fff1c6';ctx.beginPath();ctx.arc(b[0],b[1],3.6,0,2*Math.PI);ctx.fill();ctx.restore();
 }
}
