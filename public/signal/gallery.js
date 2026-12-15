import {levels} from './levels.js';
import {enter} from './enter.js';

const list=document.querySelector('#levels'),notice=document.querySelector('#notice');
let playing=false;

// Run the site's ink separation for the chosen photograph only.
async function prepare(level){
  const photo=new Image();
  photo.src='../samples/'+level.file+'.jpg';
  await photo.decode();
  const reference=document.createElement('canvas');
  const w=reference.width=1280,h=reference.height=720;
  const ctx=reference.getContext('2d');
  ctx.drawImage(photo,0,-level.crop,w,960);
  const theme=level.palette,textures={};
  const worker=new Worker(new URL('../js/proof-worker.js',import.meta.url));
  try{
    const data=ctx.getImageData(0,0,w,h).data;
    const src={imgId:1,w,h,srcW:w,srcH:h,soft:1,object:false,crop:{x:0,y:0,w,h},data};
    const result=await new Promise((resolve,reject)=>{
      worker.onmessage=e=>resolve(e.data);
      worker.onerror=reject;
      worker.postMessage({src,theme,shown:theme,W:w,H:h,id:1},[data.buffer]);
    });
    result.plates.forEach((buf,i)=>{
      const pixels=new Uint8ClampedArray(buf);
      const j=pixels.findIndex((v,k)=>k%4===3&&v);
      if(j<0)return;
      const color='#'+[...pixels.slice(j-3,j)].map(n=>n.toString(16).padStart(2,'0')).join('');
      const role=i===5?'k':Object.keys(theme).find(k=>theme[k].toLowerCase()===color);
      const film=document.createElement('canvas');
      film.width=w;film.height=h;
      film.getContext('2d').putImageData(new ImageData(pixels,w,h),0,0);
      textures[role]=film;
    });
  }finally{worker.terminate()}
  const {primary,accent,text,secondary}=theme;
  return {scene:level.scene,colors:level.scene==='jelly'?[primary,accent,text]:[accent,primary,secondary],
    textures,reference,cropTop:level.crop,record:'',campaign:true,valid:()=>true,
    still:matchMedia('(prefers-reduced-motion: reduce)').matches};
}
async function play(index){
  if(playing)return;
  playing=true;
  try{
    for(let i=index;i<levels.length;i++){
      const level=levels[i];
      notice.textContent='正在分色　/　'+level.title;
      history.replaceState(null,'','#'+level.scene);
      const session=await prepare(level);
      notice.textContent='';
      if(!await enter(list.children[i],session))break;
    }
  }catch(error){
    console.error(error);
    notice.textContent='印版未能载入，点此返回选关';
    notice.onclick=()=>{notice.textContent=''};
  }finally{
    playing=false;history.replaceState(null,'',location.pathname+location.search);
  }
}
levels.forEach((level,i)=>{
  const button=document.createElement('button');
  button.className='card';
  button.style.setProperty('--ink',level.inks?.[1]||level.palette.secondary);
  button.innerHTML='<img alt="" src="../samples/'+level.file+'.jpg"><span class="caption"><strong><b>'+level.number+'</b>'+level.title+'</strong>↗<small>'+level.goal+'</small></span>';
  button.onclick=()=>play(i);
  list.append(button);
});
document.querySelector('#begin').onclick=()=>play(0);
const index=levels.findIndex(l=>l.scene===location.hash.slice(1));
if(index>=0)play(index);
