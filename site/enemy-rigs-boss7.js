import * as T from './vendor/three.module.js';
const group = (parent,x=0,y=0,z=0) => {const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;};
function limb(v,parent,x,y,z,width,length,material){const p=group(parent,x,y,z);v.mesh(p,'capsule',[0,-length/2,0],[width,length/2,width*1.1],material);return p;}
function animal(v,e){
  const g=new T.Group(),a=group(g),fox=e.kind==='Fox',fur=fox?'fox':'wolf';a.scale.setScalar(fox?1:e.kind==='WolfBoss'?2.05:1.65);
  const body=v.mesh(a,'sphere',[0,.86,0],[.5,.54,.92],fur),head=group(a,0,1.28,.77);
  v.mesh(head,'sphere',[0,0,0],[.45,.43,.47],fur);v.mesh(head,'sphere',[0,-.19,.48],[.3,.21,.33],'cream');v.mesh(head,'sphere',[0,-.14,.8],[.10,.08,.08],'ink');
  const legs=[],paws={};let paw=null;
  for(const s of [-1,1]){
    v.mesh(head,'cone',[s*.31,.56,-.1],[.18,.58,.20],fur);v.mesh(head,'cone',[s*.31,.57,.025],[.09,.32,.035],'pink');v.mesh(head,'sphere',[s*.32,.12,.37],[.06,.07,.05],'ink');v.mesh(head,'sphere',[s*.32+.015,.145,.409],[.016,.016,.01],'white');
    for(const z of [-.57,.60]){const p=limb(v,a,s*.36,1.0,z,.24,.86,fur);p.userData.phase=s+z*4;legs.push(p);if(z>0){paws[s]=p;if(s===e.side)paw=p;if(e.kind==='WolfBoss'){const tip=group(p,0,-.86,.05);for(const cx of [-.14,0,.14]){const claw=v.mesh(tip,'cone',[cx,-.10,0],[.05,.26,.05],fur);claw.rotation.x=Math.PI;claw.rotation.z=-cx*1.8;}}}}
  }
  const tail=group(a,.1,1,-.86);v.mesh(tail,'sphere',[0,0,-.4],[.25,.25,.65],fur);
  if(fox){v.mesh(tail,'sphere',[0,0,-.85],[.19,.19,.28],'cream');v.mesh(a,'sphere',[0,.85,.69],[.34,.4,.12],'cream');}
  else{for(const s of [-1,1]){const brow=v.mesh(head,'sphere',[s*.31,.24,.29],[.19,.06,.13],fur);brow.rotation.z=-s*.2;}v.mesh(a,'sphere',[0,1.02,.35],[.58,.62,.47],fur);}
  g.userData.rig={body,head,legs,tail,paw,paws,animal:a};
  if(e.kind==='WolfBoss'){v.mesh(head,'box',[0,-.25,.72],[.35,.035,.08],'ink');for(const s of [-1,1])v.mesh(head,'cone',[s*.19,-.34,.69],[.055,.25,.065],'cream').rotation.z=Math.PI;const scar=v.mesh(head,'box',[-.32,.15,.42],[.035,.23,.025],'scarf');scar.rotation.z=-.45;const stars=group(head,0,.78,.1);for(let i=0;i<3;i++){const a=i/3*Math.PI*2;v.mesh(stars,'sphere',[Math.cos(a)*.45,.08,Math.sin(a)*.45],[.09,.09,.09],'gold');}stars.visible=false;g.userData.rig.stars=stars;}
  if(fox){const swipe=group(g),mat=new T.MeshBasicMaterial({color:0xffddad,transparent:true,opacity:.72,depthWrite:false});for(let i=0;i<3;i++){const slash=v.mesh(swipe,'box',[e.side*1.3,.65+i*.9,i*.15],[3.4,.07,.09],mat,false);slash.rotation.z=e.side*.18;}g.userData.rig.swipe=swipe;}
  if(e.kind==='WolfWeak'){g.userData.rig.target=v.ring(g,0xf5cf76,1.75);g.userData.rig.glow=v.mesh(g,'sphere',[0,2.8,0],[.17,.23,.17],'gold');}
  if(e.kind==='WolfJump'||e.kind==='WolfSlide'){
    const wave=group(g);const mat=new T.MeshBasicMaterial({color:0xe9c4a0,transparent:true,opacity:.6,depthWrite:false});
    for(let i=0;i<3;i++)v.mesh(wave,'box',[0,e.kind==='WolfJump'?.28:1.12+i*1.25,i*.34],[8.6,.10,.10],mat,false);
    g.userData.rig.wave=wave;
  }
  return g;
}
export function createEnemy(v,e){
  let g=new T.Group();const r={};g.userData.rig=r;
  if(e.kind==='Mouse'){
    r.body=v.mesh(g,'sphere',[0,.3,0],[.32,.25,.45],'brown');r.head=group(g,0,.39,.31);v.mesh(r.head,'sphere',[0,0,0],[.25,.23,.25],'brown');
    for(const s of [-1,1]){v.mesh(r.head,'sphere',[s*.21,.26,0],[.12,.14,.055],'pink');v.mesh(r.head,'sphere',[s*.17,.08,.23],[.04,.04,.04],'ink');}
    r.legs=[];for(let i=0;i<4;i++)r.legs.push(limb(v,g,i%2?.23:-.23,.22,i<2?.25:-.25,.1,.22,'pink'));
    r.tail=group(g,0,.14,-.3);v.mesh(r.tail,'box',[0,0,-.35],[.055,.055,.7],'pink');v.ring(g,0xf7d684,.68);
  }else if(e.kind==='Hawk'){
    r.body=v.mesh(g,'sphere',[0,1.27,0],[.3,.3,.58],'brown');r.wings=[];
    for(const s of [-1,1]){const w=group(g,s*.2,1.31,0);v.mesh(w,'box',[s*.58,0,0],[1.22,.09,.6],'brown');for(let i=0;i<3;i++)v.mesh(w,'box',[s*(.8+i*.12),0,-.19],[.12,.08,.55-i*.05],'brown');r.wings.push(w);}
    v.mesh(g,'cone',[0,1.2,.68],[.12,.4,.12],'gold').rotation.x=Math.PI/2;
    for(const s of [-1,1])v.mesh(g,'sphere',[s*.15,1.4,.43],[.04,.04,.04],'ink');
  }else if(e.kind==='Arrow'){
    v.mesh(g,'box',[0,1.15,0],[.065,.065,2.2],'brown');v.mesh(g,'cone',[0,1.15,1.12],[.15,.4,.15],'stone').rotation.x=Math.PI/2;v.mesh(g,'box',[0,1.15,-.92],[.31,.07,.35],'cream');
    const mat=new T.MeshBasicMaterial({color:0xe9e4d2,transparent:true,opacity:.45,depthWrite:false});
    for(let i=0;i<3;i++)v.mesh(g,'box',[(i-1)*.18,1.15,-1.7-i*.3],[.025,.025,1.3],mat,false);
  }else if(e.kind==='Human'){
    r.torso=group(g,0,1.75,0);v.mesh(r.torso,'capsule',[0,0,0],[.88,.5,.52],'cloth');r.head=group(r.torso,0,.75,0);v.mesh(r.head,'sphere',[0,0,0],[.3,.34,.3],'skin');v.mesh(r.head,'cone',[0,.32,0],[.42,.35,.4],'cloth');
    for(const s of [-1,1])v.mesh(r.head,'sphere',[s*.12,.03,.28],[.035,.04,.03],'ink');
    r.legs=[limb(v,g,-.24,1.25,0,.25,1.15,'brown'),limb(v,g,.24,1.25,0,.25,1.15,'brown')];
    r.arms=[limb(v,r.torso,-.5,.18,0,.2,.75,'skin'),limb(v,r.torso,.5,.18,0,.2,.75,'skin')];
    // Sword in the right hand, blade continuing past the fist.
    r.sword=group(r.arms[1],0,-.78,0);
    v.mesh(r.sword,'box',[0,-.10,0],[.055,.20,.055],'bark');
    v.mesh(r.sword,'box',[0,-.24,0],[.24,.05,.07],'gold');
    v.mesh(r.sword,'box',[0,-.82,0],[.10,1.12,.035],'stone');
  }else g=animal(v,e);
  g.name=e.kind;g.userData.created=v.model.elapsed;g.userData.cued=false;return g;
}
export function animateEnemy(v,g,e,t,dt){
  const r=g.userData.rig,age=Math.max(0,t-g.userData.created),near=Math.max(0,1-e.z/20),run=t*(e.kind==='Mouse'?24:11);
  g.rotation.set(0,0,0);g.scale.setScalar(1);g.position.y=0;g.visible=true;
  if(e.kind==='Mouse'){
    g.position.y=Math.abs(Math.sin(run))*.065;g.rotation.y=Math.sin(run*.25)*.10;r.body.scale.y=.25+Math.sin(run)*.025;r.head.rotation.x=Math.sin(t*8)*.12;r.tail.rotation.y=Math.sin(run*.4)*.3;r.legs.forEach((l,i)=>l.rotation.x=Math.sin(run+i*Math.PI)*.65);
  }else if(e.kind==='Hawk'){
    g.scale.set(1.9,1,1.5);g.position.y=.1+(1-near)*1.4+Math.sin(t*5)*.08;g.rotation.z=Math.sin(t*4)*.055;r.wings.forEach((w,i)=>w.rotation.z=Math.sin(t*13)*(i?1:-1)*.32);
    if(e.resolved)g.position.y+=.55;
  }else if(e.kind==='Arrow'){
    g.rotation.z=Math.sin(t*21)*.018;
  }else if(e.kind==='Human'){
    g.position.y=Math.abs(Math.sin(run))*.055;r.torso.rotation.z=Math.sin(run*.5)*.035;r.legs.forEach((l,i)=>l.rotation.x=Math.sin(run+i*Math.PI)*.53);
    // Sword swing, telegraphed by distance: raise overhead from z26,
    // hold, then chop down z7->2. Swing direction varies for show only;
    // the human stays on its lane, so sliding under is always the answer.
    const raiseRaw=Math.min(1,Math.max(0,(26-e.z)/14)),raiseE=raiseRaw*raiseRaw*(3-2*raiseRaw);
    const swingRaw=Math.min(1,Math.max(0,(7-e.z)/5)),swingE=swingRaw*swingRaw*swingRaw,dirS=e.id%2?1:-1;
    r.arms[1].rotation.x=-.35-raiseE*1.95+swingE*1.4;r.arms[1].rotation.z=.15+swingE*dirS*.5;
    r.arms[0].rotation.x=-.3-raiseE*.8+swingE*.7;r.arms[0].rotation.z=-.15-swingE*dirS*.3;
    r.torso.rotation.y=dirS*(raiseE*-.3+swingE*.85);
    r.head.rotation.y=Math.sin(t*1.8)*.06;
  }else{
    r.legs.forEach(l=>{l.rotation.set(Math.sin(run+l.userData.phase)*.48,0,0);});r.tail.rotation.y=Math.sin(t*7)*.22;r.head.rotation.x=Math.sin(run)*.05;r.body.position.y=.86+Math.abs(Math.sin(run))*.045;
    if(e.kind==='Fox'){
      // Raise the foreleg early (z34->16), hold it cocked high with a
      // trembling wind-up, then swing it down across the lanes (z4.5->0).
      const raiseRaw=Math.min(1,Math.max(0,(34-e.z)/18)),raiseE=raiseRaw*raiseRaw*(3-2*raiseRaw);
      const held=e.z<16&&e.z>4.5;
      r.swipe.visible=e.z<12&&e.z>-2;r.swipe.scale.x=Math.min(1,Math.max(0,(12-e.z)/7));
      r.paw.rotation.x=-.6-raiseE*1.55+(held?Math.sin(t*23)*.045:0);
      r.paw.rotation.z=-e.side*(.3+raiseE*.5);r.head.rotation.z=-e.side*raiseE*.12;
      if(e.z<4.5){const swipe=Math.min(1,Math.max(0,(4.5-e.z)/4.5)),sw=swipe*swipe*(3-2*swipe);r.paw.rotation.z=e.side*(-.8+sw*2.6);r.paw.rotation.x=-2.15+sw*1.45;g.rotation.y=-e.side*sw*.32;r.head.rotation.z+=-e.side*sw*.1;}
    }
    if(e.kind==='WolfJump'){g.rotation.x=-near*.15;g.position.y=.05+Math.abs(Math.sin(run))*.06;}
    if(e.kind==='WolfSlide'){g.position.y=Math.sin(Math.min(1,near)*Math.PI/2)*1.85;g.rotation.x=near*.16;r.legs.forEach(l=>l.rotation.x=-.8);}
    if(e.kind==='WolfLane'){g.rotation.x=-near*.12;r.head.rotation.x=-near*.14;}
    if(r.wave){r.wave.position.y=-g.position.y;r.wave.visible=e.z<28;r.wave.scale.x=.82+near*.18;r.wave.children.forEach((s,i)=>{s.position.z=i*.34+Math.sin(t*14+i)*.06;});}
    if(r.target){r.target.scale.setScalar(1+Math.sin(t*5)*.09);r.glow.position.y=2.8+Math.sin(t*6)*.18;r.glow.rotation.z=t*2;}
  }
  if(v.model.running&&!g.userData.cued){
    const cue=e.kind==='Human'?age>.3:e.kind.startsWith('Wolf')?e.z<33:e.z<15;
    if(cue){g.userData.cued=true;const sound=e.kind==='Human'||e.kind==='Arrow'?'arrow':e.kind==='Hawk'?'hawk':e.kind==='Fox'?'fox':e.kind.startsWith('Wolf')?'growl':null;if(sound)v.callbacks.onSound?.(sound);}
  }
  if(e.resolved){
    if(g.userData.resolvedAt===undefined)g.userData.resolvedAt=t;
    const death=e.kind==='Mouse'&&e.evaded||e.kind==='WolfWeak'&&e.evaded;
    if(death){const p=Math.min(1,(t-g.userData.resolvedAt)/.48);g.position.y+=Math.sin(p*Math.PI)*.65;g.rotation.z=p*Math.PI*(e.kind==='Mouse'?2:.5);g.scale.setScalar(Math.max(.02,1-p));if(p>=1)g.visible=false;}
    else if(e.kind==='Fox'&&e.z<0){r.paw.rotation.z=e.side*1.5;}
  }
  return r;
}

