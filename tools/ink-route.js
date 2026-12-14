// Trace the upper edges of opaque patches. A sliding window rejects loose
// screen-tone dots, and tolerates small holes in an otherwise solid cel.
function edges(mask, z) {
    const w = 1280, h = 720, stride = w + 1;
    const sum = new Int32Array(stride * (h+1));
    for (let y=0;y<h;y++) {
        let row=0;
        for(let x=0;x<w;x++){
            row += mask[y*w+x] ? 1 : 0;
            sum[(y+1)*stride+x+1]=sum[y*stride+x+1]+row;
        }
    }
    function density(x,y) {
        const p=(y-6)*stride+x-6,q=p+12*stride;
        return (sum[q+12]-sum[q]-sum[p+12]+sum[p])/144;
    }
    const tracks=[];
    for(let x=8;x<w-8;x+=4){
        let solid=false;
        for(let y=6;y<h-14;y+=2){
            if(density(x,y)<.32){solid=false;continue}
            if(solid)continue;
            solid=true;
            if(y<72 || y>565 || density(x,y+8)<.38)continue;
            let best=null,score=Infinity;
            for(const t of tracks){
                const dx=x-t.x,dy=Math.abs(t.y-y);
                if(dx>0&&dx<=12&&dy<=dx+6&&dx+dy<score){best=t;score=dx+dy}
            }
            if(!best){best={points:[]};tracks.push(best)}
            best.x=x;best.y=y;best.points.push([x,y]);
        }
    }
    const candidates=[];
    for(const {points} of tracks){
        // Fit a short walkable line and keep its residual below a boot height.
        for(let i=0;i<points.length;i+=3){
            const [l,a]=points[i];
            let best;
            for(let j=i+1;j<points.length;j++){
                const [r,b]=points[j];
                if(r-l>90)break;
                if(r-l<36 || Math.abs(a-b)>.85*(r-l))continue;
                const slope=(b-a)/(r-l);
                if(points.slice(i,j+1).some(([x,y])=>Math.abs(y-a-slope*(x-l))>8))continue;
                best={z,l,r,a,b,points,x:(l+r)/2,y:(a+b)/2};
            }
            if(best)candidates.push(best);
        }
    }
    return candidates;
}
module.exports={edges};

// Search left to right, keeping the best path per endpoint, length and
// visited layer set. Flight time is the descending root of the jump arc.
function route(masks) {
    const nodes=['text','accent','primary'].flatMap((name,z)=>edges(masks[name],z))
        .sort((a,b)=>a.x-b.x);
    const paths=new Map();
    let best=null;
    for(const b of nodes){
        const options=new Map();
        if(b.x<320&&b.y>360)options.set('start',{steps:[b],score:b.y/5-b.x/4,seen:1<<b.z});
        for(const [a,prev] of paths){
            const dx=b.x-a.x,rise=a.y-b.y;
            if(dx<80||rise>165||rise< -90||Math.abs(b.z-a.z)>1)continue;
            const flight=(785+Math.sqrt(785**2-2*1540*rise))/1540;
            if(dx>286*(flight-.17))continue;
            for(const path of prev.values()){
                const n=path.steps.length;
                if(n>=8)continue;
                const seen=path.seen|(1<<b.z),key=n+':'+seen;
                const score=path.score+30+(b.z!==a.z?14:0)+(b.r-b.l)/6-Math.abs(dx-115)/6;
                if(!options.has(key)||options.get(key).score<score)
                    options.set(key,{steps:[...path.steps,b],score,seen});
            }
        }
        paths.set(b,options);
        for(const path of options.values()){
            if(path.seen!==7||b.z!==1||b.y>160)continue;
            const score=path.score+b.x/4-b.y/3;
            if(!best||best.score<score)best={...path,score};
        }
    }
    if(!best)throw Error('No three-layer route to the bell');
    // Keep the original landing centres. Only extend onto a connected
    // shoulder of the same patch, and never across a steep drop.
    return best.steps.map(({z,l,r,a,b,points})=>{
        let first=points.findIndex(p=>p[0]===l),last=points.findIndex(p=>p[0]===r);
        while(first>0&&l-points[first-1][0]<=20&&Math.abs(points[first-1][1]-a)<=12)first--;
        while(last+1<points.length&&points[last+1][0]-r<=20&&Math.abs(points[last+1][1]-b)<=12)last++;
        return [z,l,r,a,b,points.slice(first,last+1)];
    });
}
module.exports.route=route;

// Small isolated islands rejected by the platform detector.
function flecks(mask){
    const seen=new Uint8Array(mask.length),out=[];
    for(let i=0;i<mask.length;i++){
        if(!mask[i]||seen[i])continue;
        const pixels=[i];
        seen[i]=1;
        for(let j=0;j<pixels.length;j++){
            const p=pixels[j];
            for(const n of [p-1280,p+1280,p-1,p+1]){
                if(!mask[n]||seen[n]||Math.abs(n%1280-p%1280)>1)continue;
                pixels.push(n);seen[n]=1;
            }
        }
        if(pixels.length<4||pixels.length>65)continue;
        const x=Math.round(pixels.reduce((s,p)=>s+p%1280,0)/pixels.length);
        const y=Math.round(pixels.reduce((s,p)=>s+Math.floor(p/1280),0)/pixels.length);
        out.push([x,y,pixels.length]);
    }
    return out;
}

// Two hand-picked approach corridors for the jellyfish trial. Retain the
// actual dots around the nearest island. No ink means no hazard.
function noise(masks){
    return [['primary',2,388,248],['text',0,684,163]].flatMap(([name,z,x,y])=>{
        const dots=flecks(masks[name]);
        const distance=([u,v])=>Math.hypot(u-x,v-y);
        const group=dots.filter(p=>distance(p)<=15).sort((a,b)=>distance(a)-distance(b));
        if(group.length<3)return [];
        const [cx,cy]=group[0];
        return [{z,x:cx,y:cy,dots:group.slice(0,12).map(([u,v,n])=>[u-cx,v-cy,Math.round(Math.sqrt(n))])}];
    });
}
module.exports.noise=noise;

// Extra middle-plane landings for the two junctions in the jellyfish.
function alternates(masks){
    const middle=edges(masks.accent,1);
    const out={};
    for(const [id,left,top] of [[3,408,362],[5,544,232]]){
        const pad=middle.find(p=>p.l===left&&p.a===top);
        if(!pad)continue;
        const {z,l,r,a,b,points}=pad;
        out[id]=[z,l,r,a,b,points.filter(([x])=>x>=l&&x<=r)];
    }
    return out;
}
module.exports.alternates=alternates;

// The gold ridge under the bell offers a shorter, steeper approach from
// the third landing. Keep it optional if the source separation changes.
function shortcut(masks){
    const ridge=edges(masks.text,0).find(s=>s.l===416&&s.r===504);
    if(!ridge)return null;
    const points=ridge.points.filter(([x])=>x>=428&&x<=480);
    return [0,428,480,points[0][1],points.at(-1)[1],points];
}
module.exports.shortcut=shortcut;
