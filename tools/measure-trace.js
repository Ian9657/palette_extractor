// node tools/measure-trace.js — translation consistency, not semantic accuracy.
// Windows stay fixed. Compare only matching source columns in both traces.
const {chromium} = require('playwright');
const {start} = require('./serve');

async function measure() {
  const server = await start();
  let browser;
  try {
    browser = await chromium.launch();
    const page = await browser.newPage();
    await page.goto(server.url+'signal/play.html');
    const report = await page.evaluate(async () => {
      const {levels} = await import('./levels.js');
      const {traceRims} = await import('./trace.js');
      const rows = [];
      const all = [];
      function summarize(scene,errors) {
        rows.push({scene, samples:errors.length,
          meanPx:Number((errors.reduce((a,b)=>a+b,0)/errors.length).toFixed(2)),
          over5px:errors.filter(error=>error>5).length});
      }
      for(const level of levels.filter(l=>l.regions)) {
        const image = new Image();
        image.src = '../samples/'+level.file+'.jpg';
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = 1280;
        canvas.height = 720;
        const ctx = canvas.getContext('2d');
        function trace(dx,dy) {
          ctx.clearRect(0,0,1280,720);
          ctx.drawImage(image,dx,dy-level.crop,1280,960);
          return traceRims(canvas,level.crop,level.regions);
        }
        const reference = trace(0,0).map(row=>new Map(row[5]));
        const errors = [];
        for(const [dx,dy] of [[0,5],[0,-5],[4,4],[-4,-4]]) {
          trace(dx,dy).forEach((row,i)=>{
            if(row[6]) return; // Lamp circles use a separate detector.
            for(const [x,y] of row[5]) {
              const expected = reference[i].get(x-dx);
              if(expected!==undefined) errors.push(Math.abs(y-dy-expected));
            }
          });
        }
        summarize(level.scene,errors);
        all.push(...errors);
      }
      summarize('total',all);
      return rows;
    });
    console.table(report);
  } finally {
    await browser?.close();
    server.close();
  }
}
measure().catch(error=>{console.error(error);process.exitCode=1});
