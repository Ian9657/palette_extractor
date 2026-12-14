import * as T from './three.module.min.js';

// A pinned contact line around the well and a free surface inside it.
// Share the centre and wrap each ring so reflections have no radial seam.
export function inkSurface(){
    const segments=64, rings=22;
    const positions=[0,0,0], colors=[1,1,1], indices=[];
    const index=(r,i)=>r===0?0:1+(r-1)*segments+i%segments;
    for(let r=1;r<=rings;r++){
        const radius=r/rings;
        const shade=1-.36*radius**3+.22*radius**14;
        for(let i=0;i<segments;i++){
            const a=2*Math.PI*i/segments;
            positions.push(Math.cos(a)*radius,Math.sin(a)*radius,0);
            colors.push(shade,shade,shade);
            indices.push(index(r-1,i),index(r,i),index(r,i+1));
            if(r>1)indices.push(index(r-1,i),index(r,i+1),index(r-1,i+1));
        }
    }
    const geo=new T.BufferGeometry();
    const points=new T.Float32BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage);
    geo.setAttribute('position',points);
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geo.setIndex(indices);
    const surface=new T.Mesh(geo,new T.MeshPhysicalMaterial({
        vertexColors:true,roughness:.14,clearcoat:1,clearcoatRoughness:.085
    }));
    surface.frustumCulled=false;
    surface.userData.reshape=(level,dx,dy)=>{
        if(!level)return;
        const spread=Math.min(1,Math.sqrt(level/.34));
        const radius=5.04*spread;
        for(let i=0;i<points.count;i++){
            const x=positions[3*i],y=positions[3*i+1],r2=x*x+y*y;
            // At low fill a bead meets the floor. Once wet, the wall draws
            // the rim upwards. Displacement vanishes at the contact line.
            const dome=(1-r2)*(1.34-.65*level);
            const meniscus=.52*r2**6*T.MathUtils.smoothstep(level,.25,.46);
            const wave=(dx*x+dy*y)*(.45+.55*spread)*(1-r2*r2)*(1+.17*Math.cos(10*r2));
            points.setXYZ(i,x*radius,y*radius,spread*(dome+meniscus+wave));
        }
        points.needsUpdate=true;
        geo.computeVertexNormals();
    };
    return surface;
}

// Exact damped oscillator step, independent of monitor refresh rate.
export function slosh(draw){
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const tilt=new T.Vector2(),speed=new T.Vector2();
    let last=0,frame;
    function tick(now){
        const dt=Math.max(0,(now-last)/1000);
        last=now;
        const decay=Math.exp(-4.4*dt), c=Math.cos(14*dt), s=Math.sin(14*dt);
        for(const axis of ['x','y']){
            const a=tilt[axis], b=(speed[axis]+4.4*a)/14;
            tilt[axis]=decay*(a*c+b*s);
            speed[axis]=14*decay*(b*c-a*s)-4.4*tilt[axis];
        }
        if(reduced.matches||tilt.lengthSq()+speed.lengthSq()/196<.00008){
            tilt.set(0,0);speed.set(0,0);frame=null;
        }else frame=requestAnimationFrame(tick);
        draw(tilt.x,tilt.y);
    }
    return (x,y)=>{
        if(reduced.matches)return;
        speed.x-=x*75;speed.y+=y*75;
        speed.clampLength(0,32);
        if(!frame){last=performance.now();frame=requestAnimationFrame(tick)}
    };
}
