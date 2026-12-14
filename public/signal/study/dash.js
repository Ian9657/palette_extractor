// A short, user-triggered motion study. Poses are in stage coordinates so
// the camera can return to the exact inspection angle after landing.
export function dashStudy(canvas,doll,body,feet,kick){
    const button=document.querySelector('#dash');
    const echo=document.createElement('canvas');
    echo.id='echo';canvas.before(echo);
    const ctx=echo.getContext('2d');
    const samples=Array.from({length:6},()=>document.createElement('canvas'));
    let start=null,elapsed=0,stamp=0,count=0,initial=0,beat=0;
    const smooth=v=>v*v*(3-2*v);
    // seconds, horizontal travel, lift, scale, heading, bank, stride, time rate
    const keys=[
        [0,0,0,1,0,0,0,1],
        [.35,-.48,-13,.57,.25,-.24,.14,.85],
        [.61,.02,6,.52,.15,-.42,.74,.1],
        [1.37,.29,10,.56,.32,-.23,.42,.11],
        [1.59,.92,5,.39,1.12,-.52,-.44,1],
        [1.88,.77,-4,.32,2.94,-.26,.56,1],
        [2.19,-.35,8,.41,3.38,-.44,-.35,.13],
        [2.55,-.78,6,.46,4.33,-.12,.35,.4],
        [2.84,-.49,1,.56,6.35,-.43,.6,1],
        [3.12,0,-9,.74,6.57,-.23,.12,1],
        [3.5,0,0,1,6.28,0,0,1]
    ];
    function stop(){
        if(start===null)return;
        start=null;count=0;beat=0;
        doll.scale.setScalar(1);doll.position.y=0;
        feet.forEach(f=>f.rotation.z=0);
        body.rotation.z=body.position.y=0;
        ctx.clearRect(0,0,echo.width,echo.height);
        canvas.parentNode.classList.remove('running');
        button.textContent='↯ 时空穿梭 · Space';
    }
    function begin(yaw){
        start=performance.now();stamp=-1;elapsed=0;
        initial=Math.atan2(Math.sin(yaw),Math.cos(yaw));
        canvas.parentNode.classList.add('running');
        button.textContent='■ 停止穿梭';
    }
    function sample(now){
        if(start===null)return null;
        elapsed=(now-start)/1000;
        if(elapsed>=keys.at(-1)[0]){stop();return null}
        const i=keys.findIndex(k=>k[0]>elapsed);
        const a=keys[i-1],b=keys[i];
        const u=smooth((elapsed-a[0])/(b[0]-a[0]));
        const pose=a.map((v,j)=>v+(b[j]-v)*u);
        // Open on the suspended beat, then snap into register on launch.
        // The return pass is shorter and seen from the reverse side.
        const ramp=(lo,hi)=>smooth(Math.min(1,Math.max(0,(elapsed-lo)/(hi-lo))));
        const open=ramp(.55,.92)-ramp(1.26,1.48);
        const reverse=ramp(2.03,2.23)-ramp(2.42,2.63);
        pose[8]=open+.74*reverse;
        pose[4]+=.92*open+.58*reverse;
        if(i!==beat){
            beat=i;
            if([2,4,6,9].includes(i))kick(i===6?-.43:.43);
        }
        return pose;
    }
    function apply(pose,camera,pitch){
        const [,travel,lift,size,heading,bank,stride]=pose;
        const blend=smooth(Math.min(1,elapsed/.35,(3.5-elapsed)/.38));
        const span=Math.max(0,camera.right-54*size);
        doll.position.x=doll.position.x*(1-blend)+travel*span;
        doll.position.y=lift;
        doll.scale.setScalar(size);
        const end=elapsed>3?Math.PI*2:0;
        doll.rotation.set(pitch*(1-blend)+.1*blend,heading*blend+(initial+end)*(1-blend),0);
        body.rotation.z+=bank;
        body.position.y-=2*Math.max(0,1-Math.abs(elapsed-.35)/.16);
        feet[0].rotation.z=-stride;
        feet[1].rotation.z=stride*.74;
    }
    // Retain actual rendered poses, including scarf deformation, at fixed
    // time intervals. A tinted silhouette decays behind the live 3D mesh.
    function trail(colors,camera,spread){
        const w=canvas.clientWidth,h=canvas.clientHeight;
        if(echo.width!==w||echo.height!==h){echo.width=w;echo.height=h;count=0}
        ctx.clearRect(0,0,w,h);
        if(elapsed<.32||elapsed>3.35)return;
        const centre=w/2+doll.position.x*h/(2*camera.top);
        const bottom=h/2-doll.position.y*h/(2*camera.top);
        ctx.globalCompositeOperation='lighter';
        for(let i=0;i<Math.min(count,samples.length);i++){
            const image=samples[(count-1-i)%samples.length];
            const age=elapsed-image.time;
            if(age>.66)continue;
            ctx.globalAlpha=.56*(1-age/.66)*(1-.85*spread);
            ctx.drawImage(image,0,0);
            ctx.fillStyle=colors[image.ink];
            for(let j=0;j<3;j++){
                const y=image.cy+h*(.19*((image.time*7+j*.37)%1)-.095);
                ctx.fillRect(image.cx-w*.09,y,w*(.09+.18*age),j===0?2:1);
            }
        }
        // Echo the icon's four crop marks only as the plates register.
        const lock=Math.min(Math.abs(elapsed-1.48),Math.abs(elapsed-2.63));
        if(lock<.135){
            const phase=lock/.135;
            const radius=h*doll.scale.x*(32+phase*12)/(2*camera.top);
            const arm=radius*.24;
            ctx.globalAlpha=.95*(1-phase);
            ctx.strokeStyle='#52edff';
            ctx.lineWidth=2;
            ctx.beginPath();
            for(const x of [-1,1])for(const y of [-1,1]){
                ctx.moveTo(centre+x*(radius-arm),bottom+y*radius);
                ctx.lineTo(centre+x*radius,bottom+y*radius);
                ctx.lineTo(centre+x*radius,bottom+y*(radius-arm));
            }
            ctx.stroke();
        }
        if(spread>.3||elapsed-stamp<.068||elapsed>3.04)return;
        const prev=samples[(count+samples.length-1)%samples.length];
        if(count&&Math.hypot(centre-prev.cx,bottom-prev.cy)<h*.045)return;
        stamp=elapsed;
        const image=samples[count%samples.length];
        image.time=elapsed;image.ink=count++%3;
        image.cx=centre;image.cy=bottom;
        image.width=w;image.height=h;
        const ink=image.getContext('2d');
        ink.drawImage(canvas,0,0,w,h);
        ink.globalCompositeOperation='source-atop';
        ink.globalAlpha=.83;
        ink.fillStyle=colors[image.ink];ink.fillRect(0,0,w,h);
    }

    return {button,begin,stop,sample,apply,trail,get active(){return start!==null}};
}
