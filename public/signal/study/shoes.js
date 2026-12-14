import * as T from './three.module.min.js';

// Cross-sections from heel to toe: distance, bottom, top, half width.
// Rounded rectangular sections give the sole a flat contact patch.
function last(sections,power){
    const positions=[],indices=[],sides=24;
    const rounded=v=>Math.sign(v)*Math.abs(v)**power;
    sections.forEach(([x,low,high,width],i)=>{
        for(let j=0;j<sides;j++){
            const a=j*2*Math.PI/sides;
            positions.push(x,(low+high+(high-low)*rounded(Math.cos(a)))/2,width*rounded(Math.sin(a)));
            if(i){
                const k=i*sides+j,n=i*sides+(j+1)%sides;
                indices.push(k-sides,n-sides,k,k,n-sides,n);
            }
        }
    });
    const end=(sections.length-1)*sides;
    for(let j=1;j<sides-1;j++)indices.push(0,j+1,j,end,end+j,end+j+1);
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
}

export function runningShoes(doll,{cream,rubber}){
    const upper=last([
        [-4.65,2.4,4.7,1.85],[-4.3,2,5.36,2.94],[-3.5,1.9,5.88,3.42],
        [-1.6,1.9,6.12,3.68],[.7,1.88,5.95,3.74],[2.3,1.86,5.51,3.72],
        [4.9,1.84,4.38,3.93],[6.8,1.91,4.16,3.8],[8.1,2.18,3.99,3.24],
        [8.98,2.45,3.66,2.13],[9.27,2.75,3.37,.85]
    ],.72);
    const sole=last([
        [-4.96,.62,1.94,2.1],[-4.56,.12,2.2,3.14],[-3.55,0,2.25,3.76],
        [0,0,2.08,3.96],[5.8,0,2.08,4.11],[8,.21,2.31,3.7],
        [9.18,.76,2.65,2.63],[9.69,1.69,2.92,1.21]
    ],.52);
    const bumper=last([[5.25,1.7,4.34,3.99],[6.85,1.85,4.27,3.96],[8.3,2,4.04,3.35],
        [9.16,2.21,3.69,2.34],[9.58,2.5,3.17,1.34]],.76);
    const canvas=new T.MeshStandardMaterial({color:0x24304a,roughness:.94});
    const feet=[];
    for(const side of [-1,1]){
        const shoe=new T.Group();
        // Local +X follows the run, opposite the scarf. Keep the leading
        // foot nearer the viewer in the default three-quarter view.
        shoe.position.set(-3.25+side*8.05,-33.7,side*4.15);
        const hip=new T.Group();
        hip.position.set(shoe.position.x-side*2.9,-20,shoe.position.z);
        shoe.position.sub(hip.position);
        doll.add(hip);hip.add(shoe);feet.push(hip);
        function add(geometry,material,x=0,y=0,z=0){
            const part=new T.Mesh(geometry,material);
            part.position.set(x,y,z);shoe.add(part);return part;
        }
        const ankle=add(new T.CylinderGeometry(2.16,1.98,10,20),rubber,-side*1.46,9,0);
        ankle.rotation.z=side*.32;
        add(upper,canvas);
        add(sole,cream);
        add(bumper,cream);
        // Two short cotton laces draped over the instep.
        for(const x of [2.1,3.48]){
            const height=6.48-.424*x,half=(height-1.86)/2;
            const lace=new T.CatmullRomCurve3(Array.from({length:13},(_,i)=>{
                const a=(i-6)*.225;
                const z=(3.7+.082*(x-2))*Math.sign(a)*Math.abs(Math.sin(a))**.72;
                return new T.Vector3(x,height-half*(1-Math.cos(a)**.72),z);
            }));
            add(new T.TubeGeometry(lace,16,.265,8,false),cream);
        }
    }
    return feet;
}
