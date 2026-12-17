// A player using only public encounter/telegraph state, shared by replay and endurance checks.
export function controls(m){
 const out=[],b=m.boss;let target=m.lane,pose=null;
 const e=m.enemies.filter(e=>!e.resolved).sort((a,b)=>a.z-b.z)[0];
 if(b){
  if(['arrive','supply'].includes(b.phase)){if(e?.kind==='Mouse'){target=e.lane;if(e.z/m.speed<.42&&m.jumpRemaining<=0)pose='jump';}}
  else if(['sideTell','sideAttack'].includes(b.phase)){target=1;if((b.phase==='sideAttack'||b.phaseTime>b.phaseDuration-.65)&&m.slideRemaining<=0)pose='slide';}
  else if(['rearTell','rearAttack'].includes(b.phase))target=Array.isArray(b.attackLanes)?[0,1,2].find(l=>!b.attackLanes.includes(l)):b.attackLane===0?2:0;
  else if(b.phase==='stagger'){target=1;if(b.vulnerable&&m.charge===100&&m.jumpRemaining<=0)pose='jump';}
 }else if(e){const t=e.z/m.speed;if(t<1.1){if(['Mouse','WolfWeak'].includes(e.kind))target=e.lane;else if(e.kind==='Fox')target=[0,1,2].find(l=>l!==e.lane&&l!==e.lane+e.side);else if(e.kind==='WolfLane'&&target===e.lane)target=e.lane===2?1:2;}
  if(t<.42&&['Mouse','WolfWeak','WolfJump'].includes(e.kind)&&m.jumpRemaining<=0)pose='jump';
  if(t<.42&&['Hawk','Human','Arrow','WolfSlide'].includes(e.kind)&&m.slideRemaining<=0)pose='slide';
 }
 if(target<m.lane)out.push('left');if(target>m.lane)out.push('right');if(pose)out.push(pose);return out;
}
export function apply(m,action){if(action==='left')m.move(-1);else if(action==='right')m.move(1);else m[action]();}
