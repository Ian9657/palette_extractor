import * as T from './three.module.min.js';

import {dashStudy} from './dash.js';
import {runningShoes} from './shoes.js';
import {scarfTail} from './scarf.js';
import {inkSurface, slosh} from './ink.js';

const $=s=>document.querySelector(s), canvas=$('#stage');
const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
renderer.setPixelRatio(Math.min(2,devicePixelRatio));
const scene=new T.Scene(), camera=new T.OrthographicCamera(-50,50,50,-50,.1,500);
camera.position.z=200;
const doll=new T.Group();
const body=new T.Group();
doll.add(body);
scene.add(doll);
const mat=(color,roughness=.4,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
const cream=mat(0xf8f2e4,.32), dark=mat(0x182237,.32), cyan=mat(0x00dbea,.25),
    red=mat(0xde1535,.49), coral=mat(0xff4451), rubber=mat(0x101526,.65), steel=mat(0x71869b,.3,.48);
function mesh(geo,material,x=0,y=0,z=0,parent=body){
    const object=new T.Mesh(geo,material);
    object.position.set(x,y,z);
    parent.add(object);
    return object;
}
function ball(material,x,y,z,w,h=w,d=w,parent){
    const obj=mesh(new T.SphereGeometry(1,48,32),material,x,y,z,parent);
    obj.scale.set(w,h,d);
    return obj;
}
// Broad studio softboxes, reflected in the enamel and the ink.
const studio=new T.Scene();
studio.background=new T.Color(0x393b45);
for(const [x,y,z,w,h,power] of [[-42,68,52,60,30,4],[42,53,68,30,16,6],[25,53,68,7,16,5],[60,20,25,13,64,2],[0,40,-60,88,30,3],[-60,-20,-15,22,48,1]]){
    mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(power,power,power)}),x,y,z,studio).lookAt(0,0,0);
}
const pmrem=new T.PMREMGenerator(renderer);
scene.environment=pmrem.fromScene(studio).texture;
// Narrow strip lights reflected only by the wet ink.
for(const [x,y,z,w,h] of [[60,4,9,15,3],[60,8,9,8,1.5],[-9,10,60,14,3],[-9,14,60,7,1.5]]){
    mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(6,6,6)}),x,y,z,studio).lookAt(0,0,0);
}
const wetStudio=pmrem.fromScene(studio,.01,.1,100,256).texture;
pmrem.dispose();
scene.add(new T.HemisphereLight(0xfffbef,0xafaaca,1.05));
for(const [x,y,z,color,intensity] of [[-50,70,70,0xfff6ec,1.46],[55,32,60,0xfffaff,1.03],[50,30,-40,0xbcecff,2.2]]){
    const lamp=new T.DirectionalLight(color,intensity);
    lamp.position.set(x,y,z);scene.add(lamp);
}
const bounce=new T.DirectionalLight(0xffffff,.47);
bounce.position.set(-60,-23,5);scene.add(bounce);
const rim=new T.DirectionalLight(0xffffff,.85);
rim.position.set(55,24,-29);scene.add(rim);
// Same cubic control points as icon.svg, centred and flipped into world space.
const wells=[[-15,7],[-2,16.5],[13,14]];
function shell(material,z,depth,bevel,open=false){
    const shape=new T.Shape();
    shape.moveTo(-1,27);
    for(const pts of [[47,5,60,15,60,29],[60,39,53,44,46,42],[41,40.5,37.5,43.5,39,49],
        [40.5,55,36.5,59,29,58.5],[15,57.5,4,46,4,31],[4,16,15.5,5,31,5]])
        shape.bezierCurveTo(...pts.map((n,i)=>i%2?32-n:n-32));
    if(open)for(const [x,y] of wells){
        const hole=new T.Path();
        hole.absarc(x,y,5.85,0,Math.PI*2,false);
        shape.holes.push(hole);
    }
    const geo=new T.ExtrudeGeometry(shape,{depth,bevelThickness:bevel,bevelSize:bevel,
        bevelSegments:10,curveSegments:56});
    // A gentle cushion across each porcelain face, even away from the bevel.
    const {position,normal}=geo.attributes;
    const v=new T.Vector3();
    for(let i=0;i<position.count;i++){
        v.fromBufferAttribute(normal,i);
        const weight=Math.abs(v.z)*.006;
        v.x+=position.getX(i)*weight;
        v.y+=position.getY(i)*weight;
        v.normalize();
        normal.setXYZ(i,v.x,v.y,v.z);
    }
    return mesh(geo,material,0,0,z);
}
// The two shells seat at z = -4.45 and .37. Three separate sheets fit
// inside this gap. Reuse one die, including its three ink apertures.
const rear=new T.Group(),front=new T.Group();
body.add(rear,front);
rear.add(shell(cream,-7,1.2,1.35));
const die=shell(mat(0xffffff,.31),0,1.13,.21,true);
const plates=[die,die.clone(),die.clone()];
plates.forEach((plate,i)=>{
    if(i)plate.material=die.material.clone();
    plate.scale.set(1.027,1.027,1);
    body.add(plate);
});
function separate(amount){
    // Symmetric travel keeps the centre ink registered over the feet.
    const distance=amount*17.5;
    front.position.z=2*distance;
    rear.position.z=-2*distance;
    plates.forEach((plate,i)=>{
        plate.position.z=-4.2+i*1.61+(i-1)*distance;
        plate.position.y=(i-1)*amount*2.6;
        plate.material.emissiveIntensity=.08+.36*amount;
    });
}
// Bake contact falloff around the five sockets in the icon's XY coordinates.
const enamel=new T.MeshPhysicalMaterial({color:0xf8f2e4,roughness:.47,
    clearcoat:.36,clearcoatRoughness:.29});
