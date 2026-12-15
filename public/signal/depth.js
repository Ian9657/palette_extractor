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
let unit,left,topEdge,right,bottom,overview;
// The side camera frames the union of the three projected rectangles.
// Reserve a header for the HUD and a separate strip for labels and controls.
function fitPlates(){
  const sx=.5,sy=.69,shear=.11,gap=340,rise=52;
  const width=1280*sx+2*gap,height=720*sy+1280*Math.abs(shear)+2*rise;
  const y0=topEdge+94,y1=bottom-114;
  const scale=Math.min((right-left-80)/width,(y1-y0)/height);
  return {a:sx*scale,b:shear*scale,d:sy*scale,gap:gap*scale,rise:rise*scale,
    x:640,y:(y0+y1)/2,labels:(y0+y1+height*scale)/2+12};
}
function resize(){
  const ratio=Math.min(devicePixelRatio,2);
  canvas.width=Math.round(canvas.clientWidth*ratio);
  canvas.height=Math.round(canvas.clientHeight*ratio);
  unit=Math.min(canvas.width/1280,canvas.height/720);
  left=(1280-canvas.width/unit)/2;
  topEdge=(720-canvas.height/unit)/2;
  right=1280-left;bottom=720-topEdge;
  overview=fitPlates();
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
const red='#ff586d';
const level=session?.level;
const chapter=!!level?.regions;
const jelly=session?session.scene==='jelly':Boolean(window.jellyRoute);
const manual=jelly||chapter;
const garage=level?.scene==='garage';
const blossom=level?.scene==='blossom';
let carried=false,lit=false,offset=0;
// Shift the baked rims by the difference between the demo and proof crops.
const dy=session&&!chapter?(level?.crop??(jelly?83:125))-session.cropTop:0;
const layers=manual?[
  {name:'近景',ink:'#ffe270',files:['text']},
  {name:'中景',ink:'#ff8553',files:['accent']},
  {name:'远景',ink:'#62efff',files:['primary']}
]:[
  {name:'近景',ink:yellow,files:['text','secondary']},
  {name:'中景',ink:red,files:['primary']},
  {name:'远景',ink:cyan,files:['accent']}
];
const colors=session?.colors||(jelly?['#3875DA','#ED6304','#F4A30A']:['#66ECF4','#E65F4C','#F4DC4A']);
if(chapter){
  layers[0].files=['text','secondary'];
  layers[1].files=['primary'];
  layers[2].files=['accent'];
  layers.forEach((layer,i)=>layer.ink=level.inks[i]);
}
const still=session?.still??matchMedia('(prefers-reduced-motion:reduce)').matches;
let actor;
try{actor=createPlayer?.(colors,still)}catch(error){console.warn('Using flat runner',error)}
// Coordinates traced on the original 1280 × 720 separations.
// The rim bridges small gaps between letters on a single sign.
const ledges=(session?.rims||(jelly && window.jellyRoute) || [
  [0,242,338,201,282],[1,466,523,392,394],[2,639,704,420,415],
  [1,917,1008,530,488],[0,1042,1093,374,354],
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
const hazards=jelly?(window.jellyNoise||[]).map(n=>({...n,y:n.y+dy,spent:false})):[];
let link=null,knock=0;
function connect(id,observed=false){
  if(!observed&&needsView(id)){
    offset=level?.align?.[id]*106||0;
    return;
  }
  const next=route[id+1];
  if(manual&&next)available.add(next);
  if(!manual||!next||next.open===1)return;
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
// The third rim is visited twice. The second contact prints the high rim.
let lessonAt=null,printedAt=null;
const mid=s=>s.centre;
const blank=shortcut?copyRim():null;
const route=shortcut?[...ledges.slice(0,3),shortcut,ledges[2],blank,...ledges.slice(5)]:ledges;
const available=new Set();
function supports(){return manual?[...available]:route}
function needsView(id){
  const inspect=chapter?level.inspect?.includes(id)||level.align?.[id]:shortcut&&(id===2||id===5);
  return !!inspect&&!available.has(route[id+1]);
}
function copyRim(){
  const source=ledges[2],ink=drops[1],centre=ink.x;
  const height=source.y(mid(source));
  return {id:4,open:1,z:ink.z,centre,l:centre-34,r:centre+34,
    y:x=>ink.y+52+(source.y(mid(source)+(x-centre)*.7)-height)*.5};
}
function printRim(){
  printedAt=clock;
  spark(mid(blank),blank.y(mid(blank)),blank.z,layers[blank.z].ink,20);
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
  carried=lit=false;offset=0;
  session?.onWin?.(false);
  lessonAt=printedAt=null;
  available.clear();available.add(route[0]);
  link=null;
  for(const n of hazards)n.spent=false;
  for(const s of new Set(route))s.grow?.(s===route[0]?1:0);
  spawn(0);
}
function spawn(id,floor=route[id]){
  // A direction held through a fall must not walk the new spawn off again.
  if(manual)for(const key of ['KeyA','KeyD','ArrowLeft','ArrowRight'])keys.delete(key);
  anchor=floor;knock=0;connect(id);
  checkpoint=id;buffer=null;burst=[];flash=0;
  const x=mid(floor);
  p={x,y:floor.y(x),z:floor.z,from:floor.z,target:floor.z,vx:0,vy:0,
    facing:1,floor,phase:1,coyote:manual?.15:.1,shifted:false,flight:0,queued:0};
  trail=[];won=false;
}
restart();
function leap(d){
  if(!manual){
    if(won||!p.floor)return;
    const next=route[checkpoint+1];
    if(next.z!==p.z+d){
      p.retry=true;
      return;
    }
    // The first photo teaches depth alone. Aim for the centre of each sign.
    p.launchX=p.x;p.launchY=p.y;p.flight=0;
    p.facing=mid(next)<p.x?-1:1;
  }
  if((p.floor||p.coyote>0)&&needsView(checkpoint)){buffer=null;return}
  if(won||p.target+d<0||p.target+d>2)return;
  if(!p.floor&&p.coyote<=0){
    if(!manual)return;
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
function cityStep(dt,dir){
  if(p.floor){
    p.vx=dir*165;
    if(dir){p.facing=dir;p.walked=true}
    p.x=clamp(p.x+p.vx*dt,p.floor.l+4,p.floor.r-4);
    p.y=p.floor.y(p.x);
    return;
  }
  const next=route[checkpoint+1],x=mid(next),y=next.y(x);
  const duration=.82,t=Math.min(1,(p.flight+=dt)/duration);
  const rise=105+Math.abs(y-p.launchY)*.26;
  p.phase=t;p.z=p.from+(p.target-p.from)*t*t*(3-2*t);
  p.vx=(x-p.launchX)/duration;
  p.vy=(y-p.launchY-4*rise*(1-2*t))/duration;
  p.x=p.launchX+(x-p.launchX)*t;
  p.y=p.launchY+(y-p.launchY)*t-4*rise*t*(1-t);
  if(t<1)return;
  p.floor=anchor=next;p.vx=p.vy=0;p.retry=p.walked=false;
  checkpoint=next.id;flash=.6;won=checkpoint===route.length-1;
  tone(160,won?1400:280+checkpoint*48,won?.7:.13);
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
  let dir=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
  if(manual){
    advanceLink(dt);
    if(p.floor&&needsView(checkpoint)&&looking()&&view>=.72){
      if(blossom){
        const before=offset;
        offset=clamp(offset+dir*real*170,-145,145);
        if(offset*before<=0||Math.abs(offset)<9)offset=0;
      }
      if(!offset){connect(checkpoint,true);tone(430,810,.18)}
    }
    if(blossom&&looking()&&p.floor){
      dir=0;p.vx=0;
    }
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
  if(!manual)return cityStep(dt,dir);
  knock=Math.max(0,knock-dt);
  // Give the impact a short impulse, then ease steering back in.
  const steering=(jelly&&p.floor&&!dir?6800:3400)*dt*clamp(1-knock/.065,0,1);
  p.vx+=clamp(dir*286-p.vx,-steering,steering);
  if(dir)p.facing=dir;
  if(!knock&&!dir&&!p.floor&&p.vy>0){
    const pad=supports().find(s=>s!==p.departed&&s.z===p.target&&Math.abs(mid(s)-p.x)<24&&s.y(p.x)>p.y);
    if(pad){p.vx=0;p.x+=(mid(pad)-p.x)*Math.min(1,dt*8)}
  }
  // The middle lessons let the player steer but brake at the intended rim.
  const target=route[checkpoint+1];
  if(chapter&&!p.floor&&target&&p.target===target.z){
    const dx=mid(target)-p.x;
    if(Math.abs(dx)<Math.max(3,Math.abs(p.vx*dt))||(!dir&&Math.abs(dx)<46)){
      p.vx=0;p.x+=dx*Math.min(1,dt*17);
    }
  }
  const oldX=p.x,oldY=p.y;
  p.x=clamp(p.x+p.vx*dt,0,1280);
  // A premature jump with a direction held should not walk off the rim.
  if(p.floor&&(chapter||needsView(checkpoint))){
    if(p.x<p.floor.l||p.x>p.floor.r)p.vx=0;
    p.x=clamp(p.x,p.floor.l,p.floor.r);
  }
  p.phase=Math.min(1,p.phase+dt/(p.shifted?.19:.52));
  p.z=p.from+(p.target-p.from)*p.phase**2*(3-2*p.phase);
  if(p.floor&&(p.x<p.floor.l-7||p.x>p.floor.r+7)){
    // Landing tolerance is wider than the walk-off margin. Do not
    // immediately recapture the ledge the runner just left.
    if(manual)p.departed=p.floor;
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
    if(chapter&&s!==anchor&&s!==target)continue;
    // A downward turn can put the next arc directly below the launch edge.
    if(chapter&&s===anchor&&target.z===anchor.z&&target.y(p.x)>anchor.y(p.x)&&
       p.x>=target.l&&p.x<=target.r)continue;
    if(s===p.departed||s.z!==p.target||p.phase<1||p.x<s.l-9||p.x>s.r+9)continue;
    if(oldY>s.y(oldX)+1||p.y<s.y(p.x)||p.vy<0)continue;
    if(manual){
      p.x=clamp(p.x,s.l,s.r);
      spark(p.x,s.y(p.x),s.z,layers[s.z].ink,10);
    }
    p.departed=null;p.floor=s;p.y=s.y(p.x);p.vy=0;p.coyote=manual?.15:.1;
    // An early visit to the third rim cannot count as the return trip.
    if(s===route[checkpoint+1])checkpoint++;
    else if(s!==anchor)checkpoint=s===ledges[2]&&printedAt===null?2:route.lastIndexOf(s);
    if(shortcut&&checkpoint===1&&lessonAt===null)lessonAt=clock;
    if(shortcut&&checkpoint===4&&printedAt===null)printRim();
    if(garage&&checkpoint===4&&!lit)carried=true;
    if(garage&&checkpoint===8&&carried){
      carried=false;lit=true;spark(p.x,p.y,p.z,'#ffcb38',26);
    }
    anchor=s;connect(checkpoint);
    flash=.6;won=checkpoint===route.length-1;
    tone(160,won?1400:280+checkpoint*48,won?.7:.13);
    break;
  }
  if(p.y>755){falls++;spawn(checkpoint,anchor);tone(240,48,.3)}
}
// Orthographic side view with continuous camera travel in X and Z.
function openness(){return view+(1-view)*turn*.32}
function matrix(z){
  // Keep normal jump tracking independent of the inspection camera.
  const t=chapter?0:turn*.32,side=view*view*(3-2*view);
  const sx=1.32-.44*t,sy=1.13-.34*t,shear=-.10*t;
  const focusX=640+1.32*(p.x-640-cam)+16*(p.z-camZ);
  const align=manual?(1-t)**2:0;
  let focusY=1.13*p.y-24+lift+16*camZ-32*(p.z-camZ)+(jelly?clamp((240-p.y)*.25,0,35):0);
  focusY=Math.max(jelly?144:166,focusY);
  const depth=chapter?0:32+116*t-29*align;
  const spacing=Math.min(depth,Math.max(26,(672-focusY)/Math.max(1,p.z)));
  // Keep the photo registered across planes until the side view opens.
  const margin=Math.max(0,(1280*sx-(right-left))/2);
  const dx=chapter ? 640-640*sx+clamp(focusX-640-sx*(p.x-640),-margin,margin)
    : focusX-sx*p.x+(z-p.z)*(16+34*t-14*align);
  const offsetY=focusY-sy*p.y-shear*p.x-(z-p.z)*spacing;
  const o=overview;
  const mix=(a,b)=>a+(b-a)*side;
  return new DOMMatrix([mix(sx,o.a),mix(shear,o.b),0,mix(sy,o.d),
    mix(dx,o.x-640*o.a+(z-1)*o.gap),
    mix(offsetY,o.y-640*o.b-360*o.d-(z-1)*o.rise)]);
}
function world(z){
  const m=matrix(z);
  c.transform(m.a,m.b,m.c,m.d,m.e,m.f);
}
function point(x,y,z){return new DOMPoint(x,y).matrixTransform(matrix(z))}
function city(){
  const sky=c.createLinearGradient(0,0,0,720);
  sky.addColorStop(0,chapter?'#0a0f1d':jelly?'#031636':'#080c22');
  sky.addColorStop(.52,chapter?'#16243a':jelly?'#073c79':'#352160');
  sky.addColorStop(1,chapter?'#0a1121':jelly?'#031126':'#080a20');
  box(left,topEdge,right-left,bottom-topEdge,sky);
  c.save();world(2.45);
  if(chapter){
    c.globalAlpha=.68;c.drawImage(textures.bg,0,0);
  }else if(jelly){
    c.globalAlpha=.28;c.drawImage(textures.bg,0,0);
    c.globalAlpha=.22;c.drawImage(textures.secondary,0,0);
  }else{c.globalAlpha=.09;c.drawImage(textures.bg,0,0)}
  c.globalAlpha=.83;c.drawImage(textures.k,0,0);
  c.restore();
  if(chapter&&view<1){
    c.save();world(1);c.globalAlpha=.62*(1-view);
    c.drawImage(photo,0,0,1280,720);c.restore();
  }
  for(let j=0;j<(chapter?0:160);j++){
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
    if(chapter)c.globalAlpha=.47+.37*view-.23*Math.min(1,distance);
    for(const file of files)c.drawImage(textures[file],0,0);
    if(chapter){
      c.globalAlpha=.85-.24*view*Math.min(1,distance);
      c.drawImage(session.details[z],0,0);
    }
    c.globalAlpha=1;
    c.restore();
  }
  if(reveal&&(session||photo.naturalWidth)){
    // Same framing as signal-plates.js. Keep the inks legible in side view.
    c.save();world(p.z);c.globalAlpha=reveal*(1-view)*.84;
    if(session)c.drawImage(photo,0,0,1280,720);else c.drawImage(photo,0,-83,1280,960);c.restore();
  }
}
// Sample the same contour used by collision, then add the printed face
// below it in screen pixels so a turned plate still has a readable edge.
function printEdge(s,active){
  const standing=s===p.floor,lit=standing||active;
  const ink=layers[s.z].ink,pigment=colors[2-s.z],m=matrix(s.z);
  const length=s.r-s.l;
  const at=t=>{
    const x=s.l+length*t;
    return {x:m.a*x+m.e,y:m.b*x+m.d*s.y(x)+m.f};
  };
  const a=at(0),b=at(1),steps=Math.ceil(length);
  const edge=new Path2D();
  edge.moveTo(a.x,a.y);
  for(let i=1;i<=steps;i++){
    const v=at(i/steps);edge.lineTo(v.x,v.y);
  }
  const face=new Path2D(edge);
  const thickness=standing?11+view*3:active?9:5;
  for(let i=steps;i>=0;i--){
    const t=i/steps,v=at(t);
    face.lineTo(v.x,v.y+thickness*Math.sin(Math.PI*t)**.52);
  }
  face.closePath();
  c.save();
  c.globalAlpha=lit?1:(!jelly&&s.id>checkpoint?.15:.35);
  c.lineJoin='round';
  c.fillStyle=dark;c.fill(face);
  c.save();c.clip(face);
  const dye=c.createLinearGradient(a.x,0,b.x,0);
  dye.addColorStop(0,pigment+'44');dye.addColorStop(.48,pigment);dye.addColorStop(1,pigment+'44');
  c.fillStyle=dye;c.fill(face);
  for(let x=a.x+2;x<b.x;x+=4){
    const v=at((x-a.x)/(b.x-a.x));
    for(let j=0;j<3;j++)dot(x+2*(j%2),v.y+4+j*3,.65+.26*j,'#07122b99');
  }
  c.restore();
  c.strokeStyle='#061027d9';c.lineWidth=lit?6:3;c.stroke(edge);
  c.strokeStyle=ink;c.lineWidth=lit?3:1.5;
  glow(ink,lit?6:0);c.stroke(edge);
  if(lit){
    // Still scenes retain a fixed glint. Landing light spreads along the rim.
    const v=standing?at(clamp((p.x-s.l)/length,0,1)):at(still?.5:.5-.38*Math.cos(clock*3));
    const radius=standing?16+(still?0:flash*32):13;
    const shine=c.createRadialGradient(v.x,v.y,0,v.x,v.y,radius);
    shine.addColorStop(0,white);shine.addColorStop(1,'#ffffff00');
    c.strokeStyle=shine;c.lineWidth=4;c.stroke(edge);
    if(active){
      c.fillStyle=shine;c.fillRect(v.x-radius,v.y-radius,2*radius,2*radius);
    }
  }
  c.restore();
}
function drawSteps(next){
  const visible=supports();
  for(const s of visible)if(s!==p.floor&&s!==next)printEdge(s,false);
  if(next&&visible.includes(next))printEdge(next,true);
  if(p.floor)printEdge(p.floor,false);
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
function runner(size){
  const m=matrix(p.z),s=p.floor;
  // Measure the ground under each shoe in the actor's own coordinate system.
  const scale=size*.87;
  const ground=dx=>{
    const x=clamp(p.x+dx*scale/m.a,s.l,s.r);
    return (m.b*(x-p.x)+m.d*(s.y(x)-p.y))/scale;
  };
  if(s){
    const angle=Math.atan((ground(9)-ground(-9))/18);
    c.save();c.translate(p.x,p.y);c.rotate(angle);
    c.beginPath();c.ellipse(0,1,Math.min(14,m.a*(s.r-s.l)/size/2),2.3,0,0,2*Math.PI);
    c.fillStyle='#05091ba8';c.fill();c.restore();
  }
  if(!actor?.draw(c,p,clock,view,flash,drops,s?ground:null))paletteRunner();
}
function depthGuide(){
  if(view<=.72)return;
  c.save();c.globalAlpha=clamp((view-.72)/.28,0,1);
  layers.forEach(({name,ink},i)=>{
    const here=onPlane({z:i}),width=here?142:98;
    const x=overview.x+(i-1)*overview.gap-width/2,y=overview.labels;
    box(x,y,width,34,here?ink:dark);
    box(x,y,width,3,ink);
    label('0'+(i+1)+' '+name+(here?' ·你':''),x+10,y+24,18,here?dark:ink);
  });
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
  if(!lesson&&checkpoint!==3&&checkpoint!==4)return;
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
    // An empty print has no solid edge. The dots recede as the ink arrives.
    c.save();c.globalAlpha=pulse*(1-t);
    const m=matrix(dest.z),width=dest.r-dest.l;
    const count=Math.max(5,Math.ceil(width*m.a/5));
    for(let i=0;i<=count;i++){
      const f=i/count,x=dest.l+width*f;
      const u=m.a*x+m.e,v=m.b*x+m.d*dest.y(x)+m.f;
      dot(u,v,2.2,dark);dot(u,v,1.25,ink);
      if(f>.12&&f<.88)dot(u+2,v+4,1,ink);
      if(f>.28&&f<.72)dot(u,v+8,.7,ink);
    }
    c.restore();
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
// Gold marks the turn back to the printing plate.
function shortcutLight(){
  if(!shortcut||checkpoint!==2||!p.floor||needsView(checkpoint))return;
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
function lessonFor(rim){
  if(chapter){
    if(needsView(checkpoint)){
      if(blossom&&looking())return {keys:offset>0?'A':'D',move:'按住方向键，让两片花瓣重合'};
      return {keys:'Shift',move:blossom?'按住侧看，找两片花瓣':'按住侧看，找转弯的落点'};
    }
    const jump=rim.z>anchor.z?'W':rim.z<anchor.z?'S':'空格';
    const dx=mid(rim)-p.x;
    const keys=jump+(Math.abs(dx)<28?'':dx>0?' + D':' + A');
    return {keys,move:level.hints[checkpoint]};
  }
  const d=rim.z-anchor.z,dx=mid(rim)-p.x;
  const jump=d>0?'W':d<0?'S':'空格';
  const keys=jump+(!jelly||Math.abs(dx)<24?'':dx>0?' + D':' + A');
  if(!jelly){
    if(p.retry)return {keys,move:d>0?'亮边在更远的一层':'亮边在更近的一层'};
    return [
      {keys,move:'欢迎来到霓虹城！',tip:'按 W，跳向照片深处的招牌。'},
      {keys,move:'再跳一层，就到远景了'},
      {keys,move:'跳回中景',tip:'按 S，朝屏幕这边跳一层。'},
      {keys,move:'跳到近景',tip:p.walked?'走到边缘会自动停下。':'也可以试试 A 向左、D 向右。'},
      {keys,move:'跳上后方的招牌'},
      {keys,move:'最后一跳，落在金色招牌上'}
    ][checkpoint];
  }
  if(needsView(checkpoint))return {keys:'Shift',move:checkpoint===2?'按住侧看，找金色箭头':'按住侧看，找下一道亮边'};
  const move=[
    '踩实心调色盘','跳上新印出的台阶','跳向金色箭头','回踩刚才的调色盘',
    drops[1].taken?'跳上新台阶':'跳上新台阶，接住橙墨','跳到近景的亮边','跳向中景','最后一跳，登上伞顶'
  ][checkpoint];
  return {keys,move,tip:checkpoint===0?'留意空心调色盘的变化。':null};
}
function coach(foot,rim){
  if(!p.floor||view>.05&&view<.95)return;
  const {keys,move,tip}=lessonFor(rim);
  const message=[keys,move,tip].filter(Boolean).join('  ');
  if(hint.textContent!==message)hint.textContent=message;
  const start=checkpoint===1?lessonAt:checkpoint===4?printedAt:null;
  if(!still&&start!==null&&clock-start<.55)return;
  const paper='#fff7df',accent=layers[rim.z].ink;
  c.save();c.font='600 17px "IBM Plex Mono"';
  const cap=Math.ceil(c.measureText(keys).width)+26;
  c.font='600 18px "IBM Plex Mono"';
  const w=Math.ceil(Math.max(38+cap+c.measureText(move).width,tip?300:0)),h=tip?78:50;
  c.restore();
  if(view>.95){
    c.save();c.translate(left+26,topEdge+61);
    box(0,0,cap,27,accent);label(keys,13,20,16,dark);
    const action=!jelly&&!checkpoint?'跳向更远的招牌':move;
    box(cap,0,w-cap,27,dark);label(action,cap+12,20,16,paper);
    c.restore();return;
  }
  // Choose the nearest free space above the head, moving sideways near the HUD.
  const obstacles=[rim,...drops.filter(d=>!d.taken),...hazards.filter(n=>!n.spent)];
  if(shortcut&&checkpoint===3)obstacles.push(blank);
  const spots=obstacles.map(o=>typeof o.y==='function'?point(mid(o),o.y(mid(o)),o.z):point(o.x,o.y,o.z));
  if(shortcut&&checkpoint===3){
    const mark=point(mid(blank),blank.y(mid(blank)),blank.z);
    spots.push({x:mark.x+88*(1-view),y:mark.y+28-62*(1-view)});
  }
  for(const x of [rim.l,rim.r])spots.push(point(x,rim.y(x),rim.z));
  const head=foot.y-76;
  let best=Infinity,x,y,side;
  function consider(u,v,cost,dir=0){
    if(v<topEdge+84||u<left+12||u+w>right-12)return;
    for(const a of spots)if(a.x>u-34&&a.x<u+w+34&&a.y>v-42&&a.y<v+h+40)cost+=500;
    if(cost<best){best=cost;x=u;y=v;side=dir}
  }
  for(const rise of [0,32,60])for(const offset of [0,-105,105,-168,168]){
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
  if(side===-1){frame.lineTo(w,h/2-8);frame.lineTo(w+17,h/2+6);frame.lineTo(w,h/2+9)}
  frame.lineTo(w,h);
  if(!side){
    frame.lineTo(tail+12,h);frame.lineTo(clamp(foot.x-x,-8,w+8),h+13);frame.lineTo(tail-10,h);
  }
  frame.lineTo(0,h);
  if(side===1){frame.lineTo(0,h/2+9);frame.lineTo(-17,h/2+6);frame.lineTo(0,h/2-8)}
  frame.closePath();
  c.save();c.translate(4,4);c.fillStyle=accent;c.fill(frame);c.restore();
  c.strokeStyle=dark;c.lineWidth=4;c.stroke(frame);c.fillStyle=paper;c.fill(frame);
  box(10,10,cap,30,dark);label(keys,23,31,17,accent);
  label(move,cap+21,32,18,dark);
  c.font='600 16px "IBM Plex Mono"';c.fillStyle='#283143';if(tip)c.fillText(tip,14,64,w-26);
  c.restore();
}
function sceneEffects(foot,next){
  c.save();
  const pos=s=>point(mid(s),s.y(mid(s)),s.z);
  if(garage){
    const gold='#ffcf38';
    for(const id of [4,8]){
      const ring=session.rims[id][6];
      const on=id===4?!carried&&!lit:lit;
      c.save();world(route[id].z);
      c.strokeStyle=gold;c.lineWidth=2;
      glow(gold,on?16:0);
      dot(ring.x,ring.y,ring.r,on?'#ffce3888':'#080d2033');c.stroke();
      c.restore();
    }
    if(carried){glow(gold,14);dot(foot.x-24*p.facing,foot.y-27,8,gold);dot(foot.x-26*p.facing,foot.y-29,3,white)}
    if(lit){
      const a=pos(route[8]),b=pos(route[9]);
      const gradient=c.createLinearGradient(a.x,a.y,b.x,b.y);
      gradient.addColorStop(0,'#ffec7db0');gradient.addColorStop(1,'#ffdc4812');
      c.fillStyle=gradient;c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x-55,b.y);c.lineTo(b.x+55,b.y);c.fill();
    }
  }
  if(blossom&&needsView(checkpoint)&&view>.7){
    const v=pos(next);
    for(const shift of [0,offset]){
      c.beginPath();
      for(let i=0;i<100;i++){
        const a=i*Math.PI/50,r=17+5*Math.cos(5*a);
        c.lineTo(v.x+shift+r*Math.cos(a),v.y+r*Math.sin(a));
      }
      c.closePath();c.lineWidth=3;c.strokeStyle=shift?'#ffc2ea':white;
      c.fillStyle=shift?'#ec5ec998':'#160b2699';c.fill();c.stroke();
    }
  }
  if(level.scene==='concert'&&next){
    const v=pos(next);
    const beam=c.createLinearGradient(v.x,topEdge,v.x,v.y);
    beam.addColorStop(0,'#c4f5ff00');beam.addColorStop(1,'#dcfaff42');
    c.fillStyle=beam;c.beginPath();c.moveTo(v.x-140,topEdge);c.lineTo(v.x-38,v.y);c.lineTo(v.x+38,v.y);c.fill();
  }
  c.restore();
}
function draw(){
  hint.hidden=true;
  c.setTransform(unit,0,0,unit,-left*unit,-topEdge*unit);
  city();
  if(manual)drawLink();
  const foot=point(p.x,p.y,p.z);
  depthGuide();
  const next=route[checkpoint+1];
  const ink=layers[p.target].ink;
  drawSteps(next);
  if(!manual&&next){
    const v=point(mid(next),next.y(mid(next)),next.z);
    const y=v.y-19+(still?0:3*Math.sin(clock*4));
    c.save();glow(layers[next.z].ink,8);
    line(v.x-8,y-5,v.x,y+2,white,3);line(v.x,y+2,v.x+8,y-5,white,3);
    c.restore();
  }
  if(chapter)sceneEffects(foot,next);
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
  if(jelly&&!p.floor){
    for(const s of supports())if(s.z===p.target&&p.x>=s.l-8&&p.x<=s.r+8&&s.y(p.x)>p.y){
      const t=point(p.x,s.y(p.x),s.z);
      dot(t.x,t.y,3,white);
    }
  }
  c.save();c.translate(foot.x,foot.y);
  const size=(.92-.07*p.z)*(1.13-.16*view);
  c.scale(size,size);c.translate(-p.x,-p.y);
  glow('#040217',6);runner(size);c.restore();
  if(next)coach(foot,next);
  for(let y=topEdge;y<bottom;y+=4)box(left,y,right-left,1,'#04031a1c');
  if(chapter){
    const veil=c.createLinearGradient(0,topEdge,0,topEdge+115);
    veil.addColorStop(0,'#040918e8');veil.addColorStop(.5,'#04091894');veil.addColorStop(1,'#04091800');
    box(left,topEdge,right-left,115,veil);
  }
  c.save();c.translate(left+26,topEdge+24);
  label('SIGNAL',0,28,32,white,true);
  label(level?level.number+'  /  '+level.title:jelly?'06  /  水母':'01  /  霓虹城市',126,26,18,ink);
  if(session)label(session.record,320,26,16,white);
  c.globalAlpha=jumps?0:1-view;
  if(!manual)label('W 跳远一层    S 跳近一层    A 向左    D 向右',0,59,16);
  else label('A 左  D 右    W 跳到更远一层    S 跳到更近一层    空格 同层跳    SHIFT 侧看    R 重来',0,59,16);
  c.restore();
  c.save();c.translate(right-232,topEdge+26);
  const layer=layers.findIndex((_,z)=>onPlane({z}));
  const location=layer!==-1?'0'+(layer+1)+' '+layers[layer].name:'空中';
  label(location+'    '+(checkpoint+1)+' / '+route.length,0,20,20,white);
  for(let i=0;i<route.length;i++)box(i*22,31,17,4,i<=checkpoint?layers[route[i].z].ink:'#475177');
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
    session?.onWin?.(true);
    if(level){
      box(left,topEdge,right-left,bottom-topEdge,'#04061c88');
      box(380,277,520,160,dark);box(380,277,520,4,ink);
      label(level.number+'  /  '+level.title+'  ·  完成',416,348,34,white,true);
      label((jelly?'油墨 '+drops.filter(d=>d.taken).length+'/3   ·   ':'')+jumps+' 跳    /    R 重新出发',416,399,18,ink);
      return;
    }
    box(left,topEdge,right-left,bottom-topEdge,'#04061ca8');box(366,280,548,150,dark);
    label(jelly?(complete()?'TRUE COLOURS':'SURFACE REACHED'):'霓虹城市  ·  通关',416,352,48,yellow,true);
    label((jelly?jumps+' 跳 · '+drops.filter(d=>d.taken).length+'/3 色'+'   /   坠落 '+falls+' 次':'你穿过了照片里的三层街景')+'   /   R 重新出发',426,395,19);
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
