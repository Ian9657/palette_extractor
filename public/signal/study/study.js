import * as T from './three.module.min.js';

import {dashStudy} from './dash.js';
import {buildRunner} from './model.js';
import {slosh} from './ink.js';

const $=s=>document.querySelector(s), canvas=$('#stage');
const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
renderer.setPixelRatio(Math.min(2,devicePixelRatio));
const scene=new T.Scene(), camera=new T.OrthographicCamera(-50,50,50,-50,.1,500);
camera.position.z=200;
const {doll,body,feet,tails,eye,pupil,liquids,separate,paintInks}=buildRunner(scene,renderer);

// Soft feet contact in the studio only. The miniature uses the transparent canvas.
const ground=document.createElement('div');
ground.className='ground';canvas.before(ground);
const sources=[null,['#3875DA','#ED6304','#F4A30A'],['#66ECF4','#E65F4C','#F4DC4A']];
const inkButtons=[...document.querySelectorAll('#inks button')];
const views=[...document.querySelectorAll('#views button')];
const slider=$('#fill'),mini=$('#mini canvas'),preview=mini.getContext('2d');
let source=1,yaw=Math.PI/4,pitch=.12,target=yaw,drag,frame;
function mark(buttons,index){buttons.forEach((b,i)=>b.setAttribute('aria-pressed',i===index))}
let level=0;
function reshape(x,y){
    liquids.forEach((liquid,i)=>liquid.userData.reshape(level,x*(1-i*.09),y+x*(i-1)*.14));
}
const impulse=slosh((x,y)=>{reshape(x,y);render()});
function fill(){
    level=slider.valueAsNumber/100;
    mark(inkButtons,level?source:0);
    $('output').textContent=slider.value+'%';
    paintInks(sources[source],[level,level,level]);
    reshape(0,0);
    mini.style.backgroundImage='url(../../samples/'+(source===1?'jellyfish':'neon-city')+'.jpg)';
    render();
}
inkButtons.forEach((btn,i)=>{
    if(i){
        const swatches=document.createElement('i');
        for(const color of sources[i]){
            const swatch=document.createElement('em');
            swatch.style.background=color;swatch.title=color;swatches.append(swatch);
        }
        btn.prepend(swatches);
    }
    btn.onclick=()=>{
        if(i)source=i;
        slider.value=i?(slider.valueAsNumber||100):0;fill();
    };
});
slider.oninput=fill;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const gaze=new T.Vector2(), aim=new T.Vector2(), pointer=new T.Vector2();
const eyeCentre=new T.Vector3();
let moved=-Infinity, clock=0, blinkAt=2.1, lastTick=0, idleFrame, remainder=0;
canvas.addEventListener('pointermove',e=>{
    pointer.set(e.clientX,e.clientY);
    moved=performance.now();
});
canvas.addEventListener('pointerleave',()=>{moved=-Infinity});
function pose(now,dt){
    // Only the upper body breathes. Shoes stay planted.
    const breath=Math.sin(clock*2.45);
    const look=Math.pow(Math.max(0,Math.sin(clock*.84-2.8)),6);
    body.position.y=.54*breath+.42*look;
    body.rotation.z=.014*Math.sin(clock*1.22)+.053*look;
    const since=clock-blinkAt;
    if(since>.21)blinkAt=clock+2.6+Math.random()*3;
    const blink=since>=0&&since<.21?Math.sin(Math.PI*since/.21)**2:0;
    eye.scale.y=1-.91*blink;
    pupil.visible=blink<.82;
    if(now-moved<2500){
        const rect=canvas.getBoundingClientRect();
        eye.getWorldPosition(eyeCentre).project(camera);
        const x=rect.left+rect.width*(1+eyeCentre.x)/2;
        const y=rect.top+rect.height*(1-eyeCentre.y)/2;
        aim.set(pointer.x-x,y-pointer.y).multiplyScalar(1/Math.min(115,rect.width*.24)).clampLength(0,1);
    }else{
        aim.set(-.85*look,.43*look+.08*breath);
    }
    gaze.lerp(aim,1-Math.exp(-12*dt));
    pupil.position.set(1.06*gaze.x,1.06*gaze.y,1.82-.09*gaze.lengthSq());
}
const dash=dashStudy(canvas,doll,body,feet,dx=>{
    for(const tail of tails)tail.turn(dx,.25);
    if(level)impulse(dx,.18);
});
let action=null;
function endDash(){
    if(!dash.active)return;
    dash.stop();action=null;render();
}
function toggleDash(){
    if(reduced.matches)return;
    if(dash.active)return endDash();
    cancelAnimationFrame(frame);
    dash.begin(yaw);
}
dash.button.onclick=()=>{toggleDash();canvas.focus({preventScroll:true})};
window.addEventListener('keydown',e=>{
    if(e.code==='Escape')endDash();
    if(reduced.matches||e.code!=='Space'||e.target.closest('button,input'))return;
    e.preventDefault();
    if(!e.repeat)toggleDash();
});
function idle(now){
    idleFrame=requestAnimationFrame(idle);
    if(!dash.active&&now-lastTick<1000/32)return;
    const dt=Math.min(.1,(now-lastTick)/1000);
    lastTick=now;
    action=dash.sample(now);
    const rate=action?.[7]??1;
    remainder+=dt*rate;
    const step=1/90;
    while(remainder>=step){
        clock+=step;
        for(const tail of tails)tail.step(clock,step);
        remainder-=step;
    }
    for(const tail of tails)tail.shape(clock);
    pose(now,dt);
    draw();
}
function syncMotion(){
    cancelAnimationFrame(idleFrame);
    endDash();
    if(document.hidden)return;
    if(reduced.matches){
        body.position.y=body.rotation.z=0;
        pupil.position.set(0,0,1.82);pupil.visible=true;eye.scale.y=1;
        for(const tail of tails)tail.reset();
        render();
    }else{
        lastTick=performance.now();
        idleFrame=requestAnimationFrame(idle);
    }
}
reduced.addEventListener('change',syncMotion);
document.addEventListener('visibilitychange',syncMotion);
let lastYaw=yaw,lastPitch=pitch;
function render(){
    if(level&&(lastYaw!==yaw||lastPitch!==pitch))impulse(yaw-lastYaw,pitch-lastPitch);
    if(!reduced.matches&&(lastYaw!==yaw||lastPitch!==pitch)){
        const dx=T.MathUtils.clamp(yaw-lastYaw,-.45,.45);
        const dy=T.MathUtils.clamp(pitch-lastPitch,-.45,.45);
        for(const tail of tails)tail.turn(dx,dy);
    }
    lastYaw=yaw;lastPitch=pitch;
    // The idle loop also paints ink and camera updates. Avoid redundant GPU
    // passes when a turn, a liquid rebound and a blink happen together.
    if(reduced.matches||!idleFrame)draw();
}
function draw(){
    const unit=canvas.clientHeight/(2*camera.top);
    // Leave room for the asymmetric scarf on narrow screens.
    doll.position.x=canvas.clientWidth<760 ? 10*Math.cos(yaw) : 0;
    doll.rotation.set(pitch,yaw,0,'XYZ');
    if(action)dash.apply(action,camera,pitch);
    separate(action?.[8]??0);
    ground.style.left=(canvas.clientWidth/2+doll.position.x*unit)+'px';
    ground.style.width=unit*(24+Math.abs(Math.cos(yaw))*17)+'px';
    ground.style.top='calc(50% + '+33.7*unit+'px)';
    ground.style.opacity=Math.max(0,1-Math.abs(pitch)*1.4);
    renderer.render(scene,camera);
    if(action)return dash.trail(sources[source],camera,action[8]);
    const w=mini.clientWidth,h=mini.clientHeight;
    if(mini.width!==w*2||mini.height!==h*2){mini.width=w*2;mini.height=h*2}
    else preview.clearRect(0,0,mini.width,mini.height);
    const scale=2*.79*(camera.top-camera.bottom)/canvas.height;
    preview.drawImage(canvas,w-canvas.width*scale/2-1.58*doll.position.x,h-canvas.height*scale/2,canvas.width*scale,canvas.height*scale);
}
function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    renderer.setSize(w,h,false);
    camera.top=Math.max(47,57*h/w);
    camera.bottom=-camera.top;
    camera.right=camera.top*w/h;camera.left=-camera.right;
    camera.updateProjectionMatrix();render();
}
function angle(i){
    endDash();
    cancelAnimationFrame(frame);mark(views,i);
    target=[0,Math.PI/4,Math.PI/2,Math.PI][i];
    yaw=target+Math.atan2(Math.sin(yaw-target),Math.cos(yaw-target));
    lastYaw=yaw;
    const from=yaw,tilt=pitch,start=performance.now();
    function turn(now){
        const t=matchMedia('(prefers-reduced-motion:reduce)').matches?1:Math.min(1,(now-start)/430);
        const ease=t*t*(3-2*t);
        yaw=from+(target-from)*ease;pitch=tilt+((i===1?.12:0)-tilt)*ease;
        render();if(t<1)frame=requestAnimationFrame(turn);
    }
    frame=requestAnimationFrame(turn);
}
views.forEach((b,i)=>b.onclick=()=>angle(i));
canvas.ondblclick=()=>angle(1);
canvas.onpointerdown=e=>{
    endDash();
    cancelAnimationFrame(frame);
    canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,yaw,pitch];
};
canvas.onlostpointercapture=()=>drag=null;
function rotate(x,y){
    mark(views,-1);yaw=x;pitch=T.MathUtils.clamp(y,-1.5,1.5);render();
}
canvas.onpointermove=e=>{
    if(drag)rotate(drag[2]+(e.clientX-drag[0])*.012,drag[3]+(e.clientY-drag[1])*.012);
};
canvas.onkeydown=e=>{
    if(!e.key.startsWith('Arrow'))return;
    endDash();e.preventDefault();cancelAnimationFrame(frame);
    rotate(yaw+.15*((e.key==='ArrowRight')-(e.key==='ArrowLeft')),pitch+.15*((e.key==='ArrowDown')-(e.key==='ArrowUp')));
};
new ResizeObserver(resize).observe(canvas);
resize();fill();syncMotion();
