import * as T from './three.module.min.js';
import {buildRunner} from './model.js';

// Render just the actor to a small transparent surface. The game continues
// to project its feet, the landing guide and the world in the same 2D space.
export function createPlayer(colors,still){
    const canvas=document.createElement('canvas');
    const context=canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true});
    if(!context)return null;
    const renderer=new T.WebGLRenderer({canvas,context,alpha:true});
    renderer.setSize(192,160,false);
    const scene=new T.Scene(),camera=new T.OrthographicCamera(-60,60,50,-50,.1,400);
    camera.position.z=180;
    const {doll,body,feet,tails,eye,pupil,liquids,separate,paintInks}=buildRunner(scene,renderer,true);
    // Rotate the stance around the collision point, not around either hip.
    const stance=new T.Group();
    stance.position.y=-33.7;
    doll.add(stance);
    for(const foot of feet)stance.attach(foot);
    let last=-1,lastPaint=-Infinity,previous,previousFloor,mask=-1,elapsed=0,remainder=0,facing=1;
    const levels=[0,0,0];
    const smooth=T.MathUtils.smoothstep;
    function draw(c,p,time,view,flash,drops,ground){
        if(context.isContextLost())return false;
        const dt=Math.min(.1,time-last);
        const collected=drops.length?drops.reduce((m,d,i)=>m|(Number(d.taken)<<i),0):7;
        const changed=collected!==mask;
        if(changed){
            for(let i=0;i<3;i++)levels[i]=(collected>>i)&1;
            paintInks(colors,levels);
            mask=collected;
        }
        // Physics and screen position remain full rate even when the idle pose is cached.
        const now=performance.now();
        const idle=p.floor&&!p.vx&&view<.001&&!flash;
        if(changed||previous!==p||previousFloor!==p.floor||now-lastPaint>=(idle?40:15)||facing!==p.facing){
            lastPaint=now;
            if(last>=0)elapsed+=time-last;
            last=time;
            const slope=ground?T.MathUtils.clamp((ground(9)-ground(-9))/18,-.8,.8):0;
            stance.rotation.z=-Math.atan(slope*p.facing);
            const speed=Math.abs(p.vx)/286;
            const step=p.floor?Math.sin(time*23)*speed:0;
            const cross=!p.floor&&p.from!==p.target?Math.sin(Math.PI*p.phase):0;
            const reach=still?0:cross**2;
            const crouch=p.floor?flash*.26:0;
            separate(reach*.65);
            doll.rotation.y=.24+.63*view+reach*(p.target>p.from?.84:-1.22);
            body.rotation.z=p.floor?-.12*speed:T.MathUtils.clamp(p.vy/2900,-.31,.23);
            body.position.y=8*Math.abs(stance.rotation.z)+(still?0:.48*Math.sin(time*3))+Math.abs(step)*1.6-crouch*13;
            body.scale.y=1-crouch;
            const yaw=doll.rotation.y,tilt=stance.rotation.z;
            feet.forEach((foot,i)=>{
                const stride=(i?1:-1)*(p.floor?step*.85:.45);
                foot.rotation.z=stride;
                // The two soles project to different x positions as the camera turns.
                const x=foot.position.x+(i?2.9:-2.9)+2;
                const dx=p.facing*(x*Math.cos(tilt)*Math.cos(yaw)+foot.position.z*Math.sin(yaw));
                const correction=ground?T.MathUtils.clamp((-ground(dx)-x*Math.sin(tilt))/Math.cos(tilt),-4,4):0;
                foot.position.y=13.7+correction+(p.floor?Math.max(0,-stride)*4:0);
            });
            if(facing!==p.facing||previous!==p)for(const tail of tails)tail.turn(.35,-.3);
            facing=p.facing;previous=p;previousFloor=p.floor;
            if(!still){
                remainder+=dt;
                while(remainder>=1/90){
                    for(const tail of tails)tail.step(time-remainder,1/90);
                    remainder-=1/90;
                }
                for(const tail of tails)tail.shape(time);
            }
            // The cream socket takes its first dot of ink as the proof opens.
            const wake=still?1:smooth(elapsed,.19,.66);
            const blink=still?0:Math.max(0,1-Math.abs((elapsed%4.3)-.88)/.108);
            pupil.scale.setScalar(wake);
            pupil.position.set(.85,-.0009*p.vy,1.82);
            eye.scale.y=1-.92*blink;
            for(let i=0;i<3;i++)if(levels[i]){
                liquids[i].userData.reshape(1,still?0:step*.55,still?0:p.vy*.0009);
            }
            renderer.render(scene,camera);
        }
        c.save();
        c.translate(p.x,p.y);
        c.scale(.87*p.facing,.87);
        c.drawImage(canvas,-60,-83.7,120,100);
        c.restore();
        return true;
    }
    // Keep only three small, reusable silhouettes for a crossing.
    const echoes=colors.map(()=>Object.assign(document.createElement('canvas'),{width:96,height:80}));
    let cursor=0;
    function snapshot(){
        const image=echoes[cursor],ink=image.getContext('2d');
        ink.globalCompositeOperation='copy';
        ink.drawImage(canvas,0,0,96,80);
        ink.globalCompositeOperation='source-atop';
        ink.globalAlpha=.8;
        ink.fillStyle=colors[cursor];ink.fillRect(0,0,96,80);
        ink.globalAlpha=1;
        cursor=(cursor+1)%echoes.length;
        return image;
    }
    return {draw,snapshot,dispose(){
        renderer.dispose();
        renderer.forceContextLoss();
    }};
}
