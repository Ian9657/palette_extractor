'use strict';
const canvas=document.querySelector('canvas'), c=canvas.getContext('2d');
const hint=document.querySelector('#hint'), sound=document.querySelector('#sound');
const yellow='#ffed50', cyan='#51f5ff', white='#f2faff', dark='#090d20';
const inks=['#483b84','#fb466c',yellow,cyan,'#d1caff','#070924'];
const names=['bg','primary','secondary','accent','text','k'];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const plates=names.map((name,i)=>{
  const img=new Image(), layer=document.createElement('canvas');
  layer.width=1280; layer.height=720;
  img.onload=()=>{
    const g=layer.getContext('2d');
    g.drawImage(img,0,0);
    g.globalCompositeOperation='source-in';
    g.fillStyle=inks[i]; g.fillRect(0,0,1280,720);
    if(!i||i===5){
      g.globalCompositeOperation='destination-out';
      const fade=g.createLinearGradient(0,0,0,510);
      fade.addColorStop(0,'black');fade.addColorStop(1,'transparent');
      g.fillStyle=fade;g.fillRect(0,0,1280,510);
    }
  };
  img.src=name+'.png';
  return layer;
});
let audio, muted=false;
function tone(hz,end,duration=.14){
  if(muted||!audio)return;
  const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;
  o.type='triangle';o.frequency.value=hz;o.frequency.exponentialRampToValueAtTime(end,t+duration);
  g.gain.value=.11;g.gain.exponentialRampToValueAtTime(.001,t+duration);
  o.connect(g).connect(audio.destination);o.start();o.stop(t+duration);
}
function wake(){if(window.AudioContext) audio??=new AudioContext()}
sound.onclick=()=>{wake();muted=!muted;sound.textContent='◖ AUDIO '+(muted?'OFF':'ON');tone(300,600);sound.blur()};
document.querySelector('#full').onclick=e=>{
  e.currentTarget.blur();
  if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen?.();
};
const start={x:0,y:514,w:306},exit={x:985,y:404,w:295};
const signs=[{home:123,x:123,y:458,w:169,color:yellow},{home:1010,x:1010,y:354,w:169,color:cyan}];
const solids=[start,exit,...signs],keys=new Set();
let p,open=0,selected=0,drag=null,won,flash=0,clock=0,particles=[],trail=[],buffer,grace;
function spawn(reset){
  if(reset)signs.forEach(s=>s.x=s.home);
  p={x:70,y:start.y,vx:0,vy:0,facing:1,floor:start};
  won=false;buffer=0;grace=.1;trail=[];drag=null;
}
spawn(true);
const expanded=()=>keys.has('ShiftLeft')||keys.has('ShiftRight');
function transition(){flash=1;drag=null;expanded()?tone(110,820,.26):tone(490,42,.21)}
onkeydown=e=>{
  if(e.target.tagName==='BUTTON')return;
  if(['Space','ArrowLeft','ArrowRight','ArrowUp'].includes(e.code))e.preventDefault();
  if(e.repeat)return;
  wake(); const was=expanded(); keys.add(e.code);
  if(was!==expanded())transition();
  if(['Space','KeyW','ArrowUp'].includes(e.code))buffer=.14;
  if(e.code==='KeyR')spawn(true);
  if(e.code==='Digit1'||e.code==='Digit2')selected=Number(e.code.slice(-1))-1;
};
onkeyup=e=>{const was=expanded();keys.delete(e.code);if(was!==expanded())transition()};
onblur=()=>{keys.clear();drag=null;buffer=0};
// Orthographic projection. Pointer inversion uses the same basis as drawing.
function projection(i){
  const d=i-2.5,t=open*open*(3-2*open);
  return new DOMMatrix([1-.34*t,-.095*t,0,1-.29*t,(217-d*76)*t,(166+d*30)*t]);
}
function cursor(e){
  const r=canvas.getBoundingClientRect();
  return new DOMPoint((e.clientX-r.left)*1280/r.width,(e.clientY-r.top)*720/r.height);
}
function moveSign(s,x){
  const next=clamp(x,45,1066);
  if(p.floor===s)p.x+=next-s.x;
  s.x=next;
}
canvas.onpointerdown=e=>{
  wake();if(!expanded()||won)return;
  const mouse=cursor(e);
  for(const i of [1,0]){
    const s=signs[i],m=mouse.matrixTransform(projection(i+2).inverse());
    if(m.x>s.x-14&&m.x<s.x+s.w+14&&m.y>s.y-24&&m.y<s.y+76){selected=i;break}
  }
  drag={x:mouse.x,base:signs[selected].x,i:selected};
  canvas.setPointerCapture(e.pointerId);tone(250,420);
};
canvas.onpointermove=e=>{
  if(drag)moveSign(signs[drag.i],drag.base+(cursor(e).x-drag.x)/projection(drag.i+2).a);
};
canvas.onlostpointercapture=()=>{drag=null};
canvas.onwheel=e=>{if(expanded()){e.preventDefault();selected=1-selected}};
// Single-direction platforms allow a jump through the underside.
function burst(x,y,color){
  for(let i=0;i<18;i++)particles.push({x,y,vx:Math.random()*310-155,vy:-Math.random()*230,t:.38,color});
}
function update(dt){
  open=clamp(open+(expanded()?3.3:-4.8)*dt,0,1);
  flash=Math.max(0,flash-dt*4);
  const dir=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
  if(expanded()&&!drag&&!won&&dir)moveSign(signs[selected],signs[selected].x+dir*460*dt);
  dt*=expanded()?.09:1;
  clock+=dt;
  for(const a of particles){a.x+=a.vx*dt;a.y+=a.vy*dt;a.vy+=680*dt;a.t-=dt}
  particles=particles.filter(a=>a.t>0);
  if(won)return;
  if(!expanded())p.vx+=clamp(dir*380-p.vx,-dt*3700,dt*3700);
  if(p.vx)p.facing=Math.sign(p.vx);
  grace=p.floor?.095:grace-dt;
  if(buffer>0&&grace>0){
    p.vy=-685;buffer=grace=0;burst(p.x,p.y,cyan);tone(210,650);
  }
  buffer-=dt;
  const prev=p.y;
  p.x=clamp(p.x+p.vx*dt,12,1268);
  p.vy+=1710*dt;p.y+=p.vy*dt;p.floor=null;
  for(const s of solids){
    if(p.x>=s.x-7&&p.x<=s.x+s.w+7&&prev<=s.y&&p.y>=s.y){
      if(p.vy>180){burst(p.x,s.y,s.color||white);tone(160,58)}
      p.floor=s;p.y=s.y;p.vy=0;
    }
  }
  if(p.y>760){tone(290,35,.35);spawn(false);flash=.8}
  if(p.floor===exit&&p.x>1130){
    won=true;burst(p.x,p.y,yellow);tone(320,1280,.6);
  }
}
function box(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
function label(str,x,y,size,color=white,bold=false){
  c.fillStyle=color;c.font=(bold?'700 ':'600 ')+size+'px "'+(bold?'Chakra Petch':'IBM Plex Mono')+'"';c.fillText(str,x,y);
}
function line(x,y,u,v,color,width=1){
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
function glow(color,r){c.shadowBlur=r;c.shadowColor=color}
function cross(x,y,col){line(x-8,y,x+8,y,col,2);line(x,y-8,x,y+8,col,2)}
function sky(){
  const sky=c.createLinearGradient(0,0,0,720);
  ['#090d2b','#48258b','#ff527b','#151643','#070921'].forEach((color,i)=>sky.addColorStop(i/4,color));
  box(0,0,1280,720,sky);
  c.save();c.beginPath();c.arc(634,222,139,0,7);c.clip();
  const sun=c.createLinearGradient(0,80,0,360);
  sun.addColorStop(0,'#ffef9a');sun.addColorStop(1,'#ff367a');
  for(let i=0;i<31;i++)box(490,80+i*10,290,Math.min(11,14-i*.38),sun);
  c.restore();
  for(let i=0;i<47;i++){
    const x=i*29-20,y=240+Math.sin(i*29)*61+Math.cos(i*5)*36;
    box(x,y,38,420,'#251949');box(x+14,y-15,3,20,'#251949');
    for(let j=0;j<10;j++)box(x+3,y+8+j*9,12,2,j%3?'#5a3878':'#f96786');
  }
}
function roof(s){
  const {x,y,w}=s;
  box(x,y,w,330,'#07091a');
  for(let i=0;i<9;i++){
    box(x+i*40,y+32,33,280,'#101331');
    for(let j=0;j<9;j++)box(x+i*40+4,y+40+j*24,22,11,(i+j*7)%5?'#191d43':'#42317c');
  }
  box(x,y,w,20,'#28204a');box(x,y,w,5,white);
  for(let i=0;i<w-16;i+=18)line(x+i,y+16,x+i+8,y+8,'#8482b2',5);
  box(x,y+23,w,5,'#ff446c');
}
function sign(i){
  const s=signs[i],{x,y,w,color}=s;
  c.save();c.translate(x,y);
  if(open>.5&&selected===i){
    c.strokeStyle=color;c.setLineDash([8,6]);c.strokeRect(-10,-10,w+20,75);c.setLineDash([]);
    label('◀   DRAG   ▶',25,-23,18,color);
  }
  glow(color,16);box(0,0,w,5,color);glow(color,0);
  box(0,5,w,53,dark);box(3,8,w-6,44,color);
  label(i?'02':'01',12,41,32,dark,true);
  for(let j=0;j<3;j++){
    const a=83+j*24;
    line(a,18,a+11,30,dark,7);line(a+11,30,a,42,dark,7);
  }
  box(6,58,12,6,dark);box(w-18,58,12,6,dark);
  c.restore();
}
function runner(){
  c.save();c.translate(Math.round(p.x),Math.round(p.y));c.scale(p.facing,1);
  const step=p.floor?Math.sin(clock*22)*Math.abs(p.vx)/380:1;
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
function city(){
  sky();
  box(0,0,1280,720,'rgba(4,6,26,'+(.19+.65*open)+')');
  for(let i=0;i<6;i++){
    c.save();c.setTransform(projection(i));
    const col=i===5?'#b7bce8':inks[i],s=signs[i-2];
    if(open){
      c.globalAlpha=open*.11;box(0,0,1280,720,col);
      c.globalAlpha=open*.85;c.strokeStyle=col;c.lineWidth=2;c.strokeRect(0,0,1280,720);
      box(0,-28,114,28,col);label(i===5?'K / LINE':'P0'+(i+1),8,-6,22,dark);
      cross(1280,0,col);cross(0,720,col);
    }
    c.globalAlpha=[.85,.83,.94,.95,.72,.85][i]*(open&&s&&selected===i-2?1:1-open*.32);
    c.drawImage(plates[i],s?s.x-s.home:0,0);
    c.restore();
  }
  c.save();c.setTransform(projection(2.5));
  const fog=c.createLinearGradient(0,285,0,720);
  fog.addColorStop(0,'#06031e00');fog.addColorStop(.6,'#0806299c');fog.addColorStop(1,'#060719');
  box(0,0,1280,720,fog);
  roof(start);roof(exit);
  glow(cyan,19);box(1162,278,6,126,cyan);box(1218,278,6,126,cyan);box(1162,278,60,6,cyan);
  box(1168,283,50,121,'#4beafa42');box(1144,232,96,36,dark);label('EXIT',1166,258,22,white,true);glow(cyan,0);
  c.restore();
  for(let i=0;i<2;i++){
    c.save();c.setTransform(projection(i+2));sign(i);c.restore();
  }
  c.save();
  const under=signs.indexOf(p.floor);
  c.setTransform(projection(under<0?2.5:under+2));
  for(const a of particles)box(a.x,a.y,5,3,a.color);
  if(!p.floor){
    for(let i=0;i<trail.length;i++){c.globalAlpha=i*.045;box(trail[i].x-6,trail[i].y-42,13,32,cyan)}
    c.globalAlpha=1;
  }
  runner();c.restore();
}
function draw(){
  city();
  for(let i=0;i<120;i++){
    const y=(i*137+clock*(340+i))%720,x=(i*937-y*.22+1280)%1280;
    line(x,y,x-3,y+13,'#badaff42');
  }
  for(let j=0;j<720;j+=4)box(0,j,1280,1,'#03051c25');
  if(flash>.1)for(let i=0;i<13;i++){
    const y=Math.random()*690;
    c.drawImage(canvas,0,y,1280,10,flash*(Math.random()-.5)*140,y,1280,10);
    box(Math.random()*960,y,190,2,i%2?'#ff146b85':'#00ffff86');
  }
  box(25,23,212,37,dark);box(25,23,6,37,expanded()?yellow:cyan);
  label(expanded()?'EJECT  /  0.09×':'SIGNAL  LOCKED',46,49,19);
  if(open>.4){
    // The strip shows the landing positions after the camera closes.
    box(380,638,520,67,dark);label('PROJECTION',397,660,14,white);
    for(const s of solids)box(397+s.x*.38,677+(s.y-400)*.12,s.w*.38,5,s.color||white);
    box(394+p.x*.38,664+(p.y-400)*.12,7,10,'#ff4774');
  }else{
    signs.forEach((s,i)=>{
      const x=36+i*157;box(x,646,147,43,s.color);label('0'+(i+1)+' '+s.color.toUpperCase(),x+12,674,18,dark);
    });
  }
  if(won){
    box(0,0,1280,720,'#07091aa8');box(403,278,474,128,dark);
    label('SIGNAL DELIVERED',440,345,46,yellow,true);label('01   /   NEON CITY     [ R ] REPLAY',449,382,18);
  }
  const msg=won?'到达出口 · R 再来一次':expanded()?'拖动招牌或用 A / D 移版 · 松开 Shift 合拢':'按住 Shift，拖动黄、青招牌搭桥 →';
  if(hint.textContent!==msg)hint.textContent=msg;
  canvas.style.cursor=expanded()?(drag?'grabbing':'grab'):'default';
}
let last=performance.now();
function frame(now){
  let dt=Math.min(.06,(now-last)/1000);last=now;
  while(dt>0){const step=Math.min(dt,1/120);update(step);dt-=step}
  trail.push({x:p.x,y:p.y});if(trail.length>8)trail.shift();
  draw();requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