// One persistent boss rig; its world path is authored by the deterministic model.
export function animateBoss(v,g,b,t){
  const r=g.userData.rig,run=t*12,p=b.phaseTime/Math.max(.001,b.phaseDuration),phase=b.phase;
  g.position.set(b.x,b.y||0,-b.z);g.rotation.set(0,b.yaw||0,0);g.scale.setScalar(1);g.visible=true;
  const pacing=phase==='supply';
  r.animal.rotation.set(0,0,0);
  r.legs.forEach((l,i)=>l.rotation.set(Math.sin(run*(pacing?.8:1)+i*Math.PI)*(pacing?.5:.45),0,0));r.tail.rotation.y=Math.sin(t*(pacing?3.2:7))*.24;r.body.position.y=.86+Math.abs(Math.sin(run*(pacing?.8:1)))*.035;r.head.rotation.set(Math.sin(run)*.04,0,0);
  const paw=r.paws[b.side]||r.paws[1];r.paw=paw;paw.scale.set(1,1,1);const otherPaw0=r.paws[-b.side];if(otherPaw0)otherPaw0.scale.set(1,1,1);
  if(pacing){
    // Running ahead of the rabbit while mice stream past: head low and
    // tracking the nearest mouse, foreleg stomping/scraping the ground,
    // flinching whenever a mouse is stomped.
    r.head.rotation.x=.22+Math.sin(b.phaseTime*.9)*.05;r.body.position.y=.82;
    const mouse=v.model.enemies.filter(x=>x.kind==='Mouse'&&!x.resolved&&x.z>0).sort((x,y)=>x.z-y.z)[0];
    if(mouse){let hy=Math.atan2((mouse.lane-1)*2.8-b.x,-(mouse.z-b.z))-(b.yaw||0);while(hy>Math.PI)hy-=2*Math.PI;while(hy<-Math.PI)hy+=2*Math.PI;r.head.rotation.y=Math.max(-.75,Math.min(.75,hy));}
    const stompT=b.phaseTime%2.2;
    if(stompT<.55){const st=Math.sin(stompT/.55*Math.PI);paw.rotation.x=-.4-st*1.25;r.body.position.y=.82-st*.06;}
    else paw.rotation.x=-.55+Math.sin(b.phaseTime*3.1)*.38;
    paw.rotation.z=-b.side*.25;
    const other=r.paws[-b.side];if(other)other.rotation.x=.18;
    if(v.model.charge>(r._supplyCharge??0)){r._supplyCharge=v.model.charge;r._bounceT=t;}
    if(r._bounceT!==undefined){const bt=(t-r._bounceT)/.35;if(bt>=0&&bt<1)g.position.y+=Math.sin(bt*Math.PI)*.28;}
  }
  if(r.stars){r.stars.visible=phase==='stagger';if(phase==='stagger'){r.stars.rotation.y=t*3.2;r.stars.position.y=.78+Math.sin(t*5)*.05;}}
  if(phase==='sideTell'){
    // Wind-up: hoist the foreleg high overhead and hold it cocked.
    const e2=p*p*(3-2*p);
    paw.rotation.x=-.6-e2*1.9+Math.sin(t*21)*.04;paw.rotation.z=-b.side*(.2+e2*.6);paw.scale.y=1.1+e2*.35;
    r.head.rotation.z=-b.side*e2*.13;r.head.rotation.x=-.12*e2;
    r.animal.rotation.z=-b.side*e2*.07;
  }
  if(phase==='sideAttack'){
    // Fast sweep down across the centre opening in the first 45%, body twisting into it.
    const sw=Math.min(1,p/.45),se=1-Math.pow(1-sw,3);
    paw.rotation.x=-2.5+se*1.7;paw.rotation.z=b.side*(-.8+se*2.6);
    // Cartoon stretch so the clawed foreleg visibly reaches across the
    // centre opening to the far side, then retracts.
    paw.scale.y=p<.45?1+se*1.35:Math.max(1,2.35-Math.max(0,(p-.45)/.55)*1.35);
    r.animal.rotation.y=-b.side*Math.sin(Math.min(1,p/.7)*Math.PI)*.38;
    r.animal.rotation.z=-b.side*Math.sin(p*Math.PI)*.1;
    r.head.rotation.x=-.1+se*.35;r.head.rotation.z=-b.side*(.13-se*.2);
  }
  if(phase==='rearTell'){r.legs.forEach(l=>l.rotation.x=-.32);r.body.position.y=.77;r.head.rotation.x=.16;}
  if(phase==='rearAttack'){g.position.y+=Math.sin(p*Math.PI)*.23;r.legs.forEach((l,i)=>l.rotation.x=Math.sin(run*1.8+i*Math.PI)*.9);g.rotation.x=-Math.sin(p*Math.PI)*.1;}
  if(phase==='stagger'){r.legs.forEach(l=>l.rotation.x=-.25);r.head.rotation.x=.3;r.body.position.y=.73;g.rotation.z=Math.sin(t*11)*.025;}
  if(phase==='hit'){g.position.y+=Math.sin(p*Math.PI)*.2;g.rotation.x=-Math.sin(p*Math.PI)*.2;r.head.rotation.x=-.2;}
  if(phase==='defeat'){g.rotation.z=Math.min(1,p*2)*1.35;g.position.y=-p*.35;g.scale.setScalar(1-Math.max(0,p-.65)*1.5);r.legs.forEach(l=>l.rotation.x=-.65);}
}
