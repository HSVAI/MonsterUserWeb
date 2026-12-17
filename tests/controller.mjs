// A player using only public encounter/telegraph state, shared by replay and endurance checks.
export function controls(m){
 const out=[],b=m.boss;let target=m.lane,pose=null;
 const e=m.enemies.filter(e=>!e.resolved).sort((a,b)=>a.z-b.z)[0];
 if(b){
  if(['arrive','supply'].includes(b.phase)){if(e?.kind==='Mouse'){target=e.lane;if(e.z/m.speed<.42&&m.jumpRemaining<=0)pose='jump';}}
  else if(['sideTell','sideAttack'].includes(b.phase)){target=1;if((b.phase==='sideAttack'||b.phaseTime>b.phaseDuration-.65)&&m.slideRemaining<=0)pose='slide';}
  else if(['rearTell','rearAttack'].includes(b.phase))target=Array.isArray(b.attackLanes)?[0,1,2].find(l=>!b.attackLanes.includes(l)):b.attackLane===0?2:0;
  else if(b.phase==='stagger'){target=1;if(b.vulnerable&&m.charge===100&&m.jumpRemaining<=0)pose='jump';}
 }else if(e){
  // Simultaneous arrivals (pairs after 3 wolves): choose a lane covered by
  // no threatening enemy in the arrival group, then jump/slide only for a
  // threat actually in that lane. Falls back to the single-enemy logic when
  // the group covers every lane (legacy full-width waves).
  const live=m.enemies.filter(x=>!x.resolved);
  const tOf=x=>x.z/m.speed,t0=Math.min(...live.map(tOf));
  const group=live.filter(x=>tOf(x)<=t0+.35);
  const covered=new Set();
  for(const x of group){
   if(x.kind==='Fox'){covered.add(x.lane);covered.add(x.lane+x.side);}
   else if(x.kind==='Hawk'){(x.lanes||[x.lane,x.lane+1]).forEach(l=>covered.add(l));}
   else if(['Human','Arrow','WolfLane'].includes(x.kind))covered.add(x.lane);
  }
  const safe=[0,1,2].filter(l=>!covered.has(l));
  const t=e.z/m.speed;
  if(safe.length&&t<1.1){
   // Prefer a safe lane without a mouse (touching one now hurts unless
   // jumping); fall back to the mouse lane and jump when it is the only one.
   const mouseLanes=new Set(group.filter(x=>x.kind==='Mouse').map(x=>x.lane));
   const pool=safe.filter(l=>!mouseLanes.has(l));
   target=(pool.length?pool:safe).reduce((a,b2)=>Math.abs(b2-m.lane)<Math.abs(a-m.lane)?b2:a);
   const inLane=group.filter(x=>x.lane===target||(x.kind==='Hawk'&&x.lanes?.includes(target)));
   if(t0<.42&&inLane.some(x=>['Mouse','WolfWeak','WolfJump'].includes(x.kind))&&m.jumpRemaining<=0)pose='jump';
   else if(t0<.42&&inLane.some(x=>['Hawk','Human','Arrow','WolfSlide'].includes(x.kind))&&m.slideRemaining<=0)pose='slide';
  }else{
   if(t<1.1){if(['Mouse','WolfWeak'].includes(e.kind))target=e.lane;else if(e.kind==='Fox')target=[0,1,2].find(l=>l!==e.lane&&l!==e.lane+e.side);else if(e.kind==='WolfLane'&&target===e.lane)target=e.lane===2?1:2;}
   if(t<.42&&['Mouse','WolfWeak','WolfJump'].includes(e.kind)&&m.jumpRemaining<=0)pose='jump';
   if(t<.42&&['Hawk','Human','Arrow','WolfSlide'].includes(e.kind)&&m.slideRemaining<=0)pose='slide';
  }
 }
 if(target<m.lane)out.push('left');if(target>m.lane)out.push('right');if(pose)out.push(pose);return out;
}
export function apply(m,action){if(action==='left')m.move(-1);else if(action==='right')m.move(1);else m[action]();}
