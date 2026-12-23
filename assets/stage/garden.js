import * as T from 'three/webgpu';
import {wgslFn,vec3,uv} from 'three/tsl';
const {sin:S,cos:C,PI}=Math,V=(...a)=>new T.Vector3(...a),tau=PI*2;
let seed=164;function R(){seed=(seed*16807)%2147483647;return seed/2147483647}
function warp(g,fn){
 const {position:p,uv:q}=g.attributes;
 for(let i=0;i<p.count;i++)p.setXYZ(i,...fn(q.getX(i),q.getY(i),i));
 g.computeVertexNormals();return g
}
export function garden({sets,foliage,leaf,time,weather,stick}){
 const motion=sets.map(()=>[]);
 function sprig(k,id,x,y,z,w,rx,ry,rz,hue,tilt=0){
 const mesh=warp(new T.PlaneGeometry(1,1,44,44),(a,b)=>{
 const x=a-.5,y=b-.5,r=Math.hypot(x,y),p=Math.atan2(y,x);
 return [x,y,id===1?(.21*r*r+.017*S(7*p+tilt)*r+.011*S(17*p)*r):id===0?(.019*S(p*4)*r+.146*x*x+.062*y*y):.084*S(x*4+tilt)*C(y*2)];
 });
 const q=mesh.attributes.uv;
 for(let i=0;i<q.count;i++)q.setXY(i,(id%2)*.5+.003+q.getX(i)*.494,(id<2?.5:0)+.003+q.getY(i)*.494);
 const mat=new T.MeshStandardMaterial({map:foliage,emissiveMap:foliage,emissive:hue,emissiveIntensity:id===0?.44:.14,roughness:id===1?.84:.8,alphaTest:.36,alphaToCoverage:true,side:T.DoubleSide,color:hue});
 const a=new T.Mesh(mesh,mat);a.position.set(x,y,z);a.scale.setScalar(w);a.rotation.set(rx,ry,rz,'YXZ');sets[k].add(a);return a;
 }
 function branch(k,id,x,y,z,w,a,color){
 const b=sprig(k,id,x,y,z,w,.05,.01,a,color,R()*5),ph=R()*6;
 motion[k].push(t=>{b.rotation.z=a+.036*S(t*1.66+ph)+.013*S(t*3+ph);b.rotation.x=.12*S(t+ph);
 if(k===4){
 const start=V(-.455*w,-.499*w,.0),org=start.clone().applyAxisAngle(V(0,0,1),a);
 b.position.copy(V(x,y,z)).add(org).sub(start.applyEuler(b.rotation));
 }});
 }
 branch(0,3,-3.51,2.63,.72,2.15,-1.82,0x7e828e);
 branch(1,3,-.96,1.06,-.27,1.29,-1.74,0x9c9aa7);
 branch(7,2,4.28,2.98,-1.58,2.56,2.77,0x627587);
 for(let k of [0,4,7]){
 for(let j=0;j<(k===4?9:4);j++){
 const x=R()*5.9-3.7,y=R()*3+1.05,z=-R()*3.3-.9,d=R()*.08+.067;
 const a=sprig(k,0,x,y,z,d,0,0,0,0xa88a72);
 motion[k].push((t,f)=>{a.position.set(x+1.42*f+.31*S(j+t*1.8),y-4.3*f+.14*C(j+t*2),z+.14*C(t));a.rotation.set(t*2+j,t*1.25,j+t*.61)});
 }}
 const first=sprig(1,0,0,0,0,.52,0,0,0,0xe9c6a8);
 motion[1].push((t,f)=>{
 const d=t-7.96,b=Math.max(0,-d),c=Math.max(0,d);
 first.position.set(.168-.207*b-.155*b*S(b*3.6)+.076*c,.004+.47*b+.07*b*S(b*3.17)+.002*S(t*7),.12-.17*b-.074*c);
 first.rotation.set(-PI*.5+Math.min(1,b*3)*(1.01+.55*S(t*5))+.053*S(t*4),.66-.95*b-.31*c+.37*b*C(t*4),.63*b+.032*S(t*3),'YXZ');
 leaf.value.copy(first.position);
 });
 // A sheet of running water, breaking into spray at the foot of the rock.
 const falls=wgslFn(`
 fn threads(p:vec2f,t:f32)->f32 {
 let x=p.x;let y=p.y;let h=sqrt(1.04-y)+t*0.;
 let n=vec2f(x*42.+h*.48,h*10.-t*11.);
 let v=.61*hazeNoise(n)+.29*hazeNoise(n*2.5)+.1*hazeNoise(n*6.);
 let w=hazeNoise(vec2f(x*25.+h*.86,t*2.2));
 let e=smoothstep(.0,.185,min(x,1.-x))*smoothstep(.0,.098,y)*smoothstep(.0,.13,1.-y);
 return e*smoothstep(.17,.9,v)*(.13+.79*smoothstep(.28,.74,w));
 }`,[weather]);
 let fm=new T.MeshBasicNodeMaterial({side:T.DoubleSide,transparent:true,depthWrite:false});
 fm.colorNode=vec3(.61,.82,.98);fm.opacityNode=falls(uv(),time);
 let fall=new T.Mesh(warp(new T.PlaneGeometry(1,1,50,20),(u,v)=>[-1.92+(u-.5)*(.91-.22*v)-.066*v,.016+.872*v,-5.43-.33*(1-Math.sqrt(1-v))+.01*C(u*71)]),fm);
 sets[3].add(fall);
 const foam=new T.InstancedMesh(new T.SphereGeometry(1,7,5),new T.MeshBasicMaterial({color:0xb3dbfa}),364);
 foam.frustumCulled=false;sets[3].add(foam);
 const dot=new T.Object3D(),bubbles=Array.from({length:foam.count},()=>[R()-.5,R()*.26+.18,R(),R()-.5,.002+R()*.008]);
 motion[3].push(t=>{bubbles.forEach(([x,d,p,a,r],i)=>{
 let f=(p+t/d)%1;dot.position.set(-1.91+x*(.89+.53*f),.019+4.9*d*d*f*(1-f),-5.39+a*.32+.23*f);dot.scale.set(r,r*(1+Math.abs(2*f-1)),r);dot.updateMatrix();foam.setMatrixAt(i,dot.matrix);
 });foam.instanceMatrix.needsUpdate=true});
 const carried=sprig(3,0,0,0,-2.75,.41,-1.57,0,0,0xc49276);
 motion[3].push((t,f)=>{carried.position.set(-1.91+f*2.64,.003,-4.42+f*3.37);carried.rotation.y=.47*t});
 // Bamboo culms, offset nodes and separate wind-driven sprays.
 for(const [x,z,r,a] of [[-.757,-2.35,.077,.071],[-1.16,-2.66,.094,-.13],[1.95,-2.14,.072,.094],[2.66,-3.01,.045,.047]]){
 const p=new T.Group();sets[4].add(p);p.position.set(x,0,z);p.rotation.z=a;
 for(let j=-4;j<5;j++){
 const y=j*r*8.32,lo=r*(1-.024*j);
 const g=warp(new T.PlaneGeometry(1,1,54,10),(u,v)=>{
 let rr=lo*(1-.024*v-.049*S(v*PI)+.009*S(53*u));return [rr*S(u*tau),y+r*8.32*v,rr*C(u*tau)]});
 let m=new T.MeshStandardNodeMaterial({side:T.DoubleSide});
 m.colorNode=vec3(.039,.068,.042).mul(uv().x.mul(230).sin().mul(.072).add(.86)).mul(uv().y.mul(4).min(1).mul(.43).add(.64));
 p.add(new T.Mesh(g,m));const ring=new T.Mesh(new T.TorusGeometry(lo,.066*lo,10,44),new T.MeshStandardMaterial({color:0x536049}));ring.rotation.x=PI/2;ring.position.y=y;p.add(ring);
 }}
 branch(4,2,.208,.592,-2.34,1.15,-.55,0x829bac);
 branch(4,2,1.12,1.37,-2.12,1.42,1.67,0x8998a4);
 branch(4,2,-.59,-.092,-2.66,.82,-.88,0x687a8a);
 branch(4,2,2.04,-.36,-3.01,1.25,1.64,0x687e89);
 function pad(k,x,y,z,d,ang){
 let phase=R()*tau;const obj=sprig(k,1,x,y,z,d,-PI/2,phase,0,0x779a9c,phase);
 if(y>.043)sets[k].add(stick(V(x-.047,y-.83,z+.055),V(x,y,z),d*.009,0x37452a));
 motion[k].push((t,f)=>{
 const wake=k===5?Math.exp(-((x+2.67-5.34*f)**2)*.73):0;
 obj.position.y=y+d*(.004+.006*S(2.4*t+phase)+.034*wake*S(t*5.9));
 obj.rotation.x=-1.57+ang+(.024+.112*wake)*C(t*3+phase);
 obj.rotation.z=.038*S(1.71*t+phase)+wake*.055;
 });
 }
 for(let side of [-1,1]){
 for(let j=0;j<17;j++){
 const x=side*(1.21+R()*3.76)-.33,z=R()*3.83-1.89,d=.52+R()*.83,y=R()>.39?.008:.15+.41*R();
 pad(5,x,y,z,d,(y<.04?.06:.43)*(2*R()-1));
 }}
 for(let [x,y,z,d,a] of [[-.66,.047,-.28,.84,.16],[-.32,.003,.37,.42,.013],[-.24,.018,-.38,.39,-.065],[.78,.058,-.42,.64,.14],[.58,.009,.11,.39,.046],[-.73,.18,.21,.69,.47]])pad(6,x,y,z,d,a);
 // Lotus petals are individually shaped with a concave blade, sculpted tip and fine veins.
 function petal(l,opening,offset,shade){
 const colors=[],pale=new T.Color(0xffebd7),red=new T.Color(0xd35572),yellow=new T.Color(0xeab361);
 const geo=warp(new T.PlaneGeometry(1,1,24,36),(u,v)=>{
 const arc=v*opening,side=2*u-1,rib=S(63*side+.58*S(v*7+offset));
 const w=(.024+.298*Math.pow(Math.max(0,S(v*PI)),.71))*(.94+.22*v);
 const x=side*w,y=(.83*S(arc)+.17*arc)/opening+.045*side*side*v,z=.87*(1-C(arc))/opening+.081*S(v*PI)-.087*side*side*w*3-.062*v**8+.021*S(offset+v*5)*v;
 let c=pale.clone().lerp(red,Math.min(1,.12+.84*v**3+.044*rib+.12*side*side)).lerp(yellow,.58*(1-v)**6).multiplyScalar(shade*(.67+.24*v+.047*rib+.06*S(u*48+offset+v)));
 colors.push(c.r,c.g,c.b);return [l*x,l*y,l*(z+.0016*rib)];
 });
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 return new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.53,emissive:0x512929,emissiveIntensity:.31}));
 }
 function lotus(k,x,y,z,d){
 let a=new T.Group(),root=new T.Group();sets[k].add(root);root.add(a);root.position.set(x,y,z);a.scale.setScalar(d);
 let curve=new T.CatmullRomCurve3([V(x-.27*d,-.28,z),V(x-.19*d,y*.29,z-.045*d),V(x+.016*d,y*.82,z),V(x,y,z)]);
 sets[k].add(new T.Mesh(new T.TubeGeometry(curve,42,d*.031,18,false),new T.MeshStandardMaterial({color:0x506132})));
 let phase=R()*tau;
 for(let q=0;q<3;q++){
 for(let j=0;j<9-q;j++){
 if(k===6&&(q===2||q===1&&(j===0||j===7||j===1)||q===0&&j===0))continue;
 let p=petal(1.13-.11*q+.14*R(),1.24-.31*q+.16*R(),phase+j,.7+q*.17+R()*.18);
 let ang=tau*j/(9-q)+.39*q+.074*R();
 p.rotation.set(.61-.24*q+R()*.09+(k===6?.38:0),ang,.13*(R()-.5),'YXZ');p.position.set((.164-.038*q)*S(ang),q*.052,(.164-.038*q)*C(ang));a.add(p);
 }}
 const gold=new T.MeshStandardMaterial({color:0xffad38,emissive:0x3c1806});
 const dot=new T.Mesh(new T.SphereGeometry(.205,23,14),gold);dot.position.y=.221;a.add(dot);
 for(let j=0;j<67;j++){
 let r=.18+.102*R(),x=r*S(j*2.4),z=r*C(j*2.4),y=.28+.128*R();
 a.add(stick(V(.29*x,.057,.29*z),V(x,y,z),.009,0xfacf72));
 let h=new T.Mesh(new T.SphereGeometry(.024,9,7),gold);h.position.set(x,y,z);h.scale.y=2;a.add(h);
 }
 motion[k].push((t,f)=>{a.rotation.set(.22+.061*S(t*2.6+phase),.12*S(t+phase),.165+.095*S(2.8*t+phase));});
 }
 lotus(5,-2.04,.566,1.13,.32);lotus(5,1.76,.65,.47,.281);lotus(5,2.56,.43,.11,.22);
 lotus(6,-.278,.207,.04,.166);
 const last=petal(.168,1.165,2,1.16);sets[6].add(last);
 motion[6].push((t,f)=>{
 const age=t-30.65,b=Math.max(0,-age),c=Math.max(0,age);
 last.position.set(.088-.141*b+.046*c,-.001+.197*b,.089-.063*b+.013*c);
 last.rotation.set(1.046+.36*b*S(t*3)+.029*S(t*4),1.21+1.96*b-.26*c,.088*C(t*4)+.43*b,'YXZ');leaf.value.copy(last.position);
 });
 return (k,t,f,u)=>{for(let fn of motion[k])fn(t,f,u)};
}
