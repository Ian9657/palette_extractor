// Search regions are authored on a 640-wide uncropped thumbnail. Sample the
// actual proof (including its crop and resampling) in game coordinates.
export function traceRims(reference, cropTop, regions) {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(reference, 0, 0, 1280, 720);
  const pixels = ctx.getImageData(0, 0, 1280, 720).data;
  return tracePixels(pixels,cropTop,regions);
}

// Pure entry point for repeatable measurements on the 1280 × 720 proof.
export function tracePixels(pixels,cropTop,regions) {
  function contrast(x, y, dx, dy) {
    const i = 4 * (1280 * y + x), d = 4 * (1280 * dy + dx);
    let sum = 0;
    for (let k=i;k<i+3;k++) sum += Math.abs(pixels[k+d]-pixels[k-d]);
    return Math.log1p(sum/12);
  }

  // Vote for a lamp rim using radial contrasts around the entire circle.
  // Cap each vote so a single bright reflection cannot win over a full ring.
  const rays = Array.from({length:48}, (_,i) => {
    const a = i*Math.PI/24;
    return [Math.cos(a),Math.sin(a)];
  });
  function lamp(cx,cy) {
    let best = -Infinity, circle;
    for(let r=28;r<=37;r++) {
      const offsets = rays.map(([u,v])=>[Math.round(r*u),Math.round(r*v),Math.round(3*u),Math.round(3*v)]);
      for(let y=cy-20;y<=cy+20;y++) for(let x=cx-20;x<=cx+20;x++) {
        let score = 0;
        for(const [a,b,u,v] of offsets) score += Math.min(3.5,contrast(x+a,y+b,u,v));
        if(score>best) {best=score; circle={x,y,r}}
      }
    }
    return circle;
  }

  // Compare colour bands on opposite sides of the candidate. A stray hair
  // can have strong local contrast but rarely separates two wider regions.
  function boundary(x,y) {
    const i=4*(1280*y+x), stride=1280*4;
    let fine=0, broad=0, agreement=0;
    for(let c=i;c<i+3;c++) {
      const a=pixels[c-stride]-pixels[c+stride];
      const b=pixels[c-3*stride]-pixels[c+3*stride];
      const d=pixels[c-6*stride]-pixels[c+6*stride];
      const e=pixels[c-9*stride]-pixels[c+9*stride];
      // Median rejects a bright strand intersecting just one of the bands.
      const mean=b+d+e-Math.min(b,d,e)-Math.max(b,d,e);
      fine+=Math.min(Math.abs(a),1.5*Math.abs(mean));
      broad+=Math.abs(mean);
      agreement+=Math.sign(mean)*Math.sign(a)*Math.min(Math.abs(mean),Math.abs(a));
    }
    return .46*Math.log1p(fine/18)+.40*Math.log1p(broad/24)
      +.14*Math.log1p(Math.max(0,agreement)/12);
  }

  // Keep the incoming slope in the state. A steady incline costs less than
  // zigzagging between highlights even when both have equal total rise.
  function seam(cx,cy,half) {
    const top=Math.max(9,cy-32), bottom=Math.min(710,cy+32);
    const count=bottom-top+1, back=[];
    const size=count*5;
    let prev=new Float64Array(size), scores=new Float64Array(size);
    for(let x=cx-half;x<=cx+half;x+=2) {
      const parent=new Uint8Array(size);
      for(let k=0;k<count;k++) {
        const y=top+k;
        const edge=boundary(x,y)-.003*Math.max(0,Math.abs(y-cy)-10)**2;
        for(let slope=0;slope<5;slope++) {
          const source=k-(slope-2), index=k*5+slope;
          let best=-Infinity;
          if(source>=0 && source<count) {
            for(let j=0;j<5;j++) {
              const score=prev[source*5+j]-.22*(slope-j)**2;
              if(score>best) {best=score;parent[index]=j}
            }
          }
          scores[index]=best+edge-.045*(slope-2)**2;
        }
      }
      back.push(parent);
      [prev,scores]=[scores,prev];
    }
    let index=prev.indexOf(Math.max(...prev));
    const points=[];
    for(let i=back.length-1;i>=0;i--) {
      const k=Math.floor(index/5);
      if(i%2===0 || i===back.length-1) points.push([cx-half+2*i,top+k]);
      index=(k-(index%5-2))*5+back[i][index];
    }
    return points.reverse();
  }

  return regions.map(([z,u,v,width,kind])=>{
    let x=u*2,y=Math.round(v*2-cropTop),half=width,points,ring;
    if(kind==='lamp') {
      ring=lamp(x,y);
      x=ring.x;
      half=Math.round(ring.r*.84);
      points=[];
      for(let dx=-half;dx<=half;dx+=2)
        points.push([x+dx,ring.y-Math.sqrt(ring.r**2-dx**2)]);
    } else points=seam(x,y,half);
    return [z,x-half,x+half,points[0][1],points.at(-1)[1],points,ring];
  });
}

// Retain the local photographic detail on its assigned plane in side view.
// Feather patches once at entry rather than reading pixels every frame.
export function detailPlates(reference, rims) {
  return [0,1,2].map(plane=>{
    const film=document.createElement('canvas');
    film.width=1280;
    film.height=720;
    const ctx=film.getContext('2d');
    for(const [z,l,r,,,points,ring] of rims) {
      if(z!==plane) continue;
      const x=(l+r)/2, y=ring?.y ?? points[Math.floor(points.length/2)][1];
      const radius=ring ? ring.r*2 : Math.max(68,r-l);
      const mask=ctx.createRadialGradient(x,y,radius*.52,x,y,radius);
      mask.addColorStop(0,'#fff');
      mask.addColorStop(1,'#fff0');
      ctx.fillStyle=mask;
      ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
    }
    ctx.globalCompositeOperation='source-in';
    ctx.drawImage(reference,0,0,1280,720);
    return film;
  });
}
