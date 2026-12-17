import * as T from './vendor/three.module.js';
import {animateBoss} from './enemy-rigs-boss7.js?v=boss7';

export function cameraTarget(aspect,boss){
 const portrait=aspect<1,fov=boss?(portrait?76:59):(portrait?65:51);
 return{fov,z:boss?Math.max(portrait?17.5:14,8.2/(Math.tan(fov*Math.PI/360)*aspect)+3.8):(portrait?12:10),y:boss?8.5:6.7,aimY:boss?1:.8,aimZ:boss?-7:-15};
}

export function createBossStage(v){
 const root=new T.Group();v.scene.add(root);
 const clawMaterial=new T.MeshBasicMaterial({color:0xffb273,transparent:true,opacity:.7,depthWrite:false});
 const claws=new T.Group();root.add(claws);
 // Low at the outer lanes, overhead in the middle: the readable opening is a central slide.
 for(let i=0;i<3;i++){
  const points=[[-4.4,.2,0],[-2.8,.3,0],[0,1.15,0],[2.8,.3,0],[4.4,.2,0]].map(([x,y,z])=>new T.Vector3(x,y+i*1.05,z+i*.14));
  claws.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),28,.035,3,false),clawMaterial));
 }
 const rear=new T.Group();root.add(rear);const arrowGeometry=new T.ConeGeometry(.21,.65,3),arrowMaterial=new T.MeshBasicMaterial({color:0xff6950,transparent:true,opacity:.9});
 // Three arrows per hit lane: the rear charge covers two lanes.
 for(let i=0;i<6;i++)rear.add(new T.Mesh(arrowGeometry,arrowMaterial));
 const target=v.ring(root,0xffd67d,1.15);const opening=new T.Mesh(new T.ConeGeometry(.22,.5,6),new T.MeshBasicMaterial({color:0xffd67d}));root.add(opening);
 claws.visible=rear.visible=target.visible=opening.visible=false;
 return{root,claws,clawMaterial,rear,target,opening,actor:null,id:null,phaseKey:''};
}

export function updateBossStage(v,b,dt){
 const s=v.bossStage;
 if(b){
  if(!s.actor||s.id!==b.id){if(s.actor)v.removeObject(s.actor);s.actor=v.makeEnemy({kind:'WolfBoss',side:b.side,id:b.id});s.id=b.id;}
  animateBoss(v,s.actor,b,v.time);
  const cue=b.id+':'+b.cycle+':'+b.phase;
  if(v.model.running&&s.phaseKey!==cue){s.phaseKey=cue;if(['arrive','sideTell','rearTell'].includes(b.phase))v.callbacks.onSound?.('growl');if(b.phase==='sideAttack')v.callbacks.onSound?.('fox');}
 }else if(s.actor){v.removeObject(s.actor);s.actor=null;s.id=null;s.phaseKey='';}
 const aids=v.model.wolves<3;
 const side=aids&&!!b&&['sideTell','sideAttack'].includes(b.phase),rear=aids&&!!b&&['rearTell','rearAttack'].includes(b.phase);
 s.claws.visible=side;s.rear.visible=rear;s.target.visible=!!b?.vulnerable;s.opening.visible=!!b?.vulnerable;
 if(side){s.clawMaterial.opacity=b.phase==='sideTell'?.1+Math.sin(v.time*7)**2*.12:.85;s.claws.position.z=b.phase==='sideAttack'?Math.sin(b.phaseTime/b.phaseDuration*Math.PI)*.6:0;for(const lane of [0,2]){v.warnings[lane].visible=true;v.warnings[lane].material.opacity=.36;}}
 if(rear){
  const hitLanes=Array.isArray(b.attackLanes)&&b.attackLanes.length?b.attackLanes:[b.attackLane];
  for(const lane of hitLanes){v.warnings[lane].visible=true;v.warnings[lane].material.opacity=.44;v.warnings[lane].material.color.setHex(0xe14c3a);}
  const from=new T.Vector3(b.side*6.3,.13,3.8);
  s.rear.children.forEach((arrow,i)=>{
   const lane=hitLanes[Math.floor(i/3)]??hitLanes[0],to=new T.Vector3((lane-1)*2.8,.13,0),dir=to.clone().sub(from).normalize();
   arrow.position.lerpVectors(from,to,((i%3)+1)/4);arrow.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir);
  });
 }
 if(b?.vulnerable){s.target.position.set(0,.065,-.3);s.target.scale.setScalar(1+Math.sin(v.time*6)*.08);s.opening.position.set(0,3.8+Math.sin(v.time*6)*.12,-.1);}
 const target=cameraTarget(v.camera.aspect,!!b);
 v.camera.position.z=T.MathUtils.damp(v.camera.position.z,target.z,6,dt);v.camera.position.y=T.MathUtils.damp(v.camera.position.y,target.y,6,dt);
 if(Math.abs(v.camera.fov-target.fov)>.01){v.camera.fov=T.MathUtils.damp(v.camera.fov,target.fov,6,dt);v.camera.updateProjectionMatrix();}
 v.cameraAimY=T.MathUtils.damp(v.cameraAimY??.8,target.aimY,6,dt);v.cameraAimZ=T.MathUtils.damp(v.cameraAimZ??-15,target.aimZ,6,dt);
 v.camera.lookAt(0,v.cameraAimY,v.cameraAimZ);
}