const face=shell(enamel,1.55,5.3,1.18,true);
front.add(face);
const {position,uv}=face.geometry.attributes;
for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/64+.5,position.getY(i)/64+.5);
const mask=document.createElement('canvas');
mask.width=mask.height=1024;
const paint=mask.getContext('2d');
paint.scale(16,16);
paint.fillStyle='white';paint.fillRect(0,0,64,64);
for(const [x,y,r=6.5] of [...wells,[16,-.4,5],[-12,-14,5]]){
    const fade=paint.createRadialGradient(32+x,32-y,r-.2,32+x,32-y,r+2.4);
    fade.addColorStop(0,'#0006');fade.addColorStop(.36,'#0002');fade.addColorStop(1,'#0000');
    paint.fillStyle=fade;paint.fillRect(0,0,64,64);
}
enamel.map=new T.CanvasTexture(mask);
const grain=new Uint8Array(512*512);
for(let i=0;i<grain.length;i++)grain[i]=Math.random()*256;
enamel.bumpMap=new T.DataTexture(grain,512,512,T.RedFormat);
enamel.bumpMap.needsUpdate=true;
enamel.bumpScale=.012;
function turned(profile,material,x,y,z=0){
    const geo=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),96);
    const obj=mesh(geo,material,x,y,z,front);
    obj.rotation.x=Math.PI/2;
    material.side=T.DoubleSide;
    return obj;
}
const liquids=wells.map(([x,y])=>{
    turned([[0,2.3],[4,2.3],[4.6,2.5],[5,3.2],[5.1,7.6],[5.2,8.18],[5.55,8.55],
        [6.1,8.55],[6.54,8.25],[6.66,7.85],[6.66,7.3]],dark,x,y);
    turned([[0,2.42],[3.8,2.42],[4.45,2.64],[4.9,3.2],[5,4],[5,7.9]],steel,x,y);
    const liquid=inkSurface();
    liquid.material.envMap=wetStudio;
    liquid.position.set(x,y,0);
    front.add(liquid);
    return liquid;
});
// Only the right socket is alive. The lower black oval is the thumb mark.
ball(cream,-12,-14,8,5.2,5.2,1.04,front);
ball(rubber,-12,-14,8,4.72,4.72,1.28,front);
ball(mat(0x101626,.16),-12,-14,8.48,4.35,4.35,1.75,front);
const eye=new T.Group(), pupil=new T.Group();
eye.position.set(16,-.4,8);
front.add(eye);
ball(cream,16,-.4,8,5.3,5.3,1.04,front);
ball(rubber,0,0,.62,4.82,4.82,.96,eye);
ball(cream,0,0,1,4.15,4.15,.94,eye);
eye.add(pupil);
ball(mat(0x0b1326,.17),0,0,0,3.14,3.14,1.06,pupil);
ball(cream,-.94,1.06,.96,.76,.76,.32,pupil);
ball(cream,.84,-.83,1,.29,.29,.16,pupil);
pupil.position.z=1.8;
const feet=runningShoes(doll,{cream,rubber});
const tails=[
    scarfTail(rear,[[-18,-7,-6],[-30,-8,-7],[-41,-12,-3],[-49,-10,0]],3.3,red,.75),
    scarfTail(rear,[[-21,-7,-4],[-32,-5,-3],[-44,-4,2],[-54,2,5]],4.05,coral,0)
];
ball(red,-25,-7,-4,4.7,5.2,6,rear);
// Reverse-side screen print, oriented for the rear view.
const decal=document.createElement('canvas');
decal.width=768;decal.height=512;
const ctx=decal.getContext('2d');
ctx.fillStyle='#162338';ctx.textAlign='center';
ctx.font='900 138px sans-serif';ctx.fillText('SIGNAL',384,228);
ctx.font='bold 46px monospace';ctx.fillText('P A L E T T E   /   0 1',384,302);
for(let i=0;i<56;i++)ctx.fillRect(128+i*9,344,2+(i*7%5),47);
const tex=new T.CanvasTexture(decal);tex.colorSpace=T.SRGBColorSpace;
mesh(new T.PlaneGeometry(27,18),new T.MeshBasicMaterial({map:tex,transparent:true}),0,2,-8.37,rear).rotation.y=Math.PI;
for(const [x,y] of [[-19,7],[19,7],[-8,-19]]){
    ball(steel,x,y,-8.3,1.45,1.45,.42,rear);
    mesh(new T.BoxGeometry(1.6,.34,.1),dark,x,y,-8.72,rear).rotation.z=.7;
}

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
    liquids.forEach((liquid,i)=>{
        const ink=plates[2-i].material;
        ink.color.set(sources[source][i]);
        ink.emissive.copy(ink.color);
        liquid.visible=level>0;
        liquid.position.z=2.43+Math.max(0,level-.34)*7.93;
        liquid.material.color.set(sources[source][i]);
        liquid.material.emissive.copy(liquid.material.color).multiplyScalar(.18);
    });
    reshape(0,0);
    bounce.color.set(sources[source][0]);
    rim.color.set(sources[source][1]);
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
