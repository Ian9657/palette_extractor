'use strict';
const canvas=document.querySelector('canvas'), c=canvas.getContext('2d');
const hint=document.querySelector('#hint'), sound=document.querySelector('#sound');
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
const full=document.querySelector('#full');
full.onclick=async()=>{
  full.blur();
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{full.textContent='请使用浏览器全屏'}
};
document.onfullscreenchange=()=>full.textContent=document.fullscreenElement?'F 退出全屏':'F 全屏 ⛶';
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
onresize=()=>{resize();draw()};resize();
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
const jelly=Boolean(window.jellyRoute);
const layers=jelly?[
  {name:'近景',ink:'#ffe270',files:['text']},
  {name:'中景',ink:'#ff8553',files:['accent']},
  {name:'远景',ink:'#62efff',files:['primary']}
]:[
  {name:'近景',ink:yellow,files:['text','secondary']},
  {name:'中景',ink:red,files:['primary']},
  {name:'远景',ink:cyan,files:['accent']}
];
// Coordinates traced on the original 1280 × 720 separations.
// The rim bridges small gaps between letters on a single sign.
const ledges=(window.jellyRoute || [
  [0,242,338,201,282],[1,466,523,392,394],[2,639,704,420,415],
  [2,824,856,533,533],[1,917,1008,530,488],[0,1042,1093,374,354],
  [1,1036,1135,276,211],[0,1141,1253,129,103]
]).map(([z,l,r,a,b],id)=>({z,l,r,id,y:x=>a+(b-a)*clamp((x-l)/(r-l),0,1)}));
const textures={};
for(const name of ['bg','k',...(jelly?['secondary']:[]),...layers.flatMap(l=>l.files)]){
  const img=new Image();img.src=(jelly?'jelly/':'')+name+'.png';textures[name]=img;
}
const keys=new Set();
let p,checkpoint,won,clock=0,view=0,cam=-335,camZ=0,lift=0,turn=0,viewSpeed=0,flash=0,trail=[],falls=0;
const mid=s=>(s.l+s.r)/2;
function spawn(id){
  checkpoint=id;
  const floor=ledges[id],x=mid(floor);
  p={x,y:floor.y(x),z:floor.z,from:floor.z,target:floor.z,vx:0,vy:0,
    facing:1,floor,phase:1,coyote:.1};
  trail=[];won=false;
}
spawn(0);
function leap(d){
  if(won||(!p.floor&&p.coyote<=0)||p.target+d<0||p.target+d>2)return;
  p.from=p.z;p.target+=d;p.phase=0;p.vy=-785;p.floor=null;p.coyote=0;
  tone(d?200:320,d>0?920:d<0?100:620,.26);
}
const looking=()=>keys.has('ShiftLeft')||keys.has('ShiftRight');
onkeydown=e=>{
  if(e.target.tagName==='BUTTON')return;
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
  if(e.repeat)return;
  if(e.code==='KeyF')return full.click();
  if(e.code==='KeyM')return sound.click();
  wake();keys.add(e.code);
  if(['KeyW','ArrowUp'].includes(e.code))leap(1);
  if(['KeyS','ArrowDown'].includes(e.code))leap(-1);
  if(e.code==='Space')leap(0);
  if(e.code==='KeyR'){spawn(0);falls=0}
};
onkeyup=e=>keys.delete(e.code);
onblur=()=>keys.clear();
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
  if(won)return;
  const dir=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
  p.vx+=clamp(dir*286-p.vx,-dt*3400,dt*3400);
  if(dir)p.facing=dir;
  if(!dir&&!p.floor&&p.vy>0){
    const pad=ledges.find(s=>s.z===p.target&&Math.abs(mid(s)-p.x)<24&&s.y(p.x)>p.y);
    if(pad){p.vx=0;p.x+=(mid(pad)-p.x)*Math.min(1,dt*8)}
  }
  const oldX=p.x,oldY=p.y;
  p.x=clamp(p.x+p.vx*dt,0,1280);
  p.phase=Math.min(1,p.phase+dt/.52);
  p.z=p.from+(p.target-p.from)*p.phase**2*(3-2*p.phase);
  // The red vertical strip of the centre tower blocks the middle lane.
  if(!jelly&&p.target===1&&p.y>300&&p.y<540&&Math.abs(p.x-802)<16){
    p.x=oldX<802?786:818;p.vx=0;
  }
  if(p.floor&&(p.x<p.floor.l-7||p.x>p.floor.r+7))p.floor=null;
  if(p.floor){p.y=p.floor.y(p.x);return}
  p.coyote-=dt;p.vy+=1540*dt;p.y+=p.vy*dt;
  for(const s of ledges){
    if(s.z!==p.target||p.phase<1||p.x<s.l-9||p.x>s.r+9)continue;
    if(oldY>s.y(oldX)+1||p.y<s.y(p.x)||p.vy<0)continue;
    p.floor=s;p.y=s.y(p.x);p.vy=0;p.coyote=.1;
    checkpoint=s.id;flash=.6;won=s.id===ledges.length-1;
    tone(160,won?1400:280+s.id*48,won?.7:.13);
    break;
  }
  if(p.y>755){falls++;spawn(checkpoint);tone(240,48,.3)}
}
// Orthographic side view with continuous camera travel in X and Z.
function openness(){return view+(1-view)*turn*.32}
function matrix(z){
  // Pivot around the runner's feet. Zoom and shear only the offsets from
  // that point, so holding Shift cannot sweep the runner across the screen.
  const t=openness(),side=view*view*(3-2*view);
  const sx=1.32-.44*t-.50*side,sy=1.13-.34*t-.10*side;
  const shear=-.10*t+.245*side;
  const focusX=640+1.32*(p.x-640-cam)+16*(p.z-camZ);
  const align=jelly?(1-t)**2:0;
  const focusY=1.13*p.y-24+lift+16*camZ-32*(p.z-camZ)+(jelly?clamp((240-p.y)*.25,0,35):0);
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
      glow(red,12);line(798,359,807,493,red,5);glow(red,0);
      for(let i=0;i<6;i++)line(790,366+i*21,812,377+i*21,red,3);
    }
    if(!jelly)drawRims(z,distance,ink);
    c.restore();
  }
  // A closer ink may cover a far rim. Keep its collision line visible.
  if(jelly)for(let z=2;z>=0;z--){
    c.save();world(z);
    drawRims(z,Math.abs(p.z-z),layers[z].ink);
    c.restore();
  }
}
function drawRims(z,distance,ink){
    for(const s of ledges)if(s.z===z){
      const active=s.id===checkpoint+1;
      c.globalAlpha=active?1:1-.36*clamp(distance,0,1);
      const col=(!jelly&&!s.id)||(jelly&&active)?white:ink;
      line(s.l,s.y(s.l),s.r,s.y(s.r),dark,10);
      glow(ink,active?16:5);line(s.l,s.y(s.l),s.r,s.y(s.r),col,5);glow(col,0);
      for(const x of [s.l,s.r])box(x-2,s.y(x)-5,4,10,col);
    }
}
function runner(){
  c.save();c.translate(Math.round(p.x),Math.round(p.y));c.scale(p.facing,1);
  const step=p.floor?Math.sin(clock*22)*Math.abs(p.vx)/286:1;
  c.translate(0,Math.abs(step)*-2);
  line(-2,-18,-5-step*8,-3,'#a8b6e8',7);line(2,-18,5+step*7,-3,white,7);
  box(-9,-35,18,21,dark);box(-6,-35,12,18,white);
  line(-5,-32,-13,-21,white,5);
  box(-8,-51,19,16,dark);box(-7,-52,17,7,white);box(-8,-48,7,12,white);
  glow(cyan,10);box(2,-43,11,4,cyan);glow(cyan,0);
  line(-3,-34,-26,-31+Math.sin(clock*9)*3,'#ff285e',5);
  line(-25,-31+Math.sin(clock*9)*3,-41,-36+Math.sin(clock*11)*4,'#ff285e',3);
  box(-9,-36,18,5,'#ff285e');c.restore();
}
// Project one registration point through all plates. The highlighted
// intersection is the player's actual depth, even during a jump.
function depthGuide(foot){
  if(view<.05)return;
  c.save();c.globalAlpha=view*view;
  const marks=layers.map((layer,i)=>point(p.x,p.y,i));
  c.setLineDash([6,7]);
  line(marks[0].x,marks[0].y,marks[2].x,marks[2].y,white,2);
  c.setLineDash([]);
  marks.forEach(({x,y},i)=>{
    const {name,ink}=layers[i],here=p.floor?.z===i;
    const width=here?142:98;
    const bx=clamp(x-width/2,left+14,right-width-14);
    const target=ledges[checkpoint+1];
    const landing=target&&point(mid(target),target.y(mid(target)),target.z);
    let above=foot.y>465;
    if(jelly&&landing&&Math.abs(x-landing.x)<115){
      above=landing.y>y+30;
    }
    const by=clamp(above?y-126:y+38,topEdge+90,bottom-105);
    line(x,y,x,above?by+34:by,ink,2);
    if(!here)cross(x,y,ink);
    box(bx,by,width,34,here?ink:dark);
    box(bx,by,width,3,ink);
    label('0'+(i+1)+' '+name+(here?' ·你':''),bx+10,by+24,18,here?dark:ink);
  });
  glow(white,10);c.strokeStyle=white;c.lineWidth=3;c.beginPath();
  c.ellipse(foot.x,foot.y,24,7,0,0,Math.PI*2);c.stroke();c.restore();
}
function draw(){
  c.setTransform(unit,0,0,unit,-left*unit,-topEdge*unit);
  city();
  const foot=point(p.x,p.y,p.z);
  depthGuide(foot);
  const next=ledges[checkpoint+1];
  const ink=layers[p.target].ink;
  if(next){
    const x=mid(next),y=next.y(x);
    const dest=point(x,y,next.z),d=next.z-ledges[checkpoint].z;
    const key=d>0?'W':d<0?'S':'SPACE';
    const color=layers[next.z].ink;
    if(view>.001){
      // Separate the lateral distance from the depth change at the landing.
      const source=ledges[checkpoint];
      const start=point(mid(source),source.y(mid(source)),source.z);
      const guide=point(x,y,source.z);
      c.save();c.globalAlpha=view*.92;
      c.setLineDash([5,7]);
      line(start.x,start.y,guide.x,guide.y,white,1.5);
      c.setLineDash([]);
      if(d){
        cross(guide.x,guide.y,white);
        line(guide.x,guide.y,dest.x,dest.y,color,2);
        for(let j=0;j<4;j++){
          const f=(j+clock*2)%4/4;
          box(guide.x+(dest.x-guide.x)*f-3,guide.y+(dest.y-guide.y)*f-3,6,6,color);
        }
      }
      c.restore();
    }
    const side=point(p.x,p.y,p.z);
    const offset=66*clamp((100-Math.abs(side.x-dest.x))/40,0,1)*clamp((120-Math.abs(side.y-dest.y))/40,0,1);
    c.save();c.translate(dest.x+offset,Math.max(56,dest.y-18+Math.sin(clock*5)*4));
    const width=key==='SPACE'?84:42;
    box(-width/2,-51,width,33,dark);box(-width/2,-51,width,3,color);
    label(key,-key.length*6,-27,20,color);
    line(-offset-8,-12,-offset,-4,color,4);line(-offset,-4,8-offset,-12,color,4);c.restore();
    hint.textContent='落到 '+layers[next.z].name+' · '+key+(x>p.x+28?' + D':x<p.x-28?' + A':'')+'　松开方向键刹车';
  }
  for(const [j,a] of trail.entries()){
    const t=point(a.x,a.y,a.z);
    c.globalAlpha=j/12;box(t.x-4,t.y-37,8,22,ink);
  }
  c.globalAlpha=1;
  if(!p.floor){
    for(const s of ledges)if(s.z===p.target&&p.x>=s.l-8&&p.x<=s.r+8&&s.y(p.x)>p.y){
      const t=point(p.x,s.y(p.x),s.z);
      c.setLineDash([4,6]);line(foot.x,foot.y,t.x,t.y,white,2);c.setLineDash([]);
      cross(t.x,t.y,white);
    }
  }
  c.save();c.translate(foot.x,foot.y);
  const size=(.92-.07*p.z)*(1.13-.16*view);
  c.scale(size,size);c.translate(-p.x,-p.y);
  glow('#040217',6);runner();c.restore();
  if(!jelly&&p.z>1.1){
    c.save();world(1);
    glow(red,11);line(798,359,807,493,red,5);glow(red,0);
    c.restore();
  }
  if(flash)line(foot.x-30*flash,foot.y,foot.x+30*flash,foot.y,white,4);
  for(let y=topEdge;y<bottom;y+=4)box(left,y,right-left,1,'#04031a1c');
  c.save();c.translate(left+26,topEdge+24);
  label('SIGNAL',0,28,32,white,true);
  label(jelly?'02  /  水母':'02  /  入景',126,26,18,ink);
  c.globalAlpha=1-.8*view;
  label('A D  移动    W  往里跳    S  往外跳    SPACE  同层跳    SHIFT  侧视    R  重来',0,59,16);
  c.restore();
  c.save();c.translate(right-232,topEdge+26);
  label((p.floor?layers[p.floor.z].name:'空中')+'    '+(checkpoint+1)+' / '+ledges.length,0,20,20,white);
  for(let i=0;i<ledges.length;i++)box(i*24,31,19,4,i<=checkpoint?layers[ledges[i].z].ink:'#475177');
  c.restore();
  if(won){
    box(left,topEdge,right-left,bottom-topEdge,'#04061ca8');box(366,280,548,150,dark);
    label(jelly?'SURFACE REACHED':'BACK TO THE LIGHT',416,352,48,yellow,true);
    label((jelly?'穿过水母印版':'穿过三层街景')+'   /   坠落 '+falls+' 次   /   R 重新出发',426,395,19);
    hint.textContent=jelly?'已抵达水母伞盖':'已抵达黄色招牌';
  }
}
let last=performance.now();
function frame(now){
  let dt=Math.min(.06,(now-last)/1000);last=now;
  while(dt>0){const s=Math.min(dt,1/120);update(s);dt-=s}
  if(p.floor)trail=[];else trail.push({x:p.x,y:p.y,z:p.z});
  if(trail.length>10)trail.shift();
  draw();requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
