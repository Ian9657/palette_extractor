'use strict';
// Standalone demos and the print-proof dialog share one simulation.
function startSignalGame(root, session = null, createPlayer){
const listen = new AbortController();
const events = {signal:listen.signal};
const canvas=root.querySelector('canvas'), c=canvas.getContext('2d');
const hint=root.querySelector('#hint'), sound=root.querySelector('#sound');
const yellow='#ffed50', cyan='#51f5ff', white='#f2faff', dark='#090d20';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
let audio, muted=false;
function tone(hz,end,duration=.14){
  if(muted||!audio)return;
  const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;
  o.type='triangle';o.frequency.value=hz;o.frequency.exponentialRampToValueAtTime(end,t+duration);
  g.gain.value=.11;g.gain.exponentialRampToValueAtTime(.001,t+duration);
  o.connect(g).connect(audio.destination);o.start();o.stop(t+duration);
}
function wake(){if(window.AudioContext) audio??=new AudioContext()}
sound.onclick=()=>{wake();muted=!muted;sound.textContent='M 声音'+(muted?'关':'开');tone(300,600);sound.blur()};
const full=root.querySelector('#full');
full.onclick=async()=>{
  full.blur();
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{full.textContent='请使用浏览器全屏'}
};
document.addEventListener('fullscreenchange',()=>{
  full.textContent=document.fullscreenElement?'F 退出全屏':'F 全屏 ⛶';
},events);
if(!document.fullscreenEnabled)full.hidden=true;
// Extend the scene past the reference frame without stretching the player.
let unit,left,topEdge,right,bottom;
function resize(){
  const ratio=Math.min(devicePixelRatio,2);
  canvas.width=Math.round(canvas.clientWidth*ratio);
  canvas.height=Math.round(canvas.clientHeight*ratio);
  unit=Math.min(canvas.width/1280,canvas.height/720);
  left=(1280-canvas.width/unit)/2;
  topEdge=(720-canvas.height/unit)/2;
  right=1280-left;bottom=720-topEdge;
}
window.addEventListener('resize',()=>{resize();draw()},events);resize();
function box(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
function label(str,x,y,size,color=white,bold=false){
  c.fillStyle=color;c.font=(bold?'700 ':'600 ')+size+'px "'+(bold?'Chakra Petch':'IBM Plex Mono')+'"';c.fillText(str,x,y);
}
function line(x,y,u,v,color,width=1){
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
function glow(color,r){c.shadowBlur=r;c.shadowColor=color}
function cross(x,y,col){line(x-8,y,x+8,y,col,2);line(x,y-8,x,y+8,col,2)}
const red='#ff586d';
const jelly=session?session.scene==='jelly':Boolean(window.jellyRoute);
// Shift the baked rims by the difference between the demo and proof crops.
const dy=session?(jelly?83:125)-session.cropTop:0;
const layers=jelly?[
  {name:'近景',ink:'#ffe270',files:['text']},
  {name:'中景',ink:'#ff8553',files:['accent']},
  {name:'远景',ink:'#62efff',files:['primary']}
]:[
  {name:'近景',ink:yellow,files:['text','secondary']},
  {name:'中景',ink:red,files:['primary']},
  {name:'远景',ink:cyan,files:['accent']}
];
const colors=session?.colors||(jelly?['#3875DA','#ED6304','#F4A30A']:['#66ECF4','#E65F4C','#F4DC4A']);
const still=session?.still??matchMedia('(prefers-reduced-motion:reduce)').matches;
let actor;
try{actor=createPlayer?.(colors,still)}catch(error){console.warn('Using flat runner',error)}
// Coordinates traced on the original 1280 × 720 separations.
// The rim bridges small gaps between letters on a single sign.
const ledges=((jelly && window.jellyRoute) || [
  [0,242,338,201,282],[1,466,523,392,394],[2,639,704,420,415],
  [2,824,856,533,533],[1,917,1008,530,488],[0,1042,1093,374,354],
  [1,1036,1135,276,211],[0,1141,1253,129,103]
]).map(makeLedge);
// Smooth the sampled edge with quadratic spans. Rendering, collision, the
// landing guide and the shoes all read this same height field.
function contour(points){
  const samples=[];
  let [x,y]=points[0];
  for(let i=0;i<points.length;i++){
    const [u,v]=points[i], [a,b]=points[i+1]||points[i];
    const endX=(u+a)/2,endY=(v+b)/2;
    for(let j=0;j<8;j++){
      const t=j/8,q=1-t;
      samples.push([q*q*x+2*q*t*u+t*t*endX,q*q*y+2*q*t*v+t*t*endY]);
    }
    x=endX;y=endY;
  }
  samples.push([x,y]);
  const left=points[0][0],heights=[];
  for(let col=left,i=1;col<=x;col++){
    while(samples[i][0]<col)i++;
    const [a,b]=samples[i-1],[u,v]=samples[i];
    heights.push(b+(v-b)*(col-a)/(u-a));
  }
  return x=>{
    const t=clamp(x-left,0,heights.length-1),i=Math.floor(t);
    return dy+heights[i]+((heights[i+1]??heights[i])-heights[i])*(t-i);
  };
}
function makeLedge([z,l,r,a,b,points],id){
  const centre=(l+r)/2;
  const y=points?contour(points):x=>dy+a+(b-a)*clamp((x-l)/(r-l),0,1);
  return {id,z,centre,y,l,r,open:1,
    grow(t){
      if(!points)return;
      this.open=t;
      this.l=l+(centre-l)*.46*(1-t)+(points[0][0]-l)*t;
      this.r=r-(r-centre)*.46*(1-t)+(points.at(-1)[0]-r)*t;
    }};
}
const shortcut=jelly&&window.jellyShortcut?makeLedge(window.jellyShortcut,4):null;
let anchor;
function atFork(){return shortcut&&(checkpoint===2||anchor===shortcut)}
function supports(){
  const route=atFork()?[...ledges,shortcut]:ledges;
  return imprint?[...route,imprint]:route;
}
const hazards=jelly?(window.jellyNoise||[]).map(n=>({...n,y:n.y+dy,spent:false})):[];
let link=null,knock=0;
// Only the upcoming landing exchanges ink. The player's current support
// and the target of a jump in progress must never move to another plane.
const junctions=new Map();
if(jelly)for(const [key,data] of Object.entries(window.jellyAlternates||{})){
  const id=Number(key);
  junctions.set(id,[ledges[id],makeLedge(data,id)]);
}
const period=2.6;
let dwell=0;
function advanceJunction(dt){
  const id=checkpoint+1,pair=junctions.get(id);
  if(!pair||!p.floor||link||still)return;
  if(looking()){
    // Leave time to release Shift and jump even at the end of a cycle.
    dwell=Math.min(dwell,period-.6);
    return;
  }
  dwell+=dt;
  if(dwell<period)return;
  dwell=0;
  const old=ledges[id],next=old===pair[0]?pair[1]:pair[0];
  next.grow(0);
  ledges[id]=next;
  link={from:old,next,age:0};
}
function connect(id){
  dwell=0;
  const pair=junctions.get(id+1);
  if(pair&&!ledges[id+1].open){
    const choice=still?Number(id===2):Math.floor(clock/period)%2;
    ledges[id+1]=pair[choice];
  }
  const next=ledges[id+1];
  if(!jelly||!next||next.open===1)return;
  if(still){next.grow(1);return}
  link={from:anchor,next,age:0};
}
function advanceLink(dt){
  if(!link)return;
  link.age+=dt;
  const t=clamp((link.age-.22)/.32,0,1);
  link.next.grow(t*t*(3-2*t));
  if(t===1)link=null;
}
function touchNoise(){
  for(const n of hazards){
    if(n.spent||!onPlane(n)||Math.hypot(p.x-n.x,p.y-27-n.y)>22)continue;
    n.spent=true;n.hit=clock;
    knock=.105;
    // A glancing touch should deflect away, including a dead-centre hit.
    p.vx=164*(Math.sign(p.x-n.x)||-p.facing);
    spark(n.x,n.y,n.z,red,22);
    tone(320,60,.16);
  }
}
const textures=session?.textures||{};
if(!session)for(const name of ['bg','k',...(jelly?['secondary']:[]),...layers.flatMap(l=>l.files)]){
  const img=new Image();img.src=(jelly?'jelly/':'')+name+'.png';textures[name]=img;
}
// One optional ink per depth. The detours follow the generated platforms.
const drops=jelly?[2,4,5].map((id,i)=>{
  const s=ledges[id], z=[2,1,0][i];
  return {x:(s.l+s.r)/2+[-45,-56,48][i],y:s.y((s.l+s.r)/2)-[64,132,131][i],z,taken:false};
}):[];
// The fork can reprint its own contour beneath the missed middle ink.
// Keep it separate from the rotating route, but share landing five's exit.
let missedInk=false,imprint=null,lessonAt=null,printedAt=null;
const mid=s=>s.centre;
const blank=shortcut?copyRim():null;
function copyRim(){
  const source=ledges[2],ink=drops[1],centre=ink.x;
  const height=source.y(mid(source));
  return {id:4,z:ink.z,centre,l:centre-34,r:centre+34,
    y:x=>ink.y+52+(source.y(mid(source)+(x-centre)*.7)-height)*.5};
}
function printRim(){
  imprint=blank;
  printedAt=clock;
  spark(mid(imprint),imprint.y(mid(imprint)),imprint.z,layers[imprint.z].ink,20);
  tone(380,1140,.36);
}
const photo=session?.reference||new Image();
if(jelly&&!session)photo.src='../samples/jellyfish.jpg';
const complete=()=>jelly&&drops.every(d=>d.taken);
let reveal=0, jumps=0, burst=[],buffer=null;
function spark(x,y,z,col,n){
  for(let i=0;i<n;i++){
    const a=i*2.4, speed=55+(i*37)%135;
    burst.push({x,y,z,col,vx:Math.cos(a)*speed,vy:-Math.abs(Math.sin(a)*speed),life:.32});
  }
}
const keys=new Set();
let p,checkpoint,won,clock=0,view=0,cam=-335,camZ=0,lift=0,turn=0,viewSpeed=0,flash=0,trail=[],falls=0;
function restart(){
  missedInk=false;imprint=null;lessonAt=printedAt=null;
  link=null;
  for(const [id,pair] of junctions){
    ledges[id]=pair[0];pair[1].grow(0);
  }
  for(const n of hazards)n.spent=false;
  for(const s of ledges)s.grow(s.id===0?1:0);
  spawn(0);
}
function spawn(id,floor=ledges[id]){
  // A direction held through a fall must not walk the new spawn off again.
  if(jelly)for(const key of ['KeyA','KeyD','ArrowLeft','ArrowRight'])keys.delete(key);
  anchor=floor;knock=0;connect(id);
  checkpoint=id;buffer=null;burst=[];flash=0;
  const x=mid(floor);
  p={x,y:floor.y(x),z:floor.z,from:floor.z,target:floor.z,vx:0,vy:0,
    facing:1,floor,phase:1,coyote:jelly?.15:.1,shifted:false,flight:0,queued:0};
  trail=[];won=false;
}
restart();
function leap(d){
  if(won||p.target+d<0||p.target+d>2)return;
  if(!p.floor&&p.coyote<=0){
    if(!jelly)return;
    // A late input belongs to the next jump, not to a last-frame layer switch.
    const imminent=p.vy>0&&supports().some(s=>s.z===p.target&&p.x>=s.l-9&&p.x<=s.r+9&&
      s.y(p.x)>=p.y&&s.y(p.x)-p.y<p.vy*.11+9);
    if(imminent){buffer={d,until:clock+.125};return}
    if(!d||p.shifted)return;
    if(p.flight<.12){
      if(p.flight>=.035)p.queued=d;
      return;
    }
    p.queued=0;
    p.from=p.z;p.target+=d;p.phase=0;p.shifted=true;
    spark(p.x,p.y-22,p.z,layers[p.target].ink,15);
    tone(870,290,.16);
    return;
  }
  buffer=null;jumps++;p.flight=0;p.queued=0;p.departed=null;p.shifted=false;
  p.from=p.z;p.target+=d;p.phase=0;p.vy=-785;p.floor=null;p.coyote=0;
  tone(d?200:320,d>0?920:d<0?100:620,.26);
}
const looking=()=>keys.has('ShiftLeft')||keys.has('ShiftRight');
function press(e){
  if(e.target.tagName==='BUTTON'&&['Enter','Space'].includes(e.code))return;
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
  if(e.repeat)return;
  if(e.code==='KeyF')return full.click();
  if(e.code==='KeyM')return sound.click();
  wake();keys.add(e.code);
  if(['KeyW','ArrowUp'].includes(e.code))leap(1);
  if(['KeyS','ArrowDown'].includes(e.code))leap(-1);
  if(e.code==='Space')leap(0);
  if(e.code==='KeyR'){
    restart();falls=jumps=reveal=0;drops.forEach(d=>d.taken=false);
  }
};
window.addEventListener('keydown',press,events);
window.addEventListener('keyup',e=>keys.delete(e.code),events);
window.addEventListener('blur',()=>{keys.clear();buffer=null},events);
for(const control of root.querySelectorAll('[data-game-key]')){
  const code=control.dataset.gameKey;
  control.onpointerdown=e=>{
    e.preventDefault();control.setPointerCapture(e.pointerId);
    press({code,target:canvas,preventDefault(){}});
  };
  control.onlostpointercapture=()=>keys.delete(code);
}
function update(real){
  const dt=real*(looking()?.23:1);
  // A damped camera keeps its velocity when Shift is released mid-flight.
  viewSpeed+=(225*(Number(looking())-view)-30*viewSpeed)*real;
  view=clamp(view+viewSpeed*real,0,1);
  clock+=dt;flash=Math.max(0,flash-real*2.7);
  cam+=(clamp(p.x-640,-335,335)-cam)*(1-Math.exp(-real*6));
  camZ+=(p.z-camZ)*(1-Math.exp(-real*7));
  // Swing through the gap, then settle back on the new focal plane.
  const crossing=p.from!==p.target&&!p.floor?Math.sin(Math.PI*p.phase):0;
  turn+=(crossing-turn)*(1-Math.exp(-real*(crossing?6:8)));
  lift+=(clamp(146-p.y,0,160)-lift)*(1-Math.exp(-real*9));
  if(jelly){
    advanceLink(dt);
    advanceJunction(dt);
    if(complete())reveal=Math.min(1,reveal+dt*1.6);
    for(const a of burst){a.x+=dt*a.vx;a.y+=dt*a.vy;a.vy+=510*dt;a.life-=dt}
    burst=burst.filter(a=>a.life>0);
    if(buffer&&clock>buffer.until)buffer=null;
    if(buffer&&p.floor)leap(buffer.d);
    if(!p.floor){
      p.flight+=dt;
      if(p.queued&&p.flight>=.12)leap(p.queued);
    }
  }
  if(won)return;
  const dir=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
  knock=Math.max(0,knock-dt);
  // Give the impact a short impulse, then ease steering back in.
  const steering=(jelly&&p.floor&&!dir?6800:3400)*dt*clamp(1-knock/.065,0,1);
  p.vx+=clamp(dir*286-p.vx,-steering,steering);
  if(dir)p.facing=dir;
  if(!knock&&!dir&&!p.floor&&p.vy>0){
    const pad=supports().find(s=>s!==p.departed&&s.z===p.target&&Math.abs(mid(s)-p.x)<24&&s.y(p.x)>p.y);
    if(pad){p.vx=0;p.x+=(mid(pad)-p.x)*Math.min(1,dt*8)}
  }
  const oldX=p.x,oldY=p.y;
  p.x=clamp(p.x+p.vx*dt,0,1280);
  p.phase=Math.min(1,p.phase+dt/(p.shifted?.19:.52));
  p.z=p.from+(p.target-p.from)*p.phase**2*(3-2*p.phase);
  // The red vertical strip of the centre tower blocks the middle lane.
  if(!jelly&&p.target===1&&p.y>300+dy&&p.y<540+dy&&Math.abs(p.x-802)<16){
    p.x=oldX<802?786:818;p.vx=0;
  }
  if(p.floor&&(p.x<p.floor.l-7||p.x>p.floor.r+7)){
    // Landing tolerance is wider than the walk-off margin. Do not
    // immediately recapture the ledge the runner just left.
    if(jelly)p.departed=p.floor;
    p.floor=null;p.flight=0;p.queued=0;
  }
  if(p.floor){p.y=p.floor.y(p.x);return}
  p.coyote-=dt;p.vy+=1540*dt;p.y+=p.vy*dt;
  if(jelly)touchNoise();
  for(const d of drops){
    if(d.taken||!onPlane(d)||Math.hypot(p.x-d.x,p.y-27-d.y)>36)continue;
    d.taken=true;d.hit=clock;
    spark(d.x,d.y,d.z,colors[2-d.z],24);
    tone(530,complete()?1860:960,.32);
  }
  for(const s of supports()){
    if(s===p.departed||s.z!==p.target||p.phase<1||p.x<s.l-9||p.x>s.r+9)continue;
    if(oldY>s.y(oldX)+1||p.y<s.y(p.x)||p.vy<0)continue;
    if(jelly){
      p.x=clamp(p.x,s.l,s.r);
      spark(p.x,s.y(p.x),s.z,layers[s.z].ink,10);
    }
    p.departed=null;p.floor=s;p.y=s.y(p.x);p.vy=0;p.coyote=jelly?.15:.1;
    if(shortcut){
      if(s===ledges[1]&&lessonAt===null)lessonAt=clock;
      if(s===shortcut&&!drops[1].taken)missedInk=true;
      if(s===ledges[2]&&missedInk&&!imprint&&!drops[1].taken)printRim();
    }
    anchor=s;connect(s.id);
    checkpoint=s.id;flash=.6;won=s.id===ledges.length-1;
    tone(160,won?1400:280+s.id*48,won?.7:.13);
    break;
  }
  if(p.y>755){falls++;spawn(checkpoint,anchor);tone(240,48,.3)}
}
// Orthographic side view with continuous camera travel in X and Z.
function openness(){return view+(1-view)*turn*.32}
function matrix(z){
  // Blend from foot tracking into a fixed overview of the jellyfish route.
  // Its three planes share the same origin even at the lowest landing.
  const t=openness(),side=view*view*(3-2*view);
  const sx=1.32-.44*t-.50*side,sy=1.13-.34*t-.10*side;
  const shear=-.10*t+.245*side;
  let focusX=640+1.32*(p.x-640-cam)+16*(p.z-camZ);
  const align=jelly?(1-t)**2:0;
  let focusY=1.13*p.y-24+lift+16*camZ-32*(p.z-camZ)+(jelly?clamp((240-p.y)*.25,0,35):0);
  if(jelly){
    focusX+=side*(640+.38*(p.x-490)+242*(p.z-1)-focusX);
    const overview=342+.69*(p.y-dy-310)+.145*(p.x-490)-70*(p.z-1);
    focusY+=side*(clamp(overview,135,485)-focusY);
  }
  // Reserve room below the lowest landing when looking back toward the street.
  const depth=32+116*t-78*side-29*align;
  const spacing=Math.min(depth,Math.max(26,(672-focusY)/Math.max(1,p.z)));
  const d=z-p.z;
  return new DOMMatrix([sx,shear,0,sy,
    focusX-sx*p.x+d*(16+34*t+192*side-14*align),
    focusY-sy*p.y-shear*p.x-d*spacing]);
}
function world(z){
  const m=matrix(z);
  c.transform(m.a,m.b,m.c,m.d,m.e,m.f);
}
function point(x,y,z){return new DOMPoint(x,y).matrixTransform(matrix(z))}
function city(){
  const sky=c.createLinearGradient(0,0,0,720);
  sky.addColorStop(0,jelly?'#031636':'#080c22');
  sky.addColorStop(.52,jelly?'#073c79':'#352160');
  sky.addColorStop(1,jelly?'#031126':'#080a20');
  box(left,topEdge,right-left,bottom-topEdge,sky);
  c.save();world(2.45);
  if(jelly){
    c.globalAlpha=.28;c.drawImage(textures.bg,0,0);
    c.globalAlpha=.22;c.drawImage(textures.secondary,0,0);
  }else{c.globalAlpha=.09;c.drawImage(textures.bg,0,0)}
  c.globalAlpha=.83;c.drawImage(textures.k,0,0);
  c.restore();
  for(let j=0;j<160;j++){
    const y=(j*193+clock*295)%(bottom-topEdge+30)+topEdge;
    const x=(j*303.3-(jelly?0:y*.12)-cam*.2+right-left+20)%(right-left+20)+left;
    if(jelly){
      const u=bottom-((j*193+clock*(12+j%25))%(bottom-topEdge));
      box(x+6*Math.sin(j+clock),u,j%3+1,j%3+1,'#88ecff64');
    }else line(x,y,x-2,y+11,'#8dbaff36');
  }
  for(let z=2;z>=0;z--){
    c.save();world(z);
    const {ink,files}=layers[z];
    const distance=Math.abs(p.z-z);
    c.globalAlpha=.014+view*(.035+.095*clamp(1-distance,0,1));
    box(0,0,1280,720,ink);
    if(openness()>.001){
      c.globalAlpha=openness()*.82;c.strokeStyle=ink;c.lineWidth=distance<.1?5:2;c.strokeRect(0,0,1280,720);
      for(let x=0;x<1280;x+=80)line(x,0,x,720,ink+'30');
      for(let y=0;y<720;y+=80)line(0,y,1280,y,ink+'30');
    }
    c.globalAlpha=(.73-.24*Math.min(distance,2))*(1-.34*clamp(p.z-z,0,1));
    if(jelly)c.globalAlpha=(z===2?.45:.96)-Math.min(1,distance)*(.16+.23*view);
    for(const file of files)c.drawImage(textures[file],0,0);
    c.globalAlpha=1;
    if(!jelly&&z===1){
      glow(red,12);line(798,359+dy,807,493+dy,red,5);glow(red,0);
      for(let i=0;i<6;i++)line(790,366+dy+i*21,812,377+dy+i*21,red,3);
    }
    if(!jelly)drawRims(z,distance,ink);
    c.restore();
  }
  if(reveal&&(session||photo.naturalWidth)){
    // Same framing as signal-plates.js. Keep the inks legible in side view.
    c.save();world(p.z);c.globalAlpha=reveal*(1-view)*.84;
    if(session)c.drawImage(photo,0,0,1280,720);else c.drawImage(photo,0,-83,1280,960);c.restore();
  }
  // A closer ink may cover a far rim. Keep its collision line visible.
  if(jelly)for(let z=2;z>=0;z--){
    c.save();world(z);
    drawRims(z,Math.abs(p.z-z),layers[z].ink);
    c.restore();
  }
}
function drawContour(s,ink,active){
  const color=colors[2-s.z],standing=s===p.floor;
  // A tapered lip of the source ink. Fade into the photo instead of
  // outlining the collision path, and expose its thickness in side view.
  const lip=new Path2D(),edge=new Path2D();
  lip.moveTo(s.l,s.y(s.l));edge.moveTo(s.l,s.y(s.l));
  for(let x=s.l+1;x<s.r;x++){
    lip.lineTo(x,s.y(x));edge.lineTo(x,s.y(x));
  }
  lip.lineTo(s.r,s.y(s.r));edge.lineTo(s.r,s.y(s.r));
  for(let x=s.r;x>s.l;x--){
    const t=(x-s.l)/(s.r-s.l);
    lip.lineTo(x,s.y(x)+(8+6*view)*Math.sin(Math.PI*t)**.66);
  }
  const shade=c.createLinearGradient(s.l,0,s.r,0);
  shade.addColorStop(0,color+'20');shade.addColorStop(.32,color);
  shade.addColorStop(.72,color);shade.addColorStop(1,color+'20');
  c.fillStyle=shade;c.fill(lip);
  c.save();c.clip(lip);
  c.strokeStyle='#07132b85';c.lineWidth=5;c.translate(0,4+3*view);c.stroke(edge);
  c.restore();
  const silk=c.createLinearGradient(s.l,0,s.r,0);
  silk.addColorStop(0,ink+'00');silk.addColorStop(.13,ink);
  silk.addColorStop(.5,active||standing?white:ink);
  silk.addColorStop(.87,ink);silk.addColorStop(1,ink+'00');
  c.lineJoin='round';c.strokeStyle=silk;
  c.lineWidth=active?2.8:standing?2.2:1.6;
  glow(color,active?7:3);c.stroke(edge);glow(color,0);
  if(active){
    // A shallow pool of reflected light stays attached to the contour
    // even when the side camera compresses it to a few pixels.
    const reflection=new Path2D(edge);
    for(let u=s.r;u>s.l;u--){
      const f=(u-s.l)/(s.r-s.l);
      reflection.lineTo(u,s.y(u)-22*Math.sin(f*Math.PI));
    }
    const centre=mid(s),height=s.y(centre);
    const halo=c.createRadialGradient(centre,height,0,centre,height,22);
    halo.addColorStop(0,'#fffff9a8');halo.addColorStop(.45,ink+'55');halo.addColorStop(1,ink+'00');
    c.fillStyle=halo;c.fill(reflection);
    // A small glint travels along the real contact edge.
    const t=still?.5:.5-.39*Math.cos(4*clock);
    const x=s.l+(s.r-s.l)*t;
    const light=c.createRadialGradient(x,s.y(x),0,x,s.y(x),9);
    light.addColorStop(0,white);light.addColorStop(1,'#ffffff00');
    c.strokeStyle=light;c.lineWidth=3.4;c.stroke(edge);
    c.fillStyle=light;c.fillRect(x-9,s.y(x)-7,18,10);
  }
}
function drawLink(){
  if(!link)return;
  const {from,next,age}=link;
  if(shortcut&&from===ledges[1]&&next===ledges[2])return;
  if(age<.22&&view>.05)return;
  const a=point(mid(from),from.y(mid(from)),from.z);
  const b=point(mid(next),next.y(mid(next)),next.z);
  const ink=layers[next.z].ink;
  c.save();
  if(age<.22){
    for(let i=0;i<7;i++){
      const t=clamp(age/.22-i*.042,0,1);
      c.globalAlpha=1-i/7;
      dot(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t-28*Math.sin(Math.PI*t),4-i*.4,ink);
    }
  }else{
    c.globalAlpha=1-next.open;
    glow(ink,10);
    for(const x of [next.l,next.r]){
      const v=point(x,next.y(x),next.z);
      dot(v.x,v.y,6,white);
    }
  }
  c.restore();
}
function onPlane(item){return Math.abs(p.z-item.z)<.24}
function drawImpact(item,col){
  const t=(clock-item.hit)/.28;
  if(still||!(t>=0&&t<1))return;
  const v=point(item.x,item.y,item.z);
  c.save();c.globalAlpha=1-t;
  c.strokeStyle=col;c.lineWidth=3*(1-t);
  c.beginPath();c.arc(v.x,v.y,12+25*t,0,2*Math.PI);c.stroke();
  c.restore();
}
function drawNoise(){
  for(const n of hazards){
    if(n.spent){drawImpact(n,red);continue;}
    const v=point(n.x,n.y,n.z),near=onPlane(n);
    c.save();c.translate(v.x,v.y);
    c.globalAlpha=near?1:.58;
    if(near)glow(red,10);
    const beat=still?0:Math.sin(clock*6);
    dot(0,0,12,dark);glow(red,0);
    for(const [x,y,r] of n.dots){
      const scale=1+.13*beat;
      box(x*scale-r/2,y*scale-r/2,r,r,red);
    }
    for(const side of [-1,1]){
      const x=side*(16+beat);
      line(x,-9,x,-15,red,2);line(x,-15,x-side*7,-15,red,2);
      line(x,9,x,15,red,2);line(x,15,x-side*7,15,red,2);
    }
    line(-4,-4,4,4,white,2);line(4,-4,-4,4,white,2);
    c.restore();
  }
}
function drawRims(z,distance,ink){
    if(imprint&&z===imprint.z){
      c.save();drawContour(imprint,ink,checkpoint===2||anchor===imprint);c.restore();
    }
    if(atFork()&&z===shortcut.z){
      c.save();
      const aiming=p.target===z||anchor===shortcut;
      c.globalAlpha=aiming?1:.16+.84*view;
      drawContour(shortcut,ink,aiming||view>.45);
      c.restore();
    }
    for(const s of ledges)if(s.z===z){
      const active=s.id===checkpoint+1;
      c.globalAlpha=active?1:1-.36*clamp(distance,0,1);
      const col=(!jelly&&!s.id)||(jelly&&active)?white:ink;
      if(jelly){
        c.save();
        if(shortcut&&s===ledges[2]&&lessonAt===null&&checkpoint<2)c.globalAlpha*=.2;
        drawContour(s,ink,active);c.restore();continue;
      }
      line(s.l,s.y(s.l),s.r,s.y(s.r),dark,10);
      glow(ink,active?16:5);line(s.l,s.y(s.l),s.r,s.y(s.r),col,5);glow(col,0);
      for(const x of [s.l,s.r])box(x-2,s.y(x)-5,4,10,col);
    }
}
// Palette silhouette and paint wells from the site's icon.svg.
const paletteShape=new Path2D('M31 5C47 5 60 15 60 29C60 39 53 44 46 42C41 40.5 37.5 43.5 39 49C40.5 55 36.5 59 29 58.5C15 57.5 4 46 4 31C4 16 15.5 5 31 5Z');
function dot(x,y,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
}
function paletteRunner(){
  const step=p.floor?Math.sin(clock*23)*Math.abs(p.vx)/286:1;
  const squash=p.floor?flash*.35:0;
  c.save();c.translate(p.x,p.y);c.scale(p.facing*(1+squash*.65),1-squash);
  for(const side of [-1,1]){
    const x=side*(7+step*6),y=-4-Math.max(0,side*step)*6;
    line(side*6,-18,x,y,dark,7);box(x-4,y-2,11,5,side===1?white:cyan);
  }
  c.translate(0,-33-Math.abs(step)*2+(p.floor?Math.sin(clock*4):0));
  c.rotate(clamp(p.vy/3600,-.2,.2)+Math.abs(p.vx)*.00035);
  line(-12,5,-33,2+Math.sin(clock*10)*4,red,6);
  line(-33,2+Math.sin(clock*10)*4,-46,-4+Math.cos(clock*10)*5,red,3);
  c.scale(.79,.79);c.translate(-32,-32);
  c.lineWidth=5;c.strokeStyle=dark;c.stroke(paletteShape);
  c.fillStyle=cyan;c.fill(paletteShape);c.translate(-3,-3);
  c.fillStyle='#F5F0E8';c.fill(paletteShape);
  for(const [i,[x,y]] of [[17,25],[30,15],[45,18]].entries()){
    const col=!jelly||drops[i].taken?colors[i]:'#68788c';
    dot(x,y,7,dark);dot(x,y,5,col);
  }
  dot(20,46,5,dark);dot(48,31,5,dark);dot(50,30,1.8,white);
  c.restore();
}
function drawDrops(){
  for(const d of drops){
    const col=colors[2-d.z],hot=onPlane(d);
    const age=(clock-d.hit)/.15;
    if(d.taken){
      drawImpact(d,col);
      if(still||age>=1)continue;
    }
    const pos=point(d.x,d.y,d.z),foot=point(p.x,p.y,p.z);
    const distance=Math.hypot(p.x-d.x,p.y-27-d.y);
    const pull=still?0:d.taken?.28+.72*age:hot?.28*clamp((56-distance)/20,0,1):0;
    const bob=still?0:Math.sin(clock*3+d.z)*2;
    c.save();
    c.translate(pos.x+(foot.x-pos.x)*pull,pos.y+(foot.y-28-pos.y)*pull+bob);
    if(d.taken)c.scale(1-age,1-age);
    c.globalAlpha=hot||d.taken?1:.61;
    glow(col,hot?18:4);dot(0,0,16,dark);glow(col,0);
    c.strokeStyle=hot?layers[d.z].ink:col;c.lineWidth=hot?2.6:1.5;c.stroke();
    c.beginPath();c.moveTo(0,-11);c.bezierCurveTo(0,-9,8,-2,8,2);
    c.bezierCurveTo(8,12,-8,12,-8,2);c.quadraticCurveTo(-8,-1,0,-11);
    c.fillStyle=col;c.fill();dot(-3,1,2,white);
    c.restore();
  }
  for(const a of burst){
    const v=point(a.x,a.y,a.z);
    box(v.x,v.y,a.life*17,3,a.col);
  }
}
function runner(){
  const m=matrix(p.z),s=p.floor;
  const l=s&&Math.max(s.l,p.x-12),r=s&&Math.min(s.r,p.x+12);
  const slope=s?clamp((m.b+m.d*(s.y(r)-s.y(l))/(r-l))/m.a,-.66,.66):0;
  if(!actor?.draw(c,p,clock,view,flash,drops,slope))paletteRunner();
}
function depthGuide(foot){
  if(view<.05)return;
  c.save();c.globalAlpha=view*view;
  const marks=layers.map((layer,i)=>point(p.x,p.y,i));
  marks.forEach(({x,y},i)=>{
    const {name,ink}=layers[i],here=jelly?onPlane({z:i}):p.floor?.z===i;
    const width=here?142:98;
    const bx=clamp(x-width/2,left+14,right-width-14);
    const above=!jelly&&foot.y>465;
    const by=jelly?530:clamp(above?y-126:y+38,topEdge+90,bottom-105);
    c.save();
    if(jelly)c.globalAlpha*=clamp((view-.65)/.35,0,1);
    box(bx,by,width,34,here?ink:dark);
    box(bx,by,width,3,ink);
    label('0'+(i+1)+' '+name+(here?' ·你':''),bx+10,by+24,18,here?dark:ink);
    c.restore();
  });
  c.restore();
}
// Stroke the actual support in screen pixels so its ends survive side foreshortening.
function highlightRim(rim,standing){
  const m=matrix(rim.z),edge=new Path2D(),ink=layers[rim.z].ink;
  const at=x=>new DOMPoint(x,rim.y(x)).matrixTransform(m);
  const a=at(rim.l),b=at(rim.r);
  edge.moveTo(a.x,a.y);
  for(let x=rim.l+2;x<rim.r;x+=2){
    const v=at(x);edge.lineTo(v.x,v.y);
  }
  edge.lineTo(b.x,b.y);
  c.save();c.lineCap='round';c.lineJoin='round';
  c.globalAlpha=standing?1:view;
  if(standing){
    // Keep the lower lit edge visible beneath the shoes as the plates turn.
    c.save();c.translate(0,4+5*view);
    c.strokeStyle=dark;c.lineWidth=12;c.stroke(edge);
    glow(ink,10);c.strokeStyle=ink;c.lineWidth=7;c.stroke(edge);
    c.strokeStyle=white;c.lineWidth=2;c.stroke(edge);
    c.restore();
  }
  c.strokeStyle=dark;c.lineWidth=standing?9:7;c.stroke(edge);
  glow(ink,standing?9:5);
  c.strokeStyle=ink;c.lineWidth=standing?6:4;c.stroke(edge);
  glow(ink,0);c.strokeStyle=white;c.lineWidth=standing?3:1.5;c.stroke(edge);
  if(standing)for(const v of [a,b]){
    line(v.x,v.y,v.x,v.y+4+5*view,ink,4);
    dot(v.x,v.y,2,white);
  }
  c.restore();
}
// The first ordinary jump demonstrates the same solid-to-hollow transfer
// used at the fork. The stamp follows the plate during a camera turn.
// Reuse the site's palette silhouette, offset inks and registration corners.
function stamp(v,ink,fill,alpha){
  c.save();c.translate(v.x,v.y);c.globalAlpha=alpha;
  c.beginPath();c.roundRect(-18,-17,36,34,8);c.fillStyle='#060f22de';c.fill();
  const inset=fill===1?0:still?2:2+Math.sin(clock*4)*1.5;
  for(const sx of [-1,1])for(const sy of [-1,1]){
    const x=sx*(17+inset),y=sy*(15+inset);
    line(x,y,x-sx*6,y,ink,2);line(x,y,x,y-sy*6,ink,2);
  }
  c.scale(.51,.51);c.translate(-32,-32);
  c.lineWidth=9;c.strokeStyle=dark;c.stroke(paletteShape);
  c.fillStyle=dark;c.fill(paletteShape);
  if(fill>0){
    c.save();c.clip(paletteShape);
    const y=61-60*fill;
    box(0,y,64,64,ink);
    if(fill<1)box(0,y,64,4,white);
    else if(!still){
      const x=(clock*54)%118-24;
      line(x,0,x-26,64,'#ffffff85',8);
    }
    c.restore();
    for(const [x,y] of [[17,25],[30,16],[45,20],[20,46]])dot(x,y,5,dark);
  }
  c.lineWidth=4;c.strokeStyle=fill?ink:white;
  if(!fill)c.setLineDash([10,4]);
  c.stroke(paletteShape);c.restore();
}
function printClues(){
  if(!shortcut)return;
  const lesson=checkpoint===1||checkpoint===0&&lessonAt===null;
  if(!lesson&&(!missedInk||drops[1].taken||!atFork()))return;
  const source=lesson?ledges[1]:ledges[2],dest=lesson?ledges[2]:blank;
  const start=lesson?lessonAt:printedAt;
  const t=start===null?0:still?1:clamp((clock-start)/.48,0,1);
  const ink=layers[dest.z].ink;
  const pulse=still?1:.83+.17*Math.cos(clock*4);
  const a=point(mid(source),source.y(mid(source)),source.z);
  const b=point(mid(dest),dest.y(mid(dest)),dest.z);
  a.y+=28;b.y+=28;
  if(!lesson&&anchor===shortcut&&start===null){
    // Keep the empty stamp clear of the runner in the front projection.
    b.x+=88*(1-view);
    b.y-=62*(1-view);
  }
  if(t<1){
    c.save();c.globalAlpha=pulse;c.setLineDash([5,4]);
    c.lineDashOffset=still?0:-clock*18;
    const ghost=new Path2D();
    for(let x=dest.l;x<=dest.r;x+=2){
      const v=point(x,dest.y(x),dest.z);
      ghost.lineTo(v.x,v.y);
    }
    c.strokeStyle=dark;c.lineWidth=6;c.stroke(ghost);
    c.strokeStyle=ink;c.lineWidth=3;c.stroke(ghost);c.restore();
  }
  if(start===null||still||clock-start<1.35){
    stamp(a,ink,1,pulse);
    stamp(b,ink,clamp((t-.68)/.32,0,1),pulse);
    if(t>0&&t<1){
      const fly=u=>{
        const f=u*u*(3-2*u);
        return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f-32*Math.sin(Math.PI*u)};
      };
      // Split into the photograph's three inks, then register on the blank.
      const spread=14*Math.sin(Math.PI*t);
      for(let i=0;i<3;i++){
        const pos=fly(t);
        pos.x+=(i-1)*spread;pos.y+=(i===1?-1:.5)*spread;
        c.save();c.translate(pos.x,pos.y);c.scale(.44,.44);c.translate(-32,-32);
        glow(colors[i],9);c.globalAlpha=.86;c.fillStyle=colors[i];c.fill(paletteShape);c.restore();
      }
    }else if(t===1&&!still){
      const f=(clock-start-.48)/.48;
      if(f<1){
        c.save();c.globalAlpha=1-f;glow(ink,9);
        c.strokeStyle=white;c.lineWidth=3-2*f;
        c.beginPath();c.ellipse(b.x,b.y-19,16+44*f,6+18*f,0,0,Math.PI*2);c.stroke();
        c.restore();
      }
    }
  }
}
// A gold beacon stays on the shortcut, never spanning the other plates.
function shortcutLight(){
  if(!shortcut||checkpoint!==2||!p.floor||imprint&&!drops[1].taken)return;
  const ink=layers[shortcut.z].ink;
  const v=point(mid(shortcut),shortcut.y(mid(shortcut)),shortcut.z);
  const phase=still?.5:(clock*.85)%1;
  c.save();c.globalAlpha=.88+.12*view;
  const halo=c.createRadialGradient(v.x,v.y,0,v.x,v.y,38);
  halo.addColorStop(0,ink+'ad');halo.addColorStop(1,ink+'00');
  box(v.x-38,v.y-38,76,76,halo);
  c.lineJoin='round';c.lineCap='round';
  for(let i=0;i<2;i++){
    const y=v.y-36+i*10+6*Math.sin(phase*Math.PI);
    c.beginPath();c.moveTo(v.x-9,y);c.lineTo(v.x,y+5);c.lineTo(v.x+9,y);
    c.strokeStyle=dark;c.lineWidth=6;c.stroke();
    glow(ink,8);c.strokeStyle=i?white:ink;c.lineWidth=3;c.stroke();glow(ink,0);
  }
  for(const x of [shortcut.l,shortcut.r]){
    const tip=point(x,shortcut.y(x),shortcut.z);
    glow(ink,7);dot(tip.x,tip.y,3,ink);
  }
  c.restore();
}
function lessonFor(next){
  let rim=next,tip='';
  if(anchor===shortcut&&!drops[1].taken&&!imprint){
    rim=ledges[2];tip='想补橙墨？回踩那枚实心调色盘吧。';
  }else if(checkpoint===2&&shortcut){
    if(imprint&&!drops[1].taken){
      rim=imprint;tip='新台阶印好了，去接住橙墨吧！';
    }else if(looking()){
      rim=shortcut;tip='看到金色双箭头了吗？那是条近路！';
    }else tip='想抄近路？按住 Shift 找金色双箭头。';
  }else if(checkpoint===0)tip='踩实心调色盘，看看空心的那枚！';
  else if(checkpoint===1)tip='看，刚才的空位印出了新台阶！';
  else if(next.id===ledges.length-1)tip='最后一跳，水母的伞顶就在前面！';
  else if(junctions.has(next.id)&&!still)
    tip=looking()?'亮边停住了，瞄准它再起跳。':'亮边会换层，按住 Shift 让它停住。';
  else tip=complete()?'三色齐了！沿着亮边向上跳吧。':'对准亮边，松开方向键就能刹车。';
  const d=rim.z-anchor.z,dx=mid(rim)-p.x;
  const keys=(d>0?'W':d<0?'S':'空格')+(Math.abs(dx)<24?'':dx>0?' + D':' + A');
  const move=d>0?'跳到离你更远的一层':d<0?'跳到离你更近的一层':'在同一层起跳';
  return {keys,move,tip,rim};
}
function coach(foot,next){
  if(!p.floor||view>.05&&view<.95)return;
  const {keys,move,tip,rim}=lessonFor(next);
  const message=keys+'  '+move+'。'+tip;
  if(hint.textContent!==message)hint.textContent=message;
  const start=checkpoint===1?lessonAt:checkpoint===2?printedAt:null;
  if(!still&&start!==null&&clock-start<.55)return;
  const paper='#fff7df',accent=layers[rim.z].ink;
  const w=326,h=82;
  // Choose the nearest free space above the head, moving sideways near the HUD.
  const obstacles=[rim,...drops.filter(d=>!d.taken),...hazards.filter(n=>!n.spent)];
  if(atFork())obstacles.push(shortcut,ledges[2],next);
  const spots=obstacles.map(o=>typeof o.y==='function'?point(mid(o),o.y(mid(o)),o.z):point(o.x,o.y,o.z));
  const head=foot.y-76;
  let best=Infinity,x,y,side;
  function consider(u,v,cost,dir=0){
    if(v<topEdge+84||u<left+12||u+w>right-12)return;
    for(const a of spots)if(a.x>u-34&&a.x<u+w+34&&a.y>v-42&&a.y<v+h+40)cost+=500;
    if(cost<best){best=cost;x=u;y=v;side=dir}
  }
  for(const rise of [0,45])for(const offset of [0,-105,105,-168,168]){
    consider(foot.x-w/2+offset,head-h-rise,rise+Math.abs(offset)*.4);
  }
  for(const dir of [-1,1]){
    const u=dir<0?foot.x-w-55:foot.x+55;
    consider(u,Math.max(topEdge+84,foot.y-h-37),92,dir);
    consider(u,Math.max(topEdge+84,foot.y-h+6),115,dir);
  }
  if(x===undefined)return;
  c.save();c.translate(x,y);
  const tail=clamp(foot.x-x,24,w-24);
  const frame=new Path2D();
  frame.moveTo(0,0);frame.lineTo(w-13,0);frame.lineTo(w,13);
  if(side===-1){frame.lineTo(w,37);frame.lineTo(w+17,54);frame.lineTo(w,56)}
  frame.lineTo(w,h);
  if(!side){
    frame.lineTo(tail+12,h);frame.lineTo(clamp(foot.x-x,-8,w+8),h+13);frame.lineTo(tail-10,h);
  }
  frame.lineTo(0,h);
  if(side===1){frame.lineTo(0,56);frame.lineTo(-17,54);frame.lineTo(0,37)}
  frame.closePath();
  c.save();c.translate(4,4);c.fillStyle=accent;c.fill(frame);c.restore();
  c.strokeStyle=dark;c.lineWidth=4;c.stroke(frame);c.fillStyle=paper;c.fill(frame);
  box(12,10,92,30,dark);label(keys,20,31,17,accent);
  label(move,115,32,18,dark);
  c.font='600 16px "IBM Plex Mono"';c.fillStyle='#283143';c.fillText(tip,14,67,w-26);
  c.restore();
}
function draw(){
  hint.hidden=jelly&&!won;
  c.setTransform(unit,0,0,unit,-left*unit,-topEdge*unit);
  city();
  if(jelly)drawLink();
  const foot=point(p.x,p.y,p.z);
  depthGuide(foot);
  const next=ledges[checkpoint+1];
  const ink=layers[p.target].ink;
  if(jelly&&p.floor)highlightRim(p.floor,true);
  if(next){
    if(jelly&&view>.01)highlightRim(next,false);
    if(atFork()&&checkpoint===2){
      if(imprint&&!drops[1].taken)highlightRim(imprint,false);
      else if(view>.01)highlightRim(shortcut,false);
    }
    const x=mid(next),y=next.y(x);
    const dest=point(x,y,next.z),d=next.z-anchor.z;
    const key=d>0?'W':d<0?'S':'SPACE';
    const color=layers[next.z].ink;
    if(!jelly){
      const side=point(p.x,p.y,p.z);
      const offset=66*clamp((100-Math.abs(side.x-dest.x))/40,0,1)*clamp((120-Math.abs(side.y-dest.y))/40,0,1);
      c.save();c.translate(dest.x+offset,Math.max(56,dest.y-18+Math.sin(clock*5)*4));
      const width=key==='SPACE'?84:42;
      box(-width/2,-51,width,33,dark);box(-width/2,-51,width,3,color);
      label(key,-key.length*6,-27,20,color);
      line(-offset-8,-12,-offset,-4,color,4);line(-offset,-4,8-offset,-12,color,4);c.restore();
      hint.textContent='落到 '+layers[next.z].name+' · '+key+(x>p.x+28?' + D':x<p.x-28?' + A':'')+'　松开方向键刹车';
    }
  }
  if(jelly){shortcutLight();printClues();drawNoise();drawDrops()}
  for(const a of trail){
    const t=point(a.x,a.y,a.z);
    c.save();
    c.globalAlpha=.4*clamp(1-(clock-a.time)/.19,0,1);
    c.translate(t.x,t.y);
    c.scale(a.facing*a.scale,a.scale);
    c.drawImage(a.image,-60,-83.7,120,100);
    c.restore();
  }
  if(!p.floor){
    for(const s of supports())if(s.z===p.target&&p.x>=s.l-8&&p.x<=s.r+8&&s.y(p.x)>p.y){
      const t=point(p.x,s.y(p.x),s.z);
      if(view<.05){c.setLineDash([4,6]);line(foot.x,foot.y,t.x,t.y,white,2);c.setLineDash([])}
      cross(t.x,t.y,white);
    }
  }
  c.save();c.translate(foot.x,foot.y);
  const size=(.92-.07*p.z)*(1.13-.16*view);
  c.scale(size,size);c.translate(-p.x,-p.y);
  glow('#040217',6);runner();c.restore();
  if(!jelly&&p.z>1.1){
    c.save();world(1);
    glow(red,11);line(798,359+dy,807,493+dy,red,5);glow(red,0);
    c.restore();
  }
  if(jelly&&next)coach(foot,next);
  if(flash)line(foot.x-30*flash,foot.y,foot.x+30*flash,foot.y,white,4);
  for(let y=topEdge;y<bottom;y+=4)box(left,y,right-left,1,'#04031a1c');
  c.save();c.translate(left+26,topEdge+24);
  label('SIGNAL',0,28,32,white,true);
  label(jelly?'02  /  水母':'02  /  入景',126,26,18,ink);
  if(session)label(session.record,270,26,16,white);
  c.globalAlpha=jelly&&jumps?0:1-.8*view;
  label('A 左  D 右    W 跳到更远一层    S 跳到更近一层    空格 同层跳    SHIFT 侧看    R 重来',0,59,16);
  c.restore();
  c.save();c.translate(right-232,topEdge+26);
  const layer=layers.findIndex((_,z)=>onPlane({z}));
  const location=jelly&&layer!==-1?'0'+(layer+1)+' '+layers[layer].name:p.floor?layers[p.floor.z].name:'空中';
  label(location+'    '+(checkpoint+1)+' / '+ledges.length,0,20,20,white);
  for(let i=0;i<ledges.length;i++)box(i*24,31,19,4,i<=checkpoint?layers[(i===checkpoint?anchor:ledges[i]).z].ink:'#475177');
  if(jelly){
    c.translate(-224,0);
    box(-8,0,201,34,'#07122ad9');
    label('INK  '+drops.filter(d=>d.taken).length+'/3',0,24,18);
    drops.forEach((d,i)=>{
      const x=107+i*32,col=colors[2-d.z];
      dot(x,17,10,col);if(!d.taken)dot(x,17,7,dark);
    });
  }
  c.restore();
  if(won){
    box(left,topEdge,right-left,bottom-topEdge,'#04061ca8');box(366,280,548,150,dark);
    label(jelly?(complete()?'TRUE COLOURS':'SURFACE REACHED'):'BACK TO THE LIGHT',416,352,48,yellow,true);
    label((jelly?jumps+' 跳 · '+drops.filter(d=>d.taken).length+'/3 色':'穿过三层街景')+'   /   坠落 '+falls+' 次   /   R 重新出发',426,395,19);
    hint.textContent=jelly?'已抵达水母伞盖':'已抵达黄色招牌';
  }
}
let last=performance.now(),animation;
function frame(now){
  let dt=Math.min(.06,(now-last)/1000);last=now;
  while(dt>0){const s=Math.min(dt,1/120);update(s);dt-=s}
  if(p.floor)trail=[];
  draw();
  if(actor&&!still&&!p.floor&&p.from!==p.target&&p.phase<1&&
      (!trail.length||clock-trail.at(-1).time>.055)){
    if(trail.length===3)trail.shift();
    const scale=.87*(.92-.07*p.z)*(1.13-.16*view);
    trail.push({x:p.x,y:p.y,z:p.z,facing:p.facing,scale,time:clock,image:actor.snapshot()});
  }
  animation=requestAnimationFrame(frame);
}
draw();
animation=requestAnimationFrame(frame);
return ()=>{
  hint.hidden=false;
  cancelAnimationFrame(animation);
  listen.abort();
  actor?.dispose();
  if(audio)audio.close();
};
}

const playerModule=import('./study/player.js').catch(()=>({}));
if(document.currentScript)playerModule.then(({createPlayer})=>startSignalGame(document,null,createPlayer));
else window.loadSignalGame=async()=>{
    const {createPlayer}=await playerModule;
    return (root,session)=>startSignalGame(root,session,createPlayer);
};
