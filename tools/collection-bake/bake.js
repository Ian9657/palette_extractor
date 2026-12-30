// Renders the collection's backdrop with bake.html on this machine's GPU and
// writes it as a PNG (convert to webp for public/collection/).
//   node tools/collection-bake/bake.js out.png height frames exposure aspect scene.json [--win=x0,x1,y0,y1] [--cover=i]
// Without --win the picture is the screen at that aspect (x centred, 100vh
// tall). --win draws that window of the screen plane instead, in vh, at
// `height` pixels for y1 - y0. --cover=i draws the lit front cover of
// magazine i (an index into the copies, back to front within each volume)
// as a flat picture, for the page's 3D layer. Each frame adds 4 samples
// per pixel.
const path = require('node:path'), fs = require('node:fs');
const { chromium } = require('playwright');

(async () => {
    const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
    const flags = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => a.slice(2).split('=')));
    const [out = 'corner.png', h = '1200', frames = '100', exposure = '1.0', aspect = '2.4', sceneFile] = args;
    const over = sceneFile ? JSON.parse(fs.readFileSync(sceneFile, 'utf8')) : null;
    const opt = {};
    let H = +h, W = Math.round(H * +aspect);
    if (flags.win) {
        opt.win = flags.win.split(',').map(Number);
        W = Math.round(H * (opt.win[1] - opt.win[0]) / (opt.win[3] - opt.win[2]));
    }
    if (flags.cover != null) {
        opt.cover = +flags.cover;
        W = Math.round(H * over.MAG.w / over.MAG.h);
    }
    const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
    const page = await browser.newPage();
    page.on('console', m => console.log('page:', m.text()));
    await page.goto('file://' + path.join(__dirname, 'bake.html'));
    const t0 = Date.now();
    const url = await page.evaluate(([W, H, f, e, o, opt]) => window.bake(W, H, f, e, o, opt), [W, H, +frames, +exposure, over, opt]);
    fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
    console.log(`${W}×${H}, ${frames * 4} spp, ${((Date.now() - t0) / 1000).toFixed(1)} s → ${out}`);
    await browser.close();
})();
