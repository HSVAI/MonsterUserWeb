import * as T from './vendor/three.module.js';
import {RunnerModel,EnemyKind as K} from './runner-model.js';
const colors={cream:0xfff3dc,pink:0xe9a5a0,ink:0x273d36,brown:0x937359,fox:0xd27b42,wolf:0x78848d,grass:0x8eae75,dark:0x547952,gold:0xedc36c,stone:0xa6b09a,white:0xfff9e8};
export class GameView {
 constructor(canvas,callbacks={}){
  this.model=new RunnerModel();this.callbacks=callbacks;this.items=new Map();this.decor=[];this.clouds=[];this.grass=[];this.particles=[];this.time=0;this.last=0;this.started=false;this.ended=false;this.muted=true;this.audio=null;this.feedbackTimer=0;this.steps=0;this.actions=[];this.accumulator=0;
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
   if(i%6===0){this.mesh(g,'sphere',[0,-.5,0],[9,4.5,8],'dark');}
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
  this.warnings=[];for(let i=0;i<3;i++){let m=new T.MeshBasicMaterial({color:0xd66b4f,transparent:true,opacity:.22,depthWrite:false});let w=new T.Mesh(new T.PlaneGeometry(2.6,23),m);w.rotation.x=-Math.PI/2;w.position.set((i-1)*2.8,.025,-11);w.visible=false;this.scene.add(w);this.warnings.push(w);}
  this.model.onFeedback=a=>this.feedback(a);this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(canvas.parentElement);this.resize();
  this.renderer.setAnimationLoop(ms=>this.frame(ms));
 }
 mesh(parent,type,pos,scale,material,shadow=true){let geo=type==='box'?this.box:type==='cone'?this.cone:this.sphere;const m=new T.Mesh(geo,typeof material==='string'?this.materials[material]:material);m.position.set(...pos);m.scale.set(...scale);m.castShadow=shadow;m.receiveShadow=shadow;(parent||this.scene).add(m);return m;}
 makeRabbit(){let r=new T.Group();this.rBody=this.mesh(r,'sphere',[0,.68,0],[.48,.53,.7],'cream');this.mesh(r,'sphere',[0,1.18,-.52],[.43,.43,.4],'cream');this.ears=[];for(let s of [-1,1]){const ear=new T.Group();ear.position.set(s*.22,1.87,-.5);this.mesh(ear,'sphere',[0,0,0],[.12,.56,.13],'cream');this.mesh(ear,'sphere',[0,0,.11],[.055,.42,.025],'pink');this.ears.push(ear);r.add(ear);this.mesh(r,'sphere',[s*.36,1.28,-.7],[.055,.07,.035],'ink');}this.mesh(r,'sphere',[0,1.1,-.91],[.075,.05,.045],'pink');this.mesh(r,'sphere',[0,.72,.7],[.25,.25,.25],'white');this.feet=[];for(let i=0;i<4;i++)this.feet.push(this.mesh(r,'sphere',[i%2?-.36:.36,.18,i<2?.38:-.4],[.18,.16,.3],'cream'));return r;}
 animal(kind,side){let g=new T.Group(),f=kind===K.Fox,fur=f?'fox':'wolf';let a=new T.Group();g.add(a);a.scale.setScalar(f?1:1.32);this.mesh(a,'sphere',[0,.82,0],[.5,.55,.95],fur);this.mesh(a,'sphere',[0,1.3,.8],[.45,.43,.48],fur);this.mesh(a,'sphere',[0,1.07,1.28],[.3,.21,.32],'cream');this.mesh(a,'sphere',[0,1.13,1.58],[.1,.08,.08],'ink');for(let s of [-1,1]){this.mesh(a,'cone',[s*.3,1.86,.7],[.18,.6,.19],fur);this.mesh(a,'sphere',[s*.32,1.4,1.17],[.06,.07,.05],'ink');for(let z of [-.6,.6]){const leg=this.mesh(a,'box',[s*.36,.35,z],[.24,.7,.28],fur);leg.name='leg';leg.userData.phase=s+z*3;}}let tail=this.mesh(a,'sphere',[.17,1,-1.16],[.25,.25,.65],fur);tail.rotation.y=.3;
  if(f){this.mesh(a,'box',[side*.78,1.55,.72],[.7,.28,.3],'cream');this.mesh(a,'sphere',[side*1.03,1.55,.86],[.21,.2,.22],'cream');}
  return g;
 }
 ring(parent,color,radius=1.1){let m=new T.Mesh(new T.RingGeometry(radius*.8,radius,32),new T.MeshBasicMaterial({color,side:T.DoubleSide,transparent:true,opacity:.85,depthWrite:false}));m.rotation.x=-Math.PI/2;m.position.y=.05;parent.add(m);return m;}
 makeEnemy(e){let g=new T.Group();
  if(e.kind===K.Mouse){this.mesh(g,'sphere',[0,.28,0],[.32,.25,.45],'brown');this.mesh(g,'sphere',[0,.39,.32],[.25,.24,.25],'brown');for(let s of [-1,1]){this.mesh(g,'sphere',[s*.21,.65,.3],[.12,.14,.05],'pink');this.mesh(g,'sphere',[s*.17,.45,.54],[.04,.04,.04],'ink');}this.mesh(g,'box',[0,.12,-.65],[.06,.06,.7],'pink');this.ring(g,0xf7d684,.7);}
  else if(e.kind===K.Hawk){this.mesh(g,'sphere',[0,1.25,0],[.3,.3,.6],'brown');for(let s of [-1,1]){const wing=this.mesh(g,'box',[s*.7,1.3,0],[1.25,.1,.62],'brown');wing.name='wing';}this.mesh(g,'cone',[0,1.2,.7],[.12,.4,.12],'gold').rotation.x=Math.PI/2;}
  else if(e.kind===K.Arrow){this.mesh(g,'box',[0,1.15,0],[.07,.07,2.4],'brown');this.mesh(g,'cone',[0,1.15,1.2],[.16,.45,.16],'stone').rotation.x=Math.PI/2;this.mesh(g,'box',[0,1.15,-1.1],[.35,.1,.4],'cream');}
  else if(e.kind===K.Human){this.mesh(g,'sphere',[0,2.1,0],[.3,.32,.3],'cream');this.mesh(g,'cone',[0,2.4,0],[.43,.35,.4],'dark');this.mesh(g,'box',[0,1.35,0],[.8,1,.5],'dark');for(let s of [-1,1]){this.mesh(g,'box',[s*.23,.44,0],[.27,.87,.3],'brown');this.mesh(g,'box',[s*.52,1.5,.2],[.25,.27,.8],'cream');}let bow=new T.Mesh(new T.TorusGeometry(.65,.045,5,16,Math.PI),this.materials.gold);bow.rotation.z=-Math.PI/2;bow.rotation.y=Math.PI/2;bow.position.set(.7,1.5,.5);g.add(bow);this.mesh(g,'box',[.7,1.5,.5],[.025,1.3,.025],'cream');}
  else{g=this.animal(e.kind,e.side);if(e.kind===K.WolfWeak){this.ring(g,0xf4cb72,1.8);this.mesh(g,'sphere',[0,2.8,0],[.18,.25,.18],'gold');}}
  this.scene.add(g);return g;
 }
 start(seed){this.steps=0;this.actions=[];this.accumulator=0;this.model.reset(seed);this.model.start();this.started=true;this.ended=false;this.clearItems();this.unlockAudio();}
 clearItems(){for(let g of this.items.values())this.removeObject(g);this.items.clear();}
 removeObject(g){this.scene.remove(g);g.traverse(o=>{if(o.isMesh&&o.geometry!==this.box&&o.geometry!==this.sphere&&o.geometry!==this.cone)o.geometry.dispose();if(o.isMesh&&!Object.values(this.materials).includes(o.material))o.material.dispose();});}
 action(a){if(!this.model.running)return;this.actions.push([this.steps,a]);this.unlockAudio();if(a==='left')this.model.move(-1);if(a==='right')this.model.move(1);if(a==='jump')this.model.jump();if(a==='slide')this.model.slide();}
 pause(){if(this.model.running){this.model.running=false;this.callbacks.onPause?.();}}
 resume(){if(this.started&&!this.model.gameOver){this.last=0;this.model.start();}}
 unlockAudio(){if(this.muted)return;try{this.audio??=new(window.AudioContext||window.webkitAudioContext)();this.audio.resume();}catch{}}
 feedback(a){if(!this.muted&&this.audio){let osc=this.audio.createOscillator(),gain=this.audio.createGain(),t=this.audio.currentTime;osc.type=a==='hit'?'sawtooth':'sine';osc.frequency.setValueAtTime(({stomp:700,wolf:300,hit:110,jump:400,slide:220,move:260})[a]||300,t);osc.frequency.exponentialRampToValueAtTime(a==='hit'?60:1000,t+.14);gain.gain.setValueAtTime(.035,t);gain.gain.exponentialRampToValueAtTime(.001,t+.18);osc.connect(gain);gain.connect(this.audio.destination);osc.start(t);osc.stop(t+.19);}
  if(a==='hit')this.hitUntil=this.time+.35;
  if(a==='stomp'||a==='wolf'){this.burst((this.model.lane-1)*2.8,a==='wolf'&&this.model.message==='Wolf down!'?25:10);}
  this.callbacks.onFeedback?.(a,this.model);
 }
 burst(x,count){for(let i=0;i<count;i++){let p=this.mesh(null,'sphere',[x,.5,0],[.06,.06,.06],'gold',false);p.userData={life:.65,v:new T.Vector3((Math.random()-.5)*6,2+Math.random()*4,(Math.random()-.5)*6)};this.particles.push(p);}}
 resize(){let c=this.renderer.domElement,w=c.parentElement.clientWidth,h=c.parentElement.clientHeight;this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.fov=w<h?65:51;this.camera.position.z=w<h?12:10;this.camera.updateProjectionMatrix();this.camera.lookAt(0,.8,-15);}
 frame(ms){let realDt=this.last?Math.min((ms-this.last)/1000,.5):0,dt=Math.min(realDt,.05);this.last=ms;this.time+=dt;const m=this.model;if(m.running){this.accumulator+=realDt;while(this.accumulator>=1/60&&m.running){m.tick(1/60);this.steps++;this.accumulator-=1/60;}}else this.accumulator=0;let movement=m.running?m.speed:!this.started?1.4:0;
  this.rabbit.position.x=T.MathUtils.damp(this.rabbit.position.x,(m.lane-1)*2.8,19,dt);this.rabbit.position.y=m.jumpHeight+(m.running&&!m.isSliding?Math.abs(Math.sin(this.time*14))*.06:0);this.rabbit.scale.set(1,m.isSliding?.35:1,m.isSliding?1.3:1);this.rabbit.rotation.set(m.jumpRemaining>0?.18:0,0,Math.sin(this.time*7)*(m.running?.035:.01));this.rabbit.visible=m.invulnerable>0?Math.floor(this.time*15)%2===0:true;
  this.ears.forEach((e,i)=>e.rotation.set(Math.sin(this.time*9+i)*.12,0,(i?1:-1)*.13));this.feet.forEach((f,i)=>f.rotation.x=m.running?Math.sin(this.time*16+i*Math.PI)*.55:0);
  for(let d of this.decor){d.position.z+=movement*dt;if(d.position.z>18)d.position.z-=140;}for(let b of this.grass)b.rotation.z=Math.sin(this.time*2+b.userData.owner.position.z)*.15;for(let c of this.clouds){c.position.x+=dt*.4;if(c.position.x>85)c.position.x-=170;}
  this.warnings.forEach(w=>w.visible=false);const alive=new Set();let nearest=null;
  for(let e of m.enemies){if(e.resolved)continue;alive.add(e.id);let g=this.items.get(e.id);if(!g){g=this.makeEnemy(e);this.items.set(e.id,g);}g.position.set((e.lane-1)*2.8,0,-e.z);
   if(e.kind===K.Hawk)for(let w of g.children)if(w.name==='wing')w.rotation.z=Math.sin(this.time*13)*.2*Math.sign(w.position.x);
   if(e.kind.startsWith('Wolf')){g.rotation.x=Math.sin(this.time*8)*.025;if(e.kind===K.WolfSlide)g.position.y=.4+Math.abs(Math.sin(this.time*5))*.3;}
   if(e.kind===K.Mouse)g.rotation.y=Math.sin(this.time*6)*.07;g.traverse(part=>{if(part.name==='leg')part.rotation.x=Math.sin(this.time*10+part.userData.phase)*.25;});
   if(e.z<38&&e.z>1){if(!nearest||e.z<nearest.z)nearest=e;if(e.kind===K.Fox){this.warnings[e.lane].visible=true;this.warnings[e.lane+e.side].visible=true;}else if(e.kind===K.WolfJump||e.kind===K.WolfSlide)this.warnings.forEach(w=>w.visible=true);else if(e.kind!==K.Mouse&&e.kind!==K.WolfWeak)this.warnings[e.lane].visible=true;}
  }
  for(let [id,g]of this.items)if(!alive.has(id)){this.removeObject(g);this.items.delete(id);}
  for(let i=this.particles.length-1;i>=0;i--){let p=this.particles[i];p.userData.life-=dt;p.position.addScaledVector(p.userData.v,dt);p.userData.v.y-=dt*10;p.scale.setScalar(Math.max(0,p.userData.life)*.13);if(p.userData.life<=0){this.scene.remove(p);this.particles.splice(i,1);}}
  this.scene.updateMatrixWorld(true);this.grass.forEach((blade,i)=>{blade.updateMatrix();this.grassMatrix.multiplyMatrices(blade.userData.owner.matrixWorld,blade.matrix);this.grassBatch.setMatrixAt(i,this.grassMatrix);});this.grassBatch.instanceMatrix.needsUpdate=true;
  this.camera.position.x=this.time<this.hitUntil?Math.sin(this.time*65)*.07:0;this.renderer.render(this.scene,this.camera);this.callbacks.onUpdate?.(m,nearest);
  if(m.gameOver&&!this.ended){this.ended=true;this.callbacks.onFinish?.({distance:Math.floor(m.distance),mice:m.mice,wolves:m.wolves,elapsed:m.elapsed,frames:this.steps,actions:this.actions});}
 }
}
