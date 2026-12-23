function ramp(v){v=Math.max(0,Math.min(1,v));return v*v*(3-2*v)}
export async function titles(renderer,cfg){
 const cvs=document.createElement('canvas');cvs.width=renderer.width;cvs.height=renderer.height;
 const ctx=cvs.getContext('2d',{alpha:false});document.body.append(cvs);renderer.style.display='none';
 const ratio=cvs.width/1920;
 await Promise.all(['MaShanZheng','ZhiMangXing'].map(async (name,i)=>{
  const f=await new FontFace(i?'Hand':'Poem','url(./assets/'+name+'-Regular.ttf)').load();
  document.fonts.add(f);
 }));
 const type=(s,x,y,size,gap,vertical=false)=>{
 ctx.save();ctx.font=size+(vertical&&size>52?'px Hand':'px Poem');ctx.textBaseline='middle';ctx.textAlign='center';ctx.shadowColor='rgba(1,8,12,.92)';ctx.shadowOffsetY=2*ratio;ctx.shadowBlur=11*ratio;
 ctx.fillStyle='#fff6db';ctx.strokeStyle='#08121c69';ctx.lineWidth=1.7;let i=0;
 for(let c of s){let X=x+(vertical?0:(i-(s.length-1)/2)*gap+((i<2?-1:1)*7)),Y=y+(vertical?gap*i:0);
 ctx.strokeText(c,X,Y);ctx.fillText(c,X,Y);i++;}
 ctx.restore();
 };
 function draw(i,t){
 const s=cfg.shots[i],end=s.duration,first=i===0,last=i===cfg.shots.length-1;
 ctx.drawImage(renderer,0,0);ctx.save();ctx.scale(ratio,ratio);
 if(s.scene==='dusk'||s.scene==='mooring'){
   const wash=ctx.createLinearGradient(0,0,0,1080);
   wash.addColorStop(0,'#744154');wash.addColorStop(.43,'#ffb05b');wash.addColorStop(1,'#482348');
   ctx.save();ctx.globalCompositeOperation='soft-light';ctx.fillStyle=wash;
   ctx.globalAlpha=s.scene==='mooring'?.77:.94-.7*t/end;ctx.fillRect(0,0,1920,1080);ctx.restore();
 }
 const a=ramp((t-s.lead)/.33)*ramp((end-(last?.55:.035)-t)/.39);
 if(a>0){
 const grad=ctx.createLinearGradient(0,747,0,1080);grad.addColorStop(0,'#02122100');grad.addColorStop(.62,'#020d1c6d');grad.addColorStop(1,'#020d1c74');
 ctx.globalAlpha=a;ctx.fillStyle=grad;ctx.fillRect(0,747,1920,331);
 const count=Array.from(s.line).length,size=Math.min(83,1430/count);
 type(s.line,960,914,size,size*1.14);
 }
 if(first && t<cfg.intro){
 ctx.globalAlpha=ramp((t+.04)/.44)*ramp((cfg.intro-t)/.46);
 let em=Math.min(164,622/Array.from(cfg.title).length);
 if(em>115)type(cfg.title,1442,208,em,em*.97,true);
 else {ctx.font=em+'px Hand';type(cfg.title,1442,171,em,em*.97,true)}
 ctx.save();ctx.translate(1301,568);let h=45*cfg.author.length+18;
 ctx.fillStyle='#aa3526';ctx.beginPath();ctx.roundRect(-30,-h/2,60,h,7);ctx.fill();
 ctx.strokeStyle='#ffefc9';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(-26,-h/2+4,52,h-8,4);ctx.stroke();
 type(cfg.author,0,-(cfg.author.length-1)*21,40,42,true);ctx.restore();
 }
 if(last){ctx.globalAlpha=1-ramp((end-t)/.89);ctx.fillStyle='#01070c';ctx.fillRect(0,0,1920,1080)}
 ctx.restore();
 }
 draw.canvas=cvs;return draw;
}
