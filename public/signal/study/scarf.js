import * as T from './three.module.min.js';

// Simulate a short spine and sweep an oval cloth section along it.
// The two points inside the knot are pinned. The rest keep their spacing.
export function scarfTail(parent,points,width,material,phase){
    const rest=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))).getSpacedPoints(12);
    const nodes=rest.map(p=>p.clone()), previous=rest.map(p=>p.clone());
    const lengths=rest.map((p,i)=>i?p.distanceTo(rest[i-1]):0);
    const curve=new T.CatmullRomCurve3(nodes);
    const rows=48,sides=12,indices=[];
    const geo=new T.BufferGeometry();
    const position=new T.BufferAttribute(new Float32Array((rows+1)*sides*3),3);
    geo.setAttribute('position',position.setUsage(T.DynamicDrawUsage));
    for(let i=1;i<=rows;i++){
        for(let j=0;j<sides;j++){
            const k=i*sides+j,n=i*sides+(j+1)%sides;
            indices.push(k-sides,n-sides,k,k,n-sides,n);
        }
    }
    for(let j=1;j<sides-1;j++)indices.push(rows*sides,rows*sides+j,rows*sides+j+1);
    geo.setIndex(indices);
    material.side=T.DoubleSide;
    const mesh=new T.Mesh(geo,material);
    mesh.frustumCulled=false;
    parent.add(mesh);
    const centre=new T.Vector3(),delta=new T.Vector3();
    function shape(t){
        for(let i=0;i<=rows;i++){
            const u=i/rows;
            curve.getPoint(u,centre);
            const twist=Math.sin(6*u+phase+1.2*Math.sin(t*2-3*u))*u*1.55;
            for(let j=0;j<sides;j++){
                const a=j*2*Math.PI/sides, across=Math.sin(a);
                position.setXYZ(i*sides+j,centre.x,centre.y+width*across*(1-.35*u),
                    centre.z+.66*Math.cos(a)+across*twist);
            }
        }
        position.needsUpdate=true;
        geo.computeVertexNormals();
    }
    function step(t,dt){
        for(let i=2;i<nodes.length;i++){
            const p=nodes[i],u=i/(nodes.length-1);
            delta.subVectors(p,previous[i]).multiplyScalar(Math.exp(-5*dt));
            previous[i].copy(p);
            p.add(delta);
            // A travelling gust and soft bending back to the folded pose.
            p.lerp(rest[i],85*dt*dt);
            p.y+=u*dt*dt*(185*Math.sin(3.6*t-5*u+phase)+73*Math.sin(6*t-7*u)-55);
            p.z+=u*dt*dt*140*Math.cos(3*t-4*u+phase);
        }
        for(let pass=0;pass<5;pass++){
            for(let i=2;i<nodes.length;i++){
                const p=nodes[i],q=nodes[i-1];
                delta.subVectors(p,q);
                delta.multiplyScalar(1-lengths[i]/Math.max(.001,delta.length()));
                p.addScaledVector(delta,i===2?-1:-.5);
                if(i>2)q.addScaledVector(delta,.5);
            }
        }
    }
    shape(0);
    return {
        shape,step,
        turn(dx,dy){
            for(let i=2;i<nodes.length;i++){
                const u=i/(nodes.length-1);
                previous[i].z+=dx*u*1.6;
                previous[i].y-=dy*u*1.1;
            }
        },
        reset(){
            nodes.forEach((p,i)=>{p.copy(rest[i]);previous[i].copy(p)});
            shape(0);
        }
    };
}
