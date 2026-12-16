// Original synthesized score and effects. No audio downloads or sampled music.
const melody = [74,77,81,0,79,77,76,0,74,77,81,84,81,79,77,0,72,76,79,0,81,79,76,0,70,74,77,79,77,74,72,0];
const roots = [50,50,55,55,46,46,48,48];
const hz = note => 440 * 2 ** ((note - 69) / 12);
export class Soundscape {
  constructor(){this.ctx=null;this.active=false;this.effects=true;this.music=true;this.timer=null;this.voices=new Set();this.beat=0;this.next=0;this.notes=0;this.fxCount=0;this.wind=null;}
  unlock(){
    try{
      if(!this.ctx){
        const Context=window.AudioContext||window.webkitAudioContext;if(!Context)return;
        this.ctx=new Context();this.master=this.ctx.createGain();this.master.gain.value=.55;
        this.musicBus=this.ctx.createGain();this.musicBus.gain.value=.25;this.musicBus.connect(this.master);
        this.fxBus=this.ctx.createGain();this.fxBus.gain.value=.7;this.fxBus.connect(this.master);
        this.analyser=this.ctx.createAnalyser();this.analyser.fftSize=1024;this.master.connect(this.analyser);this.analyser.connect(this.ctx.destination);
        this.noise=this.ctx.createBuffer(1,this.ctx.sampleRate*2,this.ctx.sampleRate);const a=this.noise.getChannelData(0);let n=0;for(let i=0;i<a.length;i++){n=(n+(Math.random()*2-1)*.08)/1.02;a[i]=n*3;}
      }
      this.ctx.resume().catch(()=>{});
    }catch{/* Audio remains optional on browsers without a working audio device. */}
  }
  voice(note,time,duration,gain=.15,wave='sine',bus=this.musicBus,endNote=null){
    if(!this.ctx||!bus)return;
    const o=this.ctx.createOscillator(),g=this.ctx.createGain();o.type=wave;o.frequency.setValueAtTime(hz(note),time);
    if(endNote!==null)o.frequency.exponentialRampToValueAtTime(hz(endNote),time+duration*.85);
    g.gain.setValueAtTime(.0001,time);g.gain.exponentialRampToValueAtTime(Math.max(.0002,gain),time+.018);g.gain.exponentialRampToValueAtTime(.0001,time+duration);
    o.connect(g);g.connect(bus);o.start(time);o.stop(time+duration+.025);this.voices.add(o);
    o.onended=()=>{o.disconnect();g.disconnect();this.voices.delete(o);};
  }
  noiseHit(time,duration=.2,gain=.1,frequency=1400){
    if(!this.ctx)return;
    const s=this.ctx.createBufferSource(),f=this.ctx.createBiquadFilter(),g=this.ctx.createGain();s.buffer=this.noise;f.type='lowpass';f.frequency.value=frequency;
    g.gain.setValueAtTime(gain,time);g.gain.exponentialRampToValueAtTime(.0001,time+duration);s.connect(f);f.connect(g);g.connect(this.fxBus);s.start(time);s.stop(time+duration);this.voices.add(s);
    s.onended=()=>{s.disconnect();f.disconnect();g.disconnect();this.voices.delete(s);};
  }
  schedule(){
    if(!this.ctx||!this.active||!this.music||this.ctx.state!=='running')return;
    const step=60/102/2;
    if(this.next<this.ctx.currentTime-.1)this.next=this.ctx.currentTime+.02;
    while(this.next<this.ctx.currentTime+.18){
      const i=this.beat%melody.length,root=roots[Math.floor(this.beat/8)%roots.length];
      if(melody[i]){this.voice(melody[i],this.next,.45,i%4===0?.24:.16,'sine');this.voice(melody[i]+12,this.next+.006,.19,.035,'triangle');this.notes++;}
      if(this.beat%2===0)this.voice(root+12+(this.beat%4===2?7:0),this.next,.48,.12,'triangle');
      if(this.beat%8===0){this.voice(root,this.next,1.65,.2,'sine');this.voice(root+7,this.next,1.2,.06,'sine');}
      this.beat++;this.next+=step;
    }
  }
  start(){
    if(this.active)return;this.active=true;this.unlock();if(!this.ctx)return;
    this.musicBus.gain.cancelScheduledValues(this.ctx.currentTime);this.musicBus.gain.setTargetAtTime(this.music?.25:0,this.ctx.currentTime,.06);
    this.fxBus.gain.cancelScheduledValues(this.ctx.currentTime);this.fxBus.gain.setTargetAtTime(.7,this.ctx.currentTime,.015);this.next=this.ctx.currentTime+.04;this.beat=0;this.timer=setInterval(()=>this.schedule(),50);this.schedule();
  }
  pause(){
    this.active=false;if(this.timer){clearInterval(this.timer);this.timer=null;}
    if(!this.ctx)return;this.musicBus.gain.cancelScheduledValues(this.ctx.currentTime);this.musicBus.gain.setTargetAtTime(0,this.ctx.currentTime,.025);this.fxBus.gain.cancelScheduledValues(this.ctx.currentTime);this.fxBus.gain.setTargetAtTime(0,this.ctx.currentTime,.015);
    for(const source of [...this.voices]){try{source.stop(this.ctx.currentTime+.07);}catch{}}this.voices.clear();
  }
  setEffects(on){this.effects=Boolean(on);}
  setMusic(on){
    this.music=Boolean(on);if(!this.ctx)return;
    this.musicBus.gain.cancelScheduledValues(this.ctx.currentTime);this.musicBus.gain.setTargetAtTime(this.active&&this.music?.25:0,this.ctx.currentTime,.06);
    if(this.music&&this.active)this.next=this.ctx.currentTime+.04;
  }
  fx(kind){
    if(!this.ctx||!this.effects||this.ctx.state!=='running')return;const t=this.ctx.currentTime;this.fxCount++;
    const tone=(n,d,g=.17,w='sine',end=null,offset=0)=>this.voice(n,t+offset,d,g,w,this.fxBus,end);
    switch(kind){
      case 'jump':tone(64,.18,.13,'triangle',81);this.noiseHit(t,.12,.1,2400);break;
      case 'slide':this.noiseHit(t,.4,.24,1100);tone(48,.3,.07,'sine',35);break;
      case 'move':this.noiseHit(t,.06,.055,900);break;
      case 'step':this.noiseHit(t,.045,.045,480);break;
      case 'stomp':tone(43,.13,.23,'sine',30);this.noiseHit(t,.1,.13,900);tone(88,.18,.1,'sine',null,.035);tone(95,.25,.07,'sine',null,.10);break;
      case 'dodge':this.noiseHit(t,.16,.12,2600);tone(83,.19,.055,'sine',92);break;
      case 'hit':this.noiseHit(t,.28,.3,560);tone(38,.32,.26,'triangle',24);break;
      case 'arrow':this.noiseHit(t,.15,.13,3200);tone(78,.1,.08,'triangle',55);break;
      case 'hawk':this.noiseHit(t,.15,.11,1800);break;
      case 'fox':this.noiseHit(t,.2,.13,700);break;
      case 'growl':tone(29,.5,.12,'triangle',25);this.noiseHit(t,.4,.12,330);break;
      case 'power':this.noiseHit(t,.42,.34,1600);tone(36,.4,.34,'triangle',24);[74,81,86,89].forEach((n,i)=>tone(n,.55,.13,'sine',null,.055*i));break;
      case 'ready':[74,81,86].forEach((n,i)=>tone(n,.28,.10,'sine',null,i*.09));break;
    }
  }
  diagnostics(){
    let rms=0;if(this.analyser){let data=new Float32Array(this.analyser.fftSize);this.analyser.getFloatTimeDomainData(data);rms=Math.sqrt(data.reduce((s,n)=>s+n*n,0)/data.length);}
    return{state:this.ctx?.state||'not-started',active:this.active,effects:this.effects,music:this.music,notes:this.notes,effectsPlayed:this.fxCount,voices:this.voices.size,rms};
  }
}
