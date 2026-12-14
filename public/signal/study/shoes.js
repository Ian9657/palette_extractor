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

export function runningShoes(doll,{cream,dark,rubber,cyan,coral}){
    const upper=last([
        [-4.65,2.4,4.7,1.85],[-4.3,2,5.36,2.94],[-3.5,1.9,5.88,3.42],
        [-1.6,1.9,6.12,3.68],[.7,1.88,5.95,3.74],[2.3,1.86,5.51,3.72],
        [4.9,1.84,4.38,3.93],[6.8,1.91,4.16,3.8],[8.1,2.18,3.99,3.24],
        [8.98,2.45,3.66,2.13],[9.27,2.75,3.37,.85]
    ],.72);
    const midsole=last([
        [-5.12,1.32,2.35,2.1],[-4.65,.66,2.82,3.21],[-3.6,.56,2.91,3.88],
        [-1,.51,2.49,4],[1,.82,2.2,3.94],[3,.57,2.12,4],[6,.52,2.26,4.13],
        [8,.77,2.53,3.72],[9.33,1.26,2.94,2.6],[9.7,1.97,2.8,1.35]
    ],.46);
    const bumper=last([[5.7,2,4.27,3.97],[6.85,2,4.29,3.93],[8.3,2.3,4.07,3.36],
        [9.16,2.48,3.76,2.24],[9.58,2.64,3.28,1.28]],.72);
    const block=new T.BoxGeometry();
    for(const side of [-1,1]){
        const shoe=new T.Group();
        // Local +X follows the run, opposite the scarf. Keep the leading
        // foot nearer the viewer in the default three-quarter view.
        shoe.position.set(-3.25+side*8.05,-33.7,side*4.15);
        doll.add(shoe);
        function add(geometry,material,x=0,y=0,z=0){
            const part=new T.Mesh(geometry,material);
            part.position.set(x,y,z);shoe.add(part);return part;
        }
        function strip(material,x,y,z,w,h,d,angle=0){
            const part=add(block,material,x,y,z);
            part.scale.set(w,h,d);part.rotation.z=angle;
            return part;
        }
        const ankle=add(new T.CylinderGeometry(2.25,2.04,9,20),rubber,-side*1.46,9,0);
        ankle.rotation.z=side*.34;
        add(upper,dark);
        add(midsole,cream);
        add(bumper,cream);
        add(new T.CylinderGeometry(2.59,2.8,1,24),dark,-.26,6,0);
        add(new T.CylinderGeometry(2.62,2.62,.36,24),cyan,-.26,6.25,0);
        strip(coral,-4.22,5.48,0,.81,2.64,2.42,.31);
        for(const s of [-1,1]){
            // The icon's cyan registration bracket and paired print slashes.
            strip(cyan,-3.54,3.81,s*3.46,.52,1.83,.34);
            strip(cyan,-2.44,3.15,s*3.65,2.49,.51,.37);
            for(const x of [.48,1.87])strip(cream,x,3.66,s*3.64,.68,2.27,.28,-.51);
        }
        for(const x of [2.42,3.55])strip(cream,x,6.47-.424*x,0,.55,.42,5.65,-.4);
        // Split rubber tread, with a separate heel and rising toe.
        for(const [x,w,d,h] of [[-3.46,2.31,6.23,0],[-.98,1.92,6.59,0],
            [2.68,1.58,6.44,0],[4.73,1.67,6.94,0],[6.72,1.53,6.42,.12],[8.34,1.14,4.64,.59]]){
            strip(rubber,x,h+.53,0,w,1.06,d,x>8?.33:0);
        }
    }
}
