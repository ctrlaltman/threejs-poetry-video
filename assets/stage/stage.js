import {walk} from './walkers.js';
import * as T from 'three/webgpu';
import {wgslFn,uniform,texture,pass,screenUV,reflector,positionWorld,positionLocal,positionGeometry,normalWorld,cameraPosition,uv,vec2,vec3,vec4,mix,sin} from 'three/tsl';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {DRACOLoader} from 'three/addons/loaders/DRACOLoader.js';
import {bloom} from 'three/addons/tsl/display/BloomNode.js';
import {garden} from './garden.js';
const {sin:S,cos:C,PI}=Math, V=(...a)=>new T.Vector3(...a);
const gpu=new T.WebGPURenderer({antialias:true,powerPreference:'high-performance'});
gpu.shadowMap.enabled=true;gpu.shadowMap.type=T.PCFShadowMap;await gpu.init();if(!gpu.backend.isWebGPUBackend)throw Error('WebGPU required');
gpu.setSize(innerWidth,innerHeight);document.body.append(gpu.domElement);
const scene=new T.Scene(),eye=new T.PerspectiveCamera(36,16/9,.016,330),time=uniform(0),shot=uniform(0),ship=uniform(V()),leaf=uniform(V());
scene.background=new T.Color(0x628398);
const tex=new T.TextureLoader(),dec=new DRACOLoader().setDecoderPath('node_modules/three/examples/jsm/libs/draco/gltf/'),load=new GLTFLoader().setDRACOLoader(dec);
const [lake,pool,path,foliage,pine,skiff]=await Promise.all(['lake','stream','grove','leaves'].map(k=>tex.loadAsync('assets/'+k+'.png')).concat(['pine','boat'].map(k=>load.loadAsync('assets/'+k+'.glb').then(o=>o.scene))));
dec.dispose();for(const m of [lake,pool,path,foliage]){m.colorSpace=T.SRGBColorSpace;m.anisotropy=8;}
const sets=Array.from({length:8},()=>new T.Group());scene.add(...sets);
const weather=wgslFn(`
fn hazeNoise(p:vec2f)->f32{
 let a=floor(p);let x=fract(p);let q=x*x*(3.-2.*x);let i=vec4f(a.x+a.y*173.)+vec4f(0.,1.,173.,174.);
 var j=vec4u(vec4i(i))*1664525u+1013904223u;
 j=((j>>vec4u(16))^j)*2246822519u;
 let h=vec4f(j>>vec4u(8))*.000000059604645;
 return mix(mix(h.x,h.y,q.x),mix(h.z,h.w,q.x),q.y);
}`);
const fog=wgslFn(`
fn cloudVeil(p:vec2f,t:f32,k:f32)->f32{
 var v=p*vec2f(5.,21.)+vec2f(-.025*t+14.,.003*t);
 var v0=.0;var a=.55;
 for(var i=0;i<6;i++){
 v0+=a*hazeNoise(v);a*=.49;v=v*2.135+vec2f(4.76,9.21)+vec2f(-.026*t,.0);
 }
 var value=smoothstep(.37,.81,v0)*exp(-abs(p.y-.35)*8.)*.084;
 if(k==4.){value=.046*smoothstep(.48,.91,v0)*smoothstep(.15,.75,p.y);}
 if(k==3.){value=.035*smoothstep(.38,.84,v0)*smoothstep(.45,.74,p.y);}
 return value;
}`,[weather]);
function back(map,h,base,z){
 const m=new T.MeshBasicNodeMaterial({side:T.DoubleSide});
 map.wrapS=T.MirroredRepeatWrapping;map.wrapT=T.MirroredRepeatWrapping;
 const coords=uv().sub(.5).mul(3).add(.5);const xx=coords.x;const yy=coords.y;
 const mappedX=xx.lessThan(0).select(xx.negate().mul(.37).min(.25),xx.greaterThan(1).select(xx.sub(1).mul(-.33).add(1).max(.928),xx));
 const l=texture(map,vec2(mappedX,yy.min(1)));m.colorNode=mix(l.rgb,vec3(.44,.59,.71),fog(coords,time,shot));
 const plane=new T.Mesh(new T.PlaneGeometry(h*3*1672/941,h*3),m);
 plane.position.set(0,h*(.5-base),z);scene.add(plane);return plane;
}
const hills=back(lake,86,.192,-115),stream=back(pool,5.8,.394,-5.8),grove=back(path,7.9,.5,-9);
const sky=new T.HemisphereLight(0xb5d9ee,0x535870,1.42),sun=new T.DirectionalLight(0xc2eaff,2.88);
sun.position.set(-8,9,-11);scene.add(sky,sun);
// Real planar reflection. Perturb only the water rays, never foreground objects.
const wm=new T.MeshBasicNodeMaterial(),water=new T.Mesh(new T.PlaneGeometry(250,250),wm);
water.rotation.x=-PI/2;scene.add(water);
const mir=reflector({resolutionScale:1,bounces:false});water.add(mir.target);
const waves=wgslFn(`
fn ripples(p:vec3f,t:f32,eye:vec3f,s:vec3f,lf:vec3f,k:f32)->vec4f{
 let dist=distance(p,eye);
 var q=p.xz;
 let mini=k==1.||k==3.||k==6.;
 if(mini){q=q*3.;}
 var h=.0;
 var a=.67; var n=q*vec2f(.83,4.35);
 for(var i=0;i<5;i++){
   h+=a*(hazeNoise(n+vec2f(-t*.38,t*.64))-.5);
   n=n*1.91+vec2f(9.2,17.1);
   a*=.51;
 }
 let s0=q.x*.47+q.y*3.2+t*.42;
 h+=.13*sin(s0+.74*sin(.61*q.x+.18*t))+.065*sin(q.y*11.6+2.*sin(q.x*.32+t)-t*1.18);
 let base=h;
 var glint=.0;
 let rain=q*.312;
 let cell=floor(rain);
 for(var j=-1;j<=1;j++){for(var i=-1;i<=1;i++){
  let f=cell+vec2f(f32(i),f32(j));let seed=hazeNoise(f);
  let age=fract(t*.329+seed*41.);
  let offset=vec2f(fract(seed*113.),fract(seed*317.));
  let arrow=rain-f-offset; let r=length(arrow);
  let d=r-age*.43;
  let b=sin(d*237.)*exp(-abs(d)*29.)*(1.-smoothstep(.18,.9,age));
  let amp=select(.114,.58,mini||k==0.);
  h+=b*amp;
  glint+=max(0.,b)*amp*.09;
 }}
 if(k==5.||k==7.){
 let d=p.xz-s.xz;
 let back=abs(d.y)-max(0.,1.98-d.x)*.24;
 let bow=select(.0,1.,d.x<2.1)*exp(-abs(back)*3.7-abs(d.x-1.6)*.29);
 h+=sin(back*27.-t*4.)*bow*.83;
 glint+=bow*.075;
 }
 if(k==3.){
  let r=length((p.xz-vec2f(-1.92,-5.64))*vec2f(.73,1.));
  h+=1.38*sin(42.*r-12.*t+n.x*.001)*exp(-1.22*r);
  glint+=exp(-r*3.8)*(.09+.77*hazeNoise(p.xz*46.+vec2f(t*9.,t*27.)));
 }
 if(k==1.||k==6.){
  let r=length(p.xz-lf.xz);let age=t-select(7.96,30.65,k==6.);
  let d=r-age*.54;
  let ripple=sin(d*86.)*exp(-abs(d)*8.-max(age,.0)*.55)*smoothstep(.0,.15,age);
  h+=ripple*1.28;glint+=.11*max(.0,ripple);
 }
 let width=select(.021,.029,mini)*(.85+.4*smoothstep(.0,8.,dist))*(1.-.88*smoothstep(9.,75.,dist));
 let u=width*vec2f(.17*(h+.26*base),h);
 let silver=pow(max(.0,base),4.)*.175;
 return vec4f(u,glint+silver,base);
}`,[weather]);
const wave=waves(positionWorld,time,cameraPosition,ship,leaf,shot);
mir.uvNode=mir.uvNode.add(wave.xy).clamp(.001,.999);
const fresnel=cameraPosition.sub(positionWorld).normalize().y.abs();
const tint=vec3(.007,.026,.032);
wm.colorNode=mix(mir.rgb,vec3(.018,.052,.069),fresnel.smoothstep(.295,.63)).mul(vec3(.78,.85,.91)).mul(fresnel.mul(-.56).add(.99)).add(tint.mul(fresnel.add(.23))).add(wave.z.mul(vec3(.46,.71,.95)));
const boat=new T.Group();boat.add(skiff);scene.add(boat);
skiff.traverse(o=>{if(o.isMesh){
 const lantern=o.name==='Light';
 o.material=lantern?new T.MeshBasicMaterial({color:new T.Color(5,1.48,.29),vertexColors:true,side:T.DoubleSide}):new T.MeshStandardMaterial({color:0xbfc4d4,vertexColors:true,roughness:.75,side:T.DoubleSide});
}});
const lamp=new T.PointLight(0xff9334,2.15,3.1,1.81);lamp.position.set(1.63,1.02,.0);boat.add(lamp);
const glowmat=new T.SpriteNodeMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending});
glowmat.colorNode=vec3(1,.41,.084);glowmat.opacityNode=uv().sub(.5).length().mul(-11).exp().mul(.48);
const glow=new T.Sprite(glowmat);glow.scale.setScalar(2.9);glow.position.set(1.63,1.02,.171);boat.add(glow);
function stick(a,b,r,c){
 const o=new T.Mesh(new T.CylinderGeometry(r,r,a.distanceTo(b),14),new T.MeshStandardMaterial({color:c}));o.position.copy(a).lerp(b,.5);o.quaternion.setFromUnitVectors(V(0,1,0),b.clone().sub(a).normalize());return o;
}
for(const o of pine.children){
 if(o.name==='Distant'){o.visible=false;continue;}
 if(!o.material)continue;
 let m=o.material;
 const n=new T.MeshStandardNodeMaterial({emissive:0x061321,emissiveIntensity:.65,map:m.map,normalMap:m.normalMap,roughnessMap:m.roughnessMap,roughness:.82,side:T.DoubleSide,vertexColors:!!o.geometry.attributes.color,color:0x636971});
 if(o.isInstancedMesh){
 const ph=positionWorld.x.mul(.83).add(time.mul(1.58));n.positionNode=positionLocal.add(vec3(.038,.012,.011).mul(sin(ph).add(sin(ph.mul(2.7)).mul(.37))).mul(positionGeometry.y.max(0)));
 }
 o.material=n;
}
function tree(id,x,y,z,s,r){let p=pine.clone();p.position.set(x,y,z);p.scale.setScalar(s);p.rotation.y=r;sets[id].add(p);return p}
tree(2,-7.88,-.35,-1.88,.556,-.57);
tree(2,4.12,-3.12,-2.15,.615,3.16);
tree(0,-8.78,-3.8,-.63,.45,-.82);
tree(7,9.36,-4.42,-.9,.51,3.56);
const walking=walk(sets[4]);const animate=garden({scene,sets,foliage,leaf,time,weather,shot,stick});
const pp=new T.RenderPipeline(gpu),base=pass(scene,eye).getTextureNode('output');
const light=bloom(base,.175,.5,.59);
const v=screenUV.sub(.5).length().pow(2).mul(-.67).add(1.08);
pp.outputNode=vec4(base.rgb.add(light.rgb).mul(v),1);
import {titles} from './text.js';
const cfg=await (await fetch('./timeline.json')).json();
document.title=cfg.title+' · '+cfg.author;
const overlay=await titles(gpu.domElement,cfg);
const maps={lake:0,leaf:1,pines:2,stream:3,walk:4,boat:5,petal:6,home:7,mooring:5,dusk:0,reflection:1};
function frame(i,local){
 const cue=cfg.shots[i],k=maps[cue.scene],f=local/cue.duration,u=f*f*(3-2*f);
 const t=[0,5.8,10,14.5,19.2,23.8,29,33.6][k]+f*[5.8,4.2,4.5,4.7,4.6,5.2,4.6,5.8][k];
 window.poseSample=null;
 time.value=t;shot.value=k;
 sets.forEach((g,i)=>g.visible=k===i && cue.scene!=="reflection" && cue.scene!=="mooring");
 grove.visible=k===4;hills.visible=k!==3&&k!==4;stream.visible=k===3;
 water.visible=k!==4&&k!==2;
 boat.visible=k===5||k===7;
 function cam(x,y,z,ax,ay,az,ang){eye.position.set(x,y,z);eye.lookAt(ax,ay,az);eye.fov=ang;eye.updateProjectionMatrix();}
 if(k===0)cam(-1.1+1.59*f,1.13+.34*u,7.1-1.88*f,.22,7.24+.93*u,-52,33.6-1.54*f);
 if(k===1)cam(.14-.22*f,.83+.31*u,2.43-.61*f,.06,.27-.23*u,0,33.5);
 if(k===2)cam(-.45+.78*f,1.43+.29*u,6.83-.98*f,-1.59+.34*f,4.18+.21*u,-1,20.45-f*2.15);
 if(k===3)cam(-.47+.66*f,.58-.135*f,2.33-.64*f,-.37,.666-.225*f,-5.8,36.8-3.1*f);
 if(k===4){cam(-.25,-1.02,-.23,.095+1.95*f,-1.295+.19*f,-9,43.3-9.4*f);walking(t,f)}
 if(k===5)cam(-.85+.64*f,.60+.74*u,5.28+.58*f,-1.29+2.54*f,.63+.37*u,-2.63,31.3+3.74*f);
 if(k===6)cam(-.32+.45*f,.85-.30*f,1.68-.39*f,.046,.066,0,32.63-2.34*f);
 if(k===7)cam(-.13+.74*f,.83+.94*u,5.67+2.83*f,1.03,7.16+.54*f,-53,30.8+3.32*f);
 if(cue.scene==="mooring")cam(-1.1+.72*f,1.2+.18*u,7.54-.87*f,-.87+1.25*f,.82+.19*u,-2.9,31.3+1.1*u);
 if(cue.scene==="dusk")cam(1.08-2.31*f,1.03+.16*f,6.5+.96*f,.04,5.8+1.21*u,-54,34.2+2.84*f);
 if(cue.scene==="reflection")cam(.14-.18*f,.75-.21*u,2.53-.67*f,.02,.17-.13*u,0,32.7-3*f);
 if(cue.camera)cam(...cue.camera[0].map((x,n)=>x+(cue.camera[1][n]-x)*u));
 const far=k===7;
 boat.position.set(far?1+f*3.82:-2.67+5.34*f,.022*S(2.56*t)+.01*S(t*4.31),far?-8.2-2.37*f:-3.56-.72*f);
 if(cue.scene==="mooring")boat.position.x=-2.93+3.86*(1-(1-f)**3);
 boat.rotation.set(.024*S(2.56*t),far?.61:.18+.11*u,.011*C(2.5*t),'YXZ');ship.value.copy(boat.position);
 lamp.intensity=2.31+.12*S(t*7.7);
 animate(k,t,f,u,eye);
 pp.render();overlay(i,local);
}
window.renderAt=(i,t,q=.96)=>{frame(i,t);return overlay.canvas.toDataURL('image/jpeg',q).split(',')[1]};
frame(0,0);window.stageReady=true;
if(location.search!=='?step'){
 let tick=performance.now();gpu.setAnimationLoop(()=>{
 const t=((performance.now()-tick)*.001)%cfg.duration;
 const i=cfg.shots.findIndex(c=>t<c.end);
 frame(i,t-cfg.shots[i].start);
 });
}
