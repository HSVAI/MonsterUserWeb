import * as T from './vendor/three.module.js';
import {RunnerModel,EnemyKind as K} from './runner-model-boss7.js?v=boss7';
import {createEnemy,animateEnemy} from './enemy-rigs-boss7.js?v=boss7';
import {createGameMaterials} from './game-materials.js?v=terrain1';
import {createBossStage,updateBossStage,cameraTarget} from './boss-view-boss7.js?v=boss7';
export class GameView {
 constructor(canvas,callbacks={}){
  this.visible=true;this.lastDust=0;this.lastStep=0;this.lastCharge=0;this.model=new RunnerModel();this.callbacks=callbacks;this.items=new Map();this.decor=[];this.clouds=[];this.grass=[];this.particles=[];this.time=0;this.last=0;this.started=false;this.ended=false;this.muted=true;this.audio=null;this.feedbackTimer=0;this.steps=0;this.actions=[];this.accumulator=0;
  this.sphere=new T.SphereGeometry(1,18,12);this.box=new T.BoxGeometry(1,1,1);this.cone=new T.ConeGeometry(1,1,8);this.capsule=new T.CapsuleGeometry(.5,1,4,8);
  this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=T.PCFShadowMap;this.renderer.outputColorSpace=T.SRGBColorSpace;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=.95;
  const gl=this.renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info');this.software=info&&/SwiftShader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));if(this.software){this.renderer.setPixelRatio(.7);this.renderer.shadowMap.enabled=false;}
  this.materials=createGameMaterials(this.renderer);
  this.materials.ground.color.setHex(0x8cbb73);this.materials.dark.color.setHex(0x365c36);this.materials.grass.color.setHex(0x567e42);
  this.ready=Promise.all([this.materials.ground.userData.readyPromise,this.materials.trail.userData.readyPromise]);
  this.materials.cloth.color.setHex(0x1c3049);this.materials.cloth.side=T.DoubleSide;
  this.materials.scarf=new T.MeshStandardMaterial({color:0x8b2937,roughness:.86,normalMap:this.materials.cloth.normalMap,normalScale:new T.Vector2(.08,.08)});
  this.materials.skin=new T.MeshStandardMaterial({color:0xc69d7b,roughness:.85});
  this.scene=new T.Scene();this.scene.fog=new T.Fog(0x92a9b1,48,140);
  this.scene.background=new T.Color(0x92a9b1);
  const skyGeo=new T.SphereGeometry(160,24,16),skyPositions=skyGeo.attributes.position,skyColors=[],zenith=new T.Color(0x28689f);for(let i=0;i<skyPositions.count;i++){const blend=T.MathUtils.smoothstep(skyPositions.getY(i),0,55),c=this.scene.fog.color.clone().lerp(zenith,blend);skyColors.push(c.r,c.g,c.b);}skyGeo.setAttribute('color',new T.Float32BufferAttribute(skyColors,3));const sky=new T.Mesh(skyGeo,new T.MeshBasicMaterial({vertexColors:true,side:T.BackSide,depthWrite:false,fog:false}));sky.renderOrder=-1;this.scene.add(sky);this.sky=sky;
  this.camera=new T.PerspectiveCamera(51,16/9,.1,180);this.camera.position.set(0,6.7,10);this.camera.lookAt(0,.8,-15);
  this.hemi=new T.HemisphereLight(0xc9e1fa,0x40583b,1.35);this.scene.add(this.hemi);let sun=new T.DirectionalLight(0xffdda8,2.8);sun.position.set(-18,28,8);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-20,right:20,top:32,bottom:-14,near:1,far:100});sun.shadow.bias=-.00035;sun.shadow.normalBias=.035;sun.shadow.radius=2;this.scene.add(sun);this.keyLight=sun;const rim=new T.DirectionalLight(0x97bde5,.4);rim.position.set(12,8,-35);this.scene.add(rim);this.rimLight=rim;
  // Sun and moon discs plus stars for the distance-based day/night cycle.
  this.sunDisc=new T.Mesh(new T.CircleGeometry(4,24),new T.MeshBasicMaterial({color:0xffdf9e,fog:false,transparent:true,depthWrite:false}));this.sunDisc.renderOrder=-1;this.scene.add(this.sunDisc);
  this.moonDisc=new T.Mesh(new T.CircleGeometry(2.6,24),new T.MeshBasicMaterial({color:0xe8eef7,fog:false,transparent:true,opacity:0,depthWrite:false}));this.moonDisc.renderOrder=-1;this.scene.add(this.moonDisc);
  const starPos=[];for(let i=0;i<260;i++)starPos.push(-145+Math.random()*290,18+Math.random()*115,-138);
  const starGeo=new T.BufferGeometry();starGeo.setAttribute('position',new T.Float32BufferAttribute(starPos,3));
  this.starMat=new T.PointsMaterial({color:0xffffff,size:1.6,sizeAttenuation:false,transparent:true,opacity:0,fog:false,depthWrite:false});
  this.stars=new T.Points(starGeo,this.starMat);this.stars.frustumCulled=false;this.stars.renderOrder=-1;this.scene.add(this.stars);
  this.dayNight={daylight:1,night:0,phase:0};
  for(const [width,length,height,material] of [[220,220,-.035,this.materials.ground],[8.4,125,-.015,this.materials.trail]]){const ground=new T.Mesh(new T.PlaneGeometry(width,length),material);ground.rotation.x=-Math.PI/2;ground.position.set(0,height,-45);ground.receiveShadow=true;this.scene.add(ground);}
  for(let s of [-1,1])this.mesh(null,'box',[s*1.4,.012,-45],[.035,.012,125],'lane',false);
  for(let i=0;i<64;i++){const g=new T.Group();const side=i%2?-1:1;g.position.set(side*(6+Math.random()*30),0,12-Math.random()*130);this.scene.add(g);this.decor.push(g);
   if(i%6===0){g.position.x=side*(20+Math.random()*20);this.mesh(g,'sphere',[0,-.5,0],[9,4.5,8],'dark');}
   else if(i%3===0){this.mesh(g,'capsule',[0,1.6,0],[.5,1.6,.6],'bark');this.mesh(g,'sphere',[0,3.9,0],[2.2,2.5,1.8],'dark');this.mesh(g,'sphere',[1,4.4,.1],[1.5,1.8,1.5],'grass');}
   else if(i%4===1){const r=this.mesh(g,'sphere',[0,.25,0],[1,.7,.9],'stone');r.rotation.z=.25;}
   else{for(let j=0;j<6;j++){let b=this.mesh(g,'cone',[(j%3)*.3,.35,Math.floor(j/3)*.3],[.07,.7,.08],'dark');this.grass.push(b);}this.mesh(g,'sphere',[.2,.78,.2],[.1,.1,.1],i%2?'gold':'pink');}
  }
  for(let i=0;i<12;i++){const g=new T.Group();g.position.set(-65+Math.random()*130,17+Math.random()*10,-40-Math.random()*60);for(let j=0;j<3;j++)this.mesh(g,'sphere',[j*2.3,0,0],[4,1+j*.2,2],'cloud',false);this.scene.add(g);this.clouds.push(g);}
  // Visible grass close to both trail edges adds parallax without hiding threats.
  for(let i=0;i<110;i++){const g=new T.Group();g.position.set((i%2?1:-1)*(4.7+Math.random()*2),0,10-Math.random()*110);this.scene.add(g);this.decor.push(g);for(let j=0;j<3;j++){let b=this.mesh(g,'cone',[j*.15,.2,0],[.045,.4+Math.random()*.3,.05],'dark',false);this.grass.push(b);}}
  // Render all windblown grass in one draw call.
  const bladeGeo=new T.PlaneGeometry(2,1,1,3),bladePositions=bladeGeo.attributes.position;for(let i=0;i<bladePositions.count;i++){const t=bladePositions.getY(i)+.5;bladePositions.setX(i,bladePositions.getX(i)*(1-t*.94));bladePositions.setZ(i,t*t*.35);}bladeGeo.computeVertexNormals();this.materials.blade=this.materials.grass.clone();this.materials.blade.side=T.DoubleSide;
  this.grassBatch=new T.InstancedMesh(bladeGeo,this.materials.blade,this.grass.length);this.grassBatch.frustumCulled=false;this.scene.add(this.grassBatch);for(const blade of this.grass){blade.userData.owner=blade.parent;blade.parent.remove(blade);}this.grassMatrix=new T.Matrix4();
  this.rabbit=this.makeRabbit();this.scene.add(this.rabbit);
  this.contactShadow=new T.Mesh(new T.PlaneGeometry(1.8,2.1),this.materials.contact);this.contactShadow.rotation.x=-Math.PI/2;this.contactShadow.position.y=.008;this.scene.add(this.contactShadow);
  this.powerRing=this.ring(this.rabbit,0xf5c862,.8);this.powerRing.visible=false;
  this.warnings=[];for(let i=0;i<3;i++){let m=new T.MeshBasicMaterial({color:0xd66b4f,transparent:true,opacity:.22,depthWrite:false});let w=new T.Mesh(new T.PlaneGeometry(2.6,23),m);w.rotation.x=-Math.PI/2;w.position.set((i-1)*2.8,.025,-11);w.visible=false;this.scene.add(w);this.warnings.push(w);}
  this.bossStage=createBossStage(this);
  this.model.onFeedback=a=>this.feedback(a);this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(canvas.parentElement);this.resize();
  this.renderer.setAnimationLoop(ms=>this.frame(ms));
 }
 mesh(parent,type,pos,scale,material,shadow=true){let geo=type==='box'?this.box:type==='cone'?this.cone:type==='capsule'?this.capsule:this.sphere;const m=new T.Mesh(geo,typeof material==='string'?this.materials[material]:material);m.position.set(...pos);m.scale.set(...scale);m.castShadow=shadow;m.receiveShadow=shadow;(parent||this.scene).add(m);return m;}
 makeRabbit(){
  let r=new T.Group();this.rBody=this.mesh(r,'sphere',[0,.68,0],[.48,.53,.7],'cream');this.mesh(r,'sphere',[0,1.18,-.52],[.43,.43,.4],'cream');
  this.ears=[];for(let s of [-1,1]){const ear=new T.Group();ear.position.set(s*.22,1.87,-.5);this.mesh(ear,'sphere',[0,0,0],[.12,.56,.13],'cream');this.mesh(ear,'sphere',[0,0,.11],[.055,.42,.025],'pink');this.ears.push(ear);r.add(ear);this.mesh(r,'sphere',[s*.36,1.28,-.7],[.055,.07,.035],'ink');}
  this.mesh(r,'sphere',[0,1.1,-.91],[.075,.05,.045],'pink');this.mesh(r,'sphere',[0,.72,.7],[.25,.25,.25],'white');
  const capeGeo=new T.PlaneGeometry(.72,.64,6,6),p=capeGeo.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,.12*(1-(p.getX(i)/.36)**2));capeGeo.computeVertexNormals();this.cape=new T.Mesh(capeGeo,this.materials.cloth);this.cape.position.set(0,.9,.6);this.cape.castShadow=true;r.add(this.cape);this.mesh(r,'sphere',[0,1.17,.68],[.055,.055,.025],'gold');
  this.mesh(r,'sphere',[0,1.1,-.32],[.42,.12,.37],'scarf');this.scarfEnd=this.mesh(r,'box',[.42,1.04,.02],[.55,.11,.035],'scarf');this.scarfEnd.rotation.z=-.22;
  this.feet=[];for(let i=0;i<4;i++)this.feet.push(this.mesh(r,'sphere',[i%2?-.36:.36,.18,i<2?.38:-.4],[.18,.16,.3],'cream'));return r;
 }
 ring(parent,color,radius=1.1){let m=new T.Mesh(new T.RingGeometry(radius*.8,radius,32),new T.MeshBasicMaterial({color,side:T.DoubleSide,transparent:true,opacity:.85,depthWrite:false}));m.rotation.x=-Math.PI/2;m.position.y=.05;parent.add(m);return m;}
 makeEnemy(e){const g=createEnemy(this,e);this.scene.add(g);return g;}
 start(seed){this.steps=0;this.actions=[];this.accumulator=0;this.model.reset(seed);this.model.start();this.started=true;this.ended=false;this.time=0;this.hitUntil=0;this.lastCharge=0;this.lastDust=0;this.lastStep=0;this.clearItems();this.resize();}
 clearItems(){for(let g of this.items.values())this.removeObject(g);this.items.clear();for(const p of this.particles)this.removeObject(p);this.particles=[];}
 removeObject(g){this.scene.remove(g);g.traverse(o=>{if(o.isMesh&&![this.box,this.sphere,this.cone,this.capsule].includes(o.geometry))o.geometry.dispose();if(o.isMesh&&!Object.values(this.materials).includes(o.material))o.material.dispose();});}
 action(a){if(!this.model.running)return;if((a==='left'&&this.model.lane===0)||(a==='right'&&this.model.lane===2))return;const prev=this.actions.at(-1);if(['jump','slide'].includes(a)&&prev?.[0]===this.steps&&prev[1]===a)return;this.actions.push([this.steps,a]);if(a==='left')this.model.move(-1);if(a==='right')this.model.move(1);if(a==='jump')this.model.jump();if(a==='slide')this.model.slide();}
 pause(){if(this.model.running){this.model.running=false;this.callbacks.onPause?.();}}
 resume(){if(this.started&&!this.model.gameOver){this.last=0;this.model.start();}}
 feedback(a){
  const m=this.model,x=(m.lane-1)*2.8;
  this.callbacks.onSound?.(a==='wolf-hit'?'power':a==='wolf'?(m.message==='Wolf down!'?'power':'dodge'):a);
  if(a==='hit'){this.hitUntil=m.elapsed+.5;this.burst(x,14,'pink');this.impactRing(x,0xbd6b54,1.2);}
  if(a==='stomp'){this.burst(x,16);this.impactRing(x,0xf5d189,.7);if(m.charge===100&&this.lastCharge<100)this.callbacks.onSound?.('ready');}
  if(a==='wolf'&&m.message==='Wolf down!'){this.hitUntil=m.elapsed+.24;this.burst(x,38);this.impactRing(x,0xffdf8e,1.5);this.impactRing(x,0xfff2ca,.7);for(let i=0;i<3;i++){const p=this.mesh(null,'box',[x,.8+i*.35,0],[2.5,.045,.08],'white',false);p.rotation.z=(i-1)*.55;p.userData={life:.3,ttl:.3,kind:'slash',v:new T.Vector3()};this.particles.push(p);}}
  if(a==='wolf-hit'){this.burst(x,24);this.impactRing(x,0xffdf8e,1.2);}
  if(a==='vulnerable'){this.callbacks.onSound?.('ready');this.burst(0,30,'gold');this.impactRing(0,0xffdf8e,1.7);this.impactRing(0,0xfff2ca,.9);for(let i=0;i<3;i++){const p=this.mesh(null,'box',[0,.8+i*.35,0],[2.6,.05,.09],'white',false);p.rotation.z=(i-1)*.55;p.userData={life:.45,ttl:.45,kind:'slash',v:new T.Vector3()};this.particles.push(p);}}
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
 visualDiagnostics(){return{effects:this.particles.length,dayNight:this.dayNight,render:{textures:this.renderer.info.memory.textures,calls:this.renderer.info.render.calls,triangles:this.renderer.info.render.triangles,software:!!this.software},materials:Object.fromEntries(['ground','trail'].map(k=>[k,{loaded:this.materials[k].userData.loaded,settled:this.materials[k].userData.settled,errors:this.materials[k].userData.textureErrors,normal:!!this.materials[k].normalMap}])),actors:[...this.items.values()].map(g=>({kind:g.name,x:g.position.x,y:g.position.y,z:g.position.z,visible:g.visible,rotation:[g.rotation.x,g.rotation.y,g.rotation.z],limbs:g.userData.rig.legs?.map(l=>l.rotation.x)||[],wings:g.userData.rig.wings?.map(w=>w.rotation.z)||[],paw:g.userData.rig.paw?.rotation.z,arm:g.userData.rig.arms?.[0].rotation.x}))};}
 resize(){let c=this.renderer.domElement,w=c.parentElement.clientWidth,h=c.parentElement.clientHeight;if(!w||!h)return;this.renderer.setSize(w,h,false);this.camera.aspect=w/h;const target=cameraTarget(w/h,!!this.model.boss);this.camera.fov=target.fov;this.camera.position.z=target.z;this.camera.position.y=target.y;this.cameraAimY=target.aimY;this.cameraAimZ=target.aimZ;this.camera.updateProjectionMatrix();this.camera.lookAt(0,target.aimY,target.aimZ);}
 updateDayNight(){
  // Visual-only cycle over metric distance (450m, one boss segment):
  // day, dusk, night, dawn. Metric distance holds during a boss fight,
  // so every boss starts at morning (phase 0) and the sky stays readable.
  // It never touches the deterministic model or score replay.
  const cycle=450,rawP=(((this.model.distance%cycle)+cycle)%cycle)/cycle;
  // After 5 wolves the whole cycle shifts so boss thresholds fall at night.
  const nightShift=this.model.wolves>=5?Math.min(1,Math.max(0,(this.model.distance-2250)/450))*.65:0;
  const p=(rawP+nightShift)%1;
  const seg=(a,b)=>{const u=Math.min(1,Math.max(0,(p-a)/(b-a)));return u*u*(3-2*u);};
  const daylight=Math.min(1,Math.max(0,1-seg(.34,.52)+seg(.84,.98))),night=1-daylight;
  const warm=Math.max(seg(.34,.46)*(1-seg(.46,.56)),seg(.8,.88)*(1-seg(.88,.98)));
  const dayT=Math.min(1,Math.max(0,(p-.02)/.48)),moonT=Math.min(1,Math.max(0,(p-.52)/.34));
  const fogC=new T.Color(0x92a9b1).lerp(new T.Color(0xc98d5f),warm*.75).lerp(new T.Color(0x33455c),night);
  this.scene.fog.color.copy(fogC);this.scene.background.copy(fogC);this.scene.fog.far=140-25*night;
  this.sky.material.color.setHex(0xffffff).lerp(new T.Color(0xffc98f),warm*.55).lerp(new T.Color(0x46586f),night);
  this.hemi.intensity=.62+.73*daylight;this.hemi.color.setHex(0xc9e1fa).lerp(new T.Color(0xffd2a0),warm*.4).lerp(new T.Color(0x8fa8c8),night);
  const sunPos=new T.Vector3(T.MathUtils.lerp(-70,70,dayT),6+Math.sin(dayT*Math.PI)*48,-30);
  const moonPos=new T.Vector3(T.MathUtils.lerp(-60,60,moonT),8+Math.sin(moonT*Math.PI)*40,-30);
  this.keyLight.position.lerpVectors(sunPos,moonPos,night);
  this.keyLight.color.setHex(0xffdda8).lerp(new T.Color(0xff9a4d),warm).lerp(new T.Color(0x9db8dd),night);
  this.keyLight.intensity=.35+2.45*daylight*daylight+.35*night;
  this.rimLight.intensity=.4+.35*night;
  this.sunDisc.position.set(T.MathUtils.lerp(-105,105,dayT),9+Math.sin(dayT*Math.PI)*20,-105);
  this.sunDisc.material.opacity=Math.min(1,daylight*1.6);this.sunDisc.lookAt(this.camera.position);
  this.moonDisc.position.set(T.MathUtils.lerp(-95,95,moonT),8+Math.sin(moonT*Math.PI)*18,-105);this.moonDisc.lookAt(this.camera.position);
  this.moonDisc.material.opacity=night*.95;
  this.starMat.opacity=night*.9;
  this.renderer.toneMappingExposure=.95*(.88+.12*daylight);
  this.dayNight={daylight:+daylight.toFixed(3),night:+night.toFixed(3),phase:+p.toFixed(3)};
 }
 frame(ms){
  if(!this.visible){this.last=ms;return;}
  const realDt=this.last?Math.min((ms-this.last)/1000,.12):0,dt=Math.min(realDt,.05);this.last=ms;
  const m=this.model,before=m.travelDistance;
  if(m.running){this.accumulator+=realDt;while(this.accumulator>=1/60&&m.running){m.tick(1/60);this.steps++;this.accumulator-=1/60;}}else this.accumulator=0;
  this.time=m.elapsed;const distance=m.travelDistance-before,animDt=m.running?dt:0;
  this.rabbit.position.x=T.MathUtils.damp(this.rabbit.position.x,(m.lane-1)*2.8,24,dt);
  this.rabbit.position.y=m.jumpHeight+(m.running&&!m.isSliding?Math.abs(Math.sin(this.time*14))*.055:0);
  this.contactShadow.position.x=this.rabbit.position.x;this.contactShadow.scale.setScalar(1-Math.min(.35,m.jumpHeight*.15));this.materials.contact.opacity=.34-Math.min(.17,m.jumpHeight*.07);
  for(const material of [this.materials.ground,this.materials.trail])for(const slot of ['map','normalMap','roughnessMap'])if(material[slot])material[slot].offset.y=(m.travelDistance/material.userData.scrollMeters)%1;
  this.rabbit.scale.set(1,m.isSliding?.30:1,m.isSliding?1.4:1);
  this.rabbit.rotation.set(m.jumpRemaining>0?.22:0,0,Math.sin(this.time*7)*(m.running?.025:0));
  this.scarfEnd.rotation.y=Math.sin(this.time*8)*.18;this.cape.rotation.x=Math.sin(this.time*7)*.035;
  this.rabbit.visible=m.invulnerable>0?Math.floor(this.time*15)%2===0:true;
  this.ears.forEach((e,i)=>e.rotation.set(m.isSliding?.8:Math.sin(this.time*9+i)*.12,0,(i?1:-1)*.13));
  this.feet.forEach((f,i)=>f.rotation.x=m.jumpRemaining>0?-.7:m.running?Math.sin(this.time*16+i*Math.PI)*.55:0);
  this.powerRing.visible=m.charge===100;this.powerRing.scale.setScalar(1+Math.sin(this.time*7)*.12);
  if(m.running&&!m.jumpRemaining&&this.time-this.lastDust>(m.isSliding?.065:.15)){this.dust(this.rabbit.position.x,m.isSliding);this.lastDust=this.time;}
  if(m.running&&!m.jumpRemaining&&!m.isSliding&&this.time-this.lastStep>.23){this.callbacks.onSound?.('step');this.lastStep=this.time;}
  for(const d of this.decor){d.position.z+=distance;if(d.position.z>18)d.position.z-=140;}
  for(const b of this.grass)b.rotation.z=Math.sin(this.time*2+b.userData.owner.position.z)*.15;
  for(const c of this.clouds){c.position.x+=animDt*.4;if(c.position.x>85)c.position.x-=170;}
  this.warnings.forEach(w=>{w.visible=false;w.material.opacity=.22;w.material.color.setHex(0xd66b4f);});const alive=new Set();let nearest=null;
  for(const e of m.enemies){
    alive.add(e.id);let g=this.items.get(e.id);if(!g){g=this.makeEnemy(e);this.items.set(e.id,g);}
    const lane=e.kind===K.Hawk?((e.lanes?.[0]??Math.min(1,e.lane))+.5):e.lane;g.position.set((lane-1)*2.8,0,-e.z);animateEnemy(this,g,e,this.time,animDt);
    if(!e.resolved&&e.z<38&&e.z>0){
      if(!nearest||e.z<nearest.z)nearest=e;
      if(m.wolves>=3){/* red lane markers retired after 3 wolves */}
      else if(e.kind===K.Fox){this.warnings[e.lane].visible=true;this.warnings[e.lane+e.side].visible=true;}
      else if(e.kind===K.Hawk)for(const l of e.lanes||[Math.min(1,e.lane),Math.min(1,e.lane)+1])this.warnings[l].visible=true;
      else if(e.kind===K.WolfJump||e.kind===K.WolfSlide)this.warnings.forEach(w=>w.visible=true);
      else if(e.kind!==K.Mouse&&e.kind!==K.WolfWeak)this.warnings[e.lane].visible=true;
    }
  }
  for(const [id,g]of this.items)if(!alive.has(id)){this.removeObject(g);this.items.delete(id);}
  updateBossStage(this,m.boss,dt);this.updateDayNight();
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
