// Search regions are authored on a 640-wide uncropped thumbnail. Sample the
// actual proof (including its crop and resampling) in game coordinates.
export function traceRims(reference, cropTop, regions) {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(reference, 0, 0, 1280, 720);
  const pixels = ctx.getImageData(0, 0, 1280, 720).data;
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

  // Dynamic programming: follow a coherent colour boundary across columns.
  // Penalise steep slopes and drifting to other objects in the same window.
  function seam(cx,cy,half) {
    const top=Math.max(5,cy-32), bottom=Math.min(714,cy+32);
    const count=bottom-top+1, back=[];
    let prev=new Float64Array(count);
    for(let x=cx-half;x<=cx+half;x+=2) {
      const scores=new Float64Array(count), parent=new Uint8Array(count);
      for(let k=0;k<count;k++) {
        const y=top+k;
        let best=-Infinity;
        for(let j=Math.max(0,k-2);j<=Math.min(count-1,k+2);j++) {
          const score=prev[j]-.21*(k-j)**2;
          if(score>best) {best=score;parent[k]=j}
        }
        scores[k]=best+.55*contrast(x,y,0,2)+.45*contrast(x,y,0,5)-.0016*(y-cy)**2;
      }
      back.push(parent);
      prev=scores;
    }
    let k=prev.indexOf(Math.max(...prev));
    const points=[];
    for(let i=back.length-1;i>=0;i--) {
      if(i%2===0 || i===back.length-1) points.push([cx-half+2*i,top+k]);
      k=back[i][k];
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
