import * as T from './vendor/three.module.js';
import {RunnerModel,EnemyKind as K} from './runner-model.js?v=moon2';
import {createEnemy,animateEnemy} from './enemy-rigs.js?v=moon2';
const colors={cream:0xfff3dc,pink:0xe9a5a0,ink:0x273d36,brown:0x937359,fox:0xd27b42,wolf:0x78848d,grass:0x8eae75,dark:0x547952,gold:0xedc36c,stone:0xa6b09a,white:0xfff9e8};
export class GameView {
 constructor(canvas,callbacks={}){
  this.visible=true;this.lastDust=0;this.lastStep=0;this.lastCharge=0;this.model=new RunnerModel();this.callbacks=callbacks;this.items=new Map();this.decor=[];this.clouds=[];this.grass=[];this.particles=[];this.time=0;this.last=0;this.started=false;this.ended=false;this.muted=true;this.audio=null;this.feedbackTimer=0;this.steps=0;this.actions=[];this.accumulator=0;
  this.materials=Object.fromEntries(Object.entries(colors).map(([k,color])=>[k,new T.MeshStandardMaterial({color,roughness:.96,flatShading:true})]));
  this.sphere=new T.SphereGeometry(1,10,7);this.box=new T.BoxGeometry(1,1,1);this.cone=new T.ConeGeometry(1,1,5);
  this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=T.PCFShadowMap;this.renderer.outputColorSpace=T.SRGBColorSpace;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.2;
  const gl=this.renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info');this.software=info&&/SwiftShader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));if(this.software){this.renderer.setPixelRatio(.7);this.renderer.shadowMap.enabled=false;}
  this.scene=new T.Scene();this.scene.background=new T.Color(0xd2e0d3);this.scene.fog=new T.Fog(0xd2e0d3,42,120);
  this.camera=new T.PerspectiveCamera(51,16/9,.1,180);this.camera.position.set(0,6.7,10);this.camera.lookAt(0,.8,-15);
  this.scene.add(new T.HemisphereLight(0xfff5dc,0x698b65,2.4));let sun=new T.DirectionalLight(0xffebc5,2.8);sun.position.set(-18,28,8);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-20,right:20,top:32,bottom:-14,near:1,far:80});sun.shadow.bias=-.001;this.scene.add(sun);
  this.mesh(null,'box',[0,-.28,-45],[220,.5,220],'grass');this.mesh(null,'box',[0,-.025,-45],[8.4,.05,125],new T.MeshStandardMaterial({color:0xc7c797,roughness:1}));
  let seam=new T.MeshStandardMaterial({color:0xa8b889,roughness:1});for(let s of [-1,1])this.mesh(null,'box',[s*1.4,.012,-45],[.035,.02,125],seam);
  for(let i=0;i<64;i++){const g=new T.Group();const side=i%2?-1:1;g.position.set(side*(6+Math.random()*30),0,12-Math.random()*130);this.scene.add(g);this.decor.push(g);
   if(i%6===0){g.position.x=side*(20+Math.random()*20);this.mesh(g,'sphere',[0,-.5,0],[9,4.5,8],'dark');}
   else if(i%3===0){this.mesh(g,'box',[0,1.6,0],[.5,3.2,.6],'brown');this.mesh(g,'sphere',[0,3.9,0],[2.2,2.5,1.8],'dark');this.mesh(g,'sphere',[1,4.4,.1],[1.5,1.8,1.5],'grass');}
   else if(i%4===1){const r=this.mesh(g,'sphere',[0,.25,0],[1,.7,.9],'stone');r.rotation.z=.25;}
   else{for(let j=0;j<6;j++){let b=this.mesh(g,'cone',[(j%3)*.3,.35,Math.floor(j/3)*.3],[.07,.7,.08],'dark');this.grass.push(b);}this.mesh(g,'sphere',[.2,.78,.2],[.1,.1,.1],i%2?'gold':'pink');}
  }
  for(let i=0;i<12;i++){const g=new T.Group();g.position.set(-65+Math.random()*130,17+Math.random()*10,-40-Math.random()*60);for(let j=0;j<3;j++)this.mesh(g,'sphere',[j*2.3,0,0],[4,1+j*.2,2],'white',false);this.scene.add(g);this.clouds.push(g);}
  // Visible grass close to both trail edges adds parallax without hiding threats.
  for(let i=0;i<110;i++){const g=new T.Group();g.position.set((i%2?1:-1)*(4.7+Math.random()*2),0,10-Math.random()*110);this.scene.add(g);this.decor.push(g);for(let j=0;j<3;j++){let b=this.mesh(g,'cone',[j*.15,.2,0],[.045,.4+Math.random()*.3,.05],'dark',false);this.grass.push(b);}}
  // Render all windblown grass in one draw call.
  this.grassBatch=new T.InstancedMesh(this.cone,this.materials.dark,this.grass.length);this.grassBatch.frustumCulled=false;this.scene.add(this.grassBatch);for(const blade of this.grass){blade.userData.owner=blade.parent;blade.parent.remove(blade);}this.grassMatrix=new T.Matrix4();
  this.rabbit=this.makeRabbit();this.scene.add(this.rabbit);
  this.powerRing=this.ring(this.rabbit,0xf5c862,.8);this.powerRing.visible=false;
  this.warnings=[];for(let i=0;i<3;i++){let m=new T.MeshBasicMaterial({color:0xd66b4f,transparent:true,opacity:.22,depthWrite:false});let w=new T.Mesh(new T.PlaneGeometry(2.6,23),m);w.rotation.x=-Math.PI/2;w.position.set((i-1)*2.8,.025,-11);w.visible=false;this.scene.add(w);this.warnings.push(w);}
  this.model.onFeedback=a=>this.feedback(a);this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(canvas.parentElement);this.resize();
  this.renderer.setAnimationLoop(ms=>this.frame(ms));
 }
 mesh(parent,type,pos,scale,material,shadow=true){let geo=type==='box'?this.box:type==='cone'?this.cone:this.sphere;const m=new T.Mesh(geo,typeof material==='string'?this.materials[material]:material);m.position.set(...pos);m.scale.set(...scale);m.castShadow=shadow;m.receiveShadow=shadow;(parent||this.scene).add(m);return m;}
 makeRabbit(){let r=new T.Group();this.rBody=this.mesh(r,'sphere',[0,.68,0],[.48,.53,.7],'cream');this.mesh(r,'sphere',[0,1.18,-.52],[.43,.43,.4],'cream');this.ears=[];for(let s of [-1,1]){const ear=new T.Group();ear.position.set(s*.22,1.87,-.5);this.mesh(ear,'sphere',[0,0,0],[.12,.56,.13],'cream');this.mesh(ear,'sphere',[0,0,.11],[.055,.42,.025],'pink');this.ears.push(ear);r.add(ear);this.mesh(r,'sphere',[s*.36,1.28,-.7],[.055,.07,.035],'ink');}this.mesh(r,'sphere',[0,1.1,-.91],[.075,.05,.045],'pink');this.mesh(r,'sphere',[0,.72,.7],[.25,.25,.25],'white');this.feet=[];for(let i=0;i<4;i++)this.feet.push(this.mesh(r,'sphere',[i%2?-.36:.36,.18,i<2?.38:-.4],[.18,.16,.3],'cream'));return r;}
 ring(parent,color,radius=1.1){let m=new T.Mesh(new T.RingGeometry(radius*.8,radius,32),new T.MeshBasicMaterial({color,side:T.DoubleSide,transparent:true,opacity:.85,depthWrite:false}));m.rotation.x=-Math.PI/2;m.position.y=.05;parent.add(m);return m;}
 makeEnemy(e){const g=createEnemy(this,e);this.scene.add(g);return g;}
 start(seed){this.steps=0;this.actions=[];this.accumulator=0;this.model.reset(seed);this.model.start();this.started=true;this.ended=false;this.time=0;this.hitUntil=0;this.lastCharge=0;this.lastDust=0;this.lastStep=0;this.clearItems();}
 clearItems(){for(let g of this.items.values())this.removeObject(g);this.items.clear();for(const p of this.particles)this.removeObject(p);this.particles=[];}
 removeObject(g){this.scene.remove(g);g.traverse(o=>{if(o.isMesh&&o.geometry!==this.box&&o.geometry!==this.sphere&&o.geometry!==this.cone)o.geometry.dispose();if(o.isMesh&&!Object.values(this.materials).includes(o.material))o.material.dispose();});}
 action(a){if(!this.model.running)return;if((a==='left'&&this.model.lane===0)||(a==='right'&&this.model.lane===2))return;const prev=this.actions.at(-1);if(['jump','slide'].includes(a)&&prev?.[0]===this.steps&&prev[1]===a)return;this.actions.push([this.steps,a]);if(a==='left')this.model.move(-1);if(a==='right')this.model.move(1);if(a==='jump')this.model.jump();if(a==='slide')this.model.slide();}
 pause(){if(this.model.running){this.model.running=false;this.callbacks.onPause?.();}}
 resume(){if(this.started&&!this.model.gameOver){this.last=0;this.model.start();}}
 feedback(a){
  const m=this.model,x=(m.lane-1)*2.8;
  this.callbacks.onSound?.(a==='wolf'?(m.message==='Wolf down!'?'power':'dodge'):a);
  if(a==='hit'){this.hitUntil=m.elapsed+.5;this.burst(x,14,'pink');this.impactRing(x,0xbd6b54,1.2);}
  if(a==='stomp'){this.burst(x,16);this.impactRing(x,0xf5d189,.7);if(m.charge===100&&this.lastCharge<100)this.callbacks.onSound?.('ready');}
  if(a==='wolf'&&m.message==='Wolf down!'){this.hitUntil=m.elapsed+.24;this.burst(x,38);this.impactRing(x,0xffdf8e,1.5);this.impactRing(x,0xfff2ca,.7);for(let i=0;i<3;i++){const p=this.mesh(null,'box',[x,.8+i*.35,0],[2.5,.045,.08],'white',false);p.rotation.z=(i-1)*.55;p.userData={life:.3,ttl:.3,kind:'slash',v:new T.Vector3()};this.particles.push(p);}}
  if(a==='jump')this.impactRing(x,0xffefc0,.35);
  this.callbacks.onFeedback?.(a,m);
 }
 burst(x,count,color='gold'){
  for(let i=0;i<count;i++){const p=this.mesh(null,'sphere',[x,.45,0],[.06,.06,.06],color,false);p.userData={life:.55+Math.random()*.3,ttl:.85,kind:'spark',v:new T.Vector3((Math.random()-.5)*7,2+Math.random()*5,(Math.random()-.5)*6)};this.particles.push(p);}
 }
 impactRing(x,color,radius){
  const p=new T.Mesh(new T.RingGeometry(radius*.88,radius,28),new T.MeshBasicMaterial({color,transparent:true,opacity:.9,depthWrite:false,side:T.DoubleSide}));p.rotation.x=-Math.PI/2;p.position.set(x,.08,0);p.userData={life:.5,ttl:.5,kind:'ring',v:new T.Vector3()};this.scene.add(p);this.particles.push(p);
 }
 dust(x,slide=false){
  const p=this.mesh(null,'sphere',[x,.12,.3],[.13,.1,.13],'cream',false);p.userData={life:.25,ttl:.25,kind:'dust',v:new T.Vector3((Math.random()-.5)*1.8,.4,slide?4:1)};this.particles.push(p);
 }
 setVisible(visible){this.visible=visible;this.last=0;if(visible)this.resize();}
 visualDiagnostics(){return{effects:this.particles.length,actors:[...this.items.values()].map(g=>({kind:g.name,x:g.position.x,y:g.position.y,z:g.position.z,visible:g.visible,rotation:[g.rotation.x,g.rotation.y,g.rotation.z],limbs:g.userData.rig.legs?.map(l=>l.rotation.x)||[],wings:g.userData.rig.wings?.map(w=>w.rotation.z)||[],paw:g.userData.rig.paw?.rotation.z,arm:g.userData.rig.arms?.[0].rotation.x}))};}
 resize(){let c=this.renderer.domElement,w=c.parentElement.clientWidth,h=c.parentElement.clientHeight;if(!w||!h)return;this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.fov=w<h?65:51;this.camera.position.z=w<h?12:10;this.camera.updateProjectionMatrix();this.camera.lookAt(0,.8,-15);}
 frame(ms){
  if(!this.visible){this.last=ms;return;}
  const realDt=this.last?Math.min((ms-this.last)/1000,.12):0,dt=Math.min(realDt,.05);this.last=ms;
  const m=this.model,before=m.distance;
  if(m.running){this.accumulator+=realDt;while(this.accumulator>=1/60&&m.running){m.tick(1/60);this.steps++;this.accumulator-=1/60;}}else this.accumulator=0;
  this.time=m.elapsed;const distance=m.distance-before,animDt=m.running?dt:0;
  this.rabbit.position.x=T.MathUtils.damp(this.rabbit.position.x,(m.lane-1)*2.8,24,dt);
  this.rabbit.position.y=m.jumpHeight+(m.running&&!m.isSliding?Math.abs(Math.sin(this.time*14))*.055:0);
  this.rabbit.scale.set(1,m.isSliding?.30:1,m.isSliding?1.4:1);
  this.rabbit.rotation.set(m.jumpRemaining>0?.22:0,0,Math.sin(this.time*7)*(m.running?.025:0));
  this.rabbit.visible=m.invulnerable>0?Math.floor(this.time*15)%2===0:true;
  this.ears.forEach((e,i)=>e.rotation.set(m.isSliding?.8:Math.sin(this.time*9+i)*.12,0,(i?1:-1)*.13));
  this.feet.forEach((f,i)=>f.rotation.x=m.jumpRemaining>0?-.7:m.running?Math.sin(this.time*16+i*Math.PI)*.55:0);
  this.powerRing.visible=m.charge===100;this.powerRing.scale.setScalar(1+Math.sin(this.time*7)*.12);
  if(m.running&&!m.jumpRemaining&&this.time-this.lastDust>(m.isSliding?.065:.15)){this.dust(this.rabbit.position.x,m.isSliding);this.lastDust=this.time;}
  if(m.running&&!m.jumpRemaining&&!m.isSliding&&this.time-this.lastStep>.23){this.callbacks.onSound?.('step');this.lastStep=this.time;}
  for(const d of this.decor){d.position.z+=distance;if(d.position.z>18)d.position.z-=140;}
  for(const b of this.grass)b.rotation.z=Math.sin(this.time*2+b.userData.owner.position.z)*.15;
  for(const c of this.clouds){c.position.x+=animDt*.4;if(c.position.x>85)c.position.x-=170;}
  this.warnings.forEach(w=>w.visible=false);const alive=new Set();let nearest=null;
  for(const e of m.enemies){
    alive.add(e.id);let g=this.items.get(e.id);if(!g){g=this.makeEnemy(e);this.items.set(e.id,g);}
    g.position.set((e.lane-1)*2.8,0,-e.z);animateEnemy(this,g,e,this.time,animDt);
    if(!e.resolved&&e.z<38&&e.z>0){
      if(!nearest||e.z<nearest.z)nearest=e;
      if(e.kind===K.Fox){this.warnings[e.lane].visible=true;this.warnings[e.lane+e.side].visible=true;}
      else if(e.kind===K.WolfJump||e.kind===K.WolfSlide)this.warnings.forEach(w=>w.visible=true);
      else if(e.kind!==K.Mouse&&e.kind!==K.WolfWeak)this.warnings[e.lane].visible=true;
    }
  }
  for(const [id,g]of this.items)if(!alive.has(id)){this.removeObject(g);this.items.delete(id);}
  for(let i=this.particles.length-1;i>=0;i--){
    const p=this.particles[i],d=p.userData;d.life-=animDt;const progress=1-Math.max(0,d.life)/d.ttl;
    if(d.kind==='ring'){p.scale.setScalar(1+progress*3);p.material.opacity=(1-progress)*.85;}
    else if(d.kind==='slash'){p.scale.x=2.5+progress*2;p.scale.y=.045*(1-progress);}
    else{p.position.addScaledVector(d.v,animDt);d.v.y-=animDt*(d.kind==='dust'?0:10);const size=d.kind==='dust'?.13+progress*.18:Math.max(0,d.life)*.14;p.scale.setScalar(size);}
    if(d.life<=0){this.removeObject(p);this.particles.splice(i,1);}
  }
  this.scene.updateMatrixWorld(true);this.grass.forEach((b,i)=>{b.updateMatrix();this.grassMatrix.multiplyMatrices(b.userData.owner.matrixWorld,b.matrix);this.grassBatch.setMatrixAt(i,this.grassMatrix);});this.grassBatch.instanceMatrix.needsUpdate=true;
  this.camera.position.x=this.time<this.hitUntil?Math.sin(this.time*65)*.09:0;
  this.renderer.render(this.scene,this.camera);this.callbacks.onUpdate?.(m,nearest);this.lastCharge=m.charge;
  if(m.gameOver&&!this.ended){this.ended=true;this.callbacks.onFinish?.({distance:Math.floor(m.distance),mice:m.mice,wolves:m.wolves,elapsed:m.elapsed,frames:this.steps,actions:this.actions});}
 }
}
