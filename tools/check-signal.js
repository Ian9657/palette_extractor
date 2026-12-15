// node tools/check-signal.js — run actual keyboard handlers with a fixed simulation clock.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const {start} = require('./serve');

async function check() {
  const server = await start();
  let browser;
  try {
    browser = await chromium.launch();
    const page = await browser.newPage({viewport:{width:1280,height:800}});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    // Only the intercepted test copy exposes game state and disables live frames.
    await page.route('**/depth.js', async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace('function frame(now){', `
        window.step = frames => {
          for(let i=0;i<frames*2;i++) update(1/120);
          draw();
          const next=route[checkpoint+1];
          return {scene:level.scene,checkpoint,falls,won,offset,lit,
            dx:next?mid(next)-p.x:0,d:next?next.z-p.z:0,
            look:!!needsView(checkpoint),inks:drops.filter(d=>d.taken).length};
        };
        function frame(now){return;`);
      await route.fulfill({response,body});
    });
    await page.goto(server.url+'signal/play.html');
    // Translation should move the detected features, not the search windows.
    const readings = await page.evaluate(async () => {
      const {levels} = await import('./levels.js');
      const {traceRims} = await import('./trace.js');
      const results = [];
      for (const scene of ['garage','concert']) {
        const level = levels.find(l=>l.scene===scene);
        const image = new Image();
        image.src = '../samples/'+level.file+'.jpg';
        await image.decode();
        for (const [width,crop,shift] of [[1280,level.crop,0],[1024,150,6]]) {
          const canvas = document.createElement('canvas');
          canvas.width=width;
          canvas.height=width*9/16;
          const ctx=canvas.getContext('2d');
          ctx.scale(width/1280,width/1280);
          ctx.drawImage(image,shift,shift-crop,1280,960);
          const rims=traceRims(canvas,crop,level.regions);
          const centres=rims.filter(r=>r[6]).map(r=>[r[6].x-shift,r[6].y+crop-shift]);
          const head=rims[2][5];
          results.push({scene,centres,top:head[Math.floor(head.length/2)][1]+crop-shift});
        }
      }
      return results;
    });
    for(const {scene,centres,top} of readings) {
      if(scene==='garage') {
        assert.equal(centres.length,2);
        for(const [i,[x,y]] of centres.entries()) {
          const [u,v] = i===0 ? [936,570] : [334,564];
          assert(Math.hypot(x-u,y-v)<8, 'lamp centre '+[x,y]);
        }
      } else assert(Math.abs(top-524)<6,'concert silhouette '+top);
    }
    await page.locator('#begin').click();
    const step = frames => page.evaluate(n=>window.step(n),frames);
    const keys = page.keyboard;
    async function hold(key,frames) {
      await keys.down(key);
      const state = await step(frames);
      await keys.up(key);
      return state;
    }
    for(const scene of ['city','concert','garage','dog','blossom','jelly']) {
      await page.waitForFunction(name=>window.step?.(0).scene===name,scene);
      let state = await step(80);
      for(let j=0;j<16 && !state.won;j++) {
        if(state.look) {
          await keys.down('Shift');
          state = await step(50);
          if(state.offset) {
            state = await hold(state.offset>0?'a':'d',55);
            assert(!state.look);
          }
          await keys.up('Shift');
          state = await step(70);
        }
        await keys.press(state.d>0?'w':state.d<0?'s':'Space');
        let frames = scene==='city'||Math.abs(state.dx)<28 ? 0 : Math.round(Math.abs(state.dx)/286*60);
        // Jelly needs a midair correction to catch the first drop.
        if(scene==='jelly') frames=[29,19,27,27,23,29,22,26][j];
        if(frames) await hold(state.dx>0?'d':'a',frames);
        if(scene==='jelly' && j===0) {
          await step(16);
          await hold('a',10);
        }
        state = await step(120);
        assert.equal(state.checkpoint,j+1,scene+' jump '+(j+1));
        assert.equal(state.falls,0);
      }
      assert(state.won);
      if(scene==='garage') assert(state.lit);
      if(scene==='jelly') assert.equal(state.inks,3);
      await page.locator('.advance').click();
      console.log(scene,state.checkpoint,'jumps');
    }
    await page.locator('.signal-game').waitFor({state:'detached'});
    assert.equal(await page.locator('.card:visible').count(),6);
    assert.deepEqual(errors,[]);
  } finally {
    await browser?.close();
    server.close();
  }
}
check().catch(error=>{console.error(error);process.exitCode=1});
