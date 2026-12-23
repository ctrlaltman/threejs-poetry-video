import * as T from 'three/webgpu';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const {sin:S,cos:C,PI:P,sqrt,abs,exp,pow}=Math, tau=2*P;
const V=(...p)=>new T.Vector3(...p), Y=V(0,1,0);
const mix=(a,b,t)=>a+(b-a)*t, clamp=v=>Math.min(1,Math.max(0,v));
function smooth(x){x=clamp(x);return x*x*(3-2*x)}
const bell=x=>exp(-x*x);
function put(g,o,x=0,y=0,z=0){g.add(o);o.position.set(x,y,z);return o}
const group=(g,...p)=>put(g,new T.Group(),...p);
const mat=(color,opts={})=>new T.MeshStandardMaterial({color,roughness:.86,side:T.DoubleSide,...opts});
function ball(g,m,x,y,z,w,h,d){
 const o=put(g,new T.Mesh(new T.SphereGeometry(1,24,16),m),x,y,z);o.scale.set(w,h,d);return o
}
function path(g,m,r,...points){return put(g,new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),Math.max(10,points.length*2),r,6,false),m))}
function ring(g,m,r,y,b,t=1){
 let o=put(g,new T.Mesh(new T.TorusGeometry(r,b,9,60),m),0,y,0);o.rotation.x=P/2;o.scale.y=t;return o;
}
// Batch rigid details inside each local joint, preserving its moving frame.
function join(g){
 const sets=new Map();
 for(const o of g.children.slice())if(o.isMesh && !o.material.vertexColors){
  const m=o.material;o.updateMatrix();
  if(!sets.has(m))sets.set(m,[]);sets.get(m).push(o);
 }
 for(const [m,objs] of sets)if(objs.length>1){
  const geometries=objs.map(o=>o.geometry.clone().applyMatrix4(o.matrix));
  const geo=mergeGeometries(geometries);
  for(const o of objs){g.remove(o);o.geometry.dispose()}
  geometries.forEach(geo=>geo.dispose());put(g,new T.Mesh(geo,m));
 }
}
// Irregular dyed linen. Keep the warp and weft attached to the animated fabric.
function linen(seed){
 const c=document.createElement('canvas');c.width=c.height=512;const q=c.getContext('2d');
 const im=q.createImageData(512,512);
 function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
 const thread=Array.from({length:512},()=>9*rnd());
 for(let j=0;j<512;j++)for(let i=0;i<512;i++){
  const k=4*(512*j+i),v=220+thread[i]+thread[j]+16*rnd()+4*S(i*P/2)*C(j*P/3);
  im.data[k]=im.data[k+1]=im.data[k+2]=v;im.data[k+3]=255;
 }
 q.putImageData(im,0,0);
 for(let j=0;j<8;j++)for(let i=0;i<8;i++){
  q.save();q.translate(18+64*i+25*(j%2),32+64*j);q.rotate(.28*i+j);
  q.fillStyle='rgba(112,98,75,.13)';
  for(let p=0;p<5;p++){q.rotate(tau/5);q.beginPath();q.ellipse(0,-7,3.4,7,0,0,tau);q.fill()}
  q.restore()
 }
 let map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;return map;
}
// Continuous periodic fabric surface. Share vertices at the radial seam for smooth shading.
function fabric(g,m,n,h,design){
 const geom=new T.BufferGeometry(),idx=[],colors=[],uv=[],rest=[];
 for(let j=0;j<=h;j++)for(let i=0;i<n;i++){
  let a=tau*i/n,u=j/h,l=j*n+i,r=j*n+(i+1)%n,p=design(a,u,j);
  rest.push(p);colors.push(...p.col);uv.push(.5+.73*C(a),u*1.17+.25*S(a));
  if(j)idx.push(l-n,l,r,l-n,r,r-n);
 }
 geom.setIndex(idx);const pos=new T.BufferAttribute(new Float32Array(3*rest.length),3);
 geom.setAttribute('position',pos);geom.setAttribute('color',new T.Float32BufferAttribute(colors,3));geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 const model=put(g,new T.Mesh(geom,m));model.frustumCulled=false;
 const pose=fn=>{for(let i=0;i<rest.length;i++){let p=rest[i];if(fn)fn(p,pos,i);else pos.setXYZ(i,p.x,p.y,p.z)}
  pos.needsUpdate=true;geom.computeVertexNormals()};
 pose();return pose
}
const rgb=(color,s)=>[color.r*s,color.g*s,color.b*s];
const color=c=>new T.Color(c);
function section(r,t){
 let j=0;while(j<r.length-2 && r[j+1][0]<t)j++;
 const a=r[j],b=r[j+1],f=clamp((t-a[0])/(b[0]-a[0]));
 return a.slice(1).map((v,i)=>mix(v,b[i+1],f));
}
function strip(g,m,coords,r=.004){return path(g,m,r,...coords.map(p=>V(...p)))}
function shadow(g,r,d,alpha){
 const c=document.createElement('canvas');c.width=128;c.height=128;const q=c.getContext('2d'),gr=q.createRadialGradient(64,64,0,64,64,64);gr.addColorStop(0,'#000');gr.addColorStop(.32,'#000a');gr.addColorStop(1,'#0000');q.fillStyle=gr;q.fillRect(0,0,128,128);
 const mesh=new T.Mesh(new T.PlaneGeometry(r,d),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false,color:0x061320,opacity:alpha}));
 mesh.rotation.x=-P*.5;return put(g,mesh,0,.006,0)
}
function hairstyle(head,w,p){
 const {skin,dark,hair,bronze,jade,tie,trim}=p;
 const glint=mat(0x362729,{roughness:.69}),jet=mat(0x221e23,{roughness:.67});
 // Jaw, nose bridge, cheeks and a tucked ear, visible in three-quarter profile.
 const face=[[0,.017,.027,-.06],[.012,.046,.048,-.048],[.047,.077,.074,-.032],[.087,.087,.093,-.024],[.135,.089,.096,-.019],[.199,.078,.08,-.012],[.232,.019,.031,0]];
 fabric(head,mat(0xffffff,{vertexColors:true}),56,30,(a,u)=>{
  let y=.232*u,[r,d,z]=section(face,y),x=C(a)*r;
  let nose=bell(x/.014)*bell((y-.083)/.027)*Math.max(0,-S(a));
  return {x,y,z:z+S(a)*d-.019*nose,col:rgb(skin.color,.7+.23*u+.13*C(a*2))};
 });
 ball(head,hair,0,.137,.02,.103,.127,.107);ball(head,hair,0,.182,-.026,.098,.083,.103);
 for(const d of [-1,1]){
  ball(head,skin,d*.091,.092,-.011,.015,.027,.014);
  ball(head,mat(0x995f47),d*.104,.092,-.012,.003,.017,.008);
  ball(head,jade,d*.102,.067,-.012,.005,.007,.005);
  strip(head,dark,[[d*.022,.111,-.114],[d*.041,.114,-.107],[d*.061,.11,-.091]],.0024);
  strip(head,hair,[[d*.023,.132,-.112],[d*.05,.137,-.101],[d*.074,.126,-.075]],.0033);
  for(let j=0;j<15;j++){
   const f=j/14;
   strip(head,j%4===0?glint:jet,[[d*.017,.245,-.083],[d*(.086+.013*f),.216-.079*f,-.056],[d*.104,.16-.054*f,.014],[d*.072,.158-.091*f,.103],[d*.02,.213-.109*f,.117]],.0027);
  }
  for(let j=0;j<5;j++)strip(head,j%2?jet:hair,[[d*.069,.196,-.088],[d*(.092+.002*j),.135,-.058],[d*.089,.077+.005*j,-.045],[d*(.08-.002*j),.047+.006*j,-.043]],.0025);
  for(let j=0;j<4;j++)strip(head,j%2?glint:hair,[[d*.08,.124,.076],[d*.064,.07,.086],[d*(.041+j*.003),.017,.07],[d*(.052+j*.004),-.027+j*.007,.067]],.0015);
 }
 const bun=group(head,w?.006:-.01,w?.168:.242,w?.107:.069);
 bun.scale.setScalar(.88);bun.rotation.z=w?-.09:.23;
 ball(bun,hair,0,0,0,.083,.074,.066);
 for(let i=0;i<21;i++){
  let k=i/20,a=i*2.4;
  let curve=Array.from({length:25},(_,j)=>{
   let v=j*tau/24,angle=v+.63*k;
   let r=.065+.009*C(3*v+a)+.009*S(a);
   return V(C(angle)*r*1.12,S(angle)*r,.032*S(2*v+a)+.013+.012*C(a))
  });
  path(bun,i%5?jet:glint,.006,...curve);
 }
 strip(bun,bronze,[[-.119,-.04,0],[0,0,0],[.113,.043,.014]],.004);
 for(let j=0;j<5;j++)ball(bun,w?trim:jade,.102+.013*C(j*tau/5),.038+.013*S(j*tau/5),.026,.009,.011,.006);
 ball(bun,bronze,.102,.038,.03,.009,.009,.008);
 for(let i=0;i<3;i++)strip(bun,tie,[[-.066,-.026-i*.004,.012],[-.026,-.044-i*.004,.053],[.04,-.042-i*.004,.05],[.079,-.018-i*.004,.012]],.004);
 if(!w)strip(bun,tie,[[.066,-.032,.008],[.086,-.086,.031],[.08,-.141,.052],[.09,-.177,.045]],.006);
 for(let j=0;j<11;j++){
  const f=j/10;
  strip(bun,j%3?jet:glint,[[-.065,.015,.036],[-.055,.038,.053],[0,.048-.047*f,.069],[.056,.043-.086*f,.045],[.069,-.015,.032]],.0033);
 }
 join(bun);join(head);
}
function washbasket(handle,p,w){
 const {bamboo,willow,darkCane,linen,trim,neutral}=p;
 const b=group(handle,0,-.33,0);
 const size=.173;
 ball(b,darkCane,0,.073,0,.152,.086,.166);
 for(let j=0;j<20;j++){
  let y=.008*j,r=.124+y*.30;
  let points=Array.from({length:121},(_,i)=>{let a=tau*i/120,k=r+.0028*C(a*16+j*P);return V(k*C(a),y,k*1.14*S(a))});
  path(b,[bamboo,willow,bamboo,darkCane][j%4],.0049,...points);
 }
 for(let i=0;i<32;i++){
  let a=i*tau/32;path(b,willow,.004,...[0,.05,.11,.16].map(y=>V((.124+.30*y)*C(a),y,(.124+.30*y)*1.14*S(a))));
 }
 ring(b,darkCane,.126,0,.008,1.14);ring(b,bamboo,size,.16,.01,1.14);ring(b,willow,size,.151,.005,1.14);
 for(let i=0;i<4;i++){
  const m=[neutral,trim,neutral,linen][i];let z=-.109+.064*i;
  ball(b,m,0,.177,z,.142-.018*abs(1.5-i),.036+.008*S(i),.057).rotation.z=.19*S(i);
  strip(b,m,[[-.089,.179,z],[-.053,.199+.011*C(i),z+.026],[.037,.192,z+.038],[.083,.173,z]],.016)
 }
 for(let i=-1;i<=1;i++)strip(b,i?willow:darkCane,[[0,.117,-.182],[0,.183,-.18],[0,.285,-.132],[0,.329+i*.004,0],[0,.285,.132],[0,.183,.18],[0,.117,.182]],.007);
 join(b);
}
function fingers(g,d,carry,p){
 const m=p.skin;
 ball(g,m,0,.016,0,.022,.048,.037).rotation.x=-.22;
 for(let j=0;j<4;j++){
  const z=-.03+j*.017,dl=[.06,.068,.061,.048][j];
  let points=carry?[[d*.011,.021,z],[d*.023,.002,z],[d*.012,-.017,z],[d*-.004,-.015,z]]:
   [[0,.006,z],[.005*d,-dl*.44,z-.004],[-.002*d,-dl*.78,z-.008],[-.012*d,-dl,z-.013]];
  strip(g,m,points,.0083);ball(g,m,...points[3],.0079,.0079,.0079)
 }
 strip(g,m,[[-.009*d,.044,-.016],[-.02*d,.016,-.034],[-.017*d,0,-.041]],.012);
 join(g);
}
function clothes(core,torso,w,p){
 const {fabricMat,robe,skirt,tie,trim,under,braid}=p,seed=2.31*w;
 const chest=[[.985,.122,.093,0],[1.018,.132,.094,-.008],[1.07,.143,.114,-.012],[1.20,.166,.134,-.027],[1.29,.172,.111,-.022],[1.335,.202,.106,-.019],[1.374,.145,.088,-.024],[1.405,.058,.051,-.039]];
 fabric(torso,fabricMat,108,54,(a,u)=>{
  const y=.985+.42*u,[r,d,z]=section(chest,y);
  let f=.51*S(14*a+3*u+seed)+.29*S(22*a-2*u)+.17*C(30*a+6*u)+.23*S(44*u+7*C(a))*bell((u-.34)/.17);
  let k=1+.062*f+.017*S(47*u+13*C(a))*bell((y-1.12)/.13);
  return {x:C(a)*r*k,y:y+.005*f,z:z+S(a)*d*k,col:rgb(robe,.87+.18*f-.33*bell((y-1.061)/.03)-.23*bell((y-1.395)/.038)-.25*pow(abs(C(a)),6))};
 });
 for(let j=0;j<3;j++){
  const y=1.379+.011*j;
  strip(torso,[tie,trim,under][j],[[-.129,y-.032,-.047],[-.079,y-.004,.026],[0,y,.053],[.078,y-.004,.026],[.128,y-.032,-.047]],.012)
 }
 // Layered, bias-cut shoulder yoke. The front overlaps and the seam follows the trapezius.
 const wrap=[[0,.211,.121],[.35,.218,.124],[.71,.166,.1],[.94,.099,.081],[1,.059,.066]];
 fabric(torso,fabricMat,96,20,(a,u,j)=>{
  const [r,d]=section(wrap,u),y=1.311+.09*u-.056*(1-u)*S(a)**2;
  const f=C(18*a+1.7*u)+.48*C(26*a-2*u);
  const k=1+.025*f+.052*S(a)**4;
  return {x:r*C(a)*k,y:y+.002*f,z:d*S(a)*k-.015,col:rgb(j===1||j===18?trim.color:robe,.86+.084*f-.23*(1-u)-.12*C(8*a))};
 });
 const gownProfile=[[0,.261,.242],[.075,.257,.237],[.22,.249,.235],[.45,.228,.225],[.66,.199,.175],[.79,.185,.147],[.97,.143,.112],[1,.14,.112]];
 let drape=fabric(core,fabricMat,160,77,(a,u,j)=>{
  const [r,d]=section(gownProfile,u),y=.245+.773*u,lo=1-u;
  const phase=a+.064*C(3*a+2*u+seed)+.044*S(4*u+5*a)+.022*C(9*u+3*a);
  const fold=.57*C(14*phase+seed)+.265*S(23*phase+2*u)+.18*C(33*a-3*u)+.09*S(42*a+2*u);
  const R=1+(.092+.041*lo)*fold+.014*S(29*u+6*a)*u*u;
  const embroidery=j===2||j===6?trim.color:j===3||j===4||j===5?tie.color:skirt;
  const shade=(1-.39*bell((u-.97)/.1)-.16*lo+.37*fold)*(.92+.065*S(4*a+3*u))*(j===4?1+.45*C(49*a):1);
  return {x:r*R*C(a),y:y+.011*lo*S(a*8+u)+.006*fold,z:d*S(a)*R,u,lo,a,col:rgb(embroidery,shade)};
 });
 const waist=[[.957,.17,.148],[.993,.166,.14],[1.028,.16,.134],[1.062,.155,.135]];
 fabric(core,fabricMat,88,17,(a,u,j)=>{
  const y=.957+.105*u,[r,d]=section(waist,y),k=.005*C(3*a+seed+10*u);
  return {x:(r+k)*C(a),y:y+.006*C(a+seed),z:(d+k)*S(a)-.003,col:rgb([1,15].includes(j)?trim.color:tie.color,.8+.14*C(16*u+3*a)+.115*C(30*a+6*u))};
 });
 for(let d of [-1,1])strip(core,braid,[[-.16,.99+.043*(d>0),-.01],[-.128,.988+.042*(d>0),.084],[0,.996+.032*(d>0),.144],[.129,.988+.041*(d>0),.08],[.16,.99+.041*(d>0),-.01]],.0026);
 const knot=group(core,w?-.055:.048,1.018,.131);
 for(let d of [-1,1]){
  strip(knot,tie,[[0,0,0],[d*.042,.017,.018],[d*.064,.005,.028],[d*.045,-.012,.026],[0,0,.017]],.013);
 }
 ball(knot,braid,0,0,.025,.021,.021,.018);join(knot);
 const ribbons=[-1,1].map(d=>fabric(knot,fabricMat,14,35,(a,u,j)=>{
  const dist=(1-u)*(d===1?.382:.464);
  return {x:.019*C(a)+d*(.014+.04*dist),y:-dist+.009*C(a),z:.01+.004*S(a)+.266*dist,dist,d,col:rgb(j===2?trim.color:tie.color,.84+.16*C(3*a))};
 }));
 return (th,legs)=>{
  const mean=.5*(legs[0].z+legs[1].z),diff=.5*(legs[1].z-legs[0].z);
  drape((q,b,i)=>{
   const {lo,x,y,z,a}=q,side=Math.tanh(8*x);
   const fall=lo*lo,wave=th-.35*lo,swirl=S(2*wave+4*a);
   const reach=lo*(.36+.63*lo);
   const hem=.012*S(2*wave+3*a)+.009*S(5*a+wave)+.012*swirl+.02*side*C(wave);
   const flare=1+reach*(.21*abs(C(wave))+.083*S(2*a+wave));
   b.setXYZ(i,x*(1+.055*fall*swirl)+fall*(.021*S(wave-.6)+.009*S(3*a+wave)),
    y+fall*hem,z*flare+reach*(.64*mean+.72*diff*side+.016*S(3*a+wave)+.044*lo)-.056*S(a)**2*bell((lo-.68)/.19));
  });
  for(const pose of ribbons)pose(({x,y,z,dist,d},b,i)=>{
   const f=dist/.464;
   b.setXYZ(i,x+f*(.041*S(th-f*2.1+.61*d)+.021*d),y+.011*f*C(2*th-f),z+f*(.015+.026*C(th-f*3+.53*d))+.011*S(9*f));
  });
 };
}
function sleeve(root,d,p,w){
 // A single tube curves shoulder to wrist. Independent phase lag for loose linen below the arm.
 const pose=fabric(root,p.fabricMat,68,50,(a,u,j)=>{
  const r=section([[0,.054],[.035,.057],[.051,.071],[.15,.074],[.29,.08],[.44,.081],[.56,.075],[.74,.077],[.86,.075],[.935,.071],[.982,.055],[1,.008]],u)[0];
  const f=.54*C(7*a+u*4+d+1.1*C(3*a+6*u))+.24*C(15*a-4*u)+.21*S(6*a+18*u)+.37*S(16*P*u+3*C(a))*bell((u-.46)/.154)+.3*S(47*u+5*a)*bell((u-.17)/.1);
  const k=r*(1+f*.091);
  let tone=j<=1?p.under.color:j===3||j===7?p.trim.color:j<7?p.tie.color:p.robe;
  return {x:k*C(a),y:u,z:k*S(a),a,u,col:rgb(tone,.86+.26*f-.18*bell((u-.43)/.135))};
 });
 return (A,B,H,th)=>{
  const wrist=H.clone().lerp(B,.165),top=A.clone().add(V(-d*.042,.076,0)),mid=B.clone().lerp(A,.05);
  const rows=Array.from({length:51},(_,j)=>{
   let t=j/50;
   let c=t<.5?wrist.clone().lerp(mid,2*t):mid.clone().lerp(top,2*t-1);
   const r=.21;
   if(abs(t-.5)<r){
    const v=(t-.5+r)/(2*r);
    c=mid.clone().lerp(wrist,2*r).multiplyScalar((1-v)**2).addScaledVector(mid,2*v*(1-v)).addScaledVector(mid.clone().lerp(top,2*r),v*v)
   }
   return c
  });
  const basis=rows.map((c,j)=>{
   const axis=rows[Math.min(50,j+1)].clone().sub(rows[Math.max(0,j-1)]).normalize();
   const z=V(1,0,0).cross(axis).normalize(),x=axis.clone().cross(z).normalize();return {c,z,x}
  });
  pose((q,b,i)=>{
   const {x,y,z,u,a}=q,R=basis[Math.round(u*50)];
   const hanging=bell((u-.36)/.25)*(.42+.36*S(a)+.18*C(3*a));
   b.setXYZ(i,R.c.x+R.x.x*x+R.z.x*z+d*.012*hanging,R.c.y+R.x.y*x+R.z.y*z-.06*hanging,
    R.c.z+R.z.z*z+R.x.z*x+hanging*(.022+.017*S(th-.44)));
  });
 }
}
function shoemaker(g,d,p){
 const shoe=group(g),upper=mat(0x28242b),sole=mat(0x665344),binding=mat(0x394254);
 ball(shoe,upper,0,-.052,-.036,.051,.047,.116);
 ball(shoe,sole,0,-.088,-.039,.053,.013,.12);
 ball(shoe,binding,0,-.027,-.016,.054,.031,.064);
 strip(shoe,p.braid,[[-.042,-.067,-.097],[0,-.052,-.12],[.044,-.064,-.09]],.0035);
 for(let i=0;i<2;i++)ring(shoe,p.under,.048,-.012+i*.011,.007,1.07);
 join(shoe);return shoe;
}
function step(a,span){
 // Heel strike / planted sole / toe roll / swing. Flat-foot contact cancels root velocity.
 const stance=.555,q=clamp((a-stance)/(1-stance));
 const inAir=a>stance;
 let z=inAir?.5*span*C(P*q)+.036*S(tau*q):span*(a/stance-.5);
 let footAngle=inAir?mix(-.46,.17,smooth(q*1.4))-.25*S(tau*q):.17*(1-smooth(a/.075))-.46*smooth((a-.41)/.145);
 const lift=inAir?.092*S(P*q)**1.56:0;
 const height=.088*C(footAngle)-.039*S(footAngle)+Math.hypot(.12*S(footAngle),.013*C(footAngle))+lift;
 return {z,height,footAngle,lift,planted:a>.08&&a<.406};
}
function traveller(g,w){
 const side=w?1:-1,root=group(g),core=group(root),torso=group(core),head=group(torso,0,1.4,-.044);
 const p={
  skin:mat(0xd19a73),hair:mat(0x282327,{roughness:.78}),dark:mat(0x2e1b1b),bronze:mat(0xddae58,{roughness:.37,metalness:.36}),jade:mat(0xaed7c6),
  fabricMat:mat(0xffffff,{vertexColors:true,map:linen(79+w)}),
  robe:color(w?0xe0bc90:0x88aead),skirt:color(w?0xbc8063:0x526e90),
  tie:mat(w?0x8e4031:0x294353),trim:mat(w?0xefd5a3:0xabc7c1),under:mat(0xd3c5a8),braid:mat(0xb48256),
  bamboo:mat(0xbd8852),willow:mat(0x86532b),darkCane:mat(0x673b1a),linen:mat(w?0x8c6657:0x6f9296),neutral:mat(0xddd8be)
 };
 root.scale.setScalar(w?.913:.946);
 ball(torso,p.skin,0,1.426,-.037,.053,.092,.053);
 hairstyle(head,w,p);const robe=clothes(core,torso,w,p);
 const basket=group(root);washbasket(basket,p,w);
 const legs=[-1,1].map(d=>{
  const foot=shoemaker(root,d,p),hand=group(root),carry=d===side;
  fingers(hand,d,carry,p);let moveSleeve=sleeve(root,d,p,w);
  const shin=fabric(root,p.fabricMat,48,26,(a,u,j)=>{
   const [r]=section([[0,.043],[.08,.05],[.15,.064],[.29,.069],[.59,.072],[1,.065]],u);
   const fold=.67*C(9*a+u)+.42*S(4*a+41*u)*bell((u-.14)/.1),rad=r*(1+.097*fold);
   return {x:C(a)*rad,y:u,z:S(a)*rad,u,col:rgb(j<=1?p.trim.color:p.under.color,.39+.136*fold)}
  });
  const contact=shadow(root,.35,.52,.94);
  return {d,foot,hand,carry,moveSleeve,shin,contact};
 });
 shadow(root,1.23,1.09,.68);
 const cast=shadow(root,.91,2.25,.42);cast.position.set(-.108,.003,.57);cast.rotation.z=-.23;
 const dx=3.19,dist=3.13,speed=Math.hypot(dx,dist)/4.6/root.scale.x;
 const period=w?1.076:1.138,span=period*speed*.555;
 const yaw=-Math.atan2(dx,dist);
 return (seconds,f)=>{
  const cycle=seconds/period+(w?.32:.051),theta=tau*cycle,co=C(theta-.16);
  const bounce=-.019*C(2*theta-.52),sway=-.025*S(theta-.125);
  root.rotation.y=yaw;root.position.set(-.365+side*.425+dx*f,-1.878+.027*side,-4.77-dist*f-side*.153);
  // In body space -Z is forward. At left heel strike the left hip goes forward and the LEFT shoulder goes back.
  core.position.set(sway,bounce,0);core.rotation.y=-.082*co;
  torso.rotation.order='YXZ';torso.rotation.y=.211*co;torso.rotation.z=.013*S(theta);
  head.rotation.y=-.105*co-side*.26*S(P*f)**2+.034*S(theta*2);head.rotation.x=-.05+.019*C(2*theta-.6);
  head.rotation.z=.018*S(theta+.3);
  const feet=legs.map(({d})=>step((cycle+(d>0?.5:0))%1,span));
  // The wrist keeps moving while both feet touch the stone. Integrate the individual foot tracks
  // over 100 ms to round off heel strike without letting a loaded arm swing as far as the free arm.
  let lead=0,drift=0;
  for(let k=-3;k<=3;k++){
   const a=cycle+1+k/(60*period),l=step(a%1,span).z,r=step((a+.5)%1,span).z,weight=(4-abs(k))/16/span;
   lead+=weight*(r-l);drift-=.112*weight*(r+l);
  }
  const obs=[];
  for(const [i,L] of legs.entries()){
   const {d,foot,hand,carry,moveSleeve,shin,contact}=L;
   const {z,height,footAngle,lift,planted}=feet[i];
   const heel=V(.087*d,height,z);
   const hip=V(.092*d+sway,.858+bounce,.028*d*co);
   const D=heel.clone().sub(hip),knee=hip.clone().lerp(heel,.5);
   knee.addScaledVector(V(.052*d,-D.z,D.y).normalize(),sqrt(Math.max(.0005,.416**2-.25*D.lengthSq())));
   foot.position.copy(heel);foot.rotation.set(footAngle,-.043*d,0,'YXZ');
   const axis=knee.clone().sub(heel).normalize();
   shin((q,b,j)=>{let u=q.u*.555;b.setXYZ(j,mix(heel.x,knee.x,u)+q.x,mix(heel.y,knee.y,u)-q.z*axis.z,mix(heel.z,knee.z,u)+q.z*axis.y)});
   contact.position.set(heel.x,.008,heel.z-.036);contact.material.opacity=.96-7*lift;
   // Use both real ankle positions for the opposing arm swing. Never attach wrist velocity to the ipsilateral ankle.
   const swing=-d*lead+drift/(carry?.155:.293);
   const A=V(.161*d+sway,1.282+bounce+.007*d*S(theta),-.014-.037*d*co);
   const H=V(sway*.74+d*(carry?.427:.235+.019*swing*swing),.735+bounce+(carry?.037:.062)*swing*swing+(carry?.02:0), (carry?-.039:-.042)+(carry?.155:.293)*swing);
   const dr=H.clone().sub(A),pole=V(d*(carry?.36:.26),0,1);
   pole.addScaledVector(dr,-pole.dot(dr)/dr.lengthSq()).normalize();
   const B=A.clone().lerp(H,.501).addScaledVector(pole,Math.sqrt(Math.max(.001,.301**2-.25*dr.lengthSq())));
   moveSleeve(A,B,H,theta);
   hand.position.copy(H);
   hand.rotation.set(carry?-.08:Math.min(.14,(B.z-H.z)*-2),.04*d,d*(carry?.08:.113));
   if(carry){
    basket.position.copy(H);basket.rotation.set(-.083*swing-.038*S(theta)*d, .116*d+.042*S(theta-.29),-.053*d+.016*S(2*theta));
   }
   obs.push({side:d<0?'L':'R',carry,wrist:H.toArray(),elbow:B.toArray(),shoulder:A.toArray(),ankle:heel.toArray(),planted,lift});
  }
  robe(theta,feet);
  root.updateMatrixWorld(true);
  for(let i=0;i<2;i++){
   obs[i].footW=legs[i].foot.getWorldPosition(V()).toArray();
   obs[i].handW=legs[i].hand.getWorldPosition(V()).toArray();
   if(legs[i].carry)obs[i].gripError=legs[i].hand.getWorldPosition(V()).distanceTo(basket.getWorldPosition(V()));
  }
  return {w,root:root.position.toArray(),yaw,scale:root.scale.x,obs};
 }
}
export function walk(g){
 const cool=put(g,new T.DirectionalLight(0xb7e3ff,1.36),4,6,-5);
 const warm=put(g,new T.DirectionalLight(0xffcf9b,.73),6,2,-.38);
 const pair=[traveller(g,0),traveller(g,1)];
 const source=put(g,new T.DirectionalLight(0xb2d6ff,1.38),-4,6,-9);
 source.castShadow=true;
 source.shadow.mapSize.set(2048,2048);
 Object.assign(source.shadow.camera,{left:-2,right:2,top:1.7,bottom:-1.7,near:.5,far:15});
 source.shadow.camera.updateProjectionMatrix();source.shadow.bias=-.00024;source.shadow.normalBias=.006;source.shadow.radius=2.7;
 g.add(source.target);
 g.traverse(o=>{if(o.isMesh&&!o.material.transparent)o.castShadow=o.receiveShadow=true;});
 return (t,f)=>{source.target.position.set(-.365+3.19*f,-1.11,-4.77-3.13*f);source.position.copy(source.target.position).add(V(-3,5,-3));window.poseSample=pair.map(fn=>fn(t-19.2,f))}
}
