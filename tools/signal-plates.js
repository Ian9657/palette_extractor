// Bake transparent inks once so the game also runs from file://.
const {chromium} = require('playwright');
const fs = require('node:fs');
const palette = require('../test/records.json')['samples/neon-city.jpg'].palettes[5];
(async () => {
  const server = await require('./serve').start();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(server.url+'samples/neon-city.jpg');
    const images = await page.evaluate(async theme => {
      const c=document.createElement('canvas'), ctx=c.getContext('2d');
      const w=c.width=1280,h=c.height=720;
      ctx.drawImage(document.images[0],0,-125,w,960);
      const src={imgId:1,w,h,srcW:w,srcH:h,soft:1,object:false,crop:{x:0,y:0,w,h},data:ctx.getImageData(0,0,w,h).data};
      const worker=new Worker('/js/proof-worker.js');
      const result=new Promise((resolve,reject)=>{
        worker.onmessage=e=>resolve(e.data);
        worker.onerror=e=>reject(Error(e.message));
      });
      worker.postMessage({src,theme,shown:theme,W:w,H:h,id:1});
      return (await result).plates.map((buf,i)=>{
        const pixels=new Uint8ClampedArray(buf);
        const key=i===5?'k':Object.keys(theme).find(k=>theme[k].toLowerCase()==='#'+Array.from(pixels.slice(pixels.indexOf(255)-3,pixels.indexOf(255))).map(n=>n.toString(16).padStart(2,'0')).join(''));
        ctx.putImageData(new ImageData(pixels,w,h),0,0);
        return [key,c.toDataURL().split(',')[1]];
      });
    },palette);
    for(const [key,data] of images){
      if(!key) throw Error('Unknown ink');
      fs.writeFileSync(__dirname+'/../public/signal/'+key+'.png',Buffer.from(data,'base64'));
    }
  } finally {await browser.close();server.close();}
})();
