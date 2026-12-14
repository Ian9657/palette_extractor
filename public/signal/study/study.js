import * as T from './three.module.min.js';

import {inkSurface, slosh} from './ink.js';

const $=s=>document.querySelector(s), canvas=$('#stage');
const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
renderer.setPixelRatio(Math.min(2,devicePixelRatio));
const scene=new T.Scene(), camera=new T.OrthographicCamera(-50,50,50,-50,.1,500);
camera.position.z=200;
const doll=new T.Group();
scene.add(doll);
const mat=(color,roughness=.4,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
const cream=mat(0xf8f2e4,.32), dark=mat(0x182237,.32), cyan=mat(0x00dbea,.25),
    red=mat(0xde1535,.49), coral=mat(0xff4451), rubber=mat(0x101526,.65), steel=mat(0x71869b,.3,.48);
function mesh(geo,material,x=0,y=0,z=0,parent=doll){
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
shell(dark,-4.8,6,.95);
shell(cyan,-4.6,1.2,1.12);
shell(cream,-7,1.2,1.35);
// Bake contact falloff around the five sockets in the icon's XY coordinates.
const enamel=new T.MeshPhysicalMaterial({color:0xf8f2e4,roughness:.47,
    clearcoat:.36,clearcoatRoughness:.29});
const face=shell(enamel,1.55,5.3,1.18,true);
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
    const obj=mesh(geo,material,x,y,z);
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
    doll.add(liquid);
    return liquid;
});
// Glossy inset eye and thumb mark.
for(const [x,y,r] of [[16,-.4,4.45],[-12,-14,4.35]]){
    ball(cream,x,y,8,r+.85,r+.85,1.04);
    ball(rubber,x,y,8,r+.37,r+.37,1.28);
    ball(mat(0x101626,.16),x,y,8.48,r,r,1.75);
    if(x>0)ball(cream,x-1.25,y+1.36,10,.96,.96,.54);
}
// Articulated feet with two different soles.
for(const side of [-1,1]){
    const x=side*6.9-2;
    ball(rubber,x,-24,0,2.65,8,2.65);
    ball(dark,x,-30,1,5.2,3.55,6.8);
    ball(side<0?cyan:cream,x,-31.75,1.3,5.35,1.95,7);
    ball(cream,x,-29.7,4.4,4.65,2.45,3.65);
}
// The scarf is a curved textile strip with a rolled edge and two tails.
function ribbon(points,width,material){
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    const path=curve.getPoints(64), vertices=[],indices=[];
    path.forEach((p,i)=>{
        const u=i/64;
        for(let j=0;j<16;j++){
            const a=j*Math.PI/8, t=Math.sin(a);
            vertices.push(p.x,p.y+width*t*(1-.35*u),p.z+.72*Math.cos(a)+t*Math.sin(u*6)*1.7);
            const k=i*16+j,n=i*16+(j+1)%16;
            if(i)indices.push(k-16,n-16,k,k,n-16,n);
        }
    });
    for(let j=1;j<15;j++)indices.push(1024,1024+j,1025+j);
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geo.setIndex(indices);geo.computeVertexNormals();material.side=T.DoubleSide;
    mesh(geo,material);
}
ribbon([[-18,-7,-6],[-30,-8,-7],[-41,-12,-3],[-49,-10,0]],3.3,red);
ribbon([[-21,-7,-4],[-32,-5,-3],[-44,-4,2],[-54,2,5]],4.05,coral);
ball(red,-25,-7,-4,4.7,5.2,6);
// Reverse-side screen print, oriented for the rear view.
const decal=document.createElement('canvas');
decal.width=768;decal.height=512;
const ctx=decal.getContext('2d');
ctx.fillStyle='#162338';ctx.textAlign='center';
ctx.font='900 138px sans-serif';ctx.fillText('SIGNAL',384,228);
ctx.font='bold 46px monospace';ctx.fillText('P A L E T T E   /   0 1',384,302);
for(let i=0;i<56;i++)ctx.fillRect(128+i*9,344,2+(i*7%5),47);
const tex=new T.CanvasTexture(decal);tex.colorSpace=T.SRGBColorSpace;
mesh(new T.PlaneGeometry(27,18),new T.MeshBasicMaterial({map:tex,transparent:true}),0,2,-8.37).rotation.y=Math.PI;
for(const [x,y] of [[-19,7],[19,7],[-8,-19]]){
    ball(steel,x,y,-8.3,1.45,1.45,.42);
    mesh(new T.BoxGeometry(1.6,.34,.1),dark,x,y,-8.72).rotation.z=.7;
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
let lastYaw=yaw,lastPitch=pitch;
function render(){
    if(level&&(lastYaw!==yaw||lastPitch!==pitch))impulse(yaw-lastYaw,pitch-lastPitch);
    lastYaw=yaw;lastPitch=pitch;
    doll.rotation.set(pitch,yaw,0,'XYZ');
    const unit=canvas.clientHeight/(2*camera.top);
    // Leave room for the asymmetric scarf on narrow screens.
    doll.position.x=canvas.clientWidth<760 ? 10*Math.cos(yaw) : 0;
    ground.style.left=(canvas.clientWidth/2+doll.position.x*unit)+'px';
    ground.style.width=unit*(24+Math.abs(Math.cos(yaw))*17)+'px';
    ground.style.top='calc(50% + '+33.7*unit+'px)';
    ground.style.opacity=Math.max(0,1-Math.abs(pitch)*1.4);
    renderer.render(scene,camera);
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
    cancelAnimationFrame(frame);mark(views,i);
    target=[0,Math.PI/4,Math.PI/2,Math.PI][i];
    yaw=target+Math.atan2(Math.sin(yaw-target),Math.cos(yaw-target));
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
    e.preventDefault();cancelAnimationFrame(frame);
    rotate(yaw+.15*((e.key==='ArrowRight')-(e.key==='ArrowLeft')),pitch+.15*((e.key==='ArrowDown')-(e.key==='ArrowUp')));
};
new ResizeObserver(resize).observe(canvas);
resize();fill();
